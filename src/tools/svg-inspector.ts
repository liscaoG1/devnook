import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

interface TagInfo {
  name: string;
  raw: string;
}

interface Attr {
  name: string;
  value: string | null;
}

/** Finds the index of the `>` closing the tag from `start`, respecting quotes. */
function findTagEnd(input: string, start: number): number {
  let quote: string | null = null;
  for (let i = start; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

/** Finds the closing `>` of a declaration (`<!...>`), respecting quotes and [ ]. */
function findDeclarationEnd(input: string, start: number): number {
  let quote: string | null = null;
  let depth = 0;
  for (let i = start; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth = Math.max(0, depth - 1);
    } else if (ch === '>' && depth === 0) {
      return i;
    }
  }
  return -1;
}

/**
 * Collects opening/self-closing tags, skipping comments, CDATA sections,
 * processing instructions, declarations and closing tags so markup inside
 * them is never counted.
 */
function scanTags(input: string): TagInfo[] {
  const tags: TagInfo[] = [];
  let i = 0;
  while (i < input.length) {
    const lt = input.indexOf('<', i);
    if (lt === -1) break;
    if (input.startsWith('<!--', lt)) {
      const end = input.indexOf('-->', lt + 4);
      i = end === -1 ? input.length : end + 3;
      continue;
    }
    if (input.startsWith('<![CDATA[', lt)) {
      const end = input.indexOf(']]>', lt + 9);
      i = end === -1 ? input.length : end + 3;
      continue;
    }
    if (input.startsWith('<?', lt)) {
      const end = input.indexOf('?>', lt + 2);
      i = end === -1 ? input.length : end + 2;
      continue;
    }
    if (input.startsWith('<!', lt)) {
      const end = findDeclarationEnd(input, lt + 2);
      i = end === -1 ? input.length : end + 1;
      continue;
    }
    if (input.startsWith('</', lt)) {
      const end = findTagEnd(input, lt + 2);
      i = end === -1 ? input.length : end + 1;
      continue;
    }
    const nameMatch = /^<([A-Za-z][\w:.-]*)/.exec(input.slice(lt));
    if (!nameMatch) {
      i = lt + 1;
      continue;
    }
    const end = findTagEnd(input, lt + 1);
    if (end === -1) break;
    tags.push({ name: nameMatch[1], raw: input.slice(lt, end + 1) });
    i = end + 1;
  }
  return tags;
}

function parseAttrs(raw: string, tagName: string): Attr[] {
  const rest = raw.slice(1 + tagName.length);
  const attrs: Attr[] = [];
  const attrRe = /([^\s=\/>]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'`=<>]+))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(rest)) !== null) {
    const token = match[2];
    let value: string | null = null;
    if (token !== undefined) {
      value =
        token.startsWith('"') || token.startsWith("'") ? token.slice(1, -1) : token;
    }
    attrs.push({ name: match[1], value });
  }
  return attrs;
}

function decodeEntities(text: string): string {
  const named: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
  };
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[A-Za-z]+);/g, (whole, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : whole;
    }
    if (body.startsWith('#')) {
      const code = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : whole;
    }
    return named[body] ?? whole;
  });
}

function stripTagsQuoteAware(fragment: string): string {
  let out = '';
  let i = 0;
  while (i < fragment.length) {
    const lt = fragment.indexOf('<', i);
    if (lt === -1) {
      out += fragment.slice(i);
      break;
    }
    if (lt > i) out += fragment.slice(i, lt);
    if (fragment.startsWith('<!--', lt)) {
      const end = fragment.indexOf('-->', lt + 4);
      if (end === -1) break;
      i = end + 3;
      continue;
    }
    const end = findTagEnd(fragment, lt + 1);
    if (end === -1) break;
    out += ' ';
    i = end + 1;
  }
  return out;
}

/**
 * Extracts the first non-empty `<title>` text, ignoring comments/declarations/self-closing
 * `<title/>` tags and using quote-aware tag-end scanning so `>` in attributes cannot leak.
 */
function extractTitle(input: string): string | null {
  let i = 0;
  while (i < input.length) {
    const lt = input.indexOf('<', i);
    if (lt === -1) break;
    if (input.startsWith('<!--', lt)) {
      const end = input.indexOf('-->', lt + 4);
      i = end === -1 ? input.length : end + 3;
      continue;
    }
    if (input.startsWith('<![CDATA[', lt)) {
      const end = input.indexOf(']]>', lt + 9);
      i = end === -1 ? input.length : end + 3;
      continue;
    }
    if (input.startsWith('<?', lt)) {
      const end = input.indexOf('?>', lt + 2);
      i = end === -1 ? input.length : end + 2;
      continue;
    }
    if (input.startsWith('<!', lt)) {
      const end = findDeclarationEnd(input, lt + 2);
      i = end === -1 ? input.length : end + 1;
      continue;
    }
    const end = findTagEnd(input, lt + 1);
    if (end === -1) break;
    const raw = input.slice(lt, end + 1);
    if (/^<title(?=[\s/>])/i.test(raw)) {
      let k = end - 1;
      while (k > lt && /\s/.test(input[k])) k -= 1;
      if (input[k] === '/') {
        i = end + 1;
        continue;
      }
      let j = end + 1;
      let closeLt = -1;
      while (j < input.length) {
        const nextLt = input.indexOf('<', j);
        if (nextLt === -1) break;
        if (input.startsWith('<!--', nextLt)) {
          const cEnd = input.indexOf('-->', nextLt + 4);
          j = cEnd === -1 ? input.length : cEnd + 3;
          continue;
        }
        const tagEndIdx = findTagEnd(input, nextLt + 1);
        if (tagEndIdx === -1) break;
        const tagRaw = input.slice(nextLt, tagEndIdx + 1);
        if (/^<\/title\s*>$/i.test(tagRaw)) {
          closeLt = nextLt;
          break;
        }
        j = tagEndIdx + 1;
      }
      if (closeLt !== -1) {
        const inner = stripTagsQuoteAware(input.slice(end + 1, closeLt));
        const title = decodeEntities(inner).replace(/\s+/g, ' ').trim();
        if (title !== '') return title;
      }
    }
    i = end + 1;
  }
  return null;
}

export function inspectSvg(input: string, _options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return fail('Input is empty');
  }
  const tags = scanTags(input);
  const root = tags.find((tag) => tag.name.toLowerCase() === 'svg');
  if (!root) {
    return fail('Not an SVG (no <svg> element found)');
  }
  const rootAttrs = parseAttrs(root.raw, root.name);
  const attrValue = (name: string): string | undefined => {
    const attr = rootAttrs.find((a) => a.name.toLowerCase() === name);
    return attr?.value ?? undefined;
  };

  const lines: string[] = [];
  lines.push(`Bytes: ${new TextEncoder().encode(input).length}`);

  const viewBox = attrValue('viewbox');
  if (viewBox !== undefined && viewBox.trim() !== '') {
    lines.push(`viewBox: ${viewBox.trim().replace(/\s+/g, ' ')}`);
  }
  lines.push(`Width: ${attrValue('width')?.trim() || 'none'}`);
  lines.push(`Height: ${attrValue('height')?.trim() || 'none'}`);

  // Element counts by tag name (opening and self-closing tags).
  const counts = new Map<string, number>();
  for (const tag of tags) counts.set(tag.name, (counts.get(tag.name) ?? 0) + 1);
  const sorted = [...counts.entries()].sort(
    (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0),
  );
  lines.push('Elements:');
  for (const [name, count] of sorted) lines.push(`${name}: ${count}`);

  // IDs in document order, de-duplicated, capped at 50.
  const ids: string[] = [];
  const seenIds = new Set<string>();
  for (const tag of tags) {
    for (const attr of parseAttrs(tag.raw, tag.name)) {
      if (attr.name.toLowerCase() === 'id' && attr.value !== null && !seenIds.has(attr.value)) {
        seenIds.add(attr.value);
        if (ids.length < 50) ids.push(attr.value);
      }
    }
  }
  lines.push(`IDs: ${ids.length > 0 ? ids.join(', ') : 'none'}`);

  // First <title> text (comments and declarations are skipped, and tag ends
  // respect quoted attributes), with any nested markup stripped.
  const title = extractTitle(input);
  if (title !== null) {
    lines.push(`Title: ${title}`);
  }

  // Warnings: scripts, event-handler attributes, javascript: hrefs.
  const warnings: string[] = [];
  const scriptCount = tags.filter((tag) => tag.name.toLowerCase() === 'script').length;
  if (scriptCount > 0) {
    warnings.push(`- <script> element found${scriptCount > 1 ? ` (${scriptCount})` : ''}`);
  }
  const handlers: string[] = [];
  let hasJavascriptHref = false;
  for (const tag of tags) {
    for (const attr of parseAttrs(tag.raw, tag.name)) {
      const lowerName = attr.name.toLowerCase();
      if (/^on[a-z]+$/.test(lowerName) && !handlers.includes(lowerName)) {
        handlers.push(lowerName);
      }
      const localName = lowerName.split(':').pop() ?? lowerName;
      if (
        localName === 'href' &&
        attr.value !== null &&
        /^\s*javascript:/i.test(attr.value)
      ) {
        hasJavascriptHref = true;
      }
    }
  }
  for (const handler of handlers) warnings.push(`- Event handler attribute: ${handler}`);
  if (hasJavascriptHref) warnings.push('- javascript: href found');
  if (warnings.length > 0) {
    lines.push('WARNINGS:');
    lines.push(...warnings);
  }

  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'svg-inspector',
  name: 'SVG Inspector',
  category: 'Design',
  description:
    'Inspect an SVG: file size, viewBox, dimensions, element counts, ids, title, and safety warnings.',
  keywords: ['svg', 'inspect', 'inspector', 'analyze', 'vector', 'metadata'],
  sample:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">' +
    '<title>Star</title><path id="star-path" d="M12 2 L15 9 L22 9 L16 13 L18 21 L12 17 L6 21 L8 13 L2 9 L9 9 Z"/>' +
    '<circle id="dot" cx="12" cy="12" r="2"/></svg>',
  outputExtension: '.txt',
  options: [],
  transform: inspectSvg,
};

export default tool;
