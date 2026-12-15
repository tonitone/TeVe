# TeVe

Privater TV-Programmführer fürs iPad mit Tabelle und Karten, Sendungsbildern, IMDb-Sortierung und lokal gespeicherten Favoriten. Der Guide nutzt den XMLTV-Feed DE-MAGENTA des Projekts epg-de. Die Senderreihenfolge folgt den zugeordneten Programmplätzen von MagentaTV 2.0 (Stand 20.11.2026). Angezeigt werden nur zugeordnete Standard-Senderplätze unter 200; Premium-Sender ab Platz 200 und nicht zugeordnete Feed-Sender sind ausgeblendet. Die Startliste zeigt die belegten Plätze 1 bis 17 und weitere ausgewählte Sender. Unter „Alle“ erscheinen alle zugeordneten Standard-Sender nach Programmplatz. Die Programmuhr verwendet Europe/Berlin.

In der Ansicht „Zeitleiste“ bleibt die Senderliste beim horizontalen Scrollen sichtbar. Die Blöcke zeigen Startzeit und Dauer, laufende Sendungen sind farbig hervorgehoben. Die Beschriftung bleibt im sichtbaren Teil eines längeren Blocks. Das Datum steht an der Achse und wechselt beim Scrollen. „Jetzt“ springt zur aktuellen Uhrzeit. Der sichtbare Zeitraum hängt vom Feed ab. TeVe übernimmt daraus auch Sendungen, die innerhalb der letzten sechs Stunden geendet haben.

## Projektstruktur

| Pfad | Inhalt |
| --- | --- |
| `src/web/` | Browseroberfläche, Styles, PWA-Manifest und Icons |
| `src/lab/react/` | React-Zeitleiste mit dem Standard-Theme von Material UI |
| `src/server/` | Worker, XMLTV-Import und IMDb-Zuordnung |
| `data/` | Lokal erzeugter IMDb-Index |
| `scripts/` | Build und lokaler Entwicklungsserver |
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

Der Theme-Wähler bleibt unten sichtbar und merkt sich die Oberfläche nach einem Klick auf **Anwenden**. Ohne Auswahl startet TeVe in React mit heller Darstellung. Bootstrap, React und Raster beziehen ihre Programmdaten von `/api/guide`. Das Raster übernimmt Layout und fünf Farbpaletten aus `prototypes/raster`.

Für Änderungen an gespeicherten Einstellungen ergänzt `src/web/preferences.js` eine Migration pro Version. Eine Migration kann einzelne Felder entfernen, etwa mit `delete preferences.filter`, damit beim nächsten Start deren neuer Standardwert gilt. Die übrigen Einstellungen werden übernommen.

Der Build erzeugt den Worker unter `dist/server/index.js`. `TEVE_FEED_FILE` kann bei lokaler Entwicklung auf eine heruntergeladene XMLTV-Gzip-Datei zeigen.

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
