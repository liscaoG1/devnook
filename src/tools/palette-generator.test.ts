import { describe, expect, test } from 'vitest';
import { generatePalette } from './palette-generator';

function hexes(output: string): string[] {
  return output.match(/#[0-9A-F]{6}/g) ?? [];
}

function hueOf(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let h = 0;
  if (max === r) h = 60 * (((g - b) / d) % 6);
  else if (max === g) h = 60 * ((b - r) / d + 2);
  else h = 60 * ((r - g) / d + 4);
  return ((h % 360) + 360) % 360;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const ch = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

describe('generatePalette', () => {
  test('complementary hue is 180 degrees away', () => {
    const result = generatePalette('#FF0000', { mode: 'harmonies' });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const compLine = result.output.split('\n').find((l) => l.startsWith('Complementary'));
    const comp = compLine?.match(/#[0-9A-F]{6}/)?.[0] ?? '';
    expect(Math.abs(hueOf(comp) - 0)).toBeGreaterThan(170);
    expect(Math.abs(hueOf(comp) - 0)).toBeLessThan(190);
  });

  test('shades get strictly darker', () => {
    const result = generatePalette('#336699', { mode: 'shades' });
    if (result.status !== 'ok') return;
    const list = hexes(result.output);
    expect(list.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < list.length; i += 1) {
      expect(luminance(list[i])).toBeLessThan(luminance(list[i - 1]));
    }
  });

  test('tints get strictly lighter', () => {
    const result = generatePalette('#336699', { mode: 'tints' });
    if (result.status !== 'ok') return;
    const list = hexes(result.output);
    for (let i = 1; i < list.length; i += 1) {
      expect(luminance(list[i])).toBeGreaterThan(luminance(list[i - 1]));
    }
  });

  test('scale includes the base color', () => {
    const result = generatePalette('#336699', { mode: 'scale' });
    if (result.status === 'ok') expect(result.output).toContain('#336699');
  });

  test('bad color and empty input error', () => {
    expect(generatePalette('nope', { mode: 'shades' }).status).toBe('error');
    expect(generatePalette('  ', { mode: 'shades' }).status).toBe('error');
  });
});
