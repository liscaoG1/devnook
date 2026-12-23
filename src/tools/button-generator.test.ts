import { describe, expect, test } from 'vitest';
import { generateButton } from './button-generator';

function opts(style: string) {
  return { style, color: '#336699', radius: 8, padX: 20, padY: 10 };
}

describe('generateButton', () => {
  test('solid uses the color as background', () => {
    const result = generateButton('', opts('solid'));
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('background: #336699;');
      expect(result.output).toContain('padding: 10px 20px;');
      expect(result.output).toContain('border-radius: 8px;');
    }
  });

  test('outline is transparent with a colored border', () => {
    const result = generateButton('', opts('outline'));
    if (result.status === 'ok') {
      expect(result.output).toContain('background: transparent;');
      expect(result.output).toContain('border: 2px solid #336699;');
    }
  });

  test('soft uses color-mix tint', () => {
    const result = generateButton('', opts('soft'));
    if (result.status === 'ok') expect(result.output).toContain('color-mix(');
  });

  test('invalid color errors', () => {
    expect(generateButton('', { ...opts('solid'), color: 'nope' }).status).toBe('error');
  });
});
