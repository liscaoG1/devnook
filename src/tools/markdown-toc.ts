import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

/** GitHub-style anchor slug: lowercase, strip punctuation, spaces to hyphens. */
export function githubSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\- ]/gu, '')
    .replace(/ /g, '-');
}

function cleanHeadingText(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/[*`~]/g, '')
    .trim();
}

export interface MarkdownHeading {
  level: number;
  text: string;
}

export function parseMarkdownHeadings(input: string): MarkdownHeading[] {
  const headings: MarkdownHeading[] = [];
  let fence: string | null = null;
  for (const line of input.split(/\r?\n/)) {
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (fence === null) {
        fence = marker;
      } else if (marker.startsWith(fence[0]) && marker.length >= fence.length) {
        fence = null;
      }
      continue;
    }
    if (fence !== null) continue;
    const match = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*$/);
    if (!match) continue;
    const text = cleanHeadingText(match[2].replace(/\s+#+\s*$/, ''));
    if (text === '') continue;
    headings.push({ level: match[1].length, text });
  }
  return headings;
}

export function markdownToc(
  input: string,
  _options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const headings = parseMarkdownHeadings(input);
  if (headings.length === 0) return fail('No headings found');

  const counts = new Map<string, number>();
  const used = new Set<string>();
  const lines = headings.map((heading) => {
    const base = githubSlug(heading.text);
    let count = counts.get(base) ?? 0;
    let slug = count === 0 ? base : `${base}-${count}`;
    while (used.has(slug)) {
      count += 1;
      slug = `${base}-${count}`;
    }
    counts.set(base, count + 1);
    used.add(slug);
    const indent = '  '.repeat(heading.level - 1);
    return `${indent}- [${heading.text}](#${slug})`;
  });
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'markdown-toc',
  name: 'Markdown TOC Generator',
  category: 'Text',
  description:
    'Generate a nested table of contents with GitHub anchor links from ATX headings.',
  keywords: ['markdown', 'toc', 'table of contents', 'headings', 'anchors'],
  sample: '# Title\n\n## Section One\n\n## Section Two',
  outputExtension: '.md',
  options: [],
  transform: markdownToc,
};

export default tool;
