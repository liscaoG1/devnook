import { describe, expect, test } from 'vitest';
import { generateLorem, LOREM_WORDS } from './lorem-generator';

describe('generateLorem', () => {
  test('paragraphs mode produces exactly count paragraphs', () => {
    const result = generateLorem('ignored', { mode: 'paragraphs', count: 3 });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output.split('\n\n')).toHaveLength(3);
    }
  });

  test('sentences mode produces exactly count sentences on one block', () => {
    const result = generateLorem('', { mode: 'sentences', count: 5 });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      const sentences = result.output.match(/[^.!?]+[.!?]/g) ?? [];
      expect(sentences).toHaveLength(5);
    }
  });

  test('words mode produces exactly count words', () => {
    const result = generateLorem('', { mode: 'words', count: 7 });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output.trim().split(/\s+/)).toHaveLength(7);
    }
  });

  test('all generated words come from the built-in list', () => {
    const result = generateLorem('', { mode: 'words', count: 50 });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      for (const word of result.output.trim().split(/\s+/)) {
        expect(LOREM_WORDS).toContain(word);
      }
    }
  });

  test('out-of-range count is clamped with a warning', () => {
    const result = generateLorem('', { mode: 'words', count: 5000 });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output.trim().split(/\s+/)).toHaveLength(1000);
      expect(result.warnings?.join(' ')).toContain('clamped');
    }
  });
});
