import { canStep, stepRows, installProgrammeSwipe, getScheduleGaps } from './programme-step.js';
import { nextSlot } from './programme-time.js';
import { readPreferences, savePreferences } from './preferences.js';
import { getProgrammeRows, programmeFilters } from './programme-filters.js';

const $ = id => document.getElementById(id);
// The ruler is a sticky header inside the timeline's scroll container, so it moves natively with the programmes.
const timelineHeader = $('timeline-header');
const timelineAxis = $('timeline-axis');
const timelineDay = $('timeline-date');
const zone = 'Europe/Berlin';
const time = new Intl.DateTimeFormat('de-DE', { timeZone: zone, hour: '2-digit', minute: '2-digit' });
const date = new Intl.DateTimeFormat('de-DE', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long' });
const timelineDate = new Intl.DateTimeFormat('de-DE', { timeZone: zone, weekday: 'short', day: '2-digit', month: '2-digit' });
const scoreFormat = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const modes = ['system', 'light', 'dark'];
const timelineNavigation = $('timeline-navigation');
const timelineButtons = [...timelineNavigation.querySelectorAll('button')];
const systemMode = window.matchMedia('(prefers-color-scheme: dark)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const appearanceSwitches = {
  rounded: true,
  gradients: false,
  shadows: false,
  compact: false,
  transitions: true,
  smoothJump: false,
};
const defaults = { ...appearanceSwitches, view: 'timeline', mode: 'system', filter: 'all', sort: 'channel', imdbOnly: false, showPayTv: false };
function getSettings() {
  const value = readPreferences();
  const appearance = Object.fromEntries(Object.entries(appearanceSwitches).map(([name, fallback]) => [
    name, typeof value[name] === 'boolean' ? value[name] : fallback,
  ]));
  return {
    ...appearance,
    view: ['table', 'cards', 'timeline'].includes(value.view) ? value.view : defaults.view,
    mode: modes.includes(value.mode) ? value.mode : defaults.mode,
    filter: programmeFilters.includes(value.filter) ? value.filter : defaults.filter,
    sort: ['channel', 'rating'].includes(value.sort) ? value.sort : defaults.sort,
    imdbOnly: value.imdbOnly === true,
    showPayTv: value.showPayTv === true,
  };
}

const settings = getSettings();
let guide;
let errorMessage = '';
let loading = false;
let lastAttempt = 0;
let limit = 36;
let renderedKey = '';
let visiblePrograms = new Map();
let selectedTime = null;
let programmeStep = 0;
let stepAnchor = null;
let timelineStart;
let timelineEnd;
let timelineDays = [];
let timelineCounts = { all: 0, rated: 0 };
const hour = 3600000;
const halfHour = hour / 2;
const landscape = matchMedia('(orientation: landscape)');
const timelinePosition = duration => duration / 60000 * (landscape.matches ? 3 : 5);


function saveSettings() {
  const { mode, ...programmeSettings } = settings;
  savePreferences(programmeSettings);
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

function channelHeading(channel) {
  const heading = element('div', 'channel d-flex align-items-center gap-2 fw-semibold');
  if (channel.number) heading.append(element('span', 'channel-number small fg-2', String(channel.number)));
  heading.append(channelName(channel.name));
  return heading;
}

// Offer line breaks only where a channel name has a natural seam (tagesschau|24, ProSieben|MAXX, n-tv),
// so narrow columns never break a name in the middle of a word.
function channelName(name) {
  const label = element('span', 'channel-name');
  name.split(/(?<=[a-zäöüß])(?=[A-ZÄÖÜ\d])|(?<=[A-Za-zÄÖÜäöüß])(?=\d)|(?<=\d)(?=[A-Za-zÄÖÜäöü])|(?<=[-./])/u).forEach((part, index) => {
    if (index) label.append(document.createElement('wbr'));
    label.append(part);
  });
  return label;
}

function titleBlock(program) {
  const block = element('div', 'title-text');
  const title = element('button', 'title-button btn btn-text p-0 text-start fw-normal lh-sm', program.title);
  title.type = 'button';
  block.append(title);
  const metadata = [program.genre, program.episode, program.subtitle].filter(Boolean);
  if (metadata.length) block.append(element('span', 'd-block small fg-2 mt-1', metadata.join(' · ')));
  return block;
}

function rating(program, showSource = false) {
  if (!settings.imdbOnly || !Number.isFinite(program.rating)) return null;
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
  const title = element('button', 'title-button btn btn-text p-0 text-start fw-normal lh-sm', program.title);
  title.type = 'button';
  const hours = time.format(program.start) + '–' + time.format(program.end);
  const meta = element('div', 'small fg-2 mt-1');
  meta.append(element('span', 'programme-hours', (programmeStep && timelineDate.format(program.start) !== timelineDate.format(stepAnchor) ? timelineDate.format(program.start) + ' · ' : '') + hours));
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
  columns.append(element('col', 'programme-col-sender'), element('col'));
  if (settings.imdbOnly) columns.append(element('col', 'programme-col-rating'));
  table.append(columns);
  const headers = table.createTHead();
  headers.setAttribute('role', 'rowgroup');
  const head = headers.insertRow();
  head.setAttribute('role', 'row');
  for (const label of settings.imdbOnly ? ['Sender', 'Programm', 'IMDb'] : ['Sender', 'Programm']) {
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
  rows.forEach(({ channel, entries, program }, i) => {
    const row = body.insertRow();
    row.setAttribute('role', 'row');
    const senderCell = row.insertCell();
    senderCell.className = 'programme-channel';
    senderCell.setAttribute('role', 'cell');
    const sender = channelHeading(channel);
    if (program) sender.append(image(program, channel, i < 8));
    senderCell.append(sender);
    const programCell = row.insertCell();
    programCell.className = 'programme-current';
    programCell.setAttribute('role', 'cell');
    const ratingCell = settings.imdbOnly ? row.insertCell() : null;
    if (ratingCell) {
      ratingCell.className = 'programme-rating';
      ratingCell.setAttribute('role', 'cell');
    }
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

    const next = entries.find(entry => entry.start >= (program?.end ?? now));
    if (next) {
      const line = element('div', 'programme-next d-flex flex-wrap gap-2 mt-2 small fg-2');
      line.append(element('span', 'fw-semibold', 'Danach ' + (timelineDate.format(next.start) !== timelineDate.format(program?.start ?? now) ? timelineDate.format(next.start) + ' · ' : '') + time.format(next.start)),
        element('span', 'next-title', next.title));
      programCell.append(line);
    }
  });
  wrapper.append(table);
  return wrapper;
}

function showCards(rows, live = true) {
  const wrapper = element('div', 'programme-cards');
  rows.forEach(({ channel, entries, program }, i) => {
    const card = element('article', 'card');
    const body = element('div', 'card-body d-flex flex-column gap-2');
    body.append(channelHeading(channel));
    if (program) card.append(image(program, channel, i < 4));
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
      const next = entries.find(entry => entry.start >= program.end);
      if (next) {
        const line = element('div', 'programme-next d-flex flex-wrap gap-2 mt-2 small fg-2');
        line.append(element('span', 'fw-semibold', 'Danach ' + (timelineDate.format(next.start) !== timelineDate.format(program?.start ?? now) ? timelineDate.format(next.start) + ' · ' : '') + time.format(next.start)),
          element('span', 'next-title', next.title));
        body.append(line);
      }
    } else body.append(element('span', 'small', 'Keine aktuellen Programmdaten'));
    card.append(body);
    wrapper.append(card);
  });
  return wrapper;
}

function showTimeline(rows, updated) {
  // Bound the visible axis even when a feed entry spans an implausibly long period.
  const windowStart = updated - 6 * hour;
  const windowEnd = updated + 49 * hour;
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

  timelineStart = Math.floor(first / halfHour) * halfHour;
  const end = timelineEnd = Math.ceil(last / halfHour) * halfHour;
  const origin = timelineStart;
  const board = element('div', 'programme-timeline');
  const width = timelinePosition(end - timelineStart) + 'px';
  board.style.setProperty('--timeline-width', width);
  const scale = element('div', 'timeline-track timeline-scale');
  scale.style.setProperty('--timeline-width', width);
  let previousDay = timelineDate.format(timelineStart);
  timelineDays = [0];
  for (let instant = timelineStart; instant < end; instant += halfHour) {
    const day = timelineDate.format(instant);
    const label = element('span', 'timeline-tick');
    label.style.left = timelinePosition(instant - timelineStart) + 'px';
    label.append(element('span', '', time.format(instant)));
    if (day !== previousDay) {
      timelineDays.push(timelinePosition(instant - timelineStart));
      label.classList.add('timeline-tick-day');
      label.append(element('strong', '', day));
      previousDay = day;
    }
    scale.append(label);
  }
  timelineAxis.replaceChildren(scale);
  board.append(timelineHeader);

  const showGaps = settings.filter === 'all';
  const tracks = rows.map(({ channel, entries }) => {
    const row = element('div', 'timeline-row');
    row.dataset.hasImdb = String(entries.some(program => Number.isFinite(program.rating)));
    const track = element('div', 'timeline-track');
    track.setAttribute('role', 'group');
    track.setAttribute('aria-label', channel.name);
    const label = element('div', 'timeline-channel');
    label.append(channelHeading(channel));
    row.append(label, track);
    board.append(row);
    return { channel, entries, track };
  });

  function populateTrack({ channel, entries, track }) {
    if (showGaps) {
      for (const gap of getScheduleGaps(entries)) {
        const start = Math.max(gap.start, windowStart);
        const stop = Math.min(gap.end, windowEnd);
        if (stop <= start) continue;
        const missing = element('div', 'timeline-data-gap', 'Keine Programmdaten');
        missing.style.setProperty('--slot-offset', timelinePosition(start - origin) + 'px');
        missing.style.width = timelinePosition(stop - start) + 'px';
        track.append(missing);
      }
    }
    const now = Date.now();
    for (const program of entries) {
      const start = Math.max(program.start, windowStart);
      const stop = Math.min(program.end, windowEnd);
      if (stop <= start) continue;

      const id = JSON.stringify([channel.id, program.start, program.end, program.title]);
      visiblePrograms.set(id, { channel, program });
      // The slot is a plain box; the button inside it sticks to the channel column, so the title stays readable.
      // WebKit does not apply position: sticky inside a button, so the button cannot be the slot itself.
      const slot = element('div', 'timeline-slot');
      slot.dataset.rated = String(Number.isFinite(program.rating));
      slot.dataset.details = id;
      slot.dataset.timelineStart = program.start;
      slot.dataset.timelineEnd = program.end;
      slot.style.setProperty('--slot-offset', timelinePosition(start - origin) + 'px');
      slot.style.width = timelinePosition(stop - start) + 'px';
      const hours = time.format(program.start) + '–' + time.format(program.end);
      slot.title = hours + ' · ' + program.title;
      const content = element('button', 'timeline-slot-content');
      content.type = 'button';
      if (program.start <= now && now < program.end) {
        slot.classList.add('timeline-slot-live');
        content.setAttribute('aria-current', 'time');
      }
      content.dataset.details = id;
      const timeLabel = element('span', 'timeline-slot-label', time.format(program.start));
      timeLabel.append(element('span', 'timeline-slot-end', '–' + time.format(program.end)));
      const rating = Number.isFinite(program.rating) ? 'IMDb ' + scoreFormat.format(program.rating) : '';
      content.setAttribute('aria-label', [channel.name, hours, program.title, (board.isConnected ? $('program').hasAttribute('data-imdb-only') : settings.imdbOnly) ? rating : ''].filter(Boolean).join(', '));
      if (rating) content.dataset.baseLabel = [channel.name, hours, program.title].join(', ');
      content.append(timeLabel, element('strong', 'timeline-slot-label', program.title));
      if (rating) {
        content.append(element('span', 'timeline-slot-label timeline-slot-rating', rating));
      }
      slot.append(content);
      track.append(slot);
    }
  }

  // Put the first channels on screen before creating thousands of programme buttons.
  // Leave the remaining tracks in place so the scrollbar and sticky ruler do not shift.
  const firstBatch = 6;
  tracks.slice(0, firstBatch).forEach(populateTrack);
  let nextTrack = firstBatch;
  function populateNextBatch() {
    if (!board.isConnected) return;
    const deadline = performance.now() + 6;
    do {
      populateTrack(tracks[nextTrack++]);
    } while (nextTrack < tracks.length && performance.now() < deadline);
    if (nextTrack < tracks.length) scheduleBatch();
  }
  function scheduleBatch() {
    requestAnimationFrame(() => setTimeout(populateNextBatch, 0));
  }
  if (nextTrack < tracks.length) scheduleBatch();
  board.append(element('div', 'timeline-now'));
  return board;
}

function timelineViewportWidth(container) {
  return Math.max(0, container.clientWidth - timelineDay.parentElement.offsetWidth);
}

function timelineNowOffset(now, visible = timelineViewportWidth($('program'))) {
  const context = Math.min(timelinePosition(halfHour), visible / 4);
  return timelinePosition(now - timelineStart) - context;
}

function timelineJumpTargets(container, offset) {
  const max = container.scrollWidth - container.clientWidth;
  const visible = timelineViewportWidth(container);
  const nextDay = timelineDays.findIndex(start => start > offset + .5);
  const day = nextDay < 0 ? timelineDays.length - 1 : nextDay - 1;
  return {
    'previous-day': timelineDays[day - 1],
    'previous-page': offset > .5 ? Math.max(0, offset - visible) : undefined,
    now: Math.max(0, Math.min(max, timelineNowOffset(Date.now(), visible))),
    'next-page': offset < max - .5 ? Math.min(max, offset + visible) : undefined,
    'next-day': nextDay >= 0 && offset < max - .5 ? Math.min(max, timelineDays[nextDay]) : undefined,
  };
}

function syncTimelineScroll(container) {
  const offset = Math.max(0, container.scrollLeft);
  container.style.setProperty('--timeline-scroll-left', offset + 'px');
  const targets = timelineJumpTargets(container, offset);
  for (const button of timelineButtons) {
    const disabled = String(targets[button.dataset.timelineJump] === undefined);
    if (button.getAttribute('aria-disabled') !== disabled) button.setAttribute('aria-disabled', disabled);
  }
  const label = timelineDate.format(timelineStart + offset / timelinePosition(1));
  if (timelineDay.textContent !== label) timelineDay.textContent = label;
  const notice = $('timeline-end-notice');
  notice.hidden = offset < Math.max(0, container.scrollWidth - container.clientWidth) - 1;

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
    const item = element('li', 'd-flex align-items-center gap-2 py-2 border-bottom');
    if (channel.number) item.append(element('span', 'channel-number small fg-2', String(channel.number)));
    item.append(element('span', '', channel.name));
    return item;
  }));
  if (!channels.length) $('channel-list').append(element('li', 'small', guide ? 'Keine passenden Sender.' : 'Lade zuerst das aktuelle Programm.'));
}

function tick(now) {
  $('clock').textContent = date.format(now) + ' · ' + time.format(now) + ' Uhr';
  const board = document.querySelector('.programme-timeline');
  if (board) {
    const marker = board.querySelector('.timeline-now');
    const position = timelinePosition(now - timelineStart);
    marker.style.setProperty('--now-offset', position + 'px');
    marker.hidden = position < 0 || now >= timelineEnd;
    for (const slot of board.querySelectorAll('[data-timeline-start]')) {
      const current = Number(slot.dataset.timelineStart) <= now && now < Number(slot.dataset.timelineEnd);
      if (slot.classList.contains('timeline-slot-live') === current) continue;
      slot.classList.toggle('timeline-slot-live', current);
      // The focusable button announces the running programme; the slot keeps the visual state.
      const button = slot.querySelector('.timeline-slot-content');
      if (current) button.setAttribute('aria-current', 'time');
      else button.removeAttribute('aria-current');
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
  const themeColors = { light: '#ffffff', dark: '#212529' };
  root.dataset.bsTheme = mode;
  root.toggleAttribute('data-teve-square', !settings.rounded);
  root.toggleAttribute('data-teve-gradients', settings.gradients);
  root.toggleAttribute('data-teve-shadows', settings.shadows);
  root.toggleAttribute('data-teve-compact', settings.compact);
  root.toggleAttribute('data-teve-static', !settings.transitions);
  document.querySelector('meta[name="theme-color"]').content = themeColors[mode];
}
function setupProgrammeToolbar() {
  const panel = $('programme-controls');
  const toggle = $('programme-controls-toggle');
  const wideScreen = window.matchMedia('(min-width: 768px)');
  let compactOpen = panel.open;

  function setLayout(wide) {
    if (wide) compactOpen = panel.open;
    const active = document.activeElement;
    toggle.hidden = wide;
    panel.open = wide || compactOpen;
    if (wide && active === toggle) {
      panel.querySelector('[data-filter].active').focus({ preventScroll: true });
    } else if (!panel.open && panel.contains(active)) {
      toggle.focus({ preventScroll: true });
    }
  }

  wideScreen.addEventListener('change', event => setLayout(event.matches));
  setLayout(wideScreen.matches);
}
function syncControls() {
  $('programme-time-controls').hidden = settings.view === 'timeline';
  $('program').setAttribute('aria-description', settings.view === 'table' ? 'Mit Pfeiltasten oder horizontalem Wischen zur vorherigen oder nächsten Sendung.' : '');
  for (const key of ['filter', 'view']) {
    for (const button of document.querySelectorAll('[data-' + key + ']')) {
      const active = button.dataset[key] === settings[key];
      if (key === 'view' && active) $('programme-active-view').textContent = button.getAttribute('aria-label');
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('active', active);
    }
  }
}
function syncResults(now, timeline, count, active) {
  const usingOldGuide = guide && (guide.stale || now - guide.updated > 45 * 60000);
  let message = errorMessage;
  if (!message && usingOldGuide) message = 'Älterer Datenstand · ' + time.format(guide.updated) + ' Uhr.';
  if (!message && !guide) message = loading ? 'Das TV-Programm wird geladen.' : 'Das TV-Programm ist derzeit nicht verfügbar.';
  if (!message && !count) message = timeline ? 'Keine passenden Sendungen im verfügbaren Programm.' : 'Keine passenden Sendungen zu dieser Zeit.';
  if (!message && !timeline && guide && count && !active) message = 'Für diese Sender sind zu diesem Zeitpunkt keine Programmdaten verfügbar.';
  const resultStatus = $('result-status');
  const resultText = guide ? count + ' Sender' : '';
  if (resultStatus.textContent !== resultText) resultStatus.textContent = resultText;
  const note = $('message');
  if (note.textContent !== message) note.replaceChildren(...(message ? [element('div', 'alert', message)] : []));
}

function render(now = Date.now()) {
  const channels = guide?.channels || [];
  const timeline = settings.view === 'timeline';
  const live = timeline || (selectedTime === null && programmeStep === 0);
  const at = timeline ? now : stepAnchor ?? selectedTime ?? now;
  const heading = programmeStep && !timeline ? (programmeStep > 0 ? 'Spätere Sendungen' : 'Frühere Sendungen') + ' (' + (programmeStep > 0 ? '+' : '') + programmeStep + ')' : timeline ? 'Zeitleiste' : live ? 'Jetzt im TV' : date.format(at) + ' · ' + time.format(at) + ' Uhr';
  if ($('programme-results').textContent !== heading) $('programme-results').textContent = heading;
  // Keep the timeline DOM stable when toggling IMDb. Only visibility changes.
  let rows = getProgrammeRows(channels, timeline ? { ...settings, imdbOnly: false } : settings, at, timeline || !!programmeStep);
  if (!timeline && programmeStep) rows = stepRows(rows, at, programmeStep).filter(row => row.program);
  if (timeline) {
    timelineCounts = {
      all: rows.length,
      rated: rows.filter(row => row.entries.some(entry => Number.isFinite(entry.rating))).length,
    };
  }
  if (settings.sort === 'rating') {
    rows.sort((left, right) => (right.program?.rating ?? -1) - (left.program?.rating ?? -1));
  }
  const active = rows.filter(({ program }) => program).length;
  $('refresh').disabled = loading;
  $('program').setAttribute('aria-busy', String(loading && !guide));
  const count = timeline ? (settings.imdbOnly ? timelineCounts.rated : timelineCounts.all) : rows.length;
  syncResults(now, timeline, count, active);
  // The timeline is its own scroll area, so it shows every channel at once.
  const slice = timeline ? rows : rows.slice(0, limit);
  const signature = JSON.stringify([settings.view, settings.sort, settings.filter, timeline ? false : settings.imdbOnly, settings.showPayTv, guide?.updated, live ? null : at, programmeStep, landscape.matches,
    slice.map(({ channel, entries, program }) => timeline ? channel.id : [channel.id, program?.start,
      program ? null : entries.find(entry => entry.start >= at)?.start])]);
  if (renderedKey !== signature) {
    renderedKey = signature;
    visiblePrograms = new Map(slice.filter(row => row.program).map(row => [row.channel.id, row]));
    const container = $('program');
    const previousStart = container.querySelector(':scope > .programme-timeline') ? timelineStart : null;
    const scrollLeft = container.scrollLeft;
    const view = slice.length
      ? timeline ? showTimeline(slice, guide.updated) : settings.view === 'cards' ? showCards(slice, live) : showTable(slice, at, live)
      : null;
    container.classList.toggle('programme-scroll-table', settings.view === 'table');
    container.classList.toggle('programme-scroll-cards', settings.view === 'cards');
    container.classList.toggle('programme-scroll-timeline', timeline);
    container.replaceChildren(...(view ? [view] : []));
    const hasTimeline = view?.classList.contains('programme-timeline');
    timelineHeader.hidden = !hasTimeline;
    timelineNavigation.hidden = !hasTimeline;
    if (!hasTimeline) $('timeline-end-notice').hidden = true;
    if (hasTimeline) {
      container.scrollLeft = previousStart === null ? timelineNowOffset(now) : scrollLeft + timelinePosition(previousStart - timelineStart);
      syncTimelineScroll(container);
    }
  }
  const container = $('program');
  if (timeline) syncTimelineRatings(container);
  else container.removeAttribute('data-imdb-only');
  $('show-more').hidden = timeline || rows.length <= limit;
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
      programmeStep = 0; stepAnchor = null;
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
const programmeScroller = $('program');
let filterFrame = 0;
function syncTimelineRatings(container) {
  if (container.hasAttribute('data-imdb-only') === settings.imdbOnly) return;
  container.toggleAttribute('data-imdb-only', settings.imdbOnly);
  for (const button of container.querySelectorAll('.timeline-slot-content[data-base-label]')) {
    const rating = button.querySelector('.timeline-slot-rating').textContent;
    button.setAttribute('aria-label', settings.imdbOnly ? button.dataset.baseLabel + ', ' + rating : button.dataset.baseLabel);
  }
}
function scheduleFilterRender() {
  if (filterFrame) cancelAnimationFrame(filterFrame);
  filterFrame = requestAnimationFrame(() => {
    filterFrame = 0;
    if (settings.view === 'timeline') {
      syncTimelineRatings(programmeScroller);
      syncResults(Date.now(), true, settings.imdbOnly ? timelineCounts.rated : timelineCounts.all);
    } else {
      render();
    }
  });
}
function stepProgramme(direction) {
  if (settings.view !== 'table' || !guide) return;
  const at = stepAnchor ?? selectedTime ?? Date.now();
  const rows = getProgrammeRows(guide.channels, settings, at, true);
  if (!canStep(rows, at, programmeStep, direction)) return;
  programmeStep += direction;
  stepAnchor = programmeStep ? at : null;
  render();
}
installProgrammeSwipe(programmeScroller, stepProgramme);
landscape.addEventListener('change', () => {
  const previousAnchor = timelineStart !== undefined ? timelineStart + programmeScroller.scrollLeft / (landscape.matches ? 5 / 60000 : 3 / 60000) : null;
  render();
  if (settings.view === 'timeline' && previousAnchor !== null) {
    programmeScroller.scrollLeft = timelinePosition(previousAnchor - timelineStart);
    syncTimelineScroll(programmeScroller);
  }
});

function updateTimelineNavigation() {
  const board = programmeScroller.firstElementChild;
  if (board?.classList.contains('programme-timeline')) syncTimelineScroll(programmeScroller);
}
programmeScroller.addEventListener('scroll', updateTimelineNavigation, { passive: true });
new ResizeObserver(updateTimelineNavigation).observe(programmeScroller);

timelineNavigation.addEventListener('click', event => {
  const button = event.target.closest('[data-timeline-jump]');
  if (!button || timelineNavigation.hidden) return;
  const offset = Math.max(0, programmeScroller.scrollLeft);
  const target = timelineJumpTargets(programmeScroller, offset)[button.dataset.timelineJump];
  if (target === undefined) return;
  programmeScroller.scrollTo({
    left: target,
    behavior: settings.smoothJump && !reducedMotion.matches && !document.documentElement.hasAttribute('data-teve-reduce-motion') ? 'smooth' : 'instant',
  });
});

$('program').addEventListener('click', event => {
  const control = event.target.closest('button, a');
  if (control && !control.classList.contains('title-button') && !control.matches('button[data-details]')) return;

  const item = event.target.closest('[data-details]');
  if (item) {
    // Focus the item's button, so the dialog returns focus to it when it closes.
    const trigger = event.target.closest('.title-button, button[data-details]') ?? item.querySelector('.title-button, .timeline-slot-content');
    trigger?.focus({ preventScroll: true });
    renderDetails(item.dataset.details);
  }
});
for (const button of document.querySelectorAll('[data-slot]')) {
  button.addEventListener('click', () => {
    const selectedSlot = button.dataset.slot;
    programmeStep = 0; stepAnchor = null;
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
$('refresh').addEventListener('click', refresh);
$('show-more').addEventListener('click', () => { limit += 36; render(); });
$('choose-channels').addEventListener('click', () => {
  $('channel-search').value = '';
  renderSenderChoices();
  $('channel-dialog').showModal();
});
$('channel-search').addEventListener('input', renderSenderChoices);
document.addEventListener('teve-setting', event => {
  const { name, value } = event.detail;
  if (name === 'sort') { selectSort(value); return; }
  if (name === 'imdbOnly') {
    programmeStep = 0; stepAnchor = null;
    settings.imdbOnly = value;
    limit = 36;
    syncControls();
    scheduleFilterRender();
    return;
  }
  if (Object.hasOwn(appearanceSwitches, name) || name === 'mode') {
    settings[name] = value;
    applyAppearance();
  } else if (name === 'showPayTv') {
    settings.showPayTv = value;
    limit = 36;
    render();
  }
});
systemMode.addEventListener('change', () => {
  if (settings.mode === 'system') applyAppearance();
});
if (!('closedBy' in HTMLDialogElement.prototype)) {
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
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
}
applyAppearance();
syncControls();
setupProgrammeToolbar();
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
