import { describe, expect, test } from 'vitest';
import { parseAppRoute } from './routes';

const ids = ['json-formatter', 'jwt-inspector'];

describe('parseAppRoute', () => {
  test.each(['', '#', '#/'])('treats %j as home', (hash) => {
    expect(parseAppRoute(hash, ids)).toEqual({ kind: 'home' });
  });

  test.each([
    ['#/all-tools', 'all-tools'],
    ['#/favorites', 'favorites'],
    ['#/recent', 'recent'],
    ['#/pipelines', 'pipelines'],
  ] as const)('resolves %s as the %s view', (hash, kind) => {
    expect(parseAppRoute(hash, ids)).toEqual({ kind });
  });

  test('resolves a known tool id', () => {
    expect(parseAppRoute('#/json-formatter', ids)).toEqual({
      kind: 'tool',
      id: 'json-formatter',
    });
  });

  test('keeps an unknown id so the caller can show a notice', () => {
    expect(parseAppRoute('#/nope', ids)).toEqual({ kind: 'unknown', id: 'nope' });
  });

  test('ignores trailing path, query, and fragments', () => {
    expect(parseAppRoute('#/json-formatter/more?x=1', ids)).toEqual({
      kind: 'tool',
      id: 'json-formatter',
    });
    expect(parseAppRoute('#/all-tools?x=1', ids)).toEqual({ kind: 'all-tools' });
  });

  test('reserved view names win over same-named tools', () => {
    expect(parseAppRoute('#/favorites', ['favorites'])).toEqual({
      kind: 'favorites',
    });
  });
});
