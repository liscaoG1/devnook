import { describe, expect, test } from 'vitest';
import { buildUtm } from './utm-builder';

describe('buildUtm', () => {
  test('appends utm params to a URL', () => {
    const result = buildUtm('https://ex.com/landing', {
      source: 'newsletter',
      medium: 'email',
      campaign: 'spring sale',
      term: '',
      content: '',
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('utm_source=newsletter');
      expect(result.output).toContain('utm_medium=email');
      expect(result.output).toContain('utm_campaign=spring+sale');
      expect(result.output).not.toContain('utm_term');
    }
  });

  test('replaces existing utm values and preserves others + fragment', () => {
    const result = buildUtm('https://ex.com/?utm_source=old&id=3#top', {
      source: 'new',
      medium: '',
      campaign: '',
      term: '',
      content: '',
    });
    if (result.status === 'ok') {
      expect(result.output).toContain('utm_source=new');
      expect(result.output).not.toContain('old');
      expect(result.output).toContain('id=3');
      expect(result.output).toContain('#top');
    }
  });

  test('invalid URL and empty input error', () => {
    expect(buildUtm('nope', { source: 'x' }).status).toBe('error');
    expect(buildUtm('  ', { source: 'x' }).status).toBe('error');
  });
});
