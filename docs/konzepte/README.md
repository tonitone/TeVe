# TeVe – UX-Konzepte und Entscheidungen

Stand: 11.12.2026. Alle Bilder liegen in diesem Ordner.

## Designvorgaben von Toni

- „Futuristisch“ heißt **nicht** dunkel, bunt oder Cyberpunk. Gemeint ist neu in der Bedienung und Struktur.
- Optik: hell, ruhig, klar. Neon nur als gezielter Akzent, mit ausreichendem Kontrast (WCAG AA). Auf Neonflächen steht immer dunkler Text.
- Die Sendungen sind das Wichtigste. Alles andere (Filter, Details, Menüs) wird hereingeschoben, per Wischen oder Knopfdruck.
- Kein Einstieg direkt mit der Programmliste. Jede Ansicht hat eine Header- bzw. Navigationsleiste.
- Eigenes CSS ist erlaubt, solange Toni nicht widerspricht (vorher galt: nur Framework-Komponenten).

## Die 10 Konzepte (Mockups)

Ablage: `mockups/` (PNG in iPhone-16-Pro-Größe 1206×2622, HTML-Quellen unter `mockups/html/`, Übersicht `mockups/00-uebersicht.png`).

| Nr. | Name | Idee | Off-Canvas / Gesten |
|---|---|---|---|
| 1 | Orbit | Sender kreisen um „Jetzt“. Nähe = passt zu dir, Größe = viele schauen gerade. | Programm-Panel von rechts |
| 2 | Stimmung | Frage statt Liste: Punkt auf einem Feld ziehen (aufregend ↔ entspannt, allein ↔ zusammen). | Treffer als Bottom-Sheet, Menü von links |
| 3 | Puls | Kachelwand, Fläche = Live-Publikum. | Filter schiebt die ganze App zur Seite |
| 4 | Fahrstuhl | Ein Sender pro Bildschirm, hoch/runter schaltet um, Kanalleiste wie ein Fahrstuhl-Panel. | „Danach“ von unten hochziehen |
| 5 | Zapp-Stapel | Kartenstapel für den Abend: wegwischen oder ansehen. Sender oben als Story-Ringe. | Tab „Mein Abend“ am rechten Rand |
| 6 | Fragen | Frage in Alltagssprache, Antwort als Satz mit Sender-Tokens und einem Zeitfenster bis zur Schlafenszeit. | Verlauf von links |
| 7 | Tuner | Haptisches Drehrad wie bei einem Radio. Drehen = zappen, halten = Feinsuche. | Programm von rechts |
| 8 | Ausgabe | Der Abend als Zeitung, eine Seite pro Zeitpunkt, große Typografie. | Umblättern per Wischen |
| 9 | Tiefe | Zeit als Raumachse: die Zukunft liegt hinten, „Jetzt“ vorn. | In die Tiefe ziehen = vorspulen |
| 10 | Stadtplan | Genres als Stadtviertel, Sendungen als Pins, du bist „Jetzt“. | Abendroute als Bottom-Sheet |

Empfehlung für den ersten animierten Prototyp unter den 10: **Nr. 5 (Zapp-Stapel)**, weil er Gesten und Federn am besten zeigt.

## Die 10 Designs als Bilder

### 1. Orbit

![Orbit](mockups/01-orbit.png)

Quelle: `mockups/html/01-orbit.html`

### 2. Stimmung

![Stimmung](mockups/02-stimmung.png)

Quelle: `mockups/html/02-stimmung.html`

### 3. Puls

![Puls](mockups/03-pulswand.png)

Quelle: `mockups/html/03-pulswand.html`

### 4. Fahrstuhl

![Fahrstuhl](mockups/04-fahrstuhl.png)

Quelle: `mockups/html/04-fahrstuhl.html`

### 5. Zapp-Stapel

![Zapp-Stapel](mockups/05-deck.png)

Quelle: `mockups/html/05-deck.html`

### 6. Fragen

![Fragen](mockups/06-frage.png)

Quelle: `mockups/html/06-frage.html`

### 7. Tuner

![Tuner](mockups/07-drehregler.png)

Quelle: `mockups/html/07-drehregler.html`

### 8. Ausgabe

![Ausgabe](mockups/08-ausgabe.png)

Quelle: `mockups/html/08-ausgabe.html`

### 9. Tiefe

![Tiefe](mockups/09-tiefe.png)

Quelle: `mockups/html/09-tiefe.html`

### 10. Stadtplan

![Stadtplan](mockups/10-stadtplan.png)

Quelle: `mockups/html/10-stadtplan.html`

### Raster-Prototyp

![01-hochformat-papier](raster/01-hochformat-papier.png)

![02-filter-kalk](raster/02-filter-kalk.png)

![03-detail-fuchsia](raster/03-detail-fuchsia.png)

![04-themes-eis](raster/04-themes-eis.png)

![05-nacht](raster/05-nacht.png)

![06-quer-papier](raster/06-quer-papier.png)

![07-quer-kalk-filter](raster/07-quer-kalk-filter.png)

## Prototyp „TeVe Raster“ (umgesetzt)

Live zum Ausprobieren: https://claude.ai/artifact/UG8BSwJwMtJpHV2k1uaUDN
Screenshots unter `raster/`, Quellcode unter [`prototypes/raster/`](../../prototypes/raster/).

- **Raster:** große, gut lesbare Kacheln, Sender als Spalten, Zeit nach unten. Was gerade läuft, ist in der Akzentfarbe hinterlegt und hat einen Fortschrittsbalken. Eine Jetzt-Linie zeigt die Uhrzeit, Tipps sind umrandet.
- **Querformat:** Das Raster kippt, die Zeit läuft dann nach rechts und es sind mehr Sender sichtbar.
- **Filter-Sheet:** von unten hochziehen. Enthält Springe zu (Jetzt, 20:15, 22:00, Morgen früh), Genres, Sender ein/aus, „Nur was gerade läuft“ und die Schriftgröße M/L/XL. Nicht passende Sendungen werden ausgegraut statt entfernt.
- **Detailansicht:** Sendung antippen, die Ansicht kommt von rechts und enthält „Danach“ und „Gleichzeitig“. Zum Schließen nach rechts wischen.
- **Theme-Wechsler (◐):** Papier, Kalk, Fuchsia, Eis und Nacht. Die Wahl wird gespeichert.
- **Technik:** React 19, Motion 15 (`motion/react`), Vite. Die Daten sind ausgedachte Testdaten mit echten Sendernamen.

## Framework-Empfehlung für flüssige Animationen

- **React + Motion** (ehemals Framer Motion): Ziehen mit Schwung, Federn und Layout-Animationen sind eingebaut. Dazu **Vaul** für Bottom-Sheets. Passt zum bestehenden React-Labor und hält den Weg zu React Native offen.
- **Vue:** Motion für Vue (`motion-v`) kann dasselbe, das Ökosystem ist aber kleiner.
- **Svelte:** Federn und Übergänge sind eingebaut, für Gesten kommt eine kleine Bibliothek oder GSAP dazu.
- **Ohne Framework / Bootstrap / Angular:** **GSAP** (komplett kostenlos), mit Draggable und Inertia, Observer und Flip.
- Bei der Flüssigkeit liegen React und Vue gleichauf. React gewinnt beim Ökosystem und beim Weg zur nativen App.
