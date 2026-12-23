import { describe, expect, test } from 'vitest';
import tool, { simulateColorBlindness } from './color-blindness-simulator';
import type { ToolOptions } from './types';

const run = (input: string, options: ToolOptions) =>
  simulateColorBlindness(input, options);
const ok = (input: string, options: ToolOptions): string => {
  const result = run(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('simulateColorBlindness', () => {
  test('protanopia applies the Machado matrix at severity 1.0', () => {
    expect(ok('#FF0000\n#00FF00', { vision: 'protanopia' })).toBe(
      '#FF0000 → #918E00\n#00FF00 → #6E713E',
    );
  });

  test('deuteranopia, tritanopia, and achromatopsia matrices', () => {
    expect(ok('#FF0000', { vision: 'deuteranopia' })).toBe('#FF0000 → #9FB300');
    expect(ok('#FF0000', { vision: 'tritanopia' })).toBe('#FF0000 → #F20000');
    expect(ok('#FF0000', { vision: 'achromatopsia' })).toBe('#FF0000 → #4C4C4C');
    expect(ok('#00FF00', { vision: 'achromatopsia' })).toBe('#00FF00 → #969696');
  });

  test('white and black are invariant under every vision type', () => {
    for (const vision of [
      'protanopia',
      'deuteranopia',
      'tritanopia',
      'achromatopsia',
    ]) {
      expect(ok('#FFFFFF\n#000000', { vision })).toBe(
        '#FFFFFF → #FFFFFF\n#000000 → #000000',
      );
    }
  });

  test('rgb() input and lowercase hex are normalized to uppercase hex', () => {
    expect(ok('rgb(255, 0, 0)', { vision: 'protanopia' })).toBe(
      '#FF0000 → #918E00',
    );
    expect(ok('#ff0000', { vision: 'protanopia' })).toBe('#FF0000 → #918E00');
  });

  test('alpha is preserved in both original and simulated hex', () => {
    expect(ok('#FF000080', { vision: 'protanopia' })).toBe(
      '#FF000080 → #918E0080',
    );
  });

  test('defaults to protanopia when vision is omitted', () => {
    expect(ok('#FF0000', {})).toBe('#FF0000 → #918E00');
  });

  test('blank lines are ignored', () => {
    expect(ok('\n#FF0000\n\n#000000\n', { vision: 'protanopia' })).toBe(
      '#FF0000 → #918E00\n#000000 → #000000',
    );
  });

  test('errors on empty input', () => {
    const result = run('   ', { vision: 'protanopia' });
    expect(result.status).toBe('error');
    if (result.status === 'error')
      expect(result.error.message).toBe('Input is empty');
  });

  test('errors on an invalid color line and reports it', () => {
    const result = run('#FF0000\nbanana', { vision: 'protanopia' });
    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.error.message).toContain('banana');
      expect(result.error.line).toBe(2);
    }
  });

  test('errors on an unknown vision type', () => {
    const result = run('#FF0000', { vision: 'protanomaly' });
    expect(result.status).toBe('error');
    if (result.status === 'error')
      expect(result.error.message).toContain('protanomaly');
  });
});

describe('color-blindness-simulator tool module', () => {
  test('metadata and options', () => {
    expect(tool.id).toBe('color-blindness-simulator');
    expect(tool.name).toBe('Color Blindness Simulator');
    expect(tool.category).toBe('Design');
    expect(tool.keywords.length).toBeGreaterThan(0);
    const vision = tool.options.find((o) => o.key === 'vision');
    expect(vision?.kind).toBe('select');
    if (vision?.kind === 'select') {
      expect(vision.default).toBe('protanopia');
      expect(vision.choices.map((c) => c.value)).toEqual([
        'protanopia',
        'deuteranopia',
        'tritanopia',
        'achromatopsia',
      ]);
    }
  });
});
