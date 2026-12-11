// Dummy-Programm: deterministisch erzeugt, echte Sendernamen aus TeVe
export const CHANNELS = [
  { id: 'ard', name: 'Das Erste', short: 'ARD', kind: 'oer' },
  { id: 'zdf', name: 'ZDF', short: 'ZDF', kind: 'oer' },
  { id: 'rtl', name: 'RTL', short: 'RTL', kind: 'priv' },
  { id: 'sat1', name: 'SAT.1', short: 'SAT.1', kind: 'priv' },
  { id: 'pro7', name: 'ProSieben', short: 'P7', kind: 'priv' },
  { id: 'vox', name: 'VOX', short: 'VOX', kind: 'priv' },
  { id: 'arte', name: 'arte', short: 'arte', kind: 'kultur' },
  { id: '3sat', name: '3sat', short: '3sat', kind: 'kultur' },
  { id: 'kab1', name: 'kabel eins', short: 'k1', kind: 'priv' },
  { id: 'neo', name: 'ZDFneo', short: 'neo', kind: 'oer' },
  { id: 'kika', name: 'KiKA', short: 'KiKA', kind: 'kids' },
  { id: 'phoenix', name: 'phoenix', short: 'phx', kind: 'kultur' },
]

export const GENRES = ['Nachrichten', 'Krimi', 'Serie', 'Film', 'Show', 'Doku', 'Sport', 'Talk', 'Kinder']

const POOL = {
  Nachrichten: ['Tagesschau', 'heute', 'RTL Aktuell', 'Nachrichten', 'heute journal', 'Tagesthemen', 'Newstime', 'nachtmagazin'],
  Krimi: ['Tatort', 'Polizeiruf 110', 'SOKO Leipzig', 'Der Alte', 'Wilsberg', 'Navy CIS', 'Criminal Minds', 'Die Rosenheim-Cops', 'Ein starkes Team'],
  Serie: ['Der Bergdoktor', 'Brooklyn Nine-Nine', 'Grey’s Anatomy', 'The Big Bang Theory', 'Die Simpsons', 'Rote Rosen', 'Sturm der Liebe', 'Doctor’s Diary'],
  Film: ['Dune: Part Two', 'Das Boot', 'Toni Erdmann', 'Der Name der Rose', 'Lola rennt', 'Interstellar', 'Good Bye, Lenin!', 'Am Ende kommen Touristen', 'Oh Boy'],
  Show: ['Wer wird Millionär?', 'Die Höhle der Löwen', 'Joko & Klaas gegen ProSieben', 'The Voice', 'Das große Backen', 'Schlag den Star', 'Bauer sucht Frau'],
  Doku: ['Terra X', 'Ozeane der Zukunft', 'Galileo', 'planet e.', 'Kulturzeit', 'Xenius', 'Abenteuer Leben', 'Wildes Deutschland', 'Mythen der Antike'],
  Sport: ['UEFA Champions League', 'Sportschau', 'Biathlon-Weltcup', 'ran Football', 'Das aktuelle Sportstudio'],
  Talk: ['Markus Lanz', 'Maischberger', 'hart aber fair', 'Late Night Berlin', 'Inas Nacht', 'Phoenix Runde'],
  Kinder: ['Die Sendung mit der Maus', 'Löwenzahn', 'Checker Tobi', 'logo!', 'Biene Maja', 'Wissen macht Ah!'],
}
const MIX = {
  oer: ['Nachrichten', 'Krimi', 'Serie', 'Doku', 'Talk', 'Film', 'Sport', 'Show'],
  priv: ['Serie', 'Show', 'Film', 'Krimi', 'Show', 'Doku', 'Nachrichten', 'Serie'],
  kultur: ['Doku', 'Doku', 'Film', 'Talk', 'Nachrichten', 'Doku'],
  kids: ['Kinder', 'Kinder', 'Kinder', 'Serie', 'Doku'],
}
const DESC = {
  Nachrichten: 'Aktuelle Meldungen aus Deutschland und der Welt, kompakt eingeordnet.',
  Krimi: 'Ein Fall, der alte Wunden aufreißt. Die Ermittler geraten unter Druck, als eine Spur ins eigene Revier führt.',
  Serie: 'Neue Folge: Zwischen Beruf und Privatleben gerät einiges durcheinander.',
  Film: 'Großes Kino im Free-TV. Ein Film, der auf großen Bildschirmen atmet.',
  Show: 'Unterhaltung live aus dem Studio, mit Gästen, Spielen und Überraschungen.',
  Doku: 'Eine Reise zu Orten, die man so noch nicht gesehen hat. Mit eindrucksvollen Bildern.',
  Sport: 'Live und in voller Länge, mit Analysen und Stimmen zum Spiel.',
  Talk: 'Gäste aus Politik, Kultur und Gesellschaft diskutieren über das, was das Land bewegt.',
  Kinder: 'Spannendes Wissen und Spaß für Kinder, mit Lachen und Staunen.',
}

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }
const LEN = { Nachrichten: [15, 30], Krimi: [60, 90], Serie: [30, 45, 60], Film: [105, 120, 135], Show: [60, 90, 120], Doku: [30, 45, 60], Sport: [90, 120], Talk: [60, 75], Kinder: [15, 25, 30] }

// minutes since 00:00 of the day; range 05:00 to 03:00 next day
export const DAY_START = 5 * 60, DAY_END = 27 * 60

export function buildDay(dayOffset = 0) {
  const shows = []
  CHANNELS.forEach((ch, ci) => {
    const r = rng(ci * 977 + dayOffset * 131 + 7)
    let t = DAY_START - Math.floor(r() * 4) * 15
    let n = 0
    while (t < DAY_END) {
      let genre
      if (ch.kind !== 'kids' && (t === 20 * 60 - 0 || (t >= 19 * 60 + 45 && t < 20 * 60)) && ch.kind === 'oer') genre = 'Nachrichten'
      else genre = MIX[ch.kind][Math.floor(r() * MIX[ch.kind].length)]
      const lens = LEN[genre]
      let len = lens[Math.floor(r() * lens.length)]
      // primetime anchor 20:15
      if (t < 20 * 60 + 15 && t + len > 20 * 60 + 15) len = 20 * 60 + 15 - t
      if (len < 5) len = 5
      const pool = POOL[genre]
      const title = pool[Math.floor(r() * pool.length)]
      shows.push({ id: `${ch.id}-${dayOffset}-${n++}`, ch: ch.id, start: t, end: t + len, title, genre, desc: DESC[genre], tip: r() < 0.08 })
      t += len
    }
  })
  return shows
}

export const fmt = (m) => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') }
