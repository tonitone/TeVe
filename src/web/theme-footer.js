import { applyAccessibility, defaults, loadOptions, saveAccessibility, sizes } from './accessibility.js';
import { frontendVariants, getFrontend } from './frontend-variants.js';
import { readPreferences, savePreferences } from './preferences.js';

const gear = '<svg aria-hidden="true" focusable="false" viewBox="0 0 16 16"><use href="/icons.svg#gear"/></svg>';
const access = '<svg aria-hidden="true" focusable="false" viewBox="0 0 16 16"><path fill="currentColor" d="M8 4.143A1.071 1.071 0 1 0 8 2a1.071 1.071 0 0 0 0 2.143m-4.668 1.47 3.24.316v2.5l-.323 4.585A.383.383 0 0 0 7 13.14l.826-4.017c.045-.18.301-.18.346 0L9 13.139a.383.383 0 0 0 .752-.125L9.43 8.43v-2.5l3.239-.316a.38.38 0 0 0-.047-.756H3.379a.38.38 0 0 0-.047.756ZM8 0a8 8 0 1 0 0 16A8 8 0 0 0 8 0M1 8a7 7 0 1 1 14 0A7 7 0 0 1 1 8"/></svg>';
const radio = (name, value, label) => `<label class="teve-choice"><input type="radio" name="${name}" value="${value}"><span>${label}</span></label>`;
const check = (name, label) => `<label class="teve-choice"><input type="checkbox" name="${name}"><span>${label}</span></label>`;

class TeveSettings extends HTMLElement {
  connectedCallback() {
    if (this.cleanup) return;
    const variant = this.getAttribute('frontend') || 'react';
    const bootstrap = variant === 'bootstrap';
    let options = loadOptions();
    const appearance = { rounded: true, gradients: false, shadows: false, compact: false, transitions: true, smoothJump: false };
    this.innerHTML = `
      <button type="button" class="teve-header-icon" aria-label="Barrierefreiheit" title="Barrierefreiheit" aria-expanded="false" aria-controls="teve-access-panel">${access}</button>
      <section id="teve-access-panel" class="teve-popover" role="region" aria-label="Barrierefreiheit" hidden>
        <div class="teve-settings-grid">
          <fieldset><legend>Kontrast</legend>
            ${radio('contrastLevel', 'standard', 'Standard')}
            ${radio('contrastLevel', 'high', 'Hoch (AAA-Ziel)')}
            ${radio('contrastLevel', 'max', 'Maximal (10:1-Ziel)')}
          </fieldset>
          <fieldset><legend>Schriftgröße</legend>
            <label class="teve-size-label" for="teve-text-size">Schriftgröße in Prozent</label>
            <select id="teve-text-size" name="textSize">${sizes.map(size => `<option value="${size}">${String(size).replace('.', ',')} %</option>`).join('')}</select>
            <div class="teve-size-actions"><button type="button" data-size="-1" aria-label="Schrift verkleinern">A−</button><button type="button" data-size="1" aria-label="Schrift vergrößern">A+</button></div>
          </fieldset>
        </div>
        <fieldset><legend>Bedienung</legend>
          ${check('reduceMotion', 'Animationen reduzieren')}
          ${check('largeTargets', 'Bedienelemente vergrößern')}
          ${check('focus', 'Tastaturfokus hervorheben')}
        </fieldset>
        <button type="button" class="teve-reset">Einstellungen zurücksetzen</button>
      </section>
      <button type="button" class="teve-header-icon" aria-label="Einstellungen" title="Einstellungen" aria-expanded="false" aria-controls="teve-settings-panel">${gear}</button>
      <section id="teve-settings-panel" class="teve-popover" role="region" aria-label="Einstellungen" hidden>
        <div class="teve-settings-grid">
          <fieldset><legend>Darstellung</legend>
            ${radio('mode', 'system', 'System')}${radio('mode', 'light', 'Hell')}${radio('mode', 'dark', 'Dunkel')}
          </fieldset>
          <fieldset><legend>Theme</legend>
            ${frontendVariants.map(item => radio('frontend', item.id, item.id === 'bootstrap' ? 'Bootstrap' : item.id === 'react' ? 'React' : item.label)).join('')}
          </fieldset>
        </div>
        ${variant === 'shadcn' ? `<fieldset><legend>Akzentfarbe</legend>${radio('accent', 'orange', 'Orange')}${radio('accent', 'green', 'Neongrün')}${radio('accent', 'blue', 'Elektroblau')}${radio('accent', 'violet', 'Violett')}</fieldset>` : ''}
        <fieldset><legend>Sender</legend>${check('showPayTv', 'Pay-TV anzeigen')}</fieldset>
        ${bootstrap ? `<fieldset><legend>Sortierung</legend><label for="teve-sort">Sortieren nach</label><select id="teve-sort" name="sort"><option value="channel">MagentaTV</option><option value="rating">IMDb-Wertung</option></select></fieldset>
        <fieldset><legend>Programm</legend>${Object.entries({ rounded:'Abgerundete Ecken', gradients:'Farbverläufe', shadows:'Schatten', compact:'Kompakte Darstellung', transitions:'Übergänge', smoothJump:'Sanfte Sprünge' }).map(([name,label]) => check(name,label)).join('')}</fieldset>` : ''}
      </section>
      <button type="button" class="teve-header-icon" aria-label="IMDb-Filter" title="IMDb-Filter" aria-expanded="false" aria-controls="teve-imdb-panel">
        <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16"><use href="/icons.svg#star"/></svg>
      </button>
      <section id="teve-imdb-panel" class="teve-popover" role="region" aria-label="IMDb-Filter" hidden>
        <label class="teve-choice"><input id="imdb-only" type="checkbox" name="imdbOnly"><span>Nur mit IMDb</span></label>
      </section>`;
    const accessPanel = this.querySelector('#teve-access-panel');
    const settingsPanel = this.querySelector('#teve-settings-panel');
    const triggers = [...this.querySelectorAll('.teve-header-icon')];
    const imdbPanel = this.querySelector('#teve-imdb-panel');
    const imdb = imdbPanel.querySelector('input');
    const imdbIcon = this.querySelector('[aria-controls="teve-imdb-panel"] use');
    const panels = [accessPanel, settingsPanel, imdbPanel];

    function syncImdb() {
      imdb.checked = readPreferences().imdbOnly === true;
      imdbIcon.setAttribute('href', imdb.checked ? '/icons.svg#star-fill' : '/icons.svg#star');
    }

    function syncAccess() {
      for (const input of accessPanel.querySelectorAll('input, select')) {
        if (input.type === 'radio') input.checked = options[input.name] === input.value;
        else if (input.type === 'checkbox') input.checked = options[input.name];
        else input.value = options[input.name];
      }
      for (const button of accessPanel.querySelectorAll('[data-size]')) {
        button.disabled = !sizes[sizes.indexOf(options.textSize) + Number(button.dataset.size)];
      }
    }
    function syncSettings() {
      const current = { ...appearance, mode: bootstrap ? 'system' : 'light', sort: 'channel', accent: 'orange', ...readPreferences(), frontend: variant };
      for (const input of settingsPanel.querySelectorAll('input, select')) {
        if (input.type === 'radio') input.checked = current[input.name] === input.value;
        else if (input.type === 'checkbox') input.checked = current[input.name] === true;
        else input.value = current[input.name];
      }
    }
    function updateAccess(changes) {
      options = { ...options, ...changes };
      saveAccessibility(options);
      syncAccess();
      positionPanel();
    }
    function positionPanel() {
      panels.forEach((panel, i) => {
        if (panel.hidden) return;
        const bounds = triggers[i].getBoundingClientRect();
        const width = panel.offsetWidth;
        const edge = 8;
        const top = bounds.bottom + 2;
        panel.style.left = Math.max(edge, Math.min(bounds.right - width, innerWidth - width - edge)) + 'px';
        panel.style.top = top + 'px';
        panel.style.maxHeight = Math.max(0, innerHeight - top - edge) + 'px';
      });
    }
    const close = (restoreFocus = false) => {
      panels.forEach((panel, i) => {
        if (!panel.hidden && restoreFocus) triggers[i].focus({ preventScroll: true });
        panel.hidden = true;
        triggers[i].setAttribute('aria-expanded', 'false');
      });
    };
    triggers.forEach((trigger, i) => trigger.addEventListener('click', () => {
      const wasOpen = !panels[i].hidden;
      close();
      if (wasOpen) return;
      if (panels[i] === accessPanel) { options = loadOptions(); syncAccess(); }
      else if (panels[i] === imdbPanel) syncImdb();
      else syncSettings();
      panels[i].hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      positionPanel();
      // Keep focus on the trigger on open; Tab reaches the controls in DOM order.
    }));
    const outside = event => { if (!this.contains(event.target)) close(); };
    const escape = event => {
      if (event.key === 'Escape' && panels.some(panel => !panel.hidden)) { event.stopPropagation(); close(true); }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', positionPanel);
    window.addEventListener('scroll', positionPanel, true);
    accessPanel.addEventListener('change', event => {
      const input = event.target;
      updateAccess({ [input.name]: input.type === 'checkbox' ? input.checked : input.name === 'textSize' ? Number(input.value) : input.value });
    });
    accessPanel.addEventListener('click', event => {
      const button = event.target.closest('[data-size], .teve-reset');
      if (!button) return;
      if (button.matches('.teve-reset')) updateAccess(defaults);
      else {
        const value = sizes[sizes.indexOf(options.textSize) + Number(button.dataset.size)];
        if (value) updateAccess({ textSize: value });
      }
    });
    settingsPanel.addEventListener('change', event => {
      const { name, value, checked, type } = event.target;
      if (name === 'frontend') {
        const next = getFrontend(value);
        if (!next || next.id === variant) return;
        savePreferences({ frontend: value });
        location.assign(next.href);
        return;
      }
      const next = type === 'checkbox' ? checked : value;
      savePreferences({ [name]: next });
      document.dispatchEvent(new CustomEvent('teve-setting', { detail: { name, value: next } }));
    });
    imdb.addEventListener('change', () => {
      const value = imdb.checked;
      savePreferences({ imdbOnly: value });
      imdbIcon.setAttribute('href', value ? '/icons.svg#star-fill' : '/icons.svg#star');
      document.dispatchEvent(new CustomEvent('teve-setting', { detail: { name: 'imdbOnly', value } }));
    });
    syncSettings();
    syncAccess();
    syncImdb();
    applyAccessibility(options);
    this.cleanup = () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', positionPanel);
      window.removeEventListener('scroll', positionPanel, true);
    };
  }
  disconnectedCallback() { this.cleanup?.(); this.cleanup = null; }
}

applyAccessibility();
customElements.define('teve-settings', TeveSettings);
