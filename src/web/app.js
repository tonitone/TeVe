const $ = id => document.getElementById(id);
const zone = 'Europe/Berlin';
const berlinParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
});
const time = new Intl.DateTimeFormat('de-DE', { timeZone: zone, hour: '2-digit', minute: '2-digit' });
const date = new Intl.DateTimeFormat('de-DE', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long' });
const timelineDate = new Intl.DateTimeFormat('de-DE', { timeZone: zone, weekday: 'short', day: '2-digit', month: '2-digit' });
const scoreFormat = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const modes = ['system', 'light', 'dark'];
const themes = ['standard', 'pink'];
const systemMode = window.matchMedia('(prefers-color-scheme: dark)');
const defaults = { view: 'timeline', mode: 'system', theme: 'standard', filter: 'default', sort: 'channel', favorites: [], showPayTv: false };
const storageKey = 'TeVe-preferences-v1';

function getSettings() {
  try {
    const stored = localStorage.getItem(storageKey) ?? localStorage.getItem('fernsehblick-preferences-v1');
    const value = JSON.parse(stored) || {};
    const wasPink = value.mode === 'pink' || value.theme === 'pink';
    return {
      view: ['table', 'cards', 'timeline'].includes(value.view) ? value.view : defaults.view,
      mode: modes.includes(value.mode) ? value.mode : modes.includes(value.theme) ? value.theme : wasPink ? 'light' : defaults.mode,
      theme: wasPink ? 'pink' : defaults.theme,
      filter: ['default', 'favorites', 'all'].includes(value.filter) ? value.filter : defaults.filter,
      sort: ['channel', 'rating'].includes(value.sort) ? value.sort : defaults.sort,
      showPayTv: value.showPayTv === true,
      favorites: Array.isArray(value.favorites) ? value.favorites.filter(id => typeof id === 'string') : [],
    };
  } catch {
    return { ...defaults };
  }
}

const settings = getSettings();
let guide;
let errorMessage = '';
let loading = false;
let lastAttempt = 0;
let limit = 36;
let renderedKey = '';
let visiblePrograms = new Map();
let selectedSlot = 'now';
let selectedTime = null;
let footballOnly = false;
let timelineStart;
let jumpToTimelineTime = true;
const hour = 3600000;
const halfHour = hour / 2;
const timelinePosition = duration => duration / 60000 * 4;

function berlinTime(timestamp) {
  const parts = Object.fromEntries(berlinParts.formatToParts(timestamp).map(part => [part.type, Number(part.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
}

function nextSlot(slot, now) {
  const [hour, minute] = slot.split(':').map(Number);
  const day = new Date(berlinTime(now));
  day.setUTCHours(hour, minute, 0, 0);
  const toInstant = wallTime => wallTime - (berlinTime(wallTime) - wallTime);
  let result = toInstant(day.getTime());
  if (result + 60000 <= now) {
    day.setUTCDate(day.getUTCDate() + 1);
    result = toInstant(day.getTime());
  }
  return result;
}

function saveSettings() {
  try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* Session state is still available. */ }
}

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function image(program, channel, eager = false) {
  const frame = element('div', 'programme-image ratio-16x9 position-relative overflow-hidden bg-2 text-center rounded');
  const placeholder = element('span', '', channel.name);
  placeholder.setAttribute('aria-hidden', 'true');
  frame.append(placeholder);
  const urls = [...(program.images || [])];
  if (urls.length) {
    const img = element('img', 'position-absolute top-0 start-0 w-100 h-100 object-fit-cover');
    img.alt = '';
    img.loading = eager ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      if (urls.length) img.src = urls.shift();
      else img.remove();
    });
    img.src = urls.shift();
    frame.append(img);
  }
  return frame;
}

function uiIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'ui-icon');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '/icons.svg#' + name);
  svg.append(use);
  return svg;
}

function favoriteButton(channel) {
  const chosen = settings.favorites.includes(channel.id);
  const button = element('button', 'btn btn-text favorite');
  button.append(uiIcon(chosen ? 'star-fill' : 'star'));
  button.type = 'button';
  button.dataset.favorite = channel.id;
  button.setAttribute('aria-label', channel.name + ' als Favorit');
  button.setAttribute('aria-pressed', String(chosen));
  return button;
}

function channelHeading(channel) {
  const heading = element('div', 'channel d-flex flex-wrap align-items-center gap-2 fw-semibold');
  heading.append(favoriteButton(channel));
  if (channel.number) heading.append(element('span', 'small fg-2', String(channel.number)));
  heading.append(element('span', '', channel.name));
  return heading;
}

function titleBlock(program) {
  const block = element('div', 'title-text');
  const title = element('button', 'title-button btn btn-text p-0 text-start fw-semibold lh-sm', program.title);
  title.type = 'button';
  block.append(title);
  const metadata = [program.genre, program.episode, program.subtitle].filter(Boolean);
  if (metadata.length) block.append(element('span', 'd-block small fg-2 mt-1', metadata.join(' · ')));
  return block;
}

function rating(program, showSource = false) {
  if (!Number.isFinite(program.rating)) return null;
  const score = scoreFormat.format(program.rating);
  const hasLink = /^tt\d+$/.test(program.imdbId);
  const badge = element(hasLink ? 'a' : 'span', 'rating d-inline-flex flex-column align-items-center text-decoration-none');
  if (hasLink) {
    badge.href = 'https://www.imdb.com/title/' + program.imdbId + '/';
    badge.target = '_blank';
    badge.rel = 'noopener noreferrer';
  }
  badge.setAttribute('aria-label', 'IMDb ' + score + ' von 10' + (program.ratingType ? ', ' + program.ratingType : ''));
  badge.append(element('strong', 'badge bg-2 fg-1', score));
  const caption = [showSource ? 'IMDb' : '', program.ratingType].filter(Boolean).join(' · ');
  if (caption) badge.append(element('span', 'small', caption));
  return badge;
}

function progressFor(channel) {
  const progress = element('progress', 'progress programme-progress w-100 mt-2');
  progress.max = 100;
  progress.dataset.progress = channel.id;
  progress.setAttribute('aria-label', 'Sendungsfortschritt');
  return progress;
}

function scheduleDetails(channel, program, live) {
  const block = element('div', 'schedule-details');
  const title = element('button', 'title-button btn btn-text p-0 text-start fw-semibold lh-sm', program.title);
  title.type = 'button';
  const hours = time.format(program.start) + '–' + time.format(program.end);
  const meta = element('div', 'small fg-2 mt-1');
  meta.append(element('span', 'programme-hours', hours));
  const extra = [program.genre, program.episode].filter(Boolean).join(' · ');
  if (extra) {
    meta.append(element('span', 'programme-meta', extra));
  }
  block.append(title, meta);
  if (live) block.append(progressFor(channel));
  return block;
}

function showTable(rows, now, live = true) {
  const wrapper = element('div', 'table-wrap border rounded overflow-hidden');
  const table = element('table', 'table table-hover align-middle mb-0');
  table.setAttribute('role', 'table');
  table.setAttribute('aria-label', 'TV-Programm');
  const columns = element('colgroup');
  columns.append(element('col', 'programme-col-sender'), element('col'), element('col', 'programme-col-rating'));
  table.append(columns);
  const headers = table.createTHead();
  headers.setAttribute('role', 'rowgroup');
  const head = headers.insertRow();
  head.setAttribute('role', 'row');
  for (const label of ['Sender', 'Programm', 'IMDb']) {
    const th = element('th', '', label);
    th.scope = 'col';
    th.setAttribute('role', 'columnheader');
    if (label === 'IMDb') {
      th.className = 'programme-table-brand';
      if (settings.sort === 'rating') th.setAttribute('aria-sort', 'descending');
    }
    head.append(th);
  }
  const body = table.createTBody();
  body.setAttribute('role', 'rowgroup');
  rows.forEach(({ channel, program }, i) => {
    const row = body.insertRow();
    row.setAttribute('role', 'row');
    const senderCell = row.insertCell();
    senderCell.className = 'programme-channel';
    senderCell.setAttribute('role', 'cell');
    const sender = channelHeading(channel);
    sender.classList.remove('flex-wrap');
    if (program) sender.append(image(program, channel, i < 8));
    senderCell.append(sender);
    const programCell = row.insertCell();
    programCell.className = 'programme-current';
    programCell.setAttribute('role', 'cell');
    const ratingCell = row.insertCell();
    ratingCell.className = 'programme-rating';
    ratingCell.setAttribute('role', 'cell');
    if (!program) {
      programCell.append(element('span', 'small', 'Keine Sendung zu dieser Zeit im Feed'));
    } else {
      row.dataset.details = channel.id;
      programCell.append(scheduleDetails(channel, program, live));
      const badge = rating(program);
      if (badge) {
        ratingCell.append(badge);
        const compactRating = element('div', 'programme-compact-rating');
        compactRating.append(rating(program, true));
        programCell.append(compactRating);
      }
    }

    const next = channel.entries.find(entry => entry.start >= (program?.end ?? now));
    if (next) {
      const line = element('div', 'programme-next d-flex flex-wrap gap-2 mt-2 small fg-2');
      line.append(element('span', 'fw-semibold', 'Danach ' + time.format(next.start)),
        element('span', 'next-title', next.title));
      programCell.append(line);
    }
  });
  wrapper.append(table);
  return wrapper;
}

function showCards(rows, live = true) {
  const wrapper = element('div', 'programme-cards d-flex gap-3');
  rows.forEach(({ channel, program }, i) => {
    const card = element('article', 'card h-100');
    const body = element('div', 'card-body d-flex flex-column gap-2');
    body.append(channelHeading(channel));
    card.append(image(program || {}, channel, i < 8));
    if (program) {
      card.dataset.details = channel.id;
      const badge = rating(program, true);
      if (badge) {
        const corner = element('div', 'position-absolute top-0 end-0 m-2 p-2 rounded border bg-1');
        corner.append(badge);
        card.append(corner);
      }
      const timer = element('div', 'd-flex flex-wrap justify-content-between gap-2 mt-auto');
      const remaining = element('span', 'small');
      remaining.dataset.remaining = channel.id;
      timer.append(element('span', 'time', time.format(program.start) + '–' + time.format(program.end)));
      if (live) timer.append(remaining);
      body.append(titleBlock(program), timer);
      if (live) body.append(progressFor(channel));
      const next = channel.entries.find(entry => entry.start >= program.end);
      if (next) {
        const line = element('div', 'programme-next d-flex flex-wrap gap-2 mt-2 small fg-2');
        line.append(element('span', 'fw-semibold', 'Danach ' + time.format(next.start)),
          element('span', 'next-title', next.title));
        body.append(line);
      }
    } else body.append(element('span', 'small', 'Keine aktuellen Programmdaten'));
    card.append(body);
    wrapper.append(card);
  });
  return wrapper;
}

function showTimeline(rows, updated, heading) {
  // Bound the visible axis even when a feed entry spans an implausibly long period.
  const windowStart = updated - 6 * hour;
  const windowEnd = updated + 26 * hour;
  let first = Infinity;
  let last = -Infinity;
  for (const { channel } of rows) {
    for (const program of channel.entries) {
      if (program.end <= windowStart || program.start >= windowEnd) continue;
      first = Math.min(first, Math.max(program.start, windowStart));
      last = Math.max(last, Math.min(program.end, windowEnd));
    }
  }
  if (!Number.isFinite(first)) return element('p', 'p-3', 'Keine Programmdaten verfügbar.');

  const previousStart = timelineStart;
  timelineStart = Math.floor(first / halfHour) * halfHour;
  const end = Math.ceil(last / halfHour) * halfHour;
  const board = element('div', 'programme-timeline');
  const width = timelinePosition(end - timelineStart) + 'px';
  board.style.setProperty('--timeline-width', width);
  heading.style.setProperty('--timeline-width', width);
  const header = element('div', 'timeline-row');
  const scale = element('div', 'timeline-track timeline-scale');
  let previousDay = timelineDate.format(timelineStart);
  for (let instant = timelineStart; instant < end; instant += halfHour) {
    const day = timelineDate.format(instant);
    const label = element('span', 'timeline-tick');
    label.style.left = timelinePosition(instant - timelineStart) + 'px';
    label.append(element('span', '', time.format(instant)));
    if (day !== previousDay) {
      label.classList.add('timeline-tick-day');
      label.append(element('strong', '', day));
      previousDay = day;
    }
    scale.append(label);
  }
  header.append(element('div', 'timeline-channel timeline-day fw-semibold'), scale);
  heading.replaceChildren(header);

  for (const { channel } of rows) {
    const row = element('div', 'timeline-row');
    const track = element('div', 'timeline-track');
    track.setAttribute('role', 'group');
    track.setAttribute('aria-label', channel.name);
    for (const program of channel.entries) {
      if (footballOnly && !program.mensFootball) continue;
      const start = Math.max(program.start, windowStart);
      const stop = Math.min(program.end, windowEnd);
      if (stop <= start) continue;

      const id = JSON.stringify([channel.id, program.start, program.end, program.title]);
      visiblePrograms.set(id, { channel, program });
      const slot = element('button', 'timeline-slot');
      slot.type = 'button';
      slot.dataset.details = id;
      slot.dataset.timelineStart = program.start;
      slot.dataset.timelineEnd = program.end;
      slot.style.setProperty('--slot-offset', timelinePosition(start - timelineStart) + 'px');
      slot.style.width = timelinePosition(stop - start) + 'px';
      const hours = time.format(program.start) + '–' + time.format(program.end);
      slot.title = hours + ' · ' + program.title;
      const content = element('span', 'timeline-slot-content');
      content.append(element('span', 'timeline-slot-label', hours), element('strong', 'timeline-slot-label', program.title));
      if (Number.isFinite(program.rating)) {
        content.append(element('span', 'timeline-slot-label timeline-slot-rating', 'IMDb ' + scoreFormat.format(program.rating)));
      }
      slot.append(content);
      track.append(slot);
    }
    const label = element('div', 'timeline-channel');
    label.append(channelHeading(channel));
    row.append(label, track);
    board.append(row);
  }
  board.append(element('div', 'timeline-now'));
  if (!jumpToTimelineTime && previousStart !== undefined) {
    board.dataset.scrollOffset = timelinePosition(previousStart - timelineStart);
  }
  return board;
}

function syncTimelineScroll(board, scrollLeft) {
  const offset = Math.max(0, scrollLeft);
  board.style.setProperty('--timeline-scroll-offset', offset + 'px');
  const heading = $('timeline-header');
  heading.scrollLeft = offset;
  const day = heading.querySelector('.timeline-day');
  const label = timelineDate.format(timelineStart + offset / timelinePosition(1));
  if (day.textContent !== label) day.textContent = label;
}

function renderDetails(id) {
  const item = visiblePrograms.get(id);
  if (!item) return;
  const { channel, program } = item;
  const detail = $('detail');
  const meta = [channel.name, program.genre, program.year, time.format(program.start) + '–' + time.format(program.end)];
  detail.replaceChildren(image(program, channel, true), element('h3', '', program.title),
    element('p', 'd-block small fg-2 mt-1', meta.filter(Boolean).join(' · ')));
  if (program.subtitle) detail.append(element('p', '', [program.episode, program.subtitle].filter(Boolean).join(' · ')));
  if (program.description) detail.append(element('p', '', program.description));
  const badge = rating(program, true);
  if (badge) detail.append(badge);
  $('detail-dialog').showModal();
}

function renderSenderChoices() {
  const query = $('channel-search').value.trim().toLocaleLowerCase('de');
  const channels = guide?.channels.filter(channel => (settings.showPayTv || !channel.payTv) && channel.name.toLocaleLowerCase('de').includes(query)) || [];
  $('channel-list').replaceChildren(...channels.map(channel => {
    const label = element('label', 'd-flex align-items-center gap-2 py-2 border-bottom');
    const input = element('input', 'check');
    input.type = 'checkbox';
    input.value = channel.id;
    input.checked = settings.favorites.includes(channel.id);
    label.append(input);
    if (channel.number) label.append(element('span', 'small fg-2', String(channel.number)));
    label.append(element('span', '', channel.name));
    return label;
  }));
  if (!channels.length) $('channel-list').append(element('p', 'small', guide ? 'Keine passenden Sender.' : 'Lade zuerst das aktuelle Programm.'));
}

function tick(now) {
  $('clock').textContent = date.format(now) + ' · ' + time.format(now) + ' Uhr';
  const board = document.querySelector('.programme-timeline');
  if (board) {
    const marker = board.querySelector('.timeline-now');
    const position = timelinePosition(now - timelineStart);
    marker.style.setProperty('--now-offset', position + 'px');
    marker.hidden = position < 0 || position >= board.querySelector('.timeline-track').offsetWidth;
    for (const slot of board.querySelectorAll('[data-timeline-start]')) {
      const current = Number(slot.dataset.timelineStart) <= now && now < Number(slot.dataset.timelineEnd);
      slot.classList.toggle('timeline-slot-live', current);
      if (current) slot.setAttribute('aria-current', 'time');
      else slot.removeAttribute('aria-current');
    }
  }
  for (const progress of document.querySelectorAll('[data-progress]')) {
    const { program } = visiblePrograms.get(progress.dataset.progress);
    progress.value = Math.max(0, Math.min(100, (now - program.start) / (program.end - program.start) * 100));
  }
  for (const remaining of document.querySelectorAll('[data-remaining]')) {
    const { program } = visiblePrograms.get(remaining.dataset.remaining);
    remaining.textContent = 'Noch ' + Math.max(0, Math.ceil((program.end - now) / 60000)) + ' Min.';
  }
}
function applyAppearance() {
  const root = document.documentElement;
  const mode = settings.mode === 'system' ? (systemMode.matches ? 'dark' : 'light') : settings.mode;
  const themeColors = {
    standard: { light: '#ffffff', dark: '#212529' },
    pink: { light: '#fff7fb', dark: '#21121d' },
  };
  root.dataset.bsTheme = mode;
  root.dataset.teveTheme = settings.theme;
  $('theme-icon').setAttribute('href', '/icons.svg#' + { light: 'sun', dark: 'moon-stars', system: 'circle-half' }[settings.mode]);
  document.querySelector('meta[name="theme-color"]').content = themeColors[settings.theme][mode];
}
function syncControls() {
  $('sort').value = settings.sort;
  for (const key of ['filter', 'view']) {
    for (const button of document.querySelectorAll('[data-' + key + ']')) {
      const active = button.dataset[key] === settings[key];
      if (key === 'view' && active) $('programme-active-view').textContent = button.getAttribute('aria-label');
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('active', active);
    }
  }
}
function render(now = Date.now()) {
  const channels = guide?.channels || [];
  const live = selectedTime === null;
  const at = selectedTime ?? now;
  const timeline = settings.view === 'timeline';
  const heading = live ? 'Jetzt im TV' : date.format(at) + ' · ' + time.format(at) + ' Uhr';
  if ($('programme-results').textContent !== heading) $('programme-results').textContent = heading;
  const shown = channels.filter(channel => {
    if (footballOnly && (/^kika\.de(?:@|$)/i.test(channel.id) || /^kika(?:\s+hd)?$/i.test(channel.name.trim()))) return false;
    if (channel.payTv && !settings.showPayTv) return false;
    if (settings.filter === 'default') return footballOnly || channel.preferred || (settings.showPayTv && channel.payTv);
    if (settings.filter === 'favorites') return settings.favorites.includes(channel.id);
    return true;
  });
  const rows = shown.map(channel => ({
    channel, program: [...channel.entries].reverse().find(p => p.start <= at && p.end > at),
  })).filter(({ channel, program }) => !footballOnly || (timeline ? channel.entries.some(entry => entry.mensFootball) : program?.mensFootball));
  if (settings.sort === 'rating') {
    rows.sort((left, right) => (right.program?.rating ?? -1) - (left.program?.rating ?? -1));
  }
  const active = rows.filter(({ program }) => program).length;
  const usingOldGuide = guide && (guide.stale || now - guide.updated > 45 * 60000);
  let message = errorMessage;
  if (!message && usingOldGuide) message = 'Älterer Datenstand · ' + time.format(guide.updated) + ' Uhr.';
  if (!message && !guide) message = loading ? 'Das TV-Programm wird geladen.' : 'Das TV-Programm ist derzeit nicht verfügbar.';
  if (!message && footballOnly && !rows.length) message = 'Keine passende Sportsendung zu dieser Zeit.';
  if (!message && !rows.length) message = 'Markiere im Sender-Menü oder über den Stern deine Favoriten.';
  if (!message && !timeline && guide && rows.length && !active) message = 'Für diese Sender sind zu diesem Zeitpunkt keine Programmdaten verfügbar.';
  const resultStatus = $('result-status');
  const resultText = guide ? rows.length + ' Sender' : '';
  if (resultStatus.textContent !== resultText) resultStatus.textContent = resultText;
  $('refresh').disabled = loading;
  $('program').setAttribute('aria-busy', String(loading && !guide));
  const note = $('message');
  if (note.textContent !== message) note.replaceChildren(...(message ? [element('div', 'alert', message)] : []));
  const slice = rows.slice(0, limit);
  const signature = JSON.stringify([settings.view, settings.sort, settings.filter, settings.favorites, settings.showPayTv, guide?.updated, selectedTime, footballOnly,
    slice.map(({ channel, program }) => timeline ? channel.id : [channel.id, program?.start,
      program ? null : channel.entries.find(entry => entry.start >= at)?.start])]);
  if (renderedKey !== signature) {
    renderedKey = signature;
    visiblePrograms = new Map(slice.filter(row => row.program).map(row => [row.channel.id, row]));
    const container = $('program');
    const timelineHeading = $('timeline-header');
    const scrollLeft = container.scrollLeft;
    const view = slice.length
      ? timeline ? showTimeline(slice, guide.updated, timelineHeading) : settings.view === 'cards' ? showCards(slice, live) : showTable(slice, at, live)
      : null;
    container.classList.toggle('programme-scroll-table', settings.view === 'table');
    container.classList.toggle('programme-scroll-timeline', timeline);
    container.replaceChildren(...(view ? [view] : []));
    timelineHeading.hidden = !view?.classList.contains('programme-timeline');
    if (!timelineHeading.hidden) {
      container.scrollLeft = jumpToTimelineTime
        ? timelinePosition(at - timelineStart - (live ? halfHour : 0))
        : scrollLeft + Number(view.dataset.scrollOffset || 0);
      syncTimelineScroll(view, container.scrollLeft);
      jumpToTimelineTime = false;
    } else {
      timelineHeading.replaceChildren();
    }
  }
  $('show-more').hidden = rows.length <= limit;
  tick(now);
}

async function refresh() {
  if (loading) return;
  loading = true;
  errorMessage = '';
  lastAttempt = Date.now();
  render();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 28000);
    const response = await fetch('/api/guide', { cache: 'no-store', signal: controller.signal })
      .finally(() => clearTimeout(timeout));
    const payload = await response.json();
    if (!response.ok || !Array.isArray(payload.channels)) throw new Error(payload.error || 'Programm nicht verfügbar');
    guide = payload;
    if ($('channel-dialog').open) renderSenderChoices();
  } catch {
    errorMessage = guide
      ? 'Aktualisierung fehlgeschlagen. Der zuletzt geladene Zeitplan bleibt verfügbar.'
      : 'Das TV-Programm konnte nicht geladen werden. Tippe auf „Aktualisieren“, um es erneut zu versuchen.';
  } finally {
    loading = false;
    render();
  }
}

for (const key of ['view', 'filter']) {
  for (const button of document.querySelectorAll('[data-' + key + ']')) {
    button.addEventListener('click', () => {
      if (key === 'view' && settings.view !== button.dataset.view) jumpToTimelineTime = true;
      settings[key] = button.dataset[key];
      if (key === 'filter') limit = 36;
      saveSettings();
      syncControls();
      render();
    });
  }
}
function selectSort(value) {
  settings.sort = value;
  saveSettings();
  syncControls();
  render();
}
$('program').addEventListener('scroll', event => {
  const container = event.currentTarget;
  const board = container.firstElementChild;
  if (board?.classList.contains('programme-timeline')) syncTimelineScroll(board, container.scrollLeft);
}, { passive: true });

$('program').addEventListener('click', event => {
  const control = event.target.closest('button, a');
  if (control?.dataset.favorite) {
    const id = control.dataset.favorite;
    settings.favorites = settings.favorites.includes(id) ? settings.favorites.filter(value => id !== value) : [...settings.favorites, id];
    saveSettings();
    render();
    const favorite = [...$('program').querySelectorAll('[data-favorite]')].find(button => button.dataset.favorite === id);
    const fallback = $('programme-controls').open
      ? document.querySelector('[data-filter="favorites"]')
      : $('programme-controls-toggle');
    (favorite || fallback)?.focus({ preventScroll: true });
    return;
  }
  if (control && !control.classList.contains('title-button') && !control.matches('button[data-details]')) return;

  const item = event.target.closest('[data-details]');
  if (item) {
    item.querySelector('.title-button')?.focus({ preventScroll: true });
    renderDetails(item.dataset.details);
  }
});
for (const button of document.querySelectorAll('[data-slot]')) {
  button.addEventListener('click', () => {
    selectedSlot = button.dataset.slot;
    jumpToTimelineTime = true;
    if (settings.view === 'timeline') renderedKey = '';
    selectedTime = selectedSlot === 'now' ? null : nextSlot(selectedSlot, Date.now());
    limit = 36;
    for (const control of document.querySelectorAll('[data-slot]')) {
      const active = control.dataset.slot === selectedSlot;
      control.setAttribute('aria-pressed', String(active));
      control.classList.toggle('active', active);
    }
    render();
  });
}
$('football').addEventListener('change', event => {
  footballOnly = event.target.checked;
  limit = 36;
  render();
});
$('sort').addEventListener('change', event => selectSort(event.target.value));
$('refresh').addEventListener('click', refresh);
$('show-more').addEventListener('click', () => { limit += 36; render(); });
$('choose-channels').addEventListener('click', () => {
  $('channel-search').value = '';
  renderSenderChoices();
  $('channel-dialog').showModal();
});
$('channel-search').addEventListener('input', renderSenderChoices);
$('channel-list').addEventListener('change', event => {
  const input = event.target;
  if (input.type !== 'checkbox') return;
  settings.favorites = input.checked ? [...new Set([...settings.favorites, input.value])] : settings.favorites.filter(id => id !== input.value);
  saveSettings();
  render();
});
$('done-channels').addEventListener('click', () => {
  if (settings.favorites.length) {
    settings.filter = 'favorites';
      saveSettings();
    syncControls();
    render();
  }
});
$('choose-settings').addEventListener('click', () => {
  $('show-pay-tv').checked = settings.showPayTv;
  $('settings-dialog').showModal();
});
$('show-pay-tv').addEventListener('change', event => {
  settings.showPayTv = event.target.checked;
  limit = 36;
  saveSettings();
  render();
});
$('choose-theme').addEventListener('click', () => {
  for (const input of $('theme-options').querySelectorAll('input')) {
    input.checked = input.value === settings[input.name];
  }
  $('theme-dialog').showModal();
});
$('theme-options').addEventListener('change', event => {
  const { name, value } = event.target;
  if (name === 'mode' && modes.includes(value)) settings.mode = value;
  else if (name === 'theme' && themes.includes(value)) settings.theme = value;
  else return;
  saveSettings();
  applyAppearance();
});
systemMode.addEventListener('change', () => {
  if (settings.mode === 'system') applyAppearance();
});
for (const dialog of document.querySelectorAll('dialog')) {
  let pressedBackdrop = false;
  const onBackdrop = event => {
    if (event.target !== dialog) return false;
    const bounds = dialog.getBoundingClientRect();
    return event.clientX < bounds.left || event.clientX >= bounds.right ||
      event.clientY < bounds.top || event.clientY >= bounds.bottom;
  };
  dialog.addEventListener('pointerdown', event => {
    pressedBackdrop = event.button === 0 && onBackdrop(event);
  });
  dialog.addEventListener('pointercancel', () => { pressedBackdrop = false; });
  dialog.addEventListener('click', event => {
    if (pressedBackdrop && dialog.open && onBackdrop(event)) dialog.close();
    pressedBackdrop = false;
  });
}
applyAppearance();
syncControls();
refresh();
setInterval(() => {
  if (document.hidden) return;
  render();
  if (Date.now() - lastAttempt >= 5 * 60000) refresh();
}, 10000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    render();
    if (Date.now() - lastAttempt >= 60000) refresh();
  }
});
