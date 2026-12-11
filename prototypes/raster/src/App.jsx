import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { motion, AnimatePresence, useMotionValue, useTransform, animate, useIsPresent } from 'motion/react'
import { CHANNELS, GENRES, buildDay, fmt, DAY_START, DAY_END } from './data.js'

const THEMES = [
  { id: 'papier', name: 'Papier', swatch: ['#f6f4ef', '#ff5b14'] },
  { id: 'kalk', name: 'Kalk', swatch: ['#f4f5f2', '#c8ff2e'] },
  { id: 'fuchsia', name: 'Fuchsia', swatch: ['#f8f5f7', '#ff2e88'] },
  { id: 'eis', name: 'Eis', swatch: ['#eef1f8', '#3355ff'] },
  { id: 'nacht', name: 'Nacht', swatch: ['#121316', '#c8ff2e'] },
]
const SIZES = [
  { id: 'M', col: 150, ppm: 2.6, ppmX: 3.6, row: 70 },
  { id: 'L', col: 176, ppm: 3.2, ppmX: 4.4, row: 84 },
  { id: 'XL', col: 220, ppm: 4, ppmX: 5.6, row: 100 },
]
const spring = { type: 'spring', stiffness: 420, damping: 40 }

function initialNow() {
  const q = new URLSearchParams(location.search).get('t')
  let m
  if (q && /^\d{1,2}:\d{2}$/.test(q)) { const [h, mm] = q.split(':').map(Number); m = h * 60 + mm }
  else { const d = new Date(); m = d.getHours() * 60 + d.getMinutes() }
  if (m < DAY_START) m += 1440
  return m
}
function useLandscape() {
  const get = () => window.innerWidth > window.innerHeight && window.innerHeight < 620
  const [l, setL] = useState(get)
  useEffect(() => { const f = () => setL(get()); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f) }, [])
  return l
}
const params = new URLSearchParams(location.search)

export default function App() {
  const land = useLandscape()
  const [theme, setTheme] = useState(params.get('theme') || localStorage.getItem('teve-theme') || 'papier')
  const [themeOpen, setThemeOpen] = useState(params.has('themes'))
  const [day, setDay] = useState(0)
  const [now, setNow] = useState(initialNow)
  const [genres, setGenres] = useState(() => new Set(params.get('genres')?.split(',').filter(Boolean) || []))
  const [hidden, setHidden] = useState(new Set())
  const [liveOnly, setLiveOnly] = useState(false)
  const [size, setSize] = useState('L')
  const [sel, setSel] = useState(null)
  const [saved, setSaved] = useState(new Set())
  const scrollRef = useRef(null)
  const triggerRef = useRef(null)
  // Detail öffnen: auslösendes Element merken, damit der Fokus beim Schließen zurückkehrt
  const openDetail = useCallback(s => { triggerRef.current = { el: document.activeElement, id: s.id }; setSel(s) }, [])
  const closeDetail = useCallback(() => {
    setSel(null)
    const t = triggerRef.current; triggerRef.current = null
    // nach dem Schließen: dieselbe Kachel (auch neu gerendert, z. B. nach Drehen), sonst stabiler Fallback
    requestAnimationFrame(() => {
      const target = (t?.el?.isConnected && t.el)
        || (t && document.querySelector(`[data-show="${t.id}"]`))
        || document.querySelector('.cell.live') || document.querySelector('.top .ib.txt')
      target?.focus()
    })
  }, [])

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('teve-theme', theme)
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() }, [theme])
  useEffect(() => { if (params.has('t')) return; const i = setInterval(() => setNow(initialNow()), 30000); return () => clearInterval(i) }, [])

  const shows = useMemo(() => buildDay(day), [day])
  const chans = CHANNELS.filter(c => !hidden.has(c.id))
  const S = SIZES.find(s => s.id === size)
  const nowOnDay = day === 0 ? now : -1
  const match = useCallback(s => (genres.size === 0 || genres.has(s.genre)) && (!liveOnly || (s.start <= nowOnDay && s.end > nowOnDay)), [genres, liveOnly, nowOnDay])
  const count = shows.filter(s => !hidden.has(s.ch) && match(s) && s.end > nowOnDay).length

  const jump = useCallback((m, smooth = true) => {
    const el = scrollRef.current; if (!el) return
    const opts = { behavior: smooth ? 'smooth' : 'auto' }
    if (land) {
      const visible = chans.slice(0, 4).map(c => c.id)
      const starts = shows.filter(s => visible.includes(s.ch) && s.start <= m && s.end > m).map(s => s.start)
      const left = Math.min(m - 90 / S.ppmX, ...starts.filter(st => m - st < 120).map(st => st - 6 / S.ppmX))
      el.scrollTo({ left: Math.max(0, (left - DAY_START) * S.ppmX), ...opts })
    }
    else {
      // so scrollen, dass die Titel der laufenden Sendungen in den ersten Spalten sichtbar sind
      const visible = chans.slice(0, 3).map(c => c.id)
      const starts = shows.filter(s => visible.includes(s.ch) && s.start <= m && s.end > m).map(s => s.start)
      const top = Math.min(m - 110 / S.ppm, ...starts.filter(st => m - st < 160).map(st => st - 8 / S.ppm))
      el.scrollTo({ top: Math.max(0, (top - DAY_START) * S.ppm), ...opts })
    }
  }, [land, S, chans, shows])
  useEffect(() => { jump(params.get('jump') ? +params.get('jump') : now, false) }, [land, size])
  useEffect(() => { if (params.get('open')) setSel(shows.find(s => s.ch === params.get('open') && s.start <= now && s.end > now)) }, [])

  const toggle = (set, setter, v) => { const n = new Set(set); n.has(v) ? n.delete(v) : n.add(v); setter(n) }

  return (
    <div className={'app' + (land ? ' land' : '')}>
      <header className="top" inert={!!sel}>
        <div className="logo">teve<i /></div>
        <div className="seg">
          {['Heute', 'Morgen'].map((d, i) => (
            <button key={d} className={day === i ? 'on' : ''} onClick={() => setDay(i)}>
              {day === i && <motion.span layoutId="daypill" className="pill" transition={spring} />}<b>{d}</b>
            </button>))}
        </div>
        <div className="sp" />
        <button className="ib txt" onClick={() => { setDay(0); setTimeout(() => jump(now), 30) }}>Jetzt</button>
        <button className={'ib' + (themeOpen ? ' act' : '')} aria-label="Theme wechseln" onClick={() => setThemeOpen(o => !o)}>
          <svg width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M10 2a8 8 0 0 1 0 16z" fill="currentColor" /></svg>
        </button>
      </header>

      <AnimatePresence>
        {themeOpen && (
          <motion.div className="themes" inert={!!sel} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }} transition={spring}>
            {THEMES.map(t => (
              <button key={t.id} onClick={() => setTheme(t.id)} className={theme === t.id ? 'on' : ''}>
                <span className="sw" style={{ background: t.swatch[0] }}><i style={{ background: t.swatch[1] }} />
                  {theme === t.id && <motion.span layoutId="ring" className="ring" transition={spring} />}</span>
                {t.name}
              </button>))}
          </motion.div>)}
      </AnimatePresence>

      <div className="scroll" ref={scrollRef} inert={!!sel}>
        {land
          ? <Horizontal shows={shows} chans={chans} S={S} now={nowOnDay} match={match} onPick={openDetail} saved={saved} />
          : <Vertical shows={shows} chans={chans} S={S} now={nowOnDay} match={match} onPick={openDetail} saved={saved} />}
      </div>

      <FilterSheet land={land} blocked={!!sel} open={params.has('filter')} count={count}
        genres={genres} toggleGenre={g => toggle(genres, setGenres, g)} clearGenres={() => setGenres(new Set())}
        hidden={hidden} toggleCh={c => toggle(hidden, setHidden, c)}
        liveOnly={liveOnly} setLiveOnly={setLiveOnly} size={size} setSize={setSize}
        jump={m => { setDay(m >= 1440 + DAY_START ? 1 : 0); setTimeout(() => jump(m >= 1440 + DAY_START ? m - 1440 : m), 30) }} now={now} />

      <AnimatePresence>
        {sel && <Detail key="d" show={sel} shows={shows} now={nowOnDay} onClose={closeDetail} onPick={setSel}
          saved={saved.has(sel.id)} toggleSave={() => toggle(saved, setSaved, sel.id)} land={land} />}
      </AnimatePresence>
    </div>
  )
}

function Cell({ s, now, match, onPick, saved, style }) {
  const live = s.start <= now && s.end > now
  const past = s.end <= now
  const dur = s.end - s.start
  const cls = ['cell', live && 'live', past && 'past', !match(s) && 'dim', dur < 20 && 'tiny', s.tip && 'tip'].filter(Boolean).join(' ')
  return (
    <button className={cls} style={style} data-show={s.id} onClick={() => onPick(s)}>
      <span className="t">{fmt(s.start)}{live && <em> · noch {s.end - now} Min</em>}{saved && <em className="st"> ★</em>}</span>
      <span className="ti">{s.title}</span>
      {dur >= 30 && <span className="g">{s.genre}{s.tip && ' · Tipp'}</span>}
      {live && <span className="pr"><i style={{ width: `${((now - s.start) / dur) * 100}%` }} /></span>}
    </button>
  )
}

function Vertical({ shows, chans, S, now, match, onPick, saved }) {
  const AX = 52, HEAD = 52
  const H = (DAY_END - DAY_START) * S.ppm
  const W = AX + chans.length * S.col
  const hours = []; for (let m = DAY_START; m <= DAY_END; m += 60) hours.push(m)
  return (
    <div className="canvas" style={{ width: W, height: HEAD + H }}>
      <div className="vhead" style={{ height: HEAD, width: W }}>
        <div className="corner" style={{ width: AX }} />
        {chans.map(c => <div key={c.id} className="chh" style={{ width: S.col }}><b>{c.short}</b>{c.name}</div>)}
      </div>
      <div className="vbody" style={{ height: H }}>
        <div className="axis" style={{ width: AX, height: H }}>
          {hours.map(m => <span key={m} style={{ top: (m - DAY_START) * S.ppm }}>{fmt(m)}</span>)}
          {now > 0 && <span className="nowlab" style={{ top: (now - DAY_START) * S.ppm }}>{fmt(now)}</span>}
        </div>
        <div className="cells" style={{ width: chans.length * S.col, height: H }}>
          {hours.map(m => <div key={m} className="hl" style={{ top: (m - DAY_START) * S.ppm }} />)}
          {shows.map(s => {
            const ci = chans.findIndex(c => c.id === s.ch); if (ci < 0) return null
            const top = Math.max(0, (s.start - DAY_START) * S.ppm)
            const bottom = Math.min(H, (s.end - DAY_START) * S.ppm)
            return <Cell key={s.id} s={s} now={now} match={match} onPick={onPick} saved={saved.has(s.id)}
              style={{ left: ci * S.col + 3, top: top + 2, width: S.col - 6, height: bottom - top - 4 }} />
          })}
          {now > 0 && <div className="nowline" style={{ top: (now - DAY_START) * S.ppm }} />}
        </div>
      </div>
    </div>
  )
}

function Horizontal({ shows, chans, S, now, match, onPick, saved }) {
  const LAB = 96, RUL = 34
  const W = (DAY_END - DAY_START) * S.ppmX
  const hours = []; for (let m = DAY_START; m <= DAY_END; m += 30) hours.push(m)
  return (
    <div className="canvas" style={{ width: LAB + W, height: RUL + chans.length * S.row + 90 }}>
      <div className="hhead" style={{ height: RUL, width: LAB + W }}>
        <div className="corner" style={{ width: LAB }} />
        <div className="ruler" style={{ width: W }}>
          {hours.map(m => <span key={m} className={m % 60 ? 'half' : ''} style={{ left: (m - DAY_START) * S.ppmX }}>{fmt(m)}</span>)}
          {now > 0 && <span className="nowlab" style={{ left: (now - DAY_START) * S.ppmX }}>{fmt(now)}</span>}
        </div>
      </div>
      {chans.map(c => (
        <div key={c.id} className="hrow" style={{ height: S.row }}>
          <div className="lab" style={{ width: LAB }}><b>{c.short}</b>{c.name}</div>
          <div className="track" style={{ width: W }}>
            {shows.filter(s => s.ch === c.id).map(s => {
              const l = Math.max(0, (s.start - DAY_START) * S.ppmX), r = Math.min(W, (s.end - DAY_START) * S.ppmX)
              return <Cell key={s.id} s={s} now={now} match={match} onPick={onPick} saved={saved.has(s.id)}
                style={{ left: l + 2, top: 3, width: r - l - 4, height: S.row - 6 }} />
            })}
          </div>
        </div>))}
      {now > 0 && <div className="vnow" style={{ left: LAB + (now - DAY_START) * S.ppmX, height: chans.length * S.row }} />}
    </div>
  )
}

function FilterSheet({ land, blocked, open, count, genres, toggleGenre, clearGenres, hidden, toggleCh, liveOnly, setLiveOnly, size, setSize, jump, now }) {
  const SH = land ? 340 : 640, PEEK = land ? 52 : 92
  const closed = SH - PEEK
  const y = useMotionValue(open ? 0 : closed)
  const [isOpenState, setOpenState] = useState(open)
  const shade = useTransform(y, [0, closed], [0.28, 0])
  const shadePe = useTransform(y, v => (v < closed - 4 ? 'auto' : 'none'))
  const arrow = useTransform(y, [0, closed], [180, 0])
  // bei Layoutwechsel (Drehen) die Position aus dem aktuellen Öffnungszustand berechnen
  useEffect(() => { y.set(isOpenState ? 0 : closed) }, [land])
  const grabRef = useRef(null), bodyRef = useRef(null)
  const to = v => {
    if (v !== 0 && bodyRef.current?.contains(document.activeElement)) grabRef.current?.focus()
    setOpenState(v === 0); animate(y, v, spring)
  }
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape' && isOpenState && !blocked) to(closed) }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  }, [isOpenState, closed, blocked])
  const summary = [genres.size ? [...genres].join(', ') : 'Alle Genres', liveOnly && 'nur live', hidden.size && `${hidden.size} Sender aus`].filter(Boolean).join(' · ')
  return (
    <>
      <motion.div className="shade" style={{ opacity: shade, pointerEvents: shadePe }} onClick={() => to(closed)} />
      <motion.section className="sheet" inert={blocked} style={{ y, height: SH }} drag="y" dragConstraints={{ top: 0, bottom: closed }} dragElastic={{ top: 0.04, bottom: 0.15 }}
        dragMomentum={false} onDragEnd={(e, i) => to(i.velocity.y < -250 ? 0 : i.velocity.y > 250 ? closed : (y.get() < closed / 2 ? 0 : closed))}>
        <button type="button" ref={grabRef} className="grab" aria-expanded={isOpenState} aria-controls="filter-body"
          aria-label={`Filter ${isOpenState ? 'schließen' : 'öffnen'}: ${summary}, ${count} Sendungen`}
          onClick={() => to(isOpenState ? closed : 0)}>
          <i className="h" aria-hidden="true" />
          <span className="sumrow" aria-hidden="true">
            <span className="sumtx"><b>Filter</b><span>{summary}</span></span>
            <span className="cnt">{count}</span>
            <motion.span className="chev" style={{ rotate: arrow }}>⌃</motion.span>
          </span>
        </button>
        <div className="sbody" ref={bodyRef} id="filter-body" inert={!isOpenState} aria-hidden={!isOpenState}>
          <h4>Springe zu</h4>
          <div className="chips">
            <button className="chip solid" onClick={() => { jump(now); to(closed) }}>Jetzt {fmt(now)}</button>
            <button className="chip" onClick={() => { jump(20 * 60 + 15); to(closed) }}>20:15</button>
            <button className="chip" onClick={() => { jump(22 * 60); to(closed) }}>22:00</button>
            <button className="chip" onClick={() => { jump(1440 + 6 * 60); to(closed) }}>Morgen früh</button>
          </div>
          <h4>Genres {genres.size > 0 && <button className="lnk" onClick={clearGenres}>alle</button>}</h4>
          <div className="chips">{GENRES.map(g => <button key={g} className={'chip' + (genres.has(g) ? ' on' : '')} onClick={() => toggleGenre(g)}>{g}</button>)}</div>
          <label className="sw-row"><span>Nur was gerade läuft</span>
            <button className={'switch' + (liveOnly ? ' on' : '')} onClick={() => setLiveOnly(!liveOnly)}><motion.i layout transition={spring} /></button></label>
          <h4>Sender</h4>
          <div className="chips">{CHANNELS.map(c => <button key={c.id} className={'chip' + (hidden.has(c.id) ? ' off' : ' on2')} onClick={() => toggleCh(c.id)}>{c.name}</button>)}</div>
          <h4>Schriftgröße im Raster</h4>
          <div className="seg lg">{SIZES.map(s => <button key={s.id} className={size === s.id ? 'on' : ''} onClick={() => setSize(s.id)}>
            {size === s.id && <motion.span layoutId="sizepill" className="pill" transition={spring} />}<b>{s.id}</b></button>)}</div>
        </div>
      </motion.section>
    </>
  )
}

function Detail({ show, shows, now, onClose, onPick, saved, toggleSave, land }) {
  const closeRef = useRef(null), dlgRef = useRef(null), titleRef = useRef(null), first = useRef(true)
  // während der Schließanimation ist der Dialog nicht mehr aktiv (kein Fokusfang, keine Tasten)
  const isPresent = useIsPresent()
  // beim Öffnen: Fokus auf Schließen; nach Wechsel der Sendung im Dialog: Fokus auf den neuen Titel
  useEffect(() => {
    if (first.current) { first.current = false; closeRef.current?.focus() }
    else { titleRef.current?.focus(); dlgRef.current?.scrollTo({ top: 0 }) }
  }, [show.id])
  useEffect(() => {
    if (!isPresent) return
    const onKey = e => {
      if (e.key === 'Escape') { onClose(); return }
      if (e.key !== 'Tab' || !dlgRef.current) return
      // Fokusfalle: an beiden Enden umschlagen, verlorenen Fokus zurückholen
      const f = [...dlgRef.current.querySelectorAll('button:not([disabled]),[href],[tabindex]:not([tabindex="-1"])')]
      if (!f.length) return
      const a = document.activeElement, i = f.indexOf(a)
      if (!dlgRef.current.contains(a)) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus() }
      else if (e.shiftKey && (i === 0 || i === -1)) { e.preventDefault(); f[f.length - 1].focus() }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus() }
    }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  }, [onClose, isPresent])
  const ch = CHANNELS.find(c => c.id === show.ch)
  const live = show.start <= now && show.end > now
  const next = shows.filter(s => s.ch === show.ch && s.start >= show.end).slice(0, 3)
  const parallel = shows.filter(s => s.ch !== show.ch && s.start <= show.start && s.end > show.start).slice(0, 4)
  return (
    <>
      <motion.div className="shade on" initial={{ opacity: 0 }} animate={{ opacity: 0.28 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.aside ref={dlgRef} inert={!isPresent} role="dialog" aria-modal="true" aria-labelledby="detail-title" className={'detail' + (land ? ' land' : '')} initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={spring}
        drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: 0, right: 0.9 }} onDragEnd={(e, i) => (i.offset.x > 90 || i.velocity.x > 400) && onClose()}>
        <div className="dtop"><button ref={closeRef} className="ib" onClick={onClose} aria-label="Detailansicht schließen">✕</button><span className="edge">→ wischen zum Schließen</span></div>
        <div className="dch"><b>{ch.short}</b>{ch.name}</div>
        <motion.h2 ref={titleRef} tabIndex={-1} id="detail-title" key={show.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>{show.title}</motion.h2>
        <div className="dmeta">{fmt(show.start)} – {fmt(show.end)} · {show.end - show.start} Min · {show.genre}</div>
        {live && <div className="dlive"><span>Läuft · noch {show.end - now} Min</span><span className="pr"><i style={{ width: `${((now - show.start) / (show.end - show.start)) * 100}%` }} /></span></div>}
        <p className="desc">{show.desc}</p>
        <div className="acts">
          <button className={'big' + (saved ? ' on' : '')} onClick={toggleSave}>{saved ? '★ Gemerkt' : '☆ Merken'}</button>
          <button className="big ghost">{live ? 'Ansehen' : 'Erinnern'}</button>
        </div>
        <h4>Danach auf {ch.name}</h4>
        <div className="list">{next.map(s => <button key={s.id} onClick={() => onPick(s)}><time>{fmt(s.start)}</time><span>{s.title}</span></button>)}</div>
        <h4>Gleichzeitig</h4>
        <div className="list">{parallel.map(s => <button key={s.id} onClick={() => onPick(s)}><time>{CHANNELS.find(c => c.id === s.ch).short}</time><span>{s.title}</span></button>)}</div>
      </motion.aside>
    </>
  )
}
