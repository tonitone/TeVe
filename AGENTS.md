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
  für TV-spezifische Layouts (EPG, Kartenraster, Zeitrad), responsive Abstände
  und nachweislich benötigte Accessibility-Anpassungen.
- Vor der Übernahme neuer Registry-Komponenten deren Quellcode/Diff prüfen;
  TeVe nutzt einzelne Radix-Pakete und Tailwind v4 mit Preflight. Keine
  automatische Überschreibung bestehender UI-Komponenten oder Verlust der
  Accessibility-Einstellungen.
- Änderungen an Standard-Controls im Hell-/Dunkelmodus, mit hohem Kontrast
  und 200 % Schriftgröße sowie im Hoch- und Querformat testen.
