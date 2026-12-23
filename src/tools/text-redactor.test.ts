import { describe, expect, test } from 'vitest';
import { redactText } from './text-redactor';

const all = { emails: true, phones: true, cards: true, ips: true, urls: true, replacement: '█' };

describe('redactText', () => {
  test('blacks out emails, IPs, and URLs', () => {
    const result = redactText('Mail ana@ex.com from 10.0.0.1 or see https://ex.com/a', all);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).not.toContain('ana@ex.com');
    expect(result.output).not.toContain('10.0.0.1');
    expect(result.output).not.toContain('https://');
    expect(result.output).toContain('█');
  });

  test('cards with spaces are redacted as one unit', () => {
    const result = redactText('card 4111 1111 1111 1111 end', all);
    if (result.status === 'ok') {
      expect(result.output).not.toContain('4111');
      expect(result.output).toBe('card █ end');
    }
  });

  test('custom replacement and disabled kinds', () => {
    const result = redactText('ana@ex.com 10.0.0.1', {
      ...all,
      emails: false,
      replacement: '[hidden]',
    });
    if (result.status === 'ok') {
      expect(result.output).toContain('ana@ex.com');
      expect(result.output).toContain('[hidden]');
      expect(result.output).not.toContain('10.0.0.1');
    }
  });

  test('all kinds off errors; empty input errors', () => {
    expect(
      redactText('x', { emails: false, phones: false, cards: false, ips: false, urls: false }).status,
    ).toBe('error');
    expect(redactText('  ', all).status).toBe('error');
  });
});
