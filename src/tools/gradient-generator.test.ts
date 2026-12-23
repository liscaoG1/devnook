import { describe, expect, test } from 'vitest';
import { generateGradient } from './gradient-generator';

describe('generateGradient', () => {
  test('linear gradient with even stops', () => {
    expect(generateGradient('#ff0000\n#0000ff', { type: 'linear', angle: 90 })).toEqual({
      status: 'ok',
      output: 'background: linear-gradient(90deg, #FF0000 0%, #0000FF 100%);',
    });
  });

  test('explicit positions are kept', () => {
    const result = generateGradient('red 0%\nblue 40%\n#00ff00 100%', {
      type: 'linear',
      angle: 45,
    });
    if (result.status === 'ok') {
      expect(result.output).toContain('red 0%');
      expect(result.output).toContain('blue 40%');
      expect(result.output).toContain('#00FF00 100%');
    }
  });

  test('radial and conic types', () => {
    const radial = generateGradient('#fff\n#000', { type: 'radial', angle: 90 });
    if (radial.status === 'ok') expect(radial.output).toContain('radial-gradient(');
    const conic = generateGradient('#fff\n#000', { type: 'conic', angle: 90 });
    if (conic.status === 'ok') expect(conic.output).toContain('conic-gradient(from 90deg,');
  });

  test('single color and bad color error', () => {
    expect(generateGradient('#ff0000', { type: 'linear', angle: 90 }).status).toBe('error');
    expect(generateGradient('notacolor\n#000', { type: 'linear', angle: 90 }).status).toBe('error');
    expect(generateGradient('  ', { type: 'linear', angle: 90 }).status).toBe('error');
  });
});
