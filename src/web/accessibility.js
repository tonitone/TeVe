import { readPreferences, savePreferences } from './preferences.js';

const sizes = [100, 112.5, 125, 150, 200];
const defaults = { textSize: 100, contrast: false, reduceMotion: false, focus: false };
const root = document.documentElement;

function loadOptions() {
  const saved = readPreferences().accessibility;
  return {
    textSize: sizes.includes(saved?.textSize) ? saved.textSize : defaults.textSize,
    contrast: saved?.contrast === true,
    reduceMotion: saved?.reduceMotion === true,
    focus: saved?.focus === true,
  };
}

export function installAccessibility(footer) {
  let options = loadOptions();
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Barrierefreiheit';
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', 'accessibility-dialog');

  const dialog = document.createElement('dialog');
  dialog.id = 'accessibility-dialog';
  dialog.setAttribute('aria-labelledby', 'accessibility-title');
  dialog.innerHTML = `
    <h2 id="accessibility-title">Barrierefreiheit</h2>
    <div class="accessibility-options">
      <label for="accessibility-text-size">Schriftgröße</label>
      <select id="accessibility-text-size" name="textSize" autofocus></select>
      <label><input type="checkbox" name="contrast"> Hoher Kontrast</label>
      <label><input type="checkbox" name="reduceMotion"> Bewegung reduzieren</label>
      <label><input type="checkbox" name="focus"> Tastaturfokus hervorheben</label>
    </div>
    <form method="dialog" class="accessibility-actions">
      <button type="button" class="accessibility-reset">Zurücksetzen</button>
      <button type="submit">Schließen</button>
    </form>`;

  const size = dialog.querySelector('select');
  const switches = dialog.querySelectorAll('input');
  const format = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 1 });
  for (const value of sizes) size.add(new Option(format.format(value / 100), value));

  function apply() {
    size.value = options.textSize;
    for (const input of switches) input.checked = options[input.name];
    if (options.textSize === 100) root.style.removeProperty('font-size');
    else root.style.fontSize = options.textSize + '%';
    root.toggleAttribute('data-teve-contrast', options.contrast);
    root.toggleAttribute('data-teve-reduce-motion', options.reduceMotion);
    root.toggleAttribute('data-teve-focus', options.focus);
  }

  function update(changes) {
    options = { ...options, ...changes };
    savePreferences({ accessibility: options });
    apply();
  }

  dialog.addEventListener('change', event => {
    const input = event.target;
    update({ [input.name]: input === size ? Number(size.value) : input.checked });
  });
  dialog.querySelector('.accessibility-reset').addEventListener('click', () => update(defaults));
  button.addEventListener('click', () => dialog.showModal());
  dialog.addEventListener('close', () => button.focus({ preventScroll: true }));
  footer.prepend(button);
  document.body.append(dialog);
  apply();
}
