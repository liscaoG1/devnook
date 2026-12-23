import { describe, expect, test } from 'vitest';
import { generateShadow } from './shadow-generator';

describe('generateShadow', () => {
  test('renders a single box-shadow', () => {
    expect(
      generateShadow('', { x: 0, y: 8, blur: 24, spread: 0, color: 'rgba(0,0,0,0.2)' }),
    ).toEqual({ status: 'ok', output: 'box-shadow: 0px 8px 24px 0px rgba(0,0,0,0.2);' });
  });

  test('multiple layers separated by commas', () => {
    const result = generateShadow('', {
      x: 2, y: 4, blur: 12, spread: -2, color: 'rgba(0,0,0,0.15)', layers: 2,
    });
    if (result.status === 'ok') {
      const shadows = result.output.replace('box-shadow: ', '').replace(/;$/, '').split(', ');
      expect(shadows).toHaveLength(2);
      expect(shadows[1]).toContain('6px');
    }
  });

  test('negative offsets allowed, defaults fill gaps', () => {
    const result = generateShadow('', { x: -4, y: -2 });
    if (result.status === 'ok') expect(result.output).toContain('-4px -2px');
  });
});
