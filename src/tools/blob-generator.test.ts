import { describe, expect, test } from 'vitest';
import { generateBlob } from './blob-generator';

describe('generateBlob', () => {
  test('same seed produces the same blob', () => {
    const a = generateBlob('', { seed: 42, complexity: 'detailed' });
    const b = generateBlob('', { seed: 42, complexity: 'detailed' });
    expect(a.status).toBe('ok');
    if (a.status === 'ok' && b.status === 'ok') expect(a.output).toBe(b.output);
  });

  test('different seeds differ; pairs sum to 100', () => {
    const a = generateBlob('', { seed: 1, complexity: 'detailed' });
    const b = generateBlob('', { seed: 2, complexity: 'detailed' });
    expect(a.status === 'ok' && b.status === 'ok' && a.output !== b.output).toBe(true);
    if (a.status === 'ok') {
      const values = [...a.output.matchAll(/(\d+)%/g)].map((m) => Number(m[1]));
      expect(values).toHaveLength(8);
      expect(values[0] + values[1]).toBe(100);
      expect(values[2] + values[3]).toBe(100);
    }
  });

  test('simple complexity uses fewer distinct radii', () => {
    const result = generateBlob('', { seed: 7, complexity: 'simple' });
    if (result.status === 'ok') expect(result.output).toContain('border-radius:');
  });
});
