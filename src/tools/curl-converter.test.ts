import { describe, expect, test } from 'vitest';
import { convertCurl } from './curl-converter';

const sample = `curl -X POST 'https://api.example.com/items' \\
  -H 'Content-Type: application/json' \\
  --data-raw '{"name":"Ada"}'`;

describe('convertCurl', () => {
  test('converts to fetch', () => {
    const result = convertCurl(sample, { format: 'fetch' });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('fetch("https://api.example.com/items"');
      expect(result.output).toContain('method: "POST"');
      expect(result.output).toContain('"Content-Type": "application/json"');
      expect(result.output).toContain('Ada');
    }
  });

  test('converts to python requests', () => {
    const result = convertCurl(sample, { format: 'python' });
    if (result.status === 'ok') {
      expect(result.output).toContain('requests.request');
      expect(result.output).toContain('"POST"');
    }
  });

  test('bare GET url without flags', () => {
    const result = convertCurl('curl https://ex.com/a?b=1', { format: 'curl' });
    if (result.status === 'ok') expect(result.output).toContain('https://ex.com/a?b=1');
  });

  test('no URL errors; unknown flags warn', () => {
    expect(convertCurl('curl -X POST', { format: 'fetch' }).status).toBe('error');
    const warned = convertCurl('curl --compressed https://ex.com', { format: 'fetch' });
    expect(warned.status).toBe('ok');
    if (warned.status === 'ok') {
      expect(warned.warnings?.join(' ')).toContain('--compressed');
    }
  });

  test('empty input errors', () => {
    expect(convertCurl('  ', { format: 'fetch' }).status).toBe('error');
  });
});
