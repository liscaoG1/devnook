import type { ToolModule, ToolOptions, TransformResult } from './types';
import { renderQrText } from './qr-generator';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

/** Minimal vCard 3.0 value escaping: backslash, semicolon, comma, newlines. */
function escapeVcardValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/**
 * Builds a vCard 3.0 payload. The structured N field is
 * `Family;Given;;;` — with 2+ name tokens the last is the family name and
 * the rest is the given name; a single token is the given name.
 * Blank optional fields are omitted.
 */
export function buildVcard(name: string, options: ToolOptions = {}): string {
  const fullName = name.trim();
  const tokens = fullName.split(/\s+/).filter(Boolean);
  const family = tokens.length >= 2 ? tokens[tokens.length - 1] : '';
  const given =
    tokens.length >= 2 ? tokens.slice(0, -1).join(' ') : (tokens[0] ?? '');

  const lines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${escapeVcardValue(family)};${escapeVcardValue(given)};;;`,
    `FN:${escapeVcardValue(fullName)}`,
  ];

  const optionalFields: Array<[string, unknown]> = [
    ['ORG', options.org],
    ['TEL', options.phone],
    ['EMAIL', options.email],
    ['URL', options.url],
  ];
  for (const [key, raw] of optionalFields) {
    const value = String(raw ?? '').trim();
    if (value !== '') lines.push(`${key}:${escapeVcardValue(value)}`);
  }

  lines.push('END:VCARD');
  return lines.join('\n');
}

export function generateVcardQr(input: string, options: ToolOptions): TransformResult {
  const name = input.trim();
  if (name === '') {
    return fail('Input is empty');
  }
  const payload = buildVcard(name, options);
  try {
    return { status: 'ok', output: renderQrText(payload) };
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Could not generate QR code');
  }
}

const tool: ToolModule = {
  id: 'vcard-qr',
  name: 'Contact QR Code (vCard)',
  category: 'Design',
  description:
    'Generate a QR code holding a vCard 3.0 contact (name, organization, phone, email, URL).',
  keywords: ['vcard', 'contact', 'qr', 'card', 'address book', 'phone'],
  sample: 'Ada Lovelace',
  outputExtension: '.txt',
  options: [
    { key: 'org', label: 'Organization', kind: 'text', default: '' },
    { key: 'phone', label: 'Phone', kind: 'text', default: '' },
    { key: 'email', label: 'Email', kind: 'text', default: '' },
    { key: 'url', label: 'URL', kind: 'text', default: '' },
  ],
  transform: generateVcardQr,
};

export default tool;
