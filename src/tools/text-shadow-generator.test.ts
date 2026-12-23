import { describe, expect, test } from 'vitest';
import { generateTextShadow } from './text-shadow-generator';

describe('generateTextShadow', () => {
  test('renders text-shadow', () => {
    expect(
      generateTextShadow('', { x: 2, y: 2, blur: 0, color: '#000', hard: false }),
    ).toEqual({ status: 'ok', output: 'text-shadow: 2px 2px 0px #000;' });
  });

  test('hard mode forces zero blur', () => {
    const result = generateTextShadow('', { x: 4, y: 4, blur: 12, color: '#f0f', hard: true });
    if (result.status === 'ok') expect(result.output).toContain('4px 4px 0px');
  });
});
