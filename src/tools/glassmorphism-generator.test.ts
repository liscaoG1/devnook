import { describe, expect, test } from 'vitest';
import { generateGlass } from './glassmorphism-generator';

describe('generateGlass', () => {
  test('renders frosted glass snippet', () => {
    expect(
      generateGlass('', { blur: 12, bgColor: '#ffffff', bgAlpha: 25, borderAlpha: 30 }),
    ).toEqual({
      status: 'ok',
      output:
        'background: rgba(255, 255, 255, 0.25);\nbackdrop-filter: blur(12px);\nborder: 1px solid rgba(255, 255, 255, 0.3);',
    });
  });

  test('hex colors convert to rgb components', () => {
    const result = generateGlass('', { blur: 8, bgColor: '#336699', bgAlpha: 40, borderAlpha: 50 });
    if (result.status === 'ok') {
      expect(result.output).toContain('rgba(51, 102, 153, 0.4)');
    }
  });
});
