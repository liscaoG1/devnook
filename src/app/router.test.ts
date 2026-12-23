import { describe, expect, it } from 'vitest';
import { parseHashRoute } from './router';

describe('parseHashRoute', () => {
  it('returns empty string for empty hash forms', () => {
    expect(parseHashRoute('')).toBe('');
    expect(parseHashRoute('#')).toBe('');
    expect(parseHashRoute('#/')).toBe('');
  });

  it('returns the tool id from a tool hash', () => {
    expect(parseHashRoute('#/json-formatter')).toBe('json-formatter');
    expect(parseHashRoute('#/jwt-inspector')).toBe('jwt-inspector');
  });

  it('drops unknown trailing junk after the id', () => {
    expect(parseHashRoute('#/json-formatter/extra')).toBe('json-formatter');
    expect(parseHashRoute('#/json-formatter/extra/more')).toBe('json-formatter');
    expect(parseHashRoute('#/json-formatter?ignored=1')).toBe('json-formatter');
  });
});
