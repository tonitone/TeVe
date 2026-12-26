# TeVe

Privater TV-Programmführer fürs iPad mit aktueller Ansicht und Karten, Sendungsbildern, IMDb-Sortierung und lokal gespeicherten Favoriten. Der Guide nutzt den XMLTV-Feed DE-MAGENTA des Projekts epg-de. Die Senderreihenfolge folgt den zugeordneten Programmplätzen von MagentaTV 2.0 (Stand 20.11.2026). Angezeigt werden nur zugeordnete Standard-Senderplätze unter 200; Premium-Sender ab Platz 200 und nicht zugeordnete Feed-Sender sind ausgeblendet. Die Startliste zeigt die belegten Plätze 1 bis 17 und weitere ausgewählte Sender. Unter „Alle“ erscheinen alle zugeordneten Standard-Sender nach Programmplatz. Die Programmuhr verwendet Europe/Berlin.

In der Ansicht „Zeitleiste“ bleibt die Senderliste beim horizontalen Scrollen sichtbar. Die Blöcke zeigen Startzeit und Dauer, laufende Sendungen sind farbig hervorgehoben. Die Beschriftung bleibt im sichtbaren Teil eines längeren Blocks. Das Datum steht an der Achse und wechselt beim Scrollen. „Jetzt“ springt zur aktuellen Uhrzeit. Der sichtbare Zeitraum hängt vom Feed ab. TeVe übernimmt daraus auch Sendungen, die innerhalb der letzten sechs Stunden geendet haben.

## Projektstruktur

| Pfad | Inhalt |
| --- | --- |
| `src/web/` | Browseroberfläche, Styles, PWA-Manifest und Icons |
| `src/lab/react/` | React-Oberfläche mit Flow |
| `src/web/teve-epg.js`, `teve-epg.css`, `epg-model.js` | Native, virtualisierte EPG-Web-Component mit gemeinsamem Modell |
| `src/server/` | Worker, XMLTV-Import und IMDb-Zuordnung |
| `data/` | Lokal erzeugter IMDb-Index |
| `scripts/` | Build, lokaler Entwicklungsserver und Rollout-Meldungen |
| `scripts/data/` | Werkzeug zur Aktualisierung des IMDb-Index |
| `tests/` | Automatisierte Tests |
| `third-party/` | Lizenzhinweise zu eingebundenen Komponenten |
| `.github/workflows/` | Tests und Build für Pushes und Pull Requests |

## Entwicklung

Node.js 24 oder neuer. `npm ci` installiert die Abhängigkeiten für die React-Zeitleiste, den Build und die Browser-Tests (Playwright).

```sh
npm ci
npm test
npx playwright install chromium   # einmalig für die Browser-Tests
npm run test:browser
npm run build
npm run dev
```

Der Entwicklungsserver ist unter http://localhost:3000 erreichbar. Mit `PORT` lässt sich der Port ändern.

Flow ist das einzige installierte Theme. Auf der Startseite kann zwischen „Aktuell“ (auf breiten Displays Zeitleiste, auf schmalen Displays Liste) und „Karten“ gewechselt werden. Der Theme-Wähler erscheint erst wieder, wenn mehrere Themes in `src/web/frontend-variants.js` registriert sind. Neue React-Themes erhalten außerdem einen Eintrag in `themeComponents` in `src/lab/react/app.jsx`. Alle Ansichten beziehen ihre Programmdaten von `/api/guide`. Alte Theme-URLs führen zu Flow.

Für Änderungen an gespeicherten Einstellungen ergänzt `src/web/preferences.js` eine Migration pro Version. Eine Migration kann einzelne Felder entfernen, etwa mit `delete preferences.filter`, damit beim nächsten Start deren neuer Standardwert gilt. Die übrigen Einstellungen werden übernommen.

Der Build erzeugt den Worker unter `dist/server/index.js`. `TEVE_FEED_FILE` kann bei lokaler Entwicklung auf eine heruntergeladene XMLTV-Gzip-Datei zeigen.

## Rollout und Release-Status

TeVe wird außerhalb von GitHub über ChatGPT Sites veröffentlicht. ReleaseOps, ein eigener Dienst in einem privaten Repository, verfolgt jeden Merge nach `main` und prüft, ob die Produktion den Commit wirklich ausliefert.

- **`/api/version`** nennt Commit und Bauzeit der laufenden Version. Der Build übernimmt den Commit aus Git, aber nur, wenn `src/`, `scripts/build.mjs`, `package.json` und `package-lock.json` unverändert sind. Sonst ist `commit` `null`, und ReleaseOps kann den Rollout nicht bestätigen.
- **`node scripts/report-rollout.mjs building|deploying|deployed|failed [Fehlertext]`** meldet den Fortschritt an ReleaseOps. Das Skript ist für die Automatisierung gedacht, die TeVe veröffentlicht, und braucht `RELEASEOPS_URL` und `RELEASEOPS_TOKEN`. Ihre Anweisungen stehen in [AGENTS.md](AGENTS.md#rollout). Eine fehlgeschlagene Meldung hält den Rollout nicht auf.
- **Der Dialog „Release-Status“** zeigt auf Geräten mit Maus das letzte Release und den Stand der Produktion. Er erscheint in der Navigationsleiste, sobald `RELEASEOPS_URL` in den Einstellungen der Site gesetzt ist, und liest den öffentlichen Status über `/api/release-status`. Lokal: `RELEASEOPS_URL=http://localhost:8787 npm run dev`.

## Besetzung und Regie

Der Sendungsdialog zeigt Regie und Schauspieler aus dem XMLTV-Feed. Fehlende Angaben werden beim Öffnen des Dialogs anhand der IMDb-ID aus Wikidata ergänzt, unabhängig von der Einstellung für IMDb-Wertungen. Wikidata-Daten können sich auf den Film oder die gesamte Serie beziehen und sind entsprechend gekennzeichnet. Die Abfrage ist optional und Ausfälle beeinträchtigen den TV-Guide nicht.

## IMDb-Index lokal erstellen oder aktualisieren

Die TV-Zeiten werden zur Laufzeit geladen. Ein frischer Checkout baut und läuft ohne IMDb-Index. Für die IMDb-Wertungen lässt sich der Index lokal erzeugen. Der IMDb-Index wird aus den offiziellen Datensätzen für die Titel im jeweils heruntergeladenen Guide erzeugt. Er deckt außerdem wiederkehrende Titel ab. Neue Titel können bis zum nächsten Index-Update ohne Wertung erscheinen.

Für die private, nicht kommerzielle Nutzung die Dateien `title.basics.tsv.gz`, `title.akas.tsv.gz`, `title.episode.tsv.gz` und `title.ratings.tsv.gz` von [IMDb](https://data.imdb.com/non-commercial-datasets/) sowie [DE-MAGENTA.xml.gz](https://kaimandura.github.io/epg-de/DE-MAGENTA.xml.gz) herunterladen. Dann den Index für die eigene lokale Nutzung erstellen und den Entwicklungsserver neu starten.

```sh
mkdir -p data
python3 scripts/data/index-imdb.py --guide DE-MAGENTA.xml.gz \
  --basics title.basics.tsv.gz --akas title.akas.tsv.gz \
  --episodes title.episode.tsv.gz --ratings title.ratings.tsv.gz \
  --output data/imdb-index.json
```

Information courtesy of [IMDb](https://www.imdb.com). Used with permission.

### EPG-Web-Component

Flow verwendet `<teve-epg>`. Die Komponente verarbeitet Daten über `configure({ rows, bounds, now, anchor, selectedJump, showGaps })` und meldet das Öffnen einer Sendung über `epg-programme-open` (Detail: `{ channel, programme }`). Light DOM hält die vorhandene Darstellung und Accessibility-Regeln kompatibel. Theme-Einstellungen stehen über CSS-Variablen wie `--epg-surface`, `--epg-ink`, `--epg-border`, `--epg-slot-background` und `--epg-radius` bereit.
