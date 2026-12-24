import type { ToolModule, ToolOptions, TransformResult } from './types';

type XmlToken =
  | { kind: 'open'; raw: string; name: string }
  | { kind: 'selfClosing'; raw: string; name: string }
  | { kind: 'close'; raw: string; name: string }
  | { kind: 'text'; raw: string }
  | { kind: 'markup'; raw: string };

function error(message: string, line?: number): TransformResult {
  return { status: 'error', error: { message, ...(line ? { line } : {}) } };
}

function lineAt(input: string, index: number): number {
  let line = 1;
  const limit = Math.min(index, input.length);
  for (let i = 0; i < limit; i += 1) {
    if (input.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function tagName(raw: string, start: number): string {
  const match = /^[^\s/>]+/.exec(raw.slice(start));
  return match ? match[0] : '';
}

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

function tokenize(input: string): XmlToken[] | TransformResult {
  const tokens: XmlToken[] = [];
  let i = 0;
  while (i < input.length) {
    const lt = input.indexOf('<', i);
    if (lt === -1) {
      tokens.push({ kind: 'text', raw: input.slice(i) });
      break;
    }
    if (lt > i) tokens.push({ kind: 'text', raw: input.slice(i, lt) });

    if (input.startsWith('<!--', lt)) {
      const end = input.indexOf('-->', lt + 4);
      if (end === -1) return error('Unterminated comment', lineAt(input, lt));
      tokens.push({ kind: 'markup', raw: input.slice(lt, end + 3) });
      i = end + 3;
    } else if (input.startsWith('<![CDATA[', lt)) {
      const end = input.indexOf(']]>', lt + 9);
      if (end === -1) return error('Unterminated CDATA section', lineAt(input, lt));
      tokens.push({ kind: 'markup', raw: input.slice(lt, end + 3) });
      i = end + 3;
    } else if (input.startsWith('<?', lt)) {
      const end = input.indexOf('?>', lt + 2);
      if (end === -1) return error('Unterminated processing instruction', lineAt(input, lt));
      tokens.push({ kind: 'markup', raw: input.slice(lt, end + 2) });
      i = end + 2;
    } else if (input.startsWith('<!', lt)) {
      const end = findDeclarationEnd(input, lt + 2);
      if (end === -1) return error('Unterminated declaration', lineAt(input, lt));
      tokens.push({ kind: 'markup', raw: input.slice(lt, end + 1) });
      i = end + 1;
    } else {
      const end = findTagEnd(input, lt + 1);
      if (end === -1) return error('Unterminated tag', lineAt(input, lt));
      const raw = input.slice(lt, end + 1);
      if (raw.startsWith('</')) {
        tokens.push({ kind: 'close', raw, name: tagName(raw, 2) });
      } else if (raw.endsWith('/>')) {
        tokens.push({ kind: 'selfClosing', raw, name: tagName(raw, 1) });
      } else {
        tokens.push({ kind: 'open', raw, name: tagName(raw, 1) });
      }
      i = end + 1;
    }
  }
  return tokens;
}

export function formatXml(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const tokens = tokenize(input);
  if (!Array.isArray(tokens)) return tokens;

  // Validate nesting.
  const stack: string[] = [];
  for (const token of tokens) {
    if (token.kind === 'open') {
      stack.push(token.name);
    } else if (token.kind === 'close') {
      const expected = stack.pop();
      if (expected === undefined) {
        return error(`Unexpected closing tag </${token.name}> with no open element`);
      }
      if (expected !== token.name) {
        return error(`Mismatched closing tag </${token.name}>; expected </${expected}>`);
      }
    }
  }
  if (stack.length > 0) {
    return error(`Unclosed element <${stack[stack.length - 1]}> at end of input`);
  }

  const mode = String(options.mode ?? 'format');
  const indentSize = Math.max(0, Math.min(8, Number(options.indent ?? 2) || 0));
  const pad = ' '.repeat(indentSize);

  if (mode === 'minify') {
    let out = '';
    for (const token of tokens) {
      if (token.kind === 'text') {
        const text = token.raw.trim();
        if (text !== '') out += text;
      } else {
        out += token.raw;
      }
    }
    return { status: 'ok', output: out };
  }

  // Format: newline+indent between elements; an element whose only child
  // is text stays on one line.
  const significant = tokens.filter(
    (token) => !(token.kind === 'text' && token.raw.trim() === ''),
  );
  const lines: string[] = [];
  let depth = 0;
  for (let idx = 0; idx < significant.length; idx += 1) {
    const token = significant[idx];
    const prev = significant[idx - 1];
    const next = significant[idx + 1];

    if (token.kind === 'close') {
      depth = Math.max(0, depth - 1);
      if (prev && prev.kind === 'open' && prev.name === token.name) {
        // Empty element: merge onto the open tag's line.
        lines[lines.length - 1] += token.raw;
      } else if (prev && prev.kind === 'text') {
        lines[lines.length - 1] += `${prev.raw.trim()}${token.raw}`;
      } else {
        lines.push(pad.repeat(depth) + token.raw);
      }
      continue;
    }
    if (token.kind === 'text') {
      // Text after an open tag whose close is next is handled by the close
      // branch; standalone text (mixed content) gets its own line unless it
      // follows an open tag directly.
      if (prev && prev.kind === 'open' && next && next.kind === 'close' && next.name === prev.name) {
        continue; // merged by close branch
      }
      lines.push(pad.repeat(depth) + token.raw.trim());
      continue;
    }
    lines.push(pad.repeat(depth) + token.raw);
    if (token.kind === 'open') depth += 1;
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'xml-formatter',
  name: 'XML Formatter',
  category: 'Format & convert',
  description: 'Format and minify XML with validated nesting.',
  keywords: ['xml', 'format', 'formatter', 'pretty', 'minify'],
  sample: '<root><item id="1">hello</item><item id="2"><sub>x</sub></item></root>',
  outputExtension: '.xml',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'format', label: 'Format' },
        { value: 'minify', label: 'Minify' },
      ],
      default: 'format',
    },
    { key: 'indent', label: 'Indent', kind: 'number', default: 2 },
  ],
  transform: formatXml,
};

export default tool;
