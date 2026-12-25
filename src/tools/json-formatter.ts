import type { ToolModule, ToolOptions, TransformResult } from './types';

/** Converts a 0-based string offset into a 1-based line/column pair. */
export function positionToLineCol(
  input: string,
  pos: number,
): { line: number; column: number } {
  const clamped = Number.isFinite(pos)
    ? Math.min(Math.max(Math.floor(pos), 0), input.length)
    : 0;
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < clamped; i += 1) {
    if (input[i] === '\n') {
      line += 1;
      lineStart = i + 1;
    }
  }
  return { line, column: clamped - lineStart + 1 };
}

/** Returns a copy of `value` with every object's keys sorted alphabetically. */
export function sortJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sortJsonValue(item));
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      // defineProperty so a "__proto__" key becomes an own property
      // instead of mutating the new object's prototype.
      Object.defineProperty(sorted, key, {
        value: sortJsonValue(record[key]),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return sorted;
  }
  return value;
}

const LARGE_INTEGER_WARNING =
  'Large integer(s) exceed Number.MAX_SAFE_INTEGER and may lose precision';

function isLargeIntegerToken(token: string): boolean {
  const match = /^-?(\d+)$/.exec(token);
  return match !== null && match[1].length >= 16;
}

/**
 * Single-pass scan over the raw input (already known to be valid JSON)
 * collecting duplicate-key and large-integer warnings. Tracks string
 * state (with escapes) and a stack of enclosing objects/arrays so the
 * same key in different objects, and digits inside strings, are ignored.
 */
function scanWarnings(input: string): string[] {
  const warnings: string[] = [];
  type Frame =
    | { type: 'object'; keys: Set<string>; warned: Set<string> }
    | { type: 'array' };
  const frames: Frame[] = [];
  let largeIntegerWarned = false;

  let i = 0;
  while (i < input.length) {
    const ch = input[i];

    if (ch === '"') {
      const start = i;
      i += 1;
      while (i < input.length && input[i] !== '"') {
        i += input[i] === '\\' ? 2 : 1;
      }
      const token = input.slice(start, Math.min(i + 1, input.length));
      const top = frames[frames.length - 1];
      if (top?.type === 'object') {
        let next = i + 1;
        while (
          next < input.length &&
          (input[next] === ' ' ||
            input[next] === '\t' ||
            input[next] === '\n' ||
            input[next] === '\r')
        ) {
          next += 1;
        }
        if (input[next] === ':') {
          let key = token;
          try {
            key = JSON.parse(token) as string;
          } catch {
            // Keep the raw token; valid JSON never reaches this branch.
          }
          if (top.keys.has(key) && !top.warned.has(key)) {
            warnings.push(`Duplicate key "${key}"`);
            top.warned.add(key);
          }
          top.keys.add(key);
        }
      }
      i += 1;
      continue;
    }

    if (ch === '{') {
      frames.push({ type: 'object', keys: new Set(), warned: new Set() });
      i += 1;
      continue;
    }
    if (ch === '[') {
      frames.push({ type: 'array' });
      i += 1;
      continue;
    }
    if (ch === '}' || ch === ']') {
      frames.pop();
      i += 1;
      continue;
    }

    if (ch === '-' || (ch >= '0' && ch <= '9')) {
      const start = i;
      i += 1;
      while (i < input.length && /[0-9eE.+-]/.test(input[i])) {
        i += 1;
      }
      if (!largeIntegerWarned && isLargeIntegerToken(input.slice(start, i))) {
        warnings.push(LARGE_INTEGER_WARNING);
        largeIntegerWarned = true;
      }
      continue;
    }

    i += 1;
  }
  return warnings;
}

function normalizeIndent(raw: unknown): number {
  if (
    raw === undefined ||
    raw === null ||
    (typeof raw === 'string' && raw.trim() === '')
  ) {
    return 2;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) return 2;
  return Math.min(10, Math.max(0, Math.trunc(value)));
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function toErrorResult(input: string, err: unknown): TransformResult {
  const message = errorMessage(err);

  const positionMatch = /position\s+(\d+)/i.exec(message);
  if (positionMatch) {
    const { line, column } = positionToLineCol(
      input,
      Number.parseInt(positionMatch[1], 10),
    );
    return { status: 'error', error: { message, line, column } };
  }

  // Firefox-style messages carry line/column directly and no position.
  const lineColMatch = /line\s+(\d+)\s*,?\s*column\s+(\d+)/i.exec(message);
  if (lineColMatch) {
    return {
      status: 'error',
      error: {
        message,
        line: Number.parseInt(lineColMatch[1], 10),
        column: Number.parseInt(lineColMatch[2], 10),
      },
    };
  }

  if (/unexpected end of json input/i.test(message)) {
    const { line, column } = positionToLineCol(input, input.length);
    return { status: 'error', error: { message, line, column } };
  }

  // Some engines (current V8 token errors) report no position at all.
  // Fall back to the start of input so callers always get a line >= 1.
  const { line, column } = positionToLineCol(input, 0);
  return { status: 'error', error: { message, line, column } };
}

/**
 * Best-effort local repair for malformed JSON commonly pasted from JS/Python
 * logs or config files: comments, single-quoted strings, unquoted keys,
 * Python/JS literals (`True`, `False`, `None`, `undefined`), trailing commas,
 * and unclosed brackets.
 */
export function repairJson(input: string): { repaired: string; fixes: string[] } {
  const fixes = new Set<string>();
  const out: string[] = [];
  const stack: string[] = [];
  let i = 0;

  function skipWs(pos: number): number {
    let p = pos;
    while (p < input.length && /\s/.test(input[p])) p += 1;
    return p;
  }

  while (i < input.length) {
    const ch = input[i];

    // Line comment //
    if (ch === '/' && input[i + 1] === '/') {
      fixes.add('stripped comments');
      i += 2;
      while (i < input.length && input[i] !== '\n') i += 1;
      continue;
    }

    // Block comment /* ... */
    if (ch === '/' && input[i + 1] === '*') {
      fixes.add('stripped comments');
      i += 2;
      while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) {
        i += 1;
      }
      i += 2;
      continue;
    }

    // Double-quoted string
    if (ch === '"') {
      out.push('"');
      i += 1;
      while (i < input.length) {
        const c = input[i];
        if (c === '\\') {
          out.push(c, input[i + 1] ?? '');
          i += 2;
          continue;
        }
        if (c === '"') {
          out.push('"');
          i += 1;
          break;
        }
        if (c === '\n') {
          out.push('\\n');
          i += 1;
          continue;
        }
        out.push(c);
        i += 1;
      }
      continue;
    }

    // Single-quoted string -> double-quoted
    if (ch === "'") {
      fixes.add('converted single quotes');
      out.push('"');
      i += 1;
      while (i < input.length) {
        const c = input[i];
        if (c === '\\') {
          const next = input[i + 1] ?? '';
          if (next === "'") out.push("'");
          else out.push('\\', next);
          i += 2;
          continue;
        }
        if (c === "'") {
          out.push('"');
          i += 1;
          break;
        }
        if (c === '"') {
          out.push('\\"');
          i += 1;
          continue;
        }
        if (c === '\n') {
          out.push('\\n');
          i += 1;
          continue;
        }
        out.push(c);
        i += 1;
      }
      continue;
    }

    if (ch === '{' || ch === '[') {
      stack.push(ch === '{' ? '}' : ']');
      out.push(ch);
      i += 1;
      continue;
    }

    if (ch === '}' || ch === ']') {
      // Remove trailing comma immediately before } or ]
      let back = out.length - 1;
      while (back >= 0 && /\s/.test(out[back])) back -= 1;
      if (back >= 0 && out[back] === ',') {
        out.splice(back, 1);
        fixes.add('removed trailing commas');
      }
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
      }
      out.push(ch);
      i += 1;
      continue;
    }

    // Identifiers: unquoted keys or True/False/None/undefined
    if (/[A-Za-z_$]/.test(ch)) {
      let end = i + 1;
      while (end < input.length && /[A-Za-z0-9_$-]/.test(input[end])) {
        end += 1;
      }
      const word = input.slice(i, end);
      const afterWs = skipWs(end);
      if (input[afterWs] === ':') {
        fixes.add('quoted unquoted keys');
        out.push(JSON.stringify(word));
        i = end;
        continue;
      }
      if (word === 'True') {
        fixes.add('normalized Python/JS literals');
        out.push('true');
        i = end;
        continue;
      }
      if (word === 'False') {
        fixes.add('normalized Python/JS literals');
        out.push('false');
        i = end;
        continue;
      }
      if (word === 'None' || word === 'undefined') {
        fixes.add('normalized Python/JS literals');
        out.push('null');
        i = end;
        continue;
      }
      out.push(word);
      i = end;
      continue;
    }

    out.push(ch);
    i += 1;
  }

  if (stack.length > 0) {
    fixes.add('closed unclosed brackets');
    while (stack.length > 0) {
      let back = out.length - 1;
      while (back >= 0 && /\s/.test(out[back])) back -= 1;
      if (back >= 0 && out[back] === ',') {
        out.splice(back, 1);
        fixes.add('removed trailing commas');
      }
      out.push(stack.pop()!);
    }
  }

  return { repaired: out.join(''), fixes: [...fixes] };
}

export function formatJson(
  input: string,
  options: ToolOptions = {},
): TransformResult {
  const tryRepair = options.repair === true || options.repair === 'true';
  let source = input;
  let repairFixes: string[] = [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch (err) {
    if (!tryRepair) {
      return toErrorResult(input, err);
    }
    const { repaired, fixes } = repairJson(input);
    source = repaired;
    repairFixes = fixes;
    try {
      parsed = JSON.parse(source);
    } catch (repairErr) {
      return toErrorResult(input, repairErr);
    }
  }

  const warnings = scanWarnings(source);
  if (repairFixes.length > 0) {
    warnings.unshift(`Auto-repaired JSON (${repairFixes.join(', ')}).`);
  }
  const sortKeys =
    options.sortKeys === true || options.sortKeys === 'true';
  const value = sortKeys ? sortJsonValue(parsed) : parsed;

  let output: string | undefined;
  try {
    output =
      options.mode === 'minify'
        ? JSON.stringify(value)
        : JSON.stringify(value, null, normalizeIndent(options.indent));
  } catch (err) {
    return { status: 'error', error: { message: errorMessage(err) } };
  }
  if (typeof output !== 'string') {
    return {
      status: 'error',
      error: { message: 'Could not format the parsed JSON value.' },
    };
  }
  return warnings.length > 0
    ? { status: 'ok', output, warnings }
    : { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'json-formatter',
  name: 'JSON Formatter',
  category: 'Format & convert',
  description:
    'Format, minify, and validate JSON; sort keys and control indentation.',
  keywords: ['json', 'format', 'formatter', 'pretty', 'validate', 'minify'],
  sample: '{"name":"devnook","tags":["json","yaml"],"count":3}',
  outputExtension: '.json',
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
    {
      key: 'sortKeys',
      label: 'Sort keys',
      kind: 'checkbox',
      default: false,
    },
    {
      key: 'indent',
      label: 'Indent',
      kind: 'number',
      default: 2,
    },
    {
      key: 'repair',
      label: 'Repair malformed JSON',
      kind: 'checkbox',
      default: false,
    },
  ],
  transform: (input, options) => formatJson(input, options),
};

export default tool;
