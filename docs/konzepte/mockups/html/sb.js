// injects status bar + island + home indicator; color via data-ink on body
(function(){const ink=document.body.dataset.ink||'#fff';
const sb=document.createElement('div');sb.className='sb';sb.style.color=ink;
sb.innerHTML=`<span>9:41</span><span class="r">
<svg width="19" height="12" viewBox="0 0 19 12" fill="${ink}"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
<svg width="17" height="12" viewBox="0 0 17 12" fill="${ink}"><path d="M8.5 2.4c2.4 0 4.6.9 6.2 2.5l1.2-1.2A10.4 10.4 0 0 0 8.5.7 10.4 10.4 0 0 0 1.1 3.7l1.2 1.2a8.8 8.8 0 0 1 6.2-2.5zm0 3.4c1.5 0 2.8.6 3.8 1.5l1.2-1.2a7 7 0 0 0-10 0l1.2 1.2c1-.9 2.3-1.5 3.8-1.5zm0 3.4c.6 0 1.1.2 1.5.6L8.5 11.3 7 9.8c.4-.4.9-.6 1.5-.6z"/></svg>
<svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="${ink}" opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2" fill="${ink}"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2z" fill="${ink}" opacity=".5"/></svg></span>`;
document.body.appendChild(sb);
const i=document.createElement('div');i.className='island';document.body.appendChild(i);
const h=document.createElement('div');h.className='home';h.style.background=ink;document.body.appendChild(h);})();
