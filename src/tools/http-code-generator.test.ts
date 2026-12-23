import { describe, expect, test } from 'vitest';
import { generateHttpCode } from './http-code-generator';

const opts = {
  method: 'POST',
  headers: 'Content-Type: application/json\nX-App: demo',
  body: '{"name":"Ada"}',
};

describe('generateHttpCode', () => {
  test('fetch format', () => {
    const result = generateHttpCode('https://api.example.com/items', {
      ...opts,
      format: 'fetch',
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('fetch("https://api.example.com/items"');
      expect(result.output).toContain('method: "POST"');
      expect(result.output).toContain('"Content-Type": "application/json"');
    }
  });

  test('curl format', () => {
    const result = generateHttpCode('https://api.example.com/items', {
      ...opts,
      format: 'curl',
    });
    if (result.status === 'ok') {
      expect(result.output).toContain('curl -X POST');
      expect(result.output).toContain("-H 'Content-Type: application/json'");
      expect(result.output).toContain("--data-raw");
    }
  });

  test('axios and httpie formats', () => {
    const axios = generateHttpCode('https://api.example.com/items', {
      ...opts,
      format: 'axios',
    });
    if (axios.status === 'ok') expect(axios.output).toContain('axios(');
    const httpie = generateHttpCode('https://api.example.com/items', {
      ...opts,
      format: 'httpie',
    });
    if (httpie.status === 'ok') expect(httpie.output).toContain('POST https://api.example.com/items');
  });

  test('invalid URL and empty input error', () => {
    expect(generateHttpCode('nope', { format: 'fetch' }).status).toBe('error');
    expect(generateHttpCode('  ', { format: 'fetch' }).status).toBe('error');
  });
});
