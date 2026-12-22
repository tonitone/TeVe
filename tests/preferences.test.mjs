import assert from 'node:assert/strict';
import test from 'node:test';
import { readPreferences, savePreferences } from '../src/web/preferences.js';

test('legacy sport selection migrates once to Männersport, and new Sport persists', () => {
  const store = new Map([
    ['TeVe-preferences-v1', JSON.stringify({ version: 3, filter: 'sport', imdbOnly: true })],
  ]);
  globalThis.localStorage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  try {
    assert.equal(readPreferences().filter, 'mensSport');
    assert.equal(readPreferences().imdbOnly, true);
    savePreferences({ filter: 'sport' });
    assert.equal(readPreferences().filter, 'sport');
  } finally { delete globalThis.localStorage; }
});

test('legacy Flow view settings retain their meaning after migration', () => {
  let saved = JSON.stringify({ version: 4, flowView: 'current' });
  globalThis.localStorage = { getItem: () => saved, setItem: (_, value) => saved = value };
  try {
    assert.equal(readPreferences().flowView, 'auto');
    saved = JSON.stringify({ version: 4, flowView: 'cards' });
    assert.equal(readPreferences().flowView, 'cards');
    assert.equal(readPreferences().flowCompactView, 'cards');
    savePreferences({ flowView: 'timeline' });
    assert.equal(readPreferences().flowView, 'timeline');
  } finally { delete globalThis.localStorage; }
});
