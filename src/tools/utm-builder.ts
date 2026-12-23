import type { ToolModule, ToolOptions, TransformResult } from './types';

export function buildUtm(input: string, options: ToolOptions): TransformResult {
  const text = input.trim();
  if (text === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { status: 'error', error: { message: 'Input is not a valid URL' } };
  }
  const fields: Array<[string, string]> = [
    ['utm_source', String(options.source ?? '')],
    ['utm_medium', String(options.medium ?? '')],
    ['utm_campaign', String(options.campaign ?? '')],
    ['utm_term', String(options.term ?? '')],
    ['utm_content', String(options.content ?? '')],
  ];
  for (const [key, value] of fields) {
    if (value.trim() !== '') url.searchParams.set(key, value.trim());
  }
  return { status: 'ok', output: url.toString() };
}

const tool: ToolModule = {
  id: 'utm-builder',
  name: 'UTM Link Builder',
  category: 'Encode & inspect',
  description: 'Build campaign URLs with utm_source, medium, and campaign.',
  keywords: ['utm', 'builder', 'campaign', 'url', 'tracking'],
  sample: 'https://ex.com/landing',
  outputExtension: '.txt',
  options: [
    { key: 'source', label: 'utm_source', kind: 'text', default: 'newsletter' },
    { key: 'medium', label: 'utm_medium', kind: 'text', default: 'email' },
    { key: 'campaign', label: 'utm_campaign', kind: 'text', default: '' },
    { key: 'term', label: 'utm_term', kind: 'text', default: '' },
    { key: 'content', label: 'utm_content', kind: 'text', default: '' },
  ],
  transform: buildUtm,
};

export default tool;
