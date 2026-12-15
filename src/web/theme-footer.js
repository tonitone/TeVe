import { frontendVariants, getFrontend, getRasterTheme } from './frontend-variants.js';
import { savePreferences } from './preferences.js';

const select = document.getElementById('frontend-variant');
const active = select.dataset.frontend === 'raster' ? getRasterTheme() : select.dataset.frontend;
for (const variant of frontendVariants) select.add(new Option(variant.label, variant.id));
select.value = active;
const footer = select.closest('.theme-footer');
footer.hidden = false;

select.form.addEventListener('submit', event => {
  event.preventDefault();
  const variant = getFrontend(select.value);
  if (!variant) return;
  savePreferences({ frontend: variant.id });
  if (select.dataset.frontend === 'raster' && variant.href.startsWith('/raster/')) {
    history.replaceState(null, '', variant.href);
    document.documentElement.dataset.theme = variant.id;
  } else {
    location.assign(variant.href);
  }
});
