import { readPreferences, savePreferences } from './preferences.js';

export const sizes = [100, 112.5, 125, 150, 200];
export const defaults = { textSize: 100, contrast: false, contrastLevel: 'standard', reduceMotion: false, focus: false, largeTargets: false };

export function loadOptions() {
  const saved = readPreferences().accessibility;
  const contrastLevel = ['standard', 'high', 'max'].includes(saved?.contrastLevel)
    ? saved.contrastLevel : saved?.contrast === true ? 'high' : 'standard';
  return {
    ...defaults, textSize: sizes.includes(saved?.textSize) ? saved.textSize : 100,
    contrastLevel, contrast: contrastLevel !== 'standard',
    reduceMotion: saved?.reduceMotion === true, focus: saved?.focus === true,
    largeTargets: saved?.largeTargets === true,
  };
}

export function applyAccessibility(options = loadOptions()) {
  const root = document.documentElement;
  if (options.textSize === 100) root.style.removeProperty('font-size');
  else root.style.fontSize = options.textSize + '%';
  root.toggleAttribute('data-teve-contrast', options.contrastLevel !== 'standard');
  root.toggleAttribute('data-teve-max-contrast', options.contrastLevel === 'max');
  root.toggleAttribute('data-teve-reduce-motion', options.reduceMotion);
  root.toggleAttribute('data-teve-focus', options.focus);
  root.toggleAttribute('data-teve-large-targets', options.largeTargets);
}

export function saveAccessibility(options) {
  savePreferences({ accessibility: { ...options, contrast: options.contrastLevel !== 'standard' } });
  applyAccessibility(options);
}
