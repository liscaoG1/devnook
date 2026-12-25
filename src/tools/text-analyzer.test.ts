import { describe, expect, test } from 'vitest';
import { analyzeText } from './text-analyzer';

describe('analyzeText', () => {
  test('counts words, sentences, paragraphs, and reading time', () => {
    const result = analyzeText('Hello world. This is a test!\n\nSecond paragraph here.', {});
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('Words: 9');
    expect(result.output).toContain('Sentences: 3');
    expect(result.output).toContain('Paragraphs: 2');
    expect(result.output).toContain('Lines: 3');
    expect(result.output).toContain('Reading time:');
    expect(result.output).toContain('Avg. words / sentence: 3');
  });

  test('empty input errors', () => {
    expect(analyzeText('  ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('handles 150,000 sentences without call-stack overflow', () => {
    const input = 'a. '.repeat(150_000);
    const result = analyzeText(input, {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Sentences: 150000');
      expect(result.output).toContain('Longest sentence: 1 words');
    }
  });
});
