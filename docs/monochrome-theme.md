Flow (`/lab/react/?theme=ux-01`) besteht aus den shadcn/ui-Komponenten (New York v4)
in `src/lab/react/ui/` mit den semantischen Tokens aus `src/lab/react/shadcn.css`.
Eigenes CSS in `src/lab/react/app.css` gibt es nur für TV-spezifische Layouts:
die Zeitleiste `<teve-epg>`, das Kartenraster und das Zeitrad.

Akzentfarben werden als Präferenz gespeichert. Kontrast der Flächen mit ihrem normalen Text:

| Akzent | Hell | Dunkel |
| --- | ---: | ---: |
| Orange | 8,56:1 | 8,91:1 |
| Neongrün | 8,90:1 | 14,55:1 |
| Elektroblau | 9,44:1 | 10,22:1 |
| Violett | 10,15:1 | 10,31:1 |

Die Werte beziehen sich auf die Akzentfarbe und den zugehörigen Text, nicht auf
eine vollständige WCAG-AAA-Zertifizierung des Frontends.

Zeitnavigation: Ziehen nach links zeigt spätere Zeiten als Vorschau; erst beim
Loslassen wird die EPG-Position geändert. Pfeiltasten und die beiden
Schaltflächen springen 15 Minuten, Bild auf/ab 60 Minuten, Pos1/Ende an die
verfügbaren Grenzen. Jetzt richtet die Zeitleiste erneut aus.
