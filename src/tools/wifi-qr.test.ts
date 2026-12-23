import { describe, expect, test } from 'vitest';
import { generateWifiQr, buildWifiPayload } from './wifi-qr';
import tool from './wifi-qr';
import { renderQrText } from './qr-generator';
import { defaultOptions } from './types';

describe('buildWifiPayload', () => {
  test('WPA with password', () => {
    expect(buildWifiPayload('HomeWiFi', 'secret', 'WPA', false)).toBe(
      'WIFI:T:WPA;S:HomeWiFi;P:secret;;',
    );
  });

  test('WPA with empty password keeps an empty P field', () => {
    expect(buildWifiPayload('HomeWiFi', '', 'WPA', false)).toBe('WIFI:T:WPA;S:HomeWiFi;P:;;');
  });

  test('hidden network adds H:true', () => {
    expect(buildWifiPayload('HomeWiFi', 'secret', 'WPA', true)).toBe(
      'WIFI:T:WPA;S:HomeWiFi;P:secret;H:true;;',
    );
    expect(buildWifiPayload('HomeWiFi', 'secret', 'WPA', false)).not.toContain('H:');
  });

  test('WEP', () => {
    expect(buildWifiPayload('Cafe', 'abcde', 'WEP', false)).toBe('WIFI:T:WEP;S:Cafe;P:abcde;;');
  });

  test('nopass omits the P field even when a password is supplied', () => {
    expect(buildWifiPayload('Cafe', 'ignored', 'nopass', false)).toBe('WIFI:T:nopass;S:Cafe;;');
    expect(buildWifiPayload('Cafe', '', 'nopass', true)).toBe('WIFI:T:nopass;S:Cafe;H:true;;');
  });

  test('escapes ; , " and backslash in SSID and password', () => {
    expect(buildWifiPayload('a;b,c"d\\e', 'p;w,ith "q" \\', 'WPA', true)).toBe(
      'WIFI:T:WPA;S:a\\;b\\,c\\"d\\\\e;P:p\\;w\\,ith \\"q\\" \\\\;H:true;;',
    );
  });

  test('does not escape colons', () => {
    expect(buildWifiPayload('a:b', 'p:p', 'WPA', false)).toBe('WIFI:T:WPA;S:a:b;P:p:p;;');
  });
});

describe('generateWifiQr', () => {
  test('output is the QR rendering of the payload', async () => {
    const payload = 'WIFI:T:WPA;S:HomeWiFi;P:secret;H:true;;';
    const result = generateWifiQr('HomeWiFi', { password: 'secret', security: 'WPA', hidden: true });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toBe(renderQrText(payload));
      expect(/[\u2588\u2584\u2580]/.test(result.output)).toBe(true);
      expect(result.output).not.toContain('\x1b[');
    }
  });

  test('defaults to WPA, no password, not hidden', () => {
    const result = generateWifiQr('Cafe', {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toBe(renderQrText('WIFI:T:WPA;S:Cafe;P:;;'));
    }
  });

  test('trims the SSID', () => {
    const result = generateWifiQr('  Cafe  ', { security: 'nopass' });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toBe(renderQrText('WIFI:T:nopass;S:Cafe;;'));
    }
  });

  test('errors on empty SSID', () => {
    expect(generateWifiQr('   ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('errors on unknown security type', () => {
    expect(generateWifiQr('Cafe', { security: 'open' }).status).toBe('error');
  });

  test('tool metadata: Design category and working sample', async () => {
    expect(tool.id).toBe('wifi-qr');
    expect(tool.category).toBe('Design');
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
    expect(tool.keywords.length).toBeGreaterThan(0);
  });
});
