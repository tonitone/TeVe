import { useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { setNonce } from 'get-nonce';
import { defaultFrontend, getFrontend } from '../../web/frontend-variants.js';
import { UxApp } from './ux-app.jsx';
import { applyAccessibility } from '../../web/accessibility.js';
import '../../web/teve-epg.js';
import '../../web/teve-epg.css';

applyAccessibility();
// Radix dialogs inject a scroll-lock style element; the CSP only allows it with this nonce.
setNonce(document.querySelector('meta[name="csp-nonce"]').content);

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
    {atEnd && <p role="status" className="my-4">Ende der verfügbaren Programmdaten</p>}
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
    <Component Timeline={Timeline} />,
  );
}
