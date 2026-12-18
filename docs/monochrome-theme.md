# Monochrom (shadcn-inspiriert)

Die Route `/lab/react/?theme=shadcn` nutzt die gemeinsame React-Datenquelle und
das native `<teve-epg>`. Das Filtermenü nutzt Radix Dropdown Menu (die
Primitive hinter shadcn/ui), die bestehende Auswahl, Einstellungen, Karten und
Dialoge bleiben zunächst Material UI bzw. native Web Components. Es handelt
sich nicht um eine vollständige Migration auf shadcn/ui.

Akzentfarben in den Einstellungen gelten nur für das monochrome Theme und werden
als Präferenz gespeichert. Kontrast der Flächen mit ihrem normalen Text:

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
