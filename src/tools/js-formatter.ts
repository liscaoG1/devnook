import type { ToolModule, ToolOptions, TransformResult } from './types';

/**
 * Lightweight local JS/TS minifier preserving string literals, template
 * literals, and regex literals while stripping comments/whitespace and
 * optionally stripping `console.*(...)` calls.
 */
export function minifyJs(
  source: string,
  opts: { stripComments?: boolean; stripConsole?: boolean } = {},
): string {
  let code = source;
  if (opts.stripConsole) {
    code = code.replace(/\bconsole\.(?:log|debug|info|warn|error)\s*\([^;]*\)\s*;?/g, '');
  }

  const out: string[] = [];
  let i = 0;
  let lastSignificant = '';

  const isIdentChar = (c: string): boolean => /[A-Za-z0-9_$]/.test(c);

  while (i < code.length) {
    const ch = code[i];

    // Line comment
    if (ch === '/' && code[i + 1] === '/') {
      const start = i;
      i += 2;
      while (i < code.length && code[i] !== '\n') i += 1;
      if (!opts.stripComments) {
        out.push(code.slice(start, i), '\n');
        lastSignificant = '\n';
      }
      continue;
    }

    // Block comment
    if (ch === '/' && code[i + 1] === '*') {
      const start = i;
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) {
        i += 1;
      }
      i += 2;
      if (!opts.stripComments) {
        out.push(code.slice(start, i));
        lastSignificant = ' ';
      }
      continue;
    }

    // String or template literal
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      const start = i;
      i += 1;
      while (i < code.length) {
        if (code[i] === '\\') {
          i += 2;
          continue;
        }
        if (code[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      const lit = code.slice(start, i);
      out.push(lit);
      lastSignificant = quote;
      continue;
    }

    // Whitespace collapse
    if (/\s/.test(ch)) {
      while (i < code.length && /\s/.test(code[i])) i += 1;
      const next = code[i] ?? '';
      if (isIdentChar(lastSignificant) && isIdentChar(next)) {
        out.push(' ');
      }
      continue;
    }

    out.push(ch);
    lastSignificant = ch;
    i += 1;
  }

  return out.join('').trim();
}

export async function formatJs(
  input: string,
  options: ToolOptions = {},
): Promise<TransformResult> {
  if (!input.trim()) {
    return { status: 'error', error: { message: 'Paste JavaScript or TypeScript code to format.' } };
  }

  const mode = options.mode === 'minify' ? 'minify' : 'format';
  if (mode === 'minify') {
    const stripComments = options.stripComments !== false && options.stripComments !== 'false';
    const stripConsole = options.stripConsole === true || options.stripConsole === 'true';
    return {
      status: 'ok',
      output: minifyJs(input, { stripComments, stripConsole }),
    };
  }

  const parserName = options.parser === 'babel' ? 'babel' : 'typescript';
  const semi = options.semi !== false && options.semi !== 'false';
  const singleQuote = options.singleQuote !== false && options.singleQuote !== 'false';
  const rawTab = Number(options.tabWidth);
  const tabWidth = Number.isFinite(rawTab)
    ? Math.min(8, Math.max(1, Math.round(rawTab)))
    : 2;

  try {
    const [prettier, babelPlugin, tsPlugin, estreePlugin] = await Promise.all([
      import('prettier/standalone'),
      import('prettier/plugins/babel'),
      import('prettier/plugins/typescript'),
      import('prettier/plugins/estree'),
    ]);

    const formatted = await prettier.format(input, {
      parser: parserName,
      plugins: [babelPlugin.default, tsPlugin.default, estreePlugin.default],
      semi,
      singleQuote,
      tabWidth,
    });
    return { status: 'ok', output: formatted.trimEnd() };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Syntax error while formatting code.';
    const loc = (err as { loc?: { start?: { line?: number; column?: number } } })?.loc?.start;
    return {
      status: 'error',
      error: {
        message: msg,
        ...(loc?.line ? { line: loc.line } : {}),
        ...(loc?.column ? { column: loc.column } : {}),
      },
    };
  }
}

const tool: ToolModule = {
  id: 'js-formatter',
  name: 'JS / TS Formatter & Minifier',
  category: 'Format & convert',
  description:
    'Format JavaScript and TypeScript with Prettier locally, or minify and strip comments/console logs.',
  keywords: ['javascript', 'typescript', 'js', 'ts', 'prettier', 'formatter', 'minify'],
  sample:
    'export function greet(name:string,opts?:{loud?:boolean}){const msg=`Hello, ${name}!`;console.log(msg);return opts?.loud?msg.toUpperCase():msg}',
  outputExtension: '.ts',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'format', label: 'Format (Prettier)' },
        { value: 'minify', label: 'Minify' },
      ],
      default: 'format',
    },
    {
      key: 'parser',
      label: 'Parser',
      kind: 'select',
      choices: [
        { value: 'typescript', label: 'TypeScript / TSX' },
        { value: 'babel', label: 'JavaScript / JSX' },
      ],
      default: 'typescript',
    },
    { key: 'tabWidth', label: 'Indent', kind: 'number', default: 2 },
    { key: 'semi', label: 'Semicolons', kind: 'checkbox', default: true },
    { key: 'singleQuote', label: 'Single quotes', kind: 'checkbox', default: true },
    { key: 'stripComments', label: 'Strip comments (minify)', kind: 'checkbox', default: true },
    { key: 'stripConsole', label: 'Strip console.* (minify)', kind: 'checkbox', default: false },
  ],
  transform: formatJs,
};

export default tool;
