import { useCallback, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { readPreferences, savePreferences } from '../../web/preferences.js';

export function useMediaQuery(query) {
  const subscribe = useCallback(onChange => {
    const media = matchMedia(query);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches);
}

const modes = ['system', 'light', 'dark'];

// The stylesheet and the EPG read the active scheme from data-light / data-dark on <html>.
export function useColorMode() {
  const [mode, setMode] = useState(() => {
    const saved = readPreferences().mode;
    return modes.includes(saved) ? saved : 'light';
  });
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const dark = mode === 'system' ? systemDark : mode === 'dark';
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-dark', dark);
    document.documentElement.toggleAttribute('data-light', !dark);
  }, [dark]);
  function changeMode(next) {
    setMode(next);
    savePreferences({ mode: next });
  }
  return [mode, changeMode];
}
