import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

/** Editor cruft kept deliberately narrow: Inkscape/Sodipodi namespaced
 * attributes and their xmlns declarations only. Generic data-* attributes
 * and editor elements are left untouched. */
function isCruftAttr(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower === 'xmlns:sodipodi' ||
    lower === 'xmlns:inkscape' ||
    lower.startsWith('sodipodi:') ||
    lower.startsWith('inkscape:')
  );
}

interface RenderedTag {
  text: string;
  name: string | null;
  closing: boolean;
}

/** Rebuilds a tag with single-space attributes, dropping cruft attributes. */
function renderTag(raw: string): RenderedTag {
  if (raw.startsWith('</')) {
    const match = /^<\/\s*([^\s>]+)/.exec(raw);
    const name = match?.[1] ?? '';
    return { text: `</${name}>`, name: name === '' ? null : name, closing: true };
  }
  const nameMatch = /^<([^\s\/>]+)/.exec(raw);
  if (!nameMatch) return { text: raw, name: null, closing: false };
  const name = nameMatch[1];
  const end = raw.length - 1; // index of the final '>'
  let p = 1 + name.length;
  let selfClosing = false;
  const attrs: string[] = [];

  const skipWhitespace = (): void => {
    while (p < end && /\s/.test(raw[p])) p += 1;
  };

  while (p < end) {
    skipWhitespace();
    if (p >= end) break;
    if (raw[p] === '/') {
      if (raw.slice(p + 1, end).trim() === '') {
        selfClosing = true;
        break;
      }
      p += 1;
      continue;
    }
    const nameStart = p;
    while (p < end && !/[\s=\/>]/.test(raw[p])) p += 1;
    if (p === nameStart) {
      p += 1;
      continue;
    }
    const attrName = raw.slice(nameStart, p);
    skipWhitespace();
    let valueToken: string | null = null;
    if (p < end && raw[p] === '=') {
      p += 1;
      skipWhitespace();
      if (p < end && (raw[p] === '"' || raw[p] === "'")) {
        const quote = raw[p];
        const valueStart = p;
        p += 1;
        while (p < end && raw[p] !== quote) p += 1;
        if (p < end) p += 1; // closing quote
        valueToken = raw.slice(valueStart, p);
      } else {
        const valueStart = p;
        while (
          p < end &&
          !/[\s>]/.test(raw[p]) &&
          !(raw[p] === '/' && raw.slice(p + 1, end).trim() === '')
        ) {
          p += 1;
        }
        valueToken = raw.slice(valueStart, p);
      }
    }
    if (!isCruftAttr(attrName)) {
      attrs.push(valueToken === null ? attrName : `${attrName}=${valueToken}`);
    }
  }

  const attrText = attrs.map((attr) => ` ${attr}`).join('');
  return {
    text: `<${name}${attrText}${selfClosing ? '/>' : '>'}`,
    name,
    closing: false,
  };
}

/** Finds the closing `>` of a declaration (`<!...>`), respecting quotes and [ ]. */
function declarationEnd(input: string, lt: number): number {
  let quote: string | null = null;
  let depth = 0;
  for (let i = lt + 2; i < input.length; i += 1) {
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

/** Finds the closing `>` of a regular tag, respecting quoted attribute values. */
function tagEnd(input: string, lt: number): number {
  let quote: string | null = null;
  for (let i = lt + 1; i < input.length; i += 1) {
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

export function optimizeSvg(input: string, _options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return fail('Input is empty');
  }

  let out = '';
  let sawSvg = false;
  let i = 0;
  while (i < input.length) {
    const lt = input.indexOf('<', i);
    if (lt === -1) {
      const text = input.slice(i);
      if (text.trim() !== '') out += text;
      break;
    }
    if (lt > i) {
      // Whitespace-only text sits between tags: collapse it away. Any other
      // text is preserved verbatim (its spacing may be significant).
      const text = input.slice(i, lt);
      if (text.trim() !== '') out += text;
    }

    if (input.startsWith('<!--', lt)) {
      const end = input.indexOf('-->', lt + 4);
      if (end === -1) return fail('Unterminated comment');
      i = end + 3;
      continue;
    }
    if (input.startsWith('<![CDATA[', lt)) {
      const end = input.indexOf(']]>', lt + 9);
      if (end === -1) return fail('Unterminated CDATA section');
      out += input.slice(lt, end + 3);
      i = end + 3;
      continue;
    }
    if (input.startsWith('<?', lt)) {
      const end = input.indexOf('?>', lt + 2);
      if (end === -1) return fail('Unterminated processing instruction');
      out += input.slice(lt, end + 2);
      i = end + 2;
      continue;
    }
    if (input.startsWith('<!', lt)) {
      const end = declarationEnd(input, lt);
      if (end === -1) return fail('Unterminated declaration');
      out += input.slice(lt, end + 1);
      i = end + 1;
      continue;
    }

    const end = tagEnd(input, lt);
    if (end === -1) return fail('Unterminated tag');
    const rendered = renderTag(input.slice(lt, end + 1));
    if (!rendered.closing && rendered.name?.toLowerCase() === 'svg') sawSvg = true;
    out += rendered.text;
    i = end + 1;
  }

  if (!sawSvg) {
    return fail('Not an SVG (no <svg> element found)');
  }
  return { status: 'ok', output: out.trim() };
}

const tool: ToolModule = {
  id: 'svg-optimizer',
  name: 'SVG Optimizer',
  category: 'Design',
  description:
    'Minify an SVG: strip comments and editor (Sodipodi/Inkscape) attributes, collapse whitespace between tags.',
  keywords: ['svg', 'optimizer', 'minify', 'compress', 'vector', 'inkscape'],
  sample:
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" viewBox="0 0 24 24">\n' +
    '  <!-- icon -->\n' +
    '  <path inkscape:label="Layer" d="M12 2 L22 22 L2 22 Z" />\n' +
    '</svg>',
  outputExtension: '.svg',
  options: [],
  transform: optimizeSvg,
};

export default tool;
