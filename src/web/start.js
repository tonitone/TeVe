import { getFrontend } from './frontend-variants.js';
import { readPreferences } from './preferences.js';

const variant = getFrontend(readPreferences().frontend) ?? getFrontend('react');
location.replace(variant.href + location.hash);
