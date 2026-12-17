import { installAccessibility } from './accessibility.js';
import { frontendVariants, getFrontend } from './frontend-variants.js';
import { savePreferences } from './preferences.js';

const select = document.getElementById('frontend-variant');
const frontend = select.dataset.frontend;
const isUx = frontend === 'react' && new URLSearchParams(location.search).get('theme') === 'ux-01';
const active = isUx ? 'ux-01' : frontend;
for (const variant of frontendVariants) select.add(new Option(variant.label, variant.id));
select.value = active;
const footer = select.closest('.theme-footer');
installAccessibility(footer);
footer.hidden = false;

select.form.addEventListener('submit', event => {
  event.preventDefault();
  const variant = getFrontend(select.value);
  if (!variant) return;
  savePreferences({ frontend: variant.id });
  location.assign(variant.href);
});
