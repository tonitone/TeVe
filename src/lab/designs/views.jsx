import { useRef, useState } from 'react';
import { currentProgrammes, day, district, formatTime, isLive, itemKey, minute, minutes, normalise, questionMatches, score, searchable, upcomingProgrammes } from './programmes.js';

export function ProgrammeImage({ programme }) {
  const urls = programme.images ?? [];
  return <ImageCandidates key={urls.join(' ')} urls={urls} />;
}

function ImageCandidates({ urls }) {
  const [index, setIndex] = useState(0);
  return urls[index] ? <img src={urls[index]} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
    onError={() => setIndex(value => value + 1)} /> : null;
}

function ProgrammeButton({ item, onOpen, className = '', children }) {
  const { channel, programme } = item;
  return <button type="button" className={`programme ${className}`} onClick={() => onOpen(item)}>
    <small>{channel.name} · {formatTime(programme.start)}</small>
    <strong>{programme.title}</strong>
    {children}
  </button>;
}

const empty = <p className="view-empty">Zu dieser Zeit sind keine passenden Sendungen im Programm.</p>;

function ProgrammeList({ items, onOpen, limit = 8 }) {
  return items.length ? <div className="programme-list">
    {items.slice(0, limit).map(item => <ProgrammeButton key={itemKey(item)} item={item} onOpen={onOpen} />)}
  </div> : empty;
}

function Progress({ programme, now }) {
  const duration = programme.end - programme.start;
  const elapsed = Math.max(0, Math.min(1, (now - programme.start) / duration));
  return <progress className="programme-progress" max="1" value={elapsed} aria-label="Sendungsfortschritt" />;
}

function useSwipe(onSwipe, axis = 'x') {
  const start = useRef(null);
  const swiped = useRef(false);
  return {
    onPointerDown(event) {
      swiped.current = false;
      if (event.isPrimary && event.pointerType !== 'mouse' && !event.target.closest('input, select, a')) {
        start.current = { x: event.clientX, y: event.clientY };
      }
    },
    onPointerCancel() { start.current = null; },
    onPointerUp(event) {
      if (!start.current) return;
      const dx = event.clientX - start.current.x;
      const dy = event.clientY - start.current.y;
      start.current = null;
      const [along, across] = axis === 'x' ? [dx, dy] : [dy, dx];
      if (Math.abs(along) > 40 && Math.abs(along) > Math.abs(across)) {
        swiped.current = true;
        onSwipe(along < 0 ? 1 : -1);
      }
    },
    onClickCapture(event) {
      if (swiped.current && event.detail > 0) {
        swiped.current = false;
        event.preventDefault();
        event.stopPropagation();
      }
    },
  };
}

const orbitPositions = [
  [50, 20], [79, 32], [79, 67], [50, 84], [21, 67], [21, 32],
];

export function Orbit({ rows, now, onOpen }) {
  const current = currentProgrammes(rows);
  const items = [...current].sort((a, b) => (b.programme.rating ?? 0) - (a.programme.rating ?? 0)).slice(0, orbitPositions.length);
  if (!items.length) return empty;
  return <>
    <div className="orbit">
      <div className="orbit-ring" aria-hidden="true" />
      <div className="orbit-ring orbit-ring-outer" aria-hidden="true" />
      <div className="orbit-core"><small>Jetzt</small><strong>{formatTime(now)}</strong></div>
      {items.map((item, index) => {
        const [x, y] = orbitPositions[index];
        return <button key={itemKey(item)} type="button" className="orbit-node" style={{ '--x': x + '%', '--y': y + '%' }}
          data-highlight={index === 0 || undefined} onClick={() => onOpen(item)}>
          <span className="orbit-dot" aria-hidden="true" />
          <small>{item.channel.name}</small><strong>{item.programme.title}</strong>
        </button>;
      })}
    </div>
    <details className="side-panel"><summary>Alle laufenden Sendungen ({current.length})</summary>
      <ProgrammeList items={current} onOpen={onOpen} limit={current.length} />
    </details>
  </>;
}

export function Stimmung({ rows, now, onOpen }) {
  const [mood, setMood] = useState([56, 38]);
  const [onlyLive, setOnlyLive] = useState(false);
  const [short, setShort] = useState(false);
  const [social, energy] = mood;
  const matches = upcomingProgrammes(rows, now, now + 90 * minute)
    .filter(({ programme }) => (!onlyLive || isLive(programme, now)) && (!short || minutes(Math.max(now, programme.start), programme.end) <= 30))
    .map(item => {
      const area = district(item.programme);
      const energetic = area === 'sport' || area === 'krimi';
      const forGroup = area === 'sport' || area === 'show';
      const distance = Math.abs(social - (forGroup ? 100 : 0)) + Math.abs(energy - (energetic ? 0 : 100));
      return { item, distance };
    }).sort((a, b) => a.distance - b.distance).map(({ item }) => item);
  function point(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const percentage = (n, size) => Math.round(Math.max(0, Math.min(100, n / size * 100)));
    setMood([percentage(event.clientX - rect.left, rect.width), percentage(event.clientY - rect.top, rect.height)]);
  }
  return <div className="mood">
    <h2>Wonach ist dir heute?</h2>
    <div className="mood-pad" aria-hidden="true" onPointerDown={event => {
      event.currentTarget.setPointerCapture(event.pointerId);
      point(event);
    }} onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) point(event); }}>
      <span className="mood-top">Aufregend</span><span className="mood-bottom">Entspannt</span>
      <span className="mood-left">Allein</span><span className="mood-right">Zusammen</span>
      <b className="mood-point" style={{ '--x': social + '%', '--y': energy + '%' }}>✦</b>
    </div>
    <div className="range-pair">
      <label>Allein bis zusammen <input type="range" min="0" max="100" value={social} onChange={event => setMood([Number(event.target.value), energy])} /></label>
      <label>Aufregend bis entspannt <input type="range" min="0" max="100" value={energy} onChange={event => setMood([social, Number(event.target.value)])} /></label>
    </div>
    <div className="controls">
      <label><input type="checkbox" checked={onlyLive} onChange={event => setOnlyLive(event.target.checked)} /> Läuft gerade</label>
      <label><input type="checkbox" checked={short} onChange={event => setShort(event.target.checked)} /> Bis 30 Min.</label>
    </div>
    <details className="bottom-panel" open><summary>Vorschläge zur Stimmung</summary><ProgrammeList items={matches} onOpen={onOpen} /></details>
  </div>;
}

export function Puls({ rows, now, onOpen }) {
  const [offset, setOffset] = useState(0);
  const [area, setArea] = useState('all');
  const at = now + offset * minute;
  const tiles = upcomingProgrammes(rows, at, at + 1)
    .filter(item => area === 'all' || district(item.programme) === area)
    .sort((a, b) => (b.programme.rating ?? 0) - (a.programme.rating ?? 0) || a.programme.end - b.programme.end);
  return <>
    <div className="puls-heading">
      <div className="segmented" aria-label="Sendezeit">
        {[0, 60].map(value => <button key={value} type="button" aria-pressed={value === offset} onClick={() => setOffset(value)}>
          {value ? '+1 Stunde' : 'Jetzt'}
        </button>)}
      </div>
      <details className="puls-filter"><summary>Bereich</summary>
        <AreaSelect value={area} onChange={setArea} />
      </details>
    </div>
    <p className="muted">Sortiert nach IMDb-Wertung und Sendeende. Die Live-Quote liegt im Programmfeed nicht vor.</p>
    {tiles.length ? <div className="puls-grid">
      {tiles.slice(0, 12).map(item => <ProgrammeButton key={itemKey(item)} item={item} onOpen={onOpen} className="puls-tile">
        {Number.isFinite(item.programme.rating) && <span>IMDb {score.format(item.programme.rating)}</span>}
        {offset === 0 && <Progress programme={item.programme} now={now} />}
      </ProgrammeButton>)}
    </div> : empty}
  </>;
}

function ChannelControls({ items, index, setIndex }) {
  return <div className="controls channel-buttons">
    <button type="button" onClick={() => setIndex(index - 1)}>Voriger Sender</button>
    <label>Sender <select value={index} onChange={event => setIndex(Number(event.target.value))}>
      {items.map((item, position) => <option key={item.channel.id} value={position}>{item.channel.name}</option>)}
    </select></label>
    <button type="button" onClick={() => setIndex(index + 1)}>Nächster Sender</button>
  </div>;
}

function wrapped(value, length) {
  return length ? ((value % length) + length) % length : 0;
}

function channelSchedule(rows, item, onOpen) {
  const row = rows.find(row => row.channel.id === item.channel.id);
  const later = row.entries.filter(programme => programme.start >= item.programme.end).map(programme => ({ channel: row.channel, programme }));
  return <ProgrammeList items={later} onOpen={onOpen} limit={4} />;
}

export function Fahrstuhl({ rows, now, onOpen }) {
  const items = currentProgrammes(rows);
  const [position, setPosition] = useState(0);
  const index = wrapped(position, items.length);
  const swipe = useSwipe(direction => setPosition(index + direction), 'y');
  if (!items.length) return empty;
  const item = items[index];
  return <>
    <div className="elevator" {...swipe}>
      <div className="elevator-screen">
        <ProgrammeImage programme={item.programme} />
        <span className="badge">Live · noch {minutes(now, item.programme.end)} Min.</span>
        <Progress programme={item.programme} now={now} />
      </div>
      <div className="elevator-rail" aria-label="Kanalleiste">
        {items.map((entry, pos) => ({ entry, pos })).slice(Math.max(0, index - 2), Math.max(5, index + 3)).slice(-5).map(({ entry, pos }) =>
          <button type="button" key={entry.channel.id} aria-label={entry.channel.name} aria-pressed={pos === index} onClick={() => setPosition(pos)}>
            {entry.channel.number ?? pos + 1}
          </button>)}
      </div>
      <ProgrammeButton item={item} onOpen={onOpen} className="elevator-caption">
        <span>Bis {formatTime(item.programme.end)} Uhr</span>
      </ProgrammeButton>
    </div>
    <ChannelControls items={items} index={index} setIndex={setPosition} />
    <details className="bottom-panel"><summary>Danach auf {item.channel.name}</summary>{channelSchedule(rows, item, onOpen)}</details>
  </>;
}

export function Deck({ rows, now, onOpen, saved, toggleSave }) {
  const [offset, setOffset] = useState(0);
  const [sequence, setSequence] = useState([]);
  const [sender, setSender] = useState('');
  const at = now + offset * minute;
  const all = upcomingProgrammes(rows, at, at + 90 * minute)
    .sort((a, b) => (b.programme.rating ?? 0) - (a.programme.rating ?? 0) || a.programme.start - b.programme.start);
  const channels = [...new Map(all.map(item => [item.channel.id, item.channel])).values()];
  const items = all.filter(item => (!sender || item.channel.id === sender) && !sequence.includes(itemKey(item)));
  const item = items[0];
  const next = entry => setSequence(value => [...value, itemKey(entry)]);
  const swipe = useSwipe(direction => {
    if (!item) return;
    if (direction === 1) next(item);
    else onOpen(item);
  });
  return <>
    <div className="controls">
      <label>Programm ab <select value={offset} onChange={event => { setOffset(Number(event.target.value)); setSequence([]); }}>
        <option value="0">Jetzt</option><option value="60">In einer Stunde</option><option value="120">In zwei Stunden</option>
      </select></label>
    </div>
    <div className="sender-stories" aria-label="Sender">
      <button type="button" aria-pressed={!sender} onClick={() => setSender('')}>Alle</button>
      {channels.map(channel => <button type="button" key={channel.id} aria-pressed={channel.id === sender} onClick={() => setSender(channel.id)}>{channel.name}</button>)}
    </div>
    {item ? <div className="deck-stack" {...swipe}>
      <article className="deck-card">
        <div className="deck-image"><ProgrammeImage programme={item.programme} /></div>
        <div className="deck-copy">
          <small>{item.channel.name} · {formatTime(item.programme.start)} Uhr</small>
          <h2>{item.programme.title}</h2>
          <span className="badge">{minutes(item.programme.start, item.programme.end)} Min.</span>
          {item.programme.genre && <span className="badge">{item.programme.genre}</span>}
          {Number.isFinite(item.programme.rating) && <span className="badge">IMDb {score.format(item.programme.rating)}</span>}
        </div>
      </article>
    </div> : <p className="view-empty">Der Kartenstapel ist leer.</p>}
    <div className="controls deck-actions">
      <button type="button" onClick={() => next(item)} disabled={!item}>Überspringen</button>
      <button type="button" onClick={() => item && toggleSave(item)} disabled={!item} aria-pressed={item ? saved.some(entry => itemKey(entry) === itemKey(item)) : false}>Merken</button>
      <button type="button" className="primary" onClick={() => onOpen(item)} disabled={!item}>Details öffnen</button>
      <button type="button" onClick={() => setSequence(value => value.slice(0, -1))} disabled={!sequence.length}>Zurückholen</button>
    </div>
    <details className="side-panel"><summary>Mein Abend ({saved.length})</summary>
      {saved.length ? <ProgrammeList items={saved} onOpen={onOpen} limit={saved.length} /> : <p>Hier erscheinen gemerkte Sendungen.</p>}
    </details>
  </>;
}

const questionExamples = ['Lustig, bis 60 Min.', 'Nur Serien', 'Dokumentation bis 30 Min.'];

export function Fragen({ rows, now, onOpen }) {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState([]);
  const [windowHours, setWindowHours] = useState(2);
  const until = now + windowHours * 60 * minute;
  const items = query ? questionMatches(upcomingProgrammes(rows, now, until), query, now) : [];
  function ask(value) {
    const question = value.trim();
    if (!question) return;
    setInput(question);
    setQuery(question);
    setHistory(previous => [question, ...previous.filter(item => item !== question)].slice(0, 5));
  }
  return <div className="question-view">
    <form className="question-card" onSubmit={event => { event.preventDefault(); ask(input); }}>
      <label htmlFor="programme-question">Was möchtest du sehen?</label>
      <input id="programme-question" type="search" value={input} placeholder="Zum Beispiel: Lustig, bis 60 Min."
        onChange={event => setInput(event.target.value)} />
      <div className="controls">
        <label>Suchfenster <select value={windowHours} onChange={event => setWindowHours(Number(event.target.value))}>
          <option value="1">1 Stunde</option><option value="2">2 Stunden</option><option value="4">4 Stunden</option>
        </select></label>
        <button type="submit" className="primary">Programm durchsuchen</button>
      </div>
    </form>
    <div className="controls question-suggestions">{questionExamples.map(example => <button key={example} type="button" onClick={() => ask(example)}>{example}</button>)}</div>
    {query && <section className="question-answer" aria-label="Suchergebnis" aria-live="polite">
      {items[0] ? <>
        <p>{isLive(items[0].programme, now) ? 'Seit' : 'Um'} <mark>{formatTime(items[0].programme.start)}</mark> zeigt <b>{items[0].channel.name}</b> <em>{items[0].programme.title}</em>. Die Sendung endet um {formatTime(items[0].programme.end)} Uhr.</p>
        <div className="question-window">
          <span>Jetzt · {formatTime(now)}</span><span>{formatTime(until)} Uhr</span>
          <div className="question-track" aria-hidden="true"><i style={{
            '--start': Math.max(0, (items[0].programme.start - now) / (until - now) * 100) + '%',
            '--end': Math.max(0, (until - items[0].programme.end) / (until - now) * 100) + '%',
          }} /></div>
        </div>
        <ProgrammeList items={items} onOpen={onOpen} />
      </> : <p>Keine passende Sendung bis {formatTime(until)} Uhr gefunden.</p>}
    </section>}
    {history.length > 0 && <details className="side-panel"><summary>Verlauf</summary>
      <div className="controls">{history.map(question => <button key={question} type="button" onClick={() => ask(question)}>{question}</button>)}</div>
    </details>}
  </div>;
}

export function Tuner({ rows, now, onOpen }) {
  const items = currentProgrammes(rows);
  const [position, setPosition] = useState(0);
  const drag = useRef(null);
  const index = wrapped(position, items.length);
  if (!items.length) return empty;
  const item = items[index];
  function angle(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    return Math.atan2(event.clientY - rect.top - rect.height / 2, event.clientX - rect.left - rect.width / 2) * 180 / Math.PI;
  }
  return <div className="tuner">
    <div className="tuner-screen">
      <small>Live · {formatTime(now)}</small>
      <span className="tuner-channel">{String(item.channel.number ?? index + 1).padStart(2, '0')} <b>{item.channel.name}</b></span>
      <ProgrammeButton item={item} onOpen={onOpen} />
      <Progress programme={item.programme} now={now} />
    </div>
    <div className="tuner-dial" style={{ '--dial': index * 15 + 'deg' }} onPointerDown={event => {
      if (event.target.closest('button')) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { angle: angle(event), movement: 0 };
    }} onPointerMove={event => {
      if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const next = angle(event);
      drag.current.movement += ((next - drag.current.angle + 540) % 360) - 180;
      drag.current.angle = next;
      const steps = Math.trunc(drag.current.movement / 18);
      if (steps) {
        setPosition(value => wrapped(value + steps, items.length));
        drag.current.movement -= steps * 18;
      }
    }} onLostPointerCapture={() => { drag.current = null; }}>
      <button type="button" onClick={() => onOpen(item)}>Sendung öffnen</button>
    </div>
    <ChannelControls items={items} index={index} setIndex={setPosition} />
    <details className="side-panel"><summary>Programm auf {item.channel.name}</summary>{channelSchedule(rows, item, onOpen)}</details>
  </div>;
}

export function Ausgabe({ rows, now, onOpen }) {
  const [edition, setEdition] = useState(0);
  const at = now + edition * 30 * minute;
  const step = direction => setEdition(value => Math.max(0, Math.min(12, value + direction)));
  const swipe = useSwipe(step);
  const items = upcomingProgrammes(rows, at, at + 1).sort((a, b) => (b.programme.rating ?? 0) - (a.programme.rating ?? 0));
  const lead = items[0];
  return <article className="newspaper" {...swipe}>
    <header className="newspaper-masthead"><b>TeVe</b><time dateTime={new Date(at).toISOString()}>{day.format(at)}</time></header>
    <div className="newspaper-top">
      <div className="newspaper-time" aria-label={formatTime(at) + ' Uhr'}>{formatTime(at).split(':').map((part, index) => <span key={index} aria-hidden="true">{part}</span>)}</div>
      <div><h2>Zur selben Zeit</h2><ProgrammeList items={items.slice(1)} onOpen={onOpen} limit={4} /></div>
    </div>
    {lead ? <div className="newspaper-lead">
      <p className="badge">Titelgeschichte</p>
      <h2>{lead.programme.title}</h2>
      <p>{lead.channel.name} · {formatTime(lead.programme.start)}–{formatTime(lead.programme.end)} Uhr</p>
      {lead.programme.description && <p>{lead.programme.description}</p>}
      <button type="button" onClick={() => onOpen(lead)}>Sendungsdetails</button>
    </div> : empty}
    <div className="controls newspaper-pages">
      <button type="button" onClick={() => step(-1)} disabled={edition === 0}>Vorige Ausgabe</button>
      <button type="button" onClick={() => step(1)} disabled={edition === 12}>Nächste Ausgabe</button>
    </div>
  </article>;
}

export function Tiefe({ rows, now, onOpen }) {
  const [offset, setOffset] = useState(0);
  const scrub = direction => setOffset(value => Math.max(0, Math.min(240, value + direction * 30)));
  const swipe = useSwipe(scrub, 'y');
  const at = now + offset * minute;
  const focus = upcomingProgrammes(rows, at, at + 1)[0];
  const later = upcomingProgrammes(rows, at, at + 120 * minute).filter(item => item.programme.start > at);
  const future = [...new Map(later.map(item => [Math.floor(item.programme.start / (10 * minute)), item])).values()].slice(0, 3).reverse();
  return <>
    <div className="depth-stage" {...swipe}>
      {future.map((item, index) => <ProgrammeButton key={itemKey(item)} item={item} onOpen={onOpen}
        className={'depth-card depth-' + (future.length - index)} />)}
      {focus && <ProgrammeButton item={focus} onOpen={onOpen} className="depth-card depth-front">
        {offset === 0 && <Progress programme={focus.programme} now={now} />}
      </ProgrammeButton>}
      {!focus && !future.length && empty}
    </div>
    <label className="depth-control">Zeit in der Tiefe · {offset === 0 ? 'Jetzt' : formatTime(at) + ' Uhr'}
      <input type="range" min="0" max="240" step="15" value={offset} onChange={event => setOffset(Number(event.target.value))} />
    </label>
    <div className="controls">
      <button type="button" onClick={() => scrub(-1)} disabled={!offset}>30 Min. zurück</button>
      <button type="button" onClick={() => scrub(1)} disabled={offset >= 240}>30 Min. vor</button>
    </div>
  </>;
}

const areas = { doku: 'Doku-Viertel', krimi: 'Krimi-Ufer', sport: 'Sportpark', show: 'Show-Allee' };

function AreaSelect({ value, onChange }) {
  return <label>Programmgebiet <select value={value} onChange={event => onChange(event.target.value)}>
    <option value="all">Alle Bereiche</option>
    {Object.entries(areas).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select></label>;
}

export function Stadtplan({ rows, now, onOpen, saved }) {
  const [zoom, setZoom] = useState(1);
  const [query, setQuery] = useState('');
  const items = upcomingProgrammes(rows, now, now + 90 * minute)
    .filter(item => !query.trim() || searchable(item).includes(normalise(query.trim())))
    .sort((a, b) => (b.programme.rating ?? 0) - (a.programme.rating ?? 0));
  const route = [...saved].sort((a, b) => a.programme.start - b.programme.start);
  return <>
    <div className="controls map-tools">
      <label>Im Programm suchen <input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <button type="button" aria-label="Karte verkleinern" disabled={zoom === 1} onClick={() => setZoom(value => value - 1)}>−</button>
      <button type="button" aria-label="Karte vergrößern" disabled={zoom === 3} onClick={() => setZoom(value => value + 1)}>+</button>
      <button type="button" onClick={() => { setZoom(1); setQuery(''); }}>Karte zurücksetzen</button>
    </div>
    <div className="map-viewport">
      <div className="city-map" style={{ '--map-width': (100 + (zoom - 1) * 28) + '%' }}>
        {Object.entries(areas).map(([id, name]) => {
          const pins = items.filter(item => district(item.programme) === id).slice(0, zoom + 1);
          return <section className={'map-area map-' + id} key={id}>
            <h2>{name}</h2>
            {pins.map(item => <ProgrammeButton key={itemKey(item)} item={item} onOpen={onOpen} className="map-pin" />)}
          </section>;
        })}
        <span className="map-now">Du · {formatTime(now)}</span>
      </div>
    </div>
    {!items.length && empty}
    <details className="bottom-panel" open><summary>Deine Abendroute ({route.length})</summary>
      {route.length ? <ProgrammeList items={route} onOpen={onOpen} limit={route.length} /> : <p>Öffne eine Sendung auf der Karte und merke sie für deine Route.</p>}
    </details>
  </>;
}
