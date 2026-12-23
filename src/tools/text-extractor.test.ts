import { describe, expect, test } from 'vitest';
import { extractText } from './text-extractor';

const all = { emails: true, urls: true, ips: true, numbers: true, dedupe: true };
const sample =
  'User ana@example.com from 192.168.0.1 visited https://example.com/a?x=1 twice: ana@example.com, 192.168.0.1, code 42 and 3.14';

describe('extractText', () => {
  test('extracts each kind with counts, deduped in first-seen order', () => {
    const result = extractText(sample, all);
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Emails (1)\nana@example.com');
      expect(result.output).toContain('URLs (1)\nhttps://example.com/a?x=1');
      expect(result.output).toContain('IP addresses (1)\n192.168.0.1');
      expect(result.output).toContain('42');
      expect(result.output).toContain('3.14');
    }
  });

  test('disabled kinds are omitted entirely', () => {
    const result = extractText(sample, { ...all, emails: false, urls: false });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).not.toContain('Emails');
      expect(result.output).not.toContain('URLs');
      expect(result.output).toContain('IP addresses (1)');
    }
  });

  test('enabled kind with no matches prints a zero-count header', () => {
    const result = extractText('nothing here', all);
    expect(result).toEqual({
      status: 'ok',
      output:
        'Emails (0)\n\nURLs (0)\n\nIP addresses (0)\n\nNumbers (0)\n\nHashtags (0)\n\nMentions (0)\n\nPhone numbers (0)',
    });
  });

  test('dedupe off keeps repeats', () => {
    const result = extractText('a@x.io a@x.io', { ...all, dedupe: false, urls: false, ips: false, numbers: false });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output).toContain('Emails (2)');
  });

  test('invalid IPs are not extracted as IPs', () => {
    const result = extractText('bad 999.1.1.1 here', {
      ...all,
      emails: false,
      urls: false,
      numbers: false,
      hashtags: false,
      mentions: false,
      phones: false,
    });
    expect(result).toEqual({ status: 'ok', output: 'IP addresses (0)' });
  });

  test('extracts hashtags, mentions, and phone numbers', () => {
    const text =
      'ping @ana about #launch — mail ana@ex.com or call +1 (555) 123-4567 today';
    const result = extractText(text, { ...all, emails: true });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('Hashtags (1)\n#launch');
    expect(result.output).toContain('Mentions (1)\n@ana');
    expect(result.output).toContain('+1 (555) 123-4567');
    // email handle is not double-counted as a mention
    const mentionsSection = result.output.split('Mentions (1)\n')[1]?.split('\n')[0];
    expect(mentionsSection).toBe('@ana');
  });

  test('empty input errors', () => {
    expect(extractText('  ', all)).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
