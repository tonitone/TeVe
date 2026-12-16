import { frontendVariants, getFrontend } from './frontend-variants.js';
import { savePreferences } from './preferences.js';

const select = document.getElementById('frontend-variant');
for (const variant of frontendVariants) select.add(new Option(variant.label, variant.id));
select.value = select.dataset.frontend;
const footer = select.closest('.theme-footer');
footer.hidden = false;

select.form.addEventListener('submit', event => {
  event.preventDefault();
  const variant = getFrontend(select.value);
  if (!variant) return;
  savePreferences({ frontend: variant.id });
  location.assign(variant.href);
});
