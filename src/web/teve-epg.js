import { getVisibleEntries, halfHour, indexEntries, pixelsPerMs, rowHeight, rulerHeight } from './epg-model.js';
import { getScheduleGaps } from './programme-step.js';

const berlin = { timeZone: 'Europe/Berlin' };
const clock = new Intl.DateTimeFormat('de-DE', { ...berlin, hour: '2-digit', minute: '2-digit' });
const date = new Intl.DateTimeFormat('de-DE', { ...berlin, weekday: 'short', day: '2-digit', month: '2-digit' });
const score = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const programmeKey = programme => JSON.stringify([programme.start, programme.end, programme.title]);
const node = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};

// Light DOM deliberately preserves the existing theme CSS and accessibility selectors.
// The host owns the scroll viewport; callers provide data, never DOM nodes.
export class TeveEpg extends HTMLElement {
  #data;
  #track;
  #ruler;
  #heading;
  #day;
  #marker;
  #observer;
  #frame = 0;
  #position;
  #window;
  #rows = new Map();
  #ticks = new Map();
  #atEnd;
  #media = matchMedia('(orientation: landscape)');
  #schedule = () => {
    if (!this.#frame) this.#frame = requestAnimationFrame(() => { this.#frame = 0; this.#measure(); });
  };
  #resize = () => { if (this.#data) this.configure(this.#data); };
  connectedCallback() {
    this.classList.add('timeline-scroll');
    this.tabIndex = 0;
    this.setAttribute('role', 'region');
    this.setAttribute('aria-label', 'TV-Zeitleiste');
    if (!this.#track) {
      this.#track = node('div', 'timeline-track');
      this.#ruler = node('div', 'timeline-ruler');
      this.#heading = node('div', 'channel-heading');
      this.#day = node('small');
      this.#heading.append(node('span', '', 'Sender'), this.#day);
      this.#ruler.append(this.#heading);
      this.#marker = node('div', 'timeline-now');
      this.#marker.setAttribute('aria-hidden', 'true');
      this.#track.append(this.#ruler, this.#marker);
      this.append(this.#track);
    }
    this.addEventListener('scroll', this.#schedule, { passive: true });
    this.addEventListener('focusin', this.#schedule);
    this.addEventListener('focusout', this.#schedule);
    this.#media.addEventListener('change', this.#resize);
    this.#observer = new ResizeObserver(this.#schedule);
    this.#observer.observe(this);
    this.#observer.observe(this.#heading);
    if (this.#data) this.configure(this.#data);
  }
  disconnectedCallback() {
    this.removeEventListener('scroll', this.#schedule);
    this.removeEventListener('focusin', this.#schedule);
    this.removeEventListener('focusout', this.#schedule);
    this.#media.removeEventListener('change', this.#resize);
    this.#observer?.disconnect();
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }
  configure(data) {
    const old = this.#data;
    this.#data = data;
    if (!this.isConnected || !this.#track) return;
    const { bounds: { start, end }, now, anchor, selectedJump, rows, showGaps, showRatings } = data;
    const scale = pixelsPerMs * (this.#media.matches ? .6 : 1);
    const previous = this.#position;
    const sameTarget = previous && previous.anchor === anchor && previous.selectedJump === selectedJump;
    const realign = !sameTarget || previous.start !== start || previous.end !== end || previous.scale !== scale;
    const previousTime = previous && previous.start + this.scrollLeft / previous.scale;
    const manuallyScrolled = sameTarget && Math.abs(this.scrollLeft - previous.alignedLeft) > 2;
    this.#track.style.setProperty('--time-width', `${(end - start) * scale}px`);
    if (!previous) this.#track.style.height = `${rulerHeight + rows.length * rowHeight}px`;
    this.#marker.style.marginInlineStart = `${(now - start) * scale}px`;
    this.#marker.hidden = now < start || now >= end;
    this.#marker.style.display = this.#marker.hidden ? 'none' : '';
    if (realign) {
      const target = anchor ? (anchor.live ? Date.now() : anchor.time)
        : selectedJump && selectedJump.id !== 'now' ? selectedJump.time : Date.now();
      this.scrollLeft = sameTarget && (manuallyScrolled || previous.scale !== scale)
        ? Math.max(0, (previousTime - start) * scale)
        : Math.max(0, (target - start) * scale - 20);
      this.#position = { start, end, scale, anchor, selectedJump, alignedLeft: manuallyScrolled ? -100 : this.scrollLeft };
    }
    if (!old || old.rows !== rows || old.showGaps !== showGaps || old.showRatings !== showRatings || realign) this.#window = null;
    this.#measure();
  }
  #measure() {
    if (!this.#data || !this.#position || !this.isConnected) return;
    const { rows, bounds: { start, end }, now, showGaps, showRatings } = this.#data;
    const { scale } = this.#position;
    const left = Math.max(0, this.scrollLeft);
    const width = Math.max(0, this.clientWidth - this.#heading.offsetWidth);
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const ruler = this.#ruler.getBoundingClientRect().height || rulerHeight;
    const row = rem * parseFloat(getComputedStyle(this).getPropertyValue('--timeline-row-height')) || rowHeight;
    const top = Math.max(0, this.scrollTop);
    this.#track.style.height = `${ruler + rows.length * row}px`;
    this.style.setProperty('--time-scroll-left', `${left}px`);
    this.style.setProperty('--time-viewport-width', `${width}px`);
    const leftTime = start + left / scale;
    const day = date.format(leftTime);
    if (this.#day.textContent !== day) this.#day.textContent = day;
    const clippedTick = Math.floor(leftTime / halfHour) * halfHour;
    const clipped = left - (clippedTick - start) * scale > 1 ? clippedTick : null;
    const block = Math.floor(left / 450);
    const first = Math.max(0, Math.floor(top / row) - 5);
    const last = Math.min(rows.length, Math.ceil((top + Math.max(0, this.clientHeight - ruler)) / row) + 5);
    const from = start + Math.max(0, (block - 2) * 450) / scale;
    const until = start + ((block + 3) * 450 + width) / scale;
    const signature = [first, last, from, until, row, ruler, now, clipped].join(':');
    if (signature !== this.#window) {
      this.#window = signature;
      const wantedTicks = new Set();
      for (let tick = Math.ceil(from / halfHour) * halfHour; tick < Math.min(until, end); tick += halfHour) {
        wantedTicks.add(tick);
        let label = this.#ticks.get(tick);
        if (!label) {
          label = node('div', 'timeline-tick');
          this.#ticks.set(tick, label);
          const next = [...this.#ticks].filter(([time]) => time > tick).sort(([a], [b]) => a - b)[0]?.[1];
          this.#ruler.insertBefore(label, next || null);
        }
        label.style.marginInlineStart = `${(tick - start) * scale}px`;
        const key = tick === clipped ? '' : clock.format(tick);
        if (label.dataset.key !== key) {
          label.dataset.key = key;
          label.replaceChildren();
          if (key) {
            if (date.format(tick - halfHour) !== date.format(tick)) label.append(node('small', 'timeline-tick-date', date.format(tick)));
            label.append(node('span', 'timeline-tick-time', key));
          }
        }
      }
      for (const [tick, label] of this.#ticks) if (!wantedTicks.has(tick)) { label.remove(); this.#ticks.delete(tick); }
      const wanted = new Set();
      const focused = document.activeElement?.closest('.channel-row');
      for (let i = 0; i < rows.length; i++) {
        const data = rows[i];
        const existing = this.#rows.get(data.channel.id);
        if ((i < first || i >= last) && (!existing || existing.el !== focused)) continue;
        wanted.add(data.channel.id);
        this.#drawRow(data, i, { start, scale, from, until, now, row, ruler, showGaps, showRatings }, existing);
      }
      for (const [id, record] of this.#rows) if (!wanted.has(id)) { record.el.remove(); this.#rows.delete(id); }
    }
    const atEnd = left >= Math.max(0, this.scrollWidth - this.clientWidth) - 1;
    if (atEnd !== this.#atEnd) {
      this.#atEnd = atEnd;
      this.dispatchEvent(new CustomEvent('epg-end-change', { detail: atEnd }));
    }
  }
  #drawRow(data, index, m, record) {
    const { channel, entries } = data;
    if (!record) {
      const el = node('div', 'channel-row');
      const name = node('div', 'channel-name');
      el.append(name);
      record = { el, name, slots: new Map(), gaps: new Map() };
      this.#rows.set(channel.id, record);
      const next = [...this.#rows.values()].filter(item => item.index > index).sort((a, b) => a.index - b.index)[0];
      this.#track.insertBefore(el, next?.el || this.#marker);
    }
    record.index = index;
    const { el, name, slots, gaps } = record;
    el.style.top = `${m.ruler + index * m.row}px`;
    const channelKey = JSON.stringify([channel.name, channel.number]);
    if (record.channelKey !== channelKey) {
      record.channelKey = channelKey;
      name.title = channel.name;
      name.replaceChildren(...(channel.number ? [node('small', '', channel.number)] : []), node('span', '', channel.name));
    }
    const visible = getVisibleEntries(entries, data.latestEnds || indexEntries(entries), m.from, m.until);
    const active = document.activeElement;
    for (const [key, slot] of slots) if (slot.contains(active)) {
      const current = entries.find(entry => programmeKey(entry) === key);
      if (current && !visible.includes(current)) visible.push(current);
    }
    const wanted = new Set(visible.map(programmeKey));
    for (const [key, slot] of slots) if (!wanted.has(key)) { slot.remove(); slots.delete(key); }
    // Preserve identity and focus across scroll windows AND refreshed programme objects.
    for (const programme of visible) {
      const key = programmeKey(programme);
      let slot = slots.get(key);
      const starts = clock.format(programme.start), ends = clock.format(programme.end);
      const rating = m.showRatings && Number.isFinite(programme.rating) ? `IMDb ${score.format(programme.rating)}` : '';
      if (!slot) {
        slot = node('div', 'programme-slot');
        slot.title = `${starts}–${ends} · ${programme.title}`;
        const button = node('button', 'programme-slot-content');
        button.type = 'button';
        const time = node('span', 'programme-slot-time', starts);
        time.append(node('span', 'programme-slot-end', '–' + ends));
        button.append(time, node('strong', '', programme.title));
        button.addEventListener('click', () => this.dispatchEvent(new CustomEvent('epg-programme-open', { detail: slot.programmeData, bubbles: true })));
        slot.append(button);
        slot.programmeData = { channel, programme };
        const next = [...slots.values()].filter(item => item.programmeData.programme.start > programme.start).sort((a, b) => a.programmeData.programme.start - b.programmeData.programme.start)[0];
        slots.set(key, slot);
        el.insertBefore(slot, next || null);
      }
      slot.programmeData = { channel, programme };
      const button = slot.firstElementChild;
      button.setAttribute('aria-label', [`${channel.name}, ${starts} bis ${ends} Uhr, ${programme.title}`, rating].filter(Boolean).join(', '));
      const badge = button.querySelector('.programme-slot-rating');
      if (rating) {
        if (badge) { if (badge.textContent !== rating) badge.textContent = rating; }
        else button.append(node('span', 'programme-slot-rating', rating));
      } else badge?.remove();
      slot.style.setProperty('--slot-start', `${(programme.start - m.start) * m.scale}px`);
      slot.style.width = `${(programme.end - programme.start) * m.scale}px`;
      const live = programme.start <= m.now && m.now < programme.end;
      slot.toggleAttribute('data-live', live);
      if (live) slot.firstElementChild.setAttribute('aria-current', 'time');
      else slot.firstElementChild.removeAttribute('aria-current');
    }
    const desiredGaps = new Set();
    if (m.showGaps) for (const gap of getScheduleGaps(entries)) {
      if (gap.end <= m.from || gap.start >= m.until) continue;
      const key = `${gap.start}:${gap.end}`;
      desiredGaps.add(key);
      let label = gaps.get(key);
      if (!label) { label = node('div', 'programme-data-gap', 'Keine Programmdaten'); gaps.set(key, label); el.append(label); }
      label.style.marginInlineStart = `${(gap.start - m.start) * m.scale}px`;
      label.style.width = `${(gap.end - gap.start) * m.scale}px`;
    }
    for (const [key, label] of gaps) if (!desiredGaps.has(key)) { label.remove(); gaps.delete(key); }
  }
}
customElements.define('teve-epg', TeveEpg);
