export const halfHour = 30 * 60_000;
export const rowHeight = 64;
export const rulerHeight = 48;
export const pixelsPerMs = 5 / 60_000;

export function getTimelineBounds(rows, now) {
  let first = Infinity;
  let last = -Infinity;
  for (const { entries } of rows) {
    if (!entries.length) continue;
    first = Math.min(first, entries[0].start);
    for (const programme of entries) last = Math.max(last, programme.end);
  }
  const start = Math.floor(Math.min(first, now) / halfHour) * halfHour;
  const end = Math.ceil(Math.max(last, now + 2 * halfHour) / halfHour) * halfHour;
  return { start, end };
}

export function indexEntries(entries) {
  let latestEnd = -Infinity;
  return entries.map(programme => {
    latestEnd = Math.max(latestEnd, programme.end);
    return latestEnd;
  });
}

export function getVisibleEntries(entries, latestEnds, from, until) {
  let low = 0;
  let high = latestEnds.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (latestEnds[middle] <= from) low = middle + 1;
    else high = middle;
  }
  const visible = [];
  for (let i = low; i < entries.length && entries[i].start < until; i++) {
    if (entries[i].end > from) visible.push(entries[i]);
  }
  return visible;
}
