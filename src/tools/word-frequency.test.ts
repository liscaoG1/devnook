import { describe, expect, test } from 'vitest';
import { wordFrequency } from './word-frequency';

describe('wordFrequency', () => {
  test('counts words sorted descending, case-insensitive', () => {
    const result = wordFrequency('the cat and the dog and the hat', {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      const lines = result.output.split('\n');
      expect(lines[0]).toBe('the ×3');
      expect(lines).toContain('and ×2');
    }
  });

  test('finds repeated phrases and adjacent duplicates', () => {
    const result = wordFrequency('the the quick brown fox jumps over the lazy dog the quick brown fox', {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('quick brown fox');
      expect(result.output).toContain('\nthe the');
    }
  });

  test('punctuation is stripped from words', () => {
    const result = wordFrequency('Hello, hello! HELLO.', {});
    if (result.status === 'ok') expect(result.output.split('\n')[0]).toBe('hello ×3');
  });

  test('empty input errors', () => {
    expect(wordFrequency('  ', {}).status).toBe('error');
  });

  test('orders longer repeated phrases before shorter ones without splitting inside sort', () => {
    const result = wordFrequency('a b c d x a b c d y a b', {});
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const repeatedBlock = result.output.split('Repeated phrases:\n')[1] ?? '';
    const lines = repeatedBlock.split('\n');
    expect(lines[0]).toBe('a b c d ×2');
    expect(lines).toContain('a b ×3');
    expect(lines.indexOf('a b c d ×2')).toBeLessThan(lines.indexOf('a b ×3'));
    expect(lines.indexOf('a b ×3')).toBeLessThan(lines.indexOf('c d ×2'));
  });
});
