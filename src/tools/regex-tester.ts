import {
  DEFAULT_REGEX_TIMEOUT_MS,
  runRegexInWorker,
} from './regexTask';
import type { ToolModule, ToolOptions, TransformResult } from './types';

const ALLOWED_FLAGS = 'dgimsuvy';

function validateFlags(flags: string): string | null {
  const invalid = Array.from(new Set(flags.split(''))).filter(
    (flag) => !ALLOWED_FLAGS.includes(flag),
  );
  if (invalid.length > 0) {
    return `Invalid flags: ${invalid.join(', ')}`;
  }
  const seen = new Set<string>();
  for (const flag of flags) {
    if (seen.has(flag)) return `Invalid flags: duplicate ${flag}`;
    seen.add(flag);
  }
  return null;
}

function buildRegExp(
  pattern: string,
  flags: string,
): { ok: true; regex: RegExp } | { ok: false; message: string } {
  try {
    return { ok: true, regex: new RegExp(pattern, flags) };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error ? error.message : 'Invalid regular expression',
    };
  }
}

function collectGroups(
  match: RegExpExecArray,
): Record<string, string | null> {
  const groups: Record<string, string | null> = {};
  for (let index = 0; index < match.length; index += 1) {
    groups[String(index)] = match[index] ?? null;
  }
  if (match.groups) {
    for (const [name, value] of Object.entries(match.groups)) {
      groups[name] = value ?? null;
    }
  }
  return groups;
}

export function testRegex(input: string, options: ToolOptions): TransformResult {
  const pattern = String(options.pattern ?? '');
  const flags = String(options.flags ?? 'g');
  const replacement = String(options.replacement ?? '');

  const flagError = validateFlags(flags);
  if (flagError) {
    return { status: 'error', error: { message: flagError } };
  }

  const listingFlags = flags.includes('g') ? flags : `${flags}g`;
  const listing = buildRegExp(pattern, listingFlags);
  if (!listing.ok) {
    return { status: 'error', error: { message: listing.message } };
  }

  const matches: {
    match: string;
    index: number;
    groups: Record<string, string | null>;
  }[] = [];
  const regex = listing.regex;
  let current = regex.exec(input);
  while (current !== null) {
    matches.push({
      match: current[0],
      index: current.index,
      groups: collectGroups(current),
    });
    if (current[0] === '') regex.lastIndex += 1;
    if (!regex.global) break;
    current = regex.exec(input);
  }

  const replacementRegex = buildRegExp(pattern, flags);
  if (!replacementRegex.ok) {
    return { status: 'error', error: { message: replacementRegex.message } };
  }
  const replaced = input.replace(replacementRegex.regex, replacement);

  return {
    status: 'ok',
    output: [
      'Matches:',
      JSON.stringify(matches, null, 2),
      '',
      'Replaced:',
      replaced,
    ].join('\n'),
  };
}

const tool: ToolModule = {
  id: 'regex-tester',
  name: 'Regex Tester',
  category: 'Test & compare',
  description:
    'Test regular expressions against text, with capture groups and a replace preview.',
  keywords: ['regex', 'regexp', 'pattern', 'match', 'replace'],
  sample: 'a12 b3 2024-01',
  outputExtension: '.txt',
  options: [
    {
      key: 'pattern',
      label: 'Pattern',
      kind: 'text',
      default: '\\d+',
    },
    {
      key: 'flags',
      label: 'Flags',
      kind: 'text',
      default: 'g',
    },
    {
      key: 'replacement',
      label: 'Replacement (empty = none)',
      kind: 'text',
      default: '',
    },
    {
      key: 'timeoutMs',
      label: 'Timeout (ms)',
      kind: 'number',
      default: DEFAULT_REGEX_TIMEOUT_MS,
    },
  ],
  transform: (input, options) => runRegexInWorker(input, options, testRegex),
};

export default tool;
