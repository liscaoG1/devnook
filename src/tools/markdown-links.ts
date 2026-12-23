import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

interface FoundLink {
  text: string;
  url: string;
  image: boolean;
}

// Inline link/image. The URL group allows one level of balanced parentheses
// (e.g. https://en.wikipedia.org/wiki/Foo_(bar)) and an optional quoted title.
const INLINE = /(!)?\[([^\]]*)\]\(\s*((?:[^\s()]|\([^()\s]*\))+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
// Reference definition, e.g. [id]: https://example.com "optional title"
const REFERENCE = /^\s{0,3}\[([^\]]+)\]:\s*(\S+)/;

export function extractMarkdownLinks(
  input: string,
  _options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');

  const found: FoundLink[] = [];
  for (const line of input.split(/\r?\n/)) {
    const reference = line.match(REFERENCE);
    if (reference) {
      found.push({ text: reference[1], url: reference[2], image: false });
      continue;
    }
    for (const match of line.matchAll(INLINE)) {
      found.push({
        text: match[2],
        url: match[3],
        image: match[1] === '!',
      });
    }
  }

  if (found.length === 0) return fail('No links found');
  const output = found
    .map((link) => `${link.image ? 'image: ' : ''}${link.text} → ${link.url}`)
    .join('\n');
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'markdown-links',
  name: 'Markdown Link Extractor',
  category: 'Text',
  description:
    'Extract inline links, images and reference definitions from Markdown.',
  keywords: ['markdown', 'links', 'extract', 'images', 'references'],
  sample:
    'Check [Example](https://example.com) and ![Logo](logo.png)\n\n[ref]: https://example.org',
  outputExtension: '.txt',
  options: [],
  transform: extractMarkdownLinks,
};

export default tool;
