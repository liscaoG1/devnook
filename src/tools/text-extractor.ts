import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function matches(pattern: RegExp, text: string): string[] {
  return [...text.matchAll(pattern)].map((m) => m[0]);
}

function isIpv4(candidate: string): boolean {
  const parts = candidate.split('.');
  return (
    parts.length === 4 &&
    parts.every((p) => /^\d+$/.test(p) && Number(p) >= 0 && Number(p) <= 255)
  );
}

export function extractText(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const dedupe = Boolean(options.dedupe ?? true);

  const sections: Array<[string, string[]]> = [];
  const add = (title: string, found: string[]): void => {
    const unique = dedupe ? [...new Set(found)] : found;
    sections.push([title, unique]);
  };

  if (options.emails ?? true) {
    add('Emails', matches(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, input));
  }
  if (options.urls ?? true) {
    add('URLs', matches(/https?:\/\/[^\s<>"']+/g, input).map((u) =>
      u.replace(/[).,;:!?]+$/, ''),
    ));
  }
  if (options.ips ?? true) {
    add(
      'IP addresses',
      matches(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, input).filter(isIpv4),
    );
  }
  if (options.numbers ?? true) {
    add('Numbers', matches(/(?<![\w.])-?\d[\d,]*(?:\.\d+)?/g, input));
  }
  if (options.hashtags ?? true) {
    add('Hashtags', matches(/#[\p{L}\p{N}_]+/gu, input));
  }
  if (options.mentions ?? true) {
    add('Mentions', matches(/(?<![\w.@])@[\p{L}\p{N}_]+/gu, input));
  }
  if (options.phones ?? true) {
    add('Phone numbers', matches(/\+?\d[\d\s().-]{7,}\d/g, input));
  }

  if (sections.length === 0) {
    return fail('Nothing to extract: enable at least one kind');
  }
  const output = sections
    .map(([title, items]) =>
      items.length > 0 ? `${title} (${items.length})\n${items.join('\n')}` : `${title} (0)`,
    )
    .join('\n\n');
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'text-extractor',
  name: 'Text Extractor',
  category: 'Test & compare',
  description: 'Extract emails, URLs, IPs, numbers, hashtags, mentions, and phone numbers.',
  keywords: ['extract', 'emails', 'urls', 'ips', 'numbers', 'hashtags', 'mentions', 'phones', 'regex', 'scrape'],
  sample:
    'User ana@example.com from 192.168.0.1 visited https://example.com/a?x=1. Code 42.',
  outputExtension: '.txt',
  options: [
    { key: 'emails', label: 'Emails', kind: 'checkbox', default: true },
    { key: 'urls', label: 'URLs', kind: 'checkbox', default: true },
    { key: 'ips', label: 'IP addresses', kind: 'checkbox', default: true },
    { key: 'numbers', label: 'Numbers', kind: 'checkbox', default: true },
    { key: 'hashtags', label: 'Hashtags', kind: 'checkbox', default: true },
    { key: 'mentions', label: 'Mentions', kind: 'checkbox', default: true },
    { key: 'phones', label: 'Phone numbers', kind: 'checkbox', default: true },
    { key: 'dedupe', label: 'Remove duplicates', kind: 'checkbox', default: true },
  ],
  transform: extractText,
};

export default tool;
