import { describe, expect, test } from 'vitest';
import { randomColors } from './random-color';

describe('randomColors', () => {
  test('hex format lines', () => {
    const result = randomColors('', { count: 5, format: 'hex' });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const lines = result.output.split('\n');
    expect(lines).toHaveLength(5);
    for (const line of lines) expect(line).toMatch(/^#[0-9A-F]{6}$/);
  });

  test('rgb and hsl formats', () => {
    const rgb = randomColors('', { count: 3, format: 'rgb' });
    if (rgb.status === 'ok') expect(rgb.output).toMatch(/^rgb\(\d+, \d+, \d+\)$/m);
    const hsl = randomColors('', { count: 3, format: 'hsl' });
    if (hsl.status === 'ok') expect(hsl.output).toMatch(/^hsl\(\d+, \d+%, \d+%\)$/m);
  });
});
