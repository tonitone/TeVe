import { defaultFrontend, getFrontend } from './frontend-variants.js';
import { readPreferences } from './preferences.js';

const variant = getFrontend(readPreferences().frontend) ?? defaultFrontend;
location.replace(variant.href + location.hash);
