# TeVe

Verwende für GitHub-Aufgaben in diesem Projekt standardmäßig das Repository `tonitone/TeVe`, sofern kein anderes Repository genannt wird.

## Conventional Commits

Verwende für neue Commit-Titel das Format `<typ>(<bereich>): <beschreibung>`. Der Bereich ist optional. Wähle den Typ passend zur Änderung, zum Beispiel `feat` für neue Funktionen, `fix` für Fehlerkorrekturen, `docs` für Dokumentation oder `test` für Tests.

Beispiele

- `feat(theme): add Beerenpink color mode`
- `fix(table): fit programme rows on narrow screens`
- `docs: document theme contrast ratios`

## Flow UI / shadcn

- Für generische UI-Komponenten zuerst den offiziellen shadcn/ui-MCP-Server
  (`.codex/config.toml`) oder die Registry unter https://ui.shadcn.com prüfen.
  Verwende die Nova-Komponenten (Radix, `radix-nova`) in `src/lab/react/ui/` und Lucide-Icons.
- Einstellungen, Filter, Ansicht, Dialoge und Barrierefreiheit sollen die
  gleichen shadcn-Komponenten und semantischen Tokens verwenden. Keine parallelen
  selbstgebauten Varianten für Standard-Controls.
- Farben, Typografie, Radien, Fokus und Zustände über die bestehenden
  semantischen Tokens in `src/lab/react/shadcn.css` steuern. Eigenes CSS nur
  für TV-spezifische Layouts (EPG, Kartenraster), responsive Abstände
  und nachweislich benötigte Accessibility-Anpassungen.
- Vor der Übernahme neuer Registry-Komponenten deren Quellcode/Diff prüfen;
  TeVe nutzt einzelne Radix-Pakete und Tailwind v4 mit Preflight. Keine
  automatische Überschreibung bestehender UI-Komponenten oder Verlust der
  Accessibility-Einstellungen.
- Änderungen an Standard-Controls im Hell-/Dunkelmodus, mit hohem Kontrast
  und 200 % Schriftgröße sowie im Hoch- und Querformat testen.

## Rollout

Gilt nur für die Automatisierung, die TeVe nach einem Merge auf ChatGPT Sites veröffentlicht.

- Baue in einem sauberen, unveränderten Checkout des neuesten Commits auf `main`. Kopiere die Dateien vor dem Build nicht in ein anderes Repository, sonst kennt der Build seinen Commit nicht.
- Melde den Fortschritt aus diesem Checkout an ReleaseOps:
  1. vor `npm ci`: `node scripts/report-rollout.mjs building`
  2. nach erfolgreichem `npm run build`, bevor du die Version speicherst und veröffentlichst: `node scripts/report-rollout.mjs deploying`
  3. sobald der Deployment-Status den Erfolg bestätigt: `node scripts/report-rollout.mjs deployed`
  4. wenn ein Schritt scheitert: `node scripts/report-rollout.mjs failed "<Fehler in einem Satz>"`. Der Status ist öffentlich, also ohne Geheimnisse und persönliche Daten.
- Eine fehlgeschlagene Meldung gibt nur eine Warnung aus. Setze den Rollout dann fort.
