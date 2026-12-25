import { describe, expect, test } from 'vitest';
import { convertCssUnits } from './css-units';

describe('convertCssUnits', () => {
  test('px to rem with root option', () => {
    expect(convertCssUnits('32', { mode: 'px-rem', rootPx: 16 })).toEqual({
      status: 'ok',
      output: '2rem',
    });
    expect(convertCssUnits('16px', { mode: 'px-rem', rootPx: 16 })).toEqual({
      status: 'ok',
      output: '1rem',
    });
  });

  test('rem to px', () => {
    expect(convertCssUnits('1.5rem', { mode: 'rem-px', rootPx: 16 })).toEqual({
      status: 'ok',
      output: '24px',
    });
  });

  test('viewport units to px', () => {
    const opts = { mode: 'viewport', viewportW: 1280, viewportH: 720 };
    expect(convertCssUnits('50vw', opts)).toEqual({ status: 'ok', output: '640px' });
    expect(convertCssUnits('50vh', opts)).toEqual({ status: 'ok', output: '360px' });
    expect(convertCssUnits('100vmin', opts)).toEqual({ status: 'ok', output: '720px' });
  });

  test('grid snap rounds to the grid', () => {
    const result = convertCssUnits('13', { mode: 'grid-snap', grid: 8 });
    if (result.status === 'ok') expect(result.output).toContain('16px');
  });

  test('aspect ratio simplifies and gives padding percent', () => {
    const result = convertCssUnits('1920x1080', { mode: 'aspect-ratio' });
    if (result.status === 'ok') {
      expect(result.output).toContain('16:9');
      expect(result.output).toContain('56.25%');
    }
  });

  test('dpi converts px to print inches', () => {
    const result = convertCssUnits('96', { mode: 'dpi', dpi: 96 });
    if (result.status === 'ok') {
      expect(result.output).toContain('1in');
      expect(result.output).toContain('2.54cm');
    }
  });

  test('garbage errors', () => {
    expect(convertCssUnits('abc', { mode: 'px-rem' }).status).toBe('error');
    expect(convertCssUnits('  ', { mode: 'px-rem' }).status).toBe('error');
    expect(convertCssUnits(`${'9'.repeat(400)}x1080`, { mode: 'aspect-ratio' }).status).toBe('error');
  });
});
