import { useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import createCache from '@emotion/cache';
import { setNonce } from 'get-nonce';
import { CacheProvider } from '@emotion/react';
import CssBaseline from '@mui/material/CssBaseline';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { readPreferences } from '../../web/preferences.js';
import { defaultFrontend, getFrontend } from '../../web/frontend-variants.js';
import { UxApp } from './ux-app.jsx';
import { applyAccessibility } from '../../web/accessibility.js';
import '../../web/teve-epg.js';
import '../../web/teve-epg.css';
import './app.css';

applyAccessibility();
const savedMode = readPreferences().mode;
const defaultMode = ['system', 'light', 'dark'].includes(savedMode) ? savedMode : 'light';
const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'data' },
  shape: { borderRadius: 10 },
  colorSchemes: {
    light: { palette: { primary: { main: '#242424' }, background: { default: '#fff', paper: '#fff' }, text: { primary: '#171717', secondary: '#484848' } } },
    dark: { palette: { primary: { main: '#e5e5e5' }, background: { default: '#171717', paper: '#171717' }, text: { primary: '#fafafa', secondary: '#d4d4d4' } } },
  },
});
const nonce = document.querySelector('meta[name="csp-nonce"]').content;
// Radix dialogs inject a scroll-lock style element; the CSP only allows it with this nonce.
setNonce(nonce);
const cache = createCache({ key: 'mui', nonce });

function Timeline({ rows, bounds, now, onOpen, anchor, showGaps = false, showRatings = false }) {
  const scroller = useRef(null);
  const [atEnd, setAtEnd] = useState(false);
  useLayoutEffect(() => {
    const element = scroller.current;
    // The EPG reports only the programme; remember which of its buttons was activated.
    let origin = null;
    const remember = event => { origin = event.target.closest('button'); };
    const open = event => onOpen({ ...event.detail, origin });
    const endChange = event => setAtEnd(event.detail);
    element.addEventListener('click', remember, true);
    element.addEventListener('epg-programme-open', open);
    element.addEventListener('epg-end-change', endChange);
    return () => {
      element.removeEventListener('click', remember, true);
      element.removeEventListener('epg-programme-open', open);
      element.removeEventListener('epg-end-change', endChange);
    };
  }, [onOpen]);
  useLayoutEffect(() => {
    scroller.current.configure({ rows, bounds, now, anchor, showGaps, showRatings });
  }, [rows, bounds, now, anchor, showGaps, showRatings]);
  return <>
    <teve-epg ref={scroller} class="timeline-scroll" />
    {atEnd && <p role="status">Ende der verfügbaren Programmdaten</p>}
  </>;
}

// React themes register their root component here and their route in frontend-variants.js.
const themeComponents = { 'ux-01': UxApp };
const variant = getFrontend(new URLSearchParams(location.search).get('theme')) ?? defaultFrontend;
const Component = themeComponents[variant.id] ?? themeComponents[defaultFrontend.id];
const canonical = new URL(variant.href, location.origin);
if (location.pathname !== canonical.pathname || location.search !== canonical.search) {
  canonical.hash = location.hash;
  location.replace(canonical.href);
} else {
  document.title = 'TeVe · ' + variant.label;
  document.documentElement.dataset.teveTheme = variant.id === 'ux-01' ? 'flow' : variant.id;
  createRoot(document.getElementById('root')).render(
    <CacheProvider value={cache}><ThemeProvider theme={theme} defaultMode={defaultMode} storageManager={null}><CssBaseline /><Component Timeline={Timeline} /></ThemeProvider></CacheProvider>,
  );
}
