import { describe, expect, test } from 'vitest';
import tool, { inspectUserAgent, parseUserAgent } from './user-agent';

const output = (input: string): string => {
  const result = inspectUserAgent(input, {});
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('parseUserAgent', () => {
  test('parses desktop Chrome on Windows', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    expect(parseUserAgent(ua)).toEqual({
      browser: 'Chrome',
      browserVersion: '131.0.0.0',
      os: 'Windows 10',
      device: 'desktop',
      bot: false,
    });
    expect(output(ua)).toBe(
      'Browser: Chrome 131.0.0.0\nOS: Windows 10\nDevice: desktop\nBot: false',
    );
  });

  test('Edge wins over Chrome', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.86';
    expect(parseUserAgent(ua).browser).toBe('Edge');
    expect(parseUserAgent(ua).browserVersion).toBe('131.0.2903.86');
  });

  test('Opera wins over Chrome', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 OPR/106.0.0.0';
    expect(parseUserAgent(ua).browser).toBe('Opera');
    expect(parseUserAgent(ua).browserVersion).toBe('106.0.0.0');
  });

  test('parses Chromium', () => {
    const ua =
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chromium/131.0.0.0 Safari/537.36';
    expect(parseUserAgent(ua).browser).toBe('Chromium');
    expect(parseUserAgent(ua).os).toBe('Linux');
  });

  test('parses Firefox on Linux', () => {
    const ua =
      'Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0';
    expect(parseUserAgent(ua)).toEqual({
      browser: 'Firefox',
      browserVersion: '121.0',
      os: 'Linux',
      device: 'desktop',
      bot: false,
    });
  });

  test('parses Safari on macOS using the Version token', () => {
    const ua =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15';
    expect(parseUserAgent(ua)).toEqual({
      browser: 'Safari',
      browserVersion: '17.2',
      os: 'macOS 10.15.7',
      device: 'desktop',
      bot: false,
    });
  });

  test('parses mobile Chrome on Android', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
    expect(parseUserAgent(ua)).toEqual({
      browser: 'Chrome',
      browserVersion: '131.0.0.0',
      os: 'Android 14',
      device: 'mobile',
      bot: false,
    });
  });

  test('parses iPhone Safari as iOS mobile', () => {
    const ua =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
    expect(parseUserAgent(ua)).toEqual({
      browser: 'Safari',
      browserVersion: '17.2',
      os: 'iOS 17.2',
      device: 'mobile',
      bot: false,
    });
  });

  test('parses iPad as a tablet', () => {
    const ua =
      'Mozilla/5.0 (iPad; CPU OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
    const parsed = parseUserAgent(ua);
    expect(parsed.device).toBe('tablet');
    expect(parsed.os).toBe('iOS 17.2');
  });

  test('treats Android without Mobile as a tablet', () => {
    const ua =
      'Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    expect(parseUserAgent(ua).device).toBe('tablet');
    expect(parseUserAgent(ua).os).toBe('Android 13');
  });

  test('flags crawlers as bots', () => {
    const ua =
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
    expect(parseUserAgent(ua)).toEqual({
      browser: 'Unknown',
      browserVersion: '',
      os: 'Unknown',
      device: 'bot',
      bot: true,
    });
    expect(output(ua)).toContain('Bot: true');
  });

  test('flags curl as a bot', () => {
    const parsed = parseUserAgent('curl/8.4.0');
    expect(parsed.bot).toBe(true);
    expect(parsed.device).toBe('bot');
  });

  test('falls back to Unknown for unrecognised strings', () => {
    expect(parseUserAgent('hello there')).toEqual({
      browser: 'Unknown',
      browserVersion: '',
      os: 'Unknown',
      device: 'desktop',
      bot: false,
    });
    expect(output('hello there')).toBe(
      'Browser: Unknown\nOS: Unknown\nDevice: desktop\nBot: false',
    );
  });

  test('errors on empty input', () => {
    expect(inspectUserAgent('   ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});

describe('user-agent tool metadata', () => {
  test('matches the spec', () => {
    expect(tool.id).toBe('user-agent');
    expect(tool.name).toBe('User-Agent Inspector');
    expect(tool.category).toBe('Encode & inspect');
    expect(tool.options).toEqual([]);
    expect(output(tool.sample)).toContain('Browser: Chrome');
  });
});
