import { runRegexInWorker } from './regexTask';
import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function escapeRegExpLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applyReplacementTemplate(replacement: string, args: unknown[]): string {
  const lastArg = args[args.length - 1];
  const hasNamedGroups = typeof lastArg === 'object' && lastArg !== null;
  const namedGroups = hasNamedGroups
    ? (lastArg as Record<string, string | undefined>)
    : undefined;
  const str = (hasNamedGroups ? args[args.length - 2] : lastArg) as string;
  const offset = (
    hasNamedGroups ? args[args.length - 3] : args[args.length - 2]
  ) as number;
  const captureCount = (hasNamedGroups ? args.length - 3 : args.length - 2) - 1;
  const match = args[0] as string;

  let out = '';
  let pos = 0;
  while (pos < replacement.length) {
    const dollar = replacement.indexOf('$', pos);
    if (dollar === -1 || dollar + 1 >= replacement.length) {
      out += replacement.slice(pos);
      break;
    }
    out += replacement.slice(pos, dollar);
    const next = replacement[dollar + 1];
    if (next === '$') {
      out += '$';
      pos = dollar + 2;
    } else if (next === '&') {
      out += match;
      pos = dollar + 2;
    } else if (next === '`') {
      out += str.slice(0, offset);
      pos = dollar + 2;
    } else if (next === "'") {
      out += str.slice(offset + match.length);
      pos = dollar + 2;
    } else if (next === '<') {
      if (!namedGroups) {
        out += '$<';
        pos = dollar + 2;
      } else {
        const close = replacement.indexOf('>', dollar + 2);
        if (close === -1) {
          out += '$<';
          pos = dollar + 2;
        } else {
          const name = replacement.slice(dollar + 2, close);
          out += Object.hasOwn(namedGroups, name)
            ? (namedGroups[name] ?? '')
            : '';
          pos = close + 1;
        }
      }
    } else if (next >= '0' && next <= '9') {
      const twoDigit =
        dollar + 2 < replacement.length &&
        replacement[dollar + 2] >= '0' &&
        replacement[dollar + 2] <= '9';
      if (twoDigit) {
        const n2 = Number(replacement.slice(dollar + 1, dollar + 3));
        if (n2 >= 1 && n2 <= captureCount) {
          out += (args[n2] as string | undefined) ?? '';
          pos = dollar + 3;
          continue;
        }
      }
      const n1 = Number(next);
      if (n1 >= 1 && n1 <= captureCount) {
        out += (args[n1] as string | undefined) ?? '';
        pos = dollar + 2;
      } else {
        out += `$${next}`;
        pos = dollar + 2;
      }
    } else {
      out += `$${next}`;
      pos = dollar + 2;
    }
  }
  return out;
}

export function findReplace(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const find = String(options.find ?? '');
  if (find === '') return fail('Find text is empty; set the Find option');
  const replacement = String(options.replace ?? '');
  const useRegex = Boolean(options.regex);
  const caseSensitive = options.caseSensitive !== false;

  let regex: RegExp;
  try {
    regex = useRegex
      ? new RegExp(find, `g${caseSensitive ? '' : 'i'}`)
      : new RegExp(
          escapeRegExpLiteral(find),
          `g${caseSensitive ? '' : 'i'}`,
        );
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Invalid regular expression');
  }

  let count = 0;
  const output =
    useRegex && replacement.includes('$')
      ? input.replace(regex, (...args) => {
          count += 1;
          return applyReplacementTemplate(replacement, args);
        })
      : input.replace(regex, () => {
          count += 1;
          return replacement;
        });
  return {
    status: 'ok',
    output,
    warnings: [`${count} replacement(s) made`],
  };
}

const tool: ToolModule = {
  id: 'find-replace',
  name: 'Find & Replace',
  category: 'Text',
  description: 'Find and replace text with plain or regex search.',
  keywords: ['find', 'replace', 'search', 'regex', 'substitute'],
  sample: 'hello world, hello devnook',
  outputExtension: '.txt',
  options: [
    { key: 'find', label: 'Find', kind: 'text', default: 'hello' },
    { key: 'replace', label: 'Replace with', kind: 'text', default: 'hi' },
    { key: 'regex', label: 'Regular expression', kind: 'checkbox', default: false },
    { key: 'caseSensitive', label: 'Case sensitive', kind: 'checkbox', default: true },
  ],
  transform: (input, options) =>
    runRegexInWorker(input, options, findReplace, 'find-replace'),
};

export default tool;
