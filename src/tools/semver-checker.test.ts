import { describe, expect, test } from 'vitest';
import { checkSemver } from './semver-checker';

describe('checkSemver compare', () => {
  test('reports less-than for older input', () => {
    expect(checkSemver('1.2.3', { mode: 'compare' }, '1.2.4')).toEqual({
      status: 'ok',
      output: '1.2.3 < 1.2.4',
    });
  });

  test('prerelease is less than release', () => {
    const result = checkSemver('1.0.0-alpha', { mode: 'compare' }, '1.0.0');
    expect(result).toEqual({ status: 'ok', output: '1.0.0-alpha < 1.0.0' });
  });

  test('leading v is accepted and normalized', () => {
    expect(checkSemver('v1.2.3', { mode: 'compare' }, '1.2.3')).toEqual({
      status: 'ok',
      output: '1.2.3 = 1.2.3',
    });
  });

  test('build metadata does not affect precedence', () => {
    const result = checkSemver('1.0.0+build5', { mode: 'compare' }, '1.0.0');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output).toContain(' = ');
  });

  test('invalid version errors', () => {
    expect(checkSemver('1.2', { mode: 'compare' }, '1.2.3').status).toBe('error');
    expect(checkSemver('01.2.3', { mode: 'compare' }, '1.2.3').status).toBe('error');
  });

  test('missing secondary in compare mode errors', () => {
    expect(checkSemver('1.2.3', { mode: 'compare' }, undefined).status).toBe('error');
  });
});

describe('checkSemver validate', () => {
  test('reports per-line verdicts', () => {
    const result = checkSemver('1.2.3\nnope\nv2.0.0', { mode: 'validate' });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('1.2.3 — valid');
      expect(result.output).toContain('nope — invalid');
      expect(result.output).toContain('2.0.0 — valid');
    }
  });
});

describe('checkSemver sort', () => {
  test('sorts ascending and descending', () => {
    const input = '1.10.0\n1.2.3\n1.2.10';
    const asc = checkSemver(input, { mode: 'sort', descending: false });
    expect(asc).toEqual({ status: 'ok', output: '1.2.3\n1.2.10\n1.10.0' });
    const desc = checkSemver(input, { mode: 'sort', descending: true });
    expect(desc).toEqual({ status: 'ok', output: '1.10.0\n1.2.10\n1.2.3' });
  });

  test('invalid lines warn and stay last', () => {
    const result = checkSemver('bad\n2.0.0\n1.0.0', { mode: 'sort', descending: false });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toBe('1.0.0\n2.0.0\nbad');
      expect(result.warnings?.join(' ')).toContain('bad');
    }
  });

  test('empty input errors', () => {
    expect(checkSemver('  ', { mode: 'validate' }).status).toBe('error');
  });
});
