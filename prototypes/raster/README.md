# TeVe Raster (Prototyp)

Ein großes, gut lesbares Programm-Raster als Klick-Prototyp, gebaut mit React 19, Motion (`motion/react`) und Vite. Die Daten sind erfundene Testdaten mit echten Sendernamen. Konzept und Screenshots: [docs/konzepte](../../docs/konzepte/README.md).

```bash
cd prototypes/raster
npm install
npm run dev     # Entwicklungsserver
npm run build   # dist/index.html als Einzeldatei
```

URL-Parameter fürs Testen: `?t=21:04` (feste Uhrzeit), `theme=kalk|papier|fuchsia|eis|nacht`, `filter` (Filter offen), `genres=Krimi,Film`, `open=ard` (Detail), `themes` (Theme-Leiste offen).
