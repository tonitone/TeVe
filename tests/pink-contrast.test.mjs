import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

function luminance(hex) {
  const values = hex.slice(1).match(/.{2}/g).map(channel => parseInt(channel, 16) / 255);
  const linear = values.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

test('Beerenpink text colors meet the WCAG AAA contrast threshold', async t => {
  const css = await readFile(new URL('../src/web/programme.css', import.meta.url), 'utf8');
  const [, theme] = css.match(/\[data-teve-theme="pink"\] \{([^}]+)\}/);
  const tokens = new Map([...theme.matchAll(/--bs-([\w-]+):\s*([^;]+);/g)]
    .map(([, token, value]) => [token, value.trim()]));

  for (const [mode, index] of [['light', 1], ['dark', 2]]) {
    await t.test(mode, () => {
      function color(token) {
        const value = tokens.get(token);
        const alias = value?.match(/^var\(--bs-([\w-]+)\)$/);
        if (alias) return color(alias[1]);
        const pair = value?.match(/^light-dark\((#[\da-f]+), (#[\da-f]+)\)$/i);
        const hex = pair ? pair[index] : value;
        assert.match(hex, /^#(?:[\da-f]{3}|[\da-f]{6})$/i, token);
        return hex.length === 4 ? '#' + [...hex.slice(1)].map(char => char.repeat(2)).join('') : hex;
      }

      function check(foreground, background, minimum = 7) {
        const fg = luminance(color(foreground));
        const bg = luminance(color(background));
        const contrast = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        assert.ok(contrast >= minimum, `${foreground} on ${background}: ${contrast.toFixed(2)}:1`);
      }

      const surfaces = ['bg-body', 'bg-1', 'bg-2', 'bg-3', 'bg-4'];
      for (const surface of surfaces) {
        for (const foreground of ['fg-body', 'fg-1', 'fg-2', 'fg-3']) check(foreground, surface);
        check('primary-focus-ring', surface, 3);
        check('border-color', surface, 3);
      }
      for (const role of ['primary', 'secondary', 'accent', 'info', 'warning', 'success', 'danger']) {
        check(`${role}-contrast`, `${role}-bg`);
        for (const surface of [...surfaces, `${role}-bg-subtle`, `${role}-bg-muted`]) {
          check(`${role}-fg`, surface);
          check(`${role}-fg-emphasis`, surface);
        }
      }
    });
  }
});
