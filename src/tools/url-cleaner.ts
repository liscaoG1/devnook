import type { ToolModule, ToolOptions, TransformResult } from './types';

const TRACKING_PARAMS = new Set([
  'fbclid', 'gclid', 'dclid', 'msclkid', 'mc_cid', 'mc_eid', 'igshid',
  'yclid', 'twclid', 'li_fat_id', 's_cid', 'spm', 'ref_src',
]);

export function isTrackingParam(key: string): boolean {
  const lower = key.toLowerCase();
  return lower.startsWith('utm_') || TRACKING_PARAMS.has(lower);
}

export function cleanUrl(input: string, _options: ToolOptions): TransformResult {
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
  for (const key of [...url.searchParams.keys()]) {
    if (isTrackingParam(key)) url.searchParams.delete(key);
  }
  return { status: 'ok', output: url.toString() };
}

const tool: ToolModule = {
  id: 'url-cleaner',
  name: 'URL Cleaner',
  category: 'Encode & inspect',
  description: 'Strip utm_*, fbclid, gclid and other tracking parameters from a URL.',
  keywords: ['url', 'clean', 'utm', 'tracking', 'strip'],
  sample: 'https://ex.com/p?utm_source=news&id=9&fbclid=abc',
  outputExtension: '.txt',
  options: [],
  transform: cleanUrl,
};

export default tool;
