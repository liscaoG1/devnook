import { describe, expect, test } from 'vitest';
import { convertIni } from './ini-json';

describe('convertIni', () => {
  test('parses sections, comments, and duplicate keys (last wins)', () => {
    const input = '; comment\n[server]\nhost = localhost\nport = 8080\nport = 9090\n# another\ndebug = true';
    expect(convertIni(input, { direction: 'ini-to-json' })).toEqual({
      status: 'ok',
      output:
        '{\n  "server": {\n    "host": "localhost",\n    "port": 9090,\n    "debug": true\n  }\n}',
    });
  });

  test('top-level keys before any section', () => {
    const result = convertIni('title = hi\n[sec]\nx = 1', {
      direction: 'ini-to-json',
    });
    if (result.status === 'ok') {
      expect(result.output).toContain('"title": "hi"');
      expect(result.output).toContain('"sec"');
    }
  });

  test('serializes JSON back to INI with sections', () => {
    const result = convertIni('{"server":{"host":"localhost","port":8080},"title":"hi"}', {
      direction: 'json-to-ini',
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('title = hi');
      expect(result.output).toContain('[server]');
      expect(result.output).toContain('port = 8080');
    }
  });

  test('malformed line errors with line number', () => {
    const result = convertIni('[a]\nbroken line', { direction: 'ini-to-json' });
    expect(result.status).toBe('error');
    if (result.status === 'error') expect(result.error.line).toBe(2);
  });

  test('empty input errors', () => {
    expect(convertIni('  ', { direction: 'ini-to-json' })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('does not pollute Object.prototype on [__proto__] section or key', () => {
    const result = convertIni('[__proto__]\npolluted = yes\n__proto__ = nested', {
      direction: 'ini-to-json',
    });
    expect(result.status).toBe('ok');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    if (result.status === 'ok') {
      expect(result.output).toContain('"__proto__"');
      expect(result.output).toContain('"polluted": "yes"');
    }
  });
});
