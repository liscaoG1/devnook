import type { ToolModule, ToolOptions, TransformResult } from './types';

export function redactText(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const replacement = String(options.replacement ?? '█');
  const anyOn =
    options.cards || options.emails || options.urls || options.ips || options.phones;
  if (!anyOn) {
    return {
      status: 'error',
      error: { message: 'Enable at least one kind to redact' },
    };
  }

  let out = input;
  const apply = (pattern: RegExp): void => {
    out = out.replace(pattern, () => replacement);
  };

  // Order matters: cards before phones (long digit runs), URLs before IPs.
  if (options.cards) {
    apply(/\b(?:\d[ -]?){13,18}\d\b/g);
  }
  if (options.emails) {
    apply(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g);
  }
  if (options.urls) {
    apply(/https?:\/\/[^\s<>"']+/g);
  }
  if (options.ips) {
    apply(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g);
  }
  if (options.phones) {
    apply(/\+?\d[\d\s().-]{7,}\d/g);
  }
  return { status: 'ok', output: out };
}

const tool: ToolModule = {
  id: 'text-redactor',
  name: 'Text Redactor',
  category: 'Text',
  description: 'Black out emails, phone numbers, card numbers, IPs, and URLs in text.',
  keywords: ['redact', 'black out', 'mask', 'privacy', 'emails', 'cards'],
  sample: 'Mail ana@ex.com or call 555-123-4567 about card 4111 1111 1111 1111.',
  outputExtension: '.txt',
  options: [
    { key: 'replacement', label: 'Replacement', kind: 'text', default: '█' },
    { key: 'emails', label: 'Emails', kind: 'checkbox', default: true },
    { key: 'phones', label: 'Phone numbers', kind: 'checkbox', default: true },
    { key: 'cards', label: 'Card numbers', kind: 'checkbox', default: true },
    { key: 'ips', label: 'IP addresses', kind: 'checkbox', default: true },
    { key: 'urls', label: 'URLs', kind: 'checkbox', default: true },
  ],
  transform: redactText,
};

export default tool;
