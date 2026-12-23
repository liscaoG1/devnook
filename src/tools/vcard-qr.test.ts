import { describe, expect, test } from 'vitest';
import { generateVcardQr, buildVcard } from './vcard-qr';
import tool from './vcard-qr';
import { renderQrText } from './qr-generator';
import { defaultOptions } from './types';

describe('buildVcard', () => {
  test('minimal card: only name fields', () => {
    expect(buildVcard('Ada Lovelace', {})).toBe(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:Lovelace;Ada;;;',
        'FN:Ada Lovelace',
        'END:VCARD',
      ].join('\n'),
    );
  });

  test('full card keeps field order ORG, TEL, EMAIL, URL', () => {
    const card = buildVcard('Ada Lovelace', {
      org: 'Analytical Engines Ltd',
      phone: '+44 20 7946 0958',
      email: 'ada@example.com',
      url: 'https://example.com/ada',
    });
    expect(card).toBe(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:Lovelace;Ada;;;',
        'FN:Ada Lovelace',
        'ORG:Analytical Engines Ltd',
        'TEL:+44 20 7946 0958',
        'EMAIL:ada@example.com',
        'URL:https://example.com/ada',
        'END:VCARD',
      ].join('\n'),
    );
  });

  test('three-token name: last token is the family name', () => {
    expect(buildVcard('John Jacob Smith', {})).toContain('N:Smith;John Jacob;;;');
    expect(buildVcard('John Jacob Smith', {})).toContain('FN:John Jacob Smith');
  });

  test('single-token name is the given name', () => {
    expect(buildVcard('Madonna', {})).toContain('N:;Madonna;;;');
    expect(buildVcard('Madonna', {})).toContain('FN:Madonna');
  });

  test('blank optional fields are omitted', () => {
    const card = buildVcard('Ada Lovelace', { org: '  ', phone: '', email: 'ada@example.com' });
    expect(card).not.toContain('ORG:');
    expect(card).not.toContain('TEL:');
    expect(card).not.toContain('URL:');
    expect(card).toContain('EMAIL:ada@example.com');
  });

  test('escapes semicolons, commas and newlines in values', () => {
    const card = buildVcard('Doe, Jane;', {
      org: 'Acme; Inc, Ltd\nParis',
      url: 'https://example.com/a,b',
    });
    expect(card).toContain('FN:Doe\\, Jane\\;');
    expect(card).toContain('N:Jane\\;;Doe\\,;;;');
    expect(card).toContain('ORG:Acme\\; Inc\\, Ltd\\nParis');
    // The colon in a URL is left alone; its comma is escaped per vCard rules.
    expect(card).toContain('URL:https://example.com/a\\,b');
  });

  test('escapes backslashes before other escapes', () => {
    expect(buildVcard('Ada Lovelace', { org: 'A\\B' })).toContain('ORG:A\\\\B');
  });

  test('trims the name and option values', () => {
    const card = buildVcard('  Ada Lovelace  ', { org: '  Acme  ' });
    expect(card).toContain('FN:Ada Lovelace');
    expect(card).toContain('ORG:Acme');
  });
});

describe('generateVcardQr', () => {
  test('output is the QR rendering of the vCard', () => {
    const payload = buildVcard('Ada Lovelace', { email: 'ada@example.com' });
    const result = generateVcardQr('Ada Lovelace', { email: 'ada@example.com' });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toBe(renderQrText(payload));
      expect(/[\u2588\u2584\u2580]/.test(result.output)).toBe(true);
      expect(result.output).not.toContain('\x1b[');
    }
  });

  test('errors on empty name', () => {
    expect(generateVcardQr('   ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('tool metadata: Design category and working sample', async () => {
    expect(tool.id).toBe('vcard-qr');
    expect(tool.category).toBe('Design');
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
    expect(tool.keywords.length).toBeGreaterThan(0);
  });
});
