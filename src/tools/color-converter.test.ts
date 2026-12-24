import { describe, expect, test } from 'vitest';
import { convertColor } from './color-converter';

describe('convertColor', () => {
  test('converts hex to all formats with hex first by default', () => {
    expect(convertColor('#336699', {})).toEqual({
      status: 'ok',
      output:
        'HEX #336699\nRGB rgb(51, 102, 153)\nHSL hsl(210, 50%, 40%)\nHSV hsv(210, 67%, 60%)',
    });
  });

  test('expands shorthand hex', () => {
    const result = convertColor('#369', {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output).toContain('#336699');
  });

  test('selected format comes first', () => {
    const result = convertColor('#336699', { format: 'rgb' });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output.split('\n')[0]).toBe('RGB rgb(51, 102, 153)');
    }
  });

  test('converts hsl() input to hex', () => {
    const result = convertColor('hsl(120, 100%, 50%)', {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output).toContain('#00FF00');
  });

  test('preserves alpha from hex8', () => {
    const result = convertColor('#336699cc', {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('#336699CC');
      expect(result.output).toContain('rgba(51, 102, 153, 0.8)');
    }
  });

  test('rejects malformed colors', () => {
    for (const bad of [
      '#12',
      'rgb(999,0,0)',
      'notacolor',
      '#xyzxyz',
      'hsl(0, 1..2%, 50%)',
      'hsv(0, 50%, 1..2%)',
      'hsl(1..2, 50%, 50%)',
    ]) {
      expect(convertColor(bad, {}).status).toBe('error');
    }
  });

  test('empty input errors', () => {
    expect(convertColor('  ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
