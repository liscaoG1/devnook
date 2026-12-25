import type { ToolModule, ToolOptions, TransformResult } from './types';

export interface CssSegment {
  kind: 'code' | 'string' | 'comment';
  raw: string;
}

/** Splits CSS into code / string / comment segments (strings stay intact). */
export function scanCss(input: string): CssSegment[] {
  const segments: CssSegment[] = [];
  let codeStart = 0;
  let i = 0;
  const flush = (end: number): void => {
    if (end > codeStart) {
      segments.push({ kind: 'code', raw: input.slice(codeStart, end) });
    }
  };
  while (i < input.length) {
    const ch = input[i];
    if (ch === '/' && input[i + 1] === '*') {
      flush(i);
      const end = input.indexOf('*/', i + 2);
      const stop = end === -1 ? input.length : end + 2;
      segments.push({ kind: 'comment', raw: input.slice(i, stop) });
      i = stop;
      codeStart = i;
    } else if (ch === '"' || ch === "'") {
      flush(i);
      let j = i + 1;
      while (j < input.length && input[j] !== ch) {
        if (input[j] === '\\') j += 1;
        j += 1;
      }
      const stop = Math.min(j + 1, input.length);
      segments.push({ kind: 'string', raw: input.slice(i, stop) });
      i = stop;
      codeStart = i;
    } else {
      i += 1;
    }
  }
  flush(i);
  return segments;
}

export function formatCss(input: string, _options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const segments = scanCss(input);
  const lines: string[] = [];
  let depth = 0;
  let buffer: CssSegment[] = [];

  const renderBuffer = (isDeclaration: boolean): string => {
    const pieces = buffer
      .map((seg) => {
        if (seg.kind !== 'code') return seg.raw;
        let text = seg.raw.replace(/\s+/g, ' ').trim();
        if (isDeclaration) text = text.replace(/:(?=\S)/g, ': ');
        return text;
      })
      .filter((p) => p !== '');
    buffer = [];
    return pieces.join(' ');
  };

  const flushLine = (suffix: string, isDeclaration: boolean): void => {
    const text = renderBuffer(isDeclaration);
    if (text !== '' || suffix !== '') {
      lines.push(`${'  '.repeat(depth)}${text}${suffix}`);
    }
  };

  for (const segment of segments) {
    if (segment.kind !== 'code') {
      buffer.push(segment);
      continue;
    }
    const code = segment.raw;
    let pos = 0;
    let nextOpen = code.indexOf('{', pos);
    let nextClose = code.indexOf('}', pos);
    let nextSemi = code.indexOf(';', pos);
    while (pos < code.length) {
      let nextIdx = -1;
      let nextCh = '';
      if (nextOpen !== -1) {
        nextIdx = nextOpen;
        nextCh = '{';
      }
      if (nextClose !== -1 && (nextIdx === -1 || nextClose < nextIdx)) {
        nextIdx = nextClose;
        nextCh = '}';
      }
      if (nextSemi !== -1 && (nextIdx === -1 || nextSemi < nextIdx)) {
        nextIdx = nextSemi;
        nextCh = ';';
      }
      if (nextIdx === -1) {
        buffer.push({ kind: 'code', raw: pos === 0 ? code : code.slice(pos) });
        break;
      }
      if (nextIdx > pos) {
        buffer.push({ kind: 'code', raw: code.slice(pos, nextIdx) });
      }
      if (nextCh === '{') {
        flushLine(' {', false);
        depth += 1;
        pos = nextIdx + 1;
        nextOpen = code.indexOf('{', pos);
      } else if (nextCh === ';') {
        flushLine(';', true);
        pos = nextIdx + 1;
        nextSemi = code.indexOf(';', pos);
      } else {
        // '}' — flush any pending declaration first, with its semicolon.
        const pending = renderBuffer(true);
        if (pending !== '') {
          lines.push(`${'  '.repeat(depth)}${pending};`);
        }
        depth -= 1;
        if (depth < 0) {
          return { status: 'error', error: { message: 'Unbalanced closing brace' } };
        }
        lines.push(`${'  '.repeat(depth)}}`);
        pos = nextIdx + 1;
        nextClose = code.indexOf('}', pos);
      }
    }
  }
  if (depth !== 0) {
    return { status: 'error', error: { message: 'Unclosed block: missing }' } };
  }
  flushLine('', false);
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'css-formatter',
  name: 'CSS Formatter',
  category: 'Format & convert',
  description: 'Beautify CSS rules and media queries.',
  keywords: ['css', 'format', 'formatter', 'beautify', 'style'],
  sample: 'a{color:red;margin:0}',
  outputExtension: '.css',
  options: [],
  transform: formatCss,
};

export default tool;
