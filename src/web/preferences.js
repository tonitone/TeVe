const key = 'TeVe-preferences-v1';
const legacyKey = 'fernsehblick-preferences-v1';
const colorModes = ['system', 'light', 'dark'];

// Append migrations here. Delete only the fields whose meaning changed.
const migrations = [
  (preferences) => {
    if (!colorModes.includes(preferences.mode) && colorModes.includes(preferences.theme)) {
      preferences.mode = preferences.theme;
    }
    delete preferences.theme;
  },
  (preferences) => {
    if (preferences.frontend === 'bootstrap') preferences.frontend = 'react';
  },
  (preferences) => {
    if (preferences.frontend !== 'ux-01') preferences.frontend = 'ux-01';
    if (preferences.view === 'cards' && !preferences.flowView) preferences.flowView = 'cards';
  },
  (preferences) => {
    if (preferences.filter === 'sport') preferences.filter = 'mensSport';
  },
  (preferences) => {
    // The old 'current' mode already changed between list and timeline.
    if (preferences.flowView === 'current') preferences.flowView = 'auto';
    if (preferences.flowView === 'cards') preferences.flowCompactView = 'cards';
  },
];

export function readPreferences() {
  let preferences;
  try {
    preferences = JSON.parse(localStorage.getItem(key) ?? localStorage.getItem(legacyKey));
  } catch {
    return {};
  }
  if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) return {};
  const version = Number.isSafeInteger(preferences.version) && preferences.version >= 0 ? preferences.version : 0;
  if (version < migrations.length) {
    for (const migrate of migrations.slice(version)) migrate(preferences);
    preferences.version = migrations.length;
    try { localStorage.setItem(key, JSON.stringify(preferences)); } catch { /* Use the migrated values in memory. */ }
  }
  return preferences;
}

export function savePreferences(changes) {
  try {
    const preferences = readPreferences();
    localStorage.setItem(key, JSON.stringify({
      ...preferences,
      ...changes,
      version: Math.max(preferences.version ?? 0, migrations.length),
    }));
  } catch { /* The active interface keeps the choice in memory. */ }
}
