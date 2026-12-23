import { describe, expect, test } from 'vitest';
import { pickRandom } from './random-picker';

describe('pickRandom', () => {
  test('picks the requested count without repetition', () => {
    const result = pickRandom('ana\nbo\ncy\ndee', { count: 2 });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const picked = result.output.split('\n');
    expect(picked).toHaveLength(2);
    expect(new Set(picked).size).toBe(2);
    for (const line of picked) expect(['ana', 'bo', 'cy', 'dee']).toContain(line);
  });

  test('count larger than lines clamps with warning', () => {
    const result = pickRandom('a\nb', { count: 10 });
    if (result.status === 'ok') {
      expect(result.output.split('\n')).toHaveLength(2);
      expect(result.warnings?.join(' ')).toContain('clamped');
    }
  });

  test('blank lines are ignored; empty input errors', () => {
    expect(pickRandom('\n\na\n\nb\n\n', { count: 1 }).status).toBe('ok');
    expect(pickRandom('  ', { count: 1 }).status).toBe('error');
  });
});
