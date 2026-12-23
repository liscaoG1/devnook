import { describe, expect, test } from 'vitest';
import { convertTomlJson } from './toml-json';

describe('convertTomlJson', () => {
  test('converts TOML to JSON', () => {
    const result = convertTomlJson('[server]\nhost = "localhost"\nport = 8080', {
      direction: 'toml-to-json',
    });
    expect(result).toEqual({
      status: 'ok',
      output:
        '{\n  "server": {\n    "host": "localhost",\n    "port": 8080\n  }\n}',
    });
  });

  test('converts JSON to TOML', () => {
    const result = convertTomlJson('{"server":{"host":"localhost","port":8080}}', {
      direction: 'json-to-toml',
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('[server]');
      expect(result.output).toContain('host = "localhost"');
      expect(result.output).toContain('port = 8080');
    }
  });

  test('invalid TOML errors with line info', () => {
    const result = convertTomlJson('bad = ', { direction: 'toml-to-json' });
    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.error.line).toBeGreaterThanOrEqual(1);
    }
  });

  test('invalid JSON errors in json-to-toml direction', () => {
    expect(
      convertTomlJson('{bad', { direction: 'json-to-toml' }).status,
    ).toBe('error');
  });

  test('empty input errors', () => {
    expect(convertTomlJson('  ', { direction: 'toml-to-json' })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
