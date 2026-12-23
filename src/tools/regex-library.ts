import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export interface RegexPatternEntry {
  label: string;
  pattern: string;
  description: string;
}

const IPV4_CORE = String.raw`(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}`;

const IPV6_PATTERN = String.raw`^(?:(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,7}:|(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,5}(?::[0-9a-fA-F]{1,4}){1,2}|(?:[0-9a-fA-F]{1,4}:){1,4}(?::[0-9a-fA-F]{1,4}){1,3}|(?:[0-9a-fA-F]{1,4}:){1,3}(?::[0-9a-fA-F]{1,4}){1,4}|(?:[0-9a-fA-F]{1,4}:){1,2}(?::[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:(?:(?::[0-9a-fA-F]{1,4}){1,6})|:(?:(?::[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(?::[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(?:ffff(?::0{1,4})?:)?${IPV4_CORE}|(?:[0-9a-fA-F]{1,4}:){1,4}:${IPV4_CORE})$`;

const ENTRIES: Array<[string, RegexPatternEntry]> = [
  [
    'email',
    {
      label: 'Email',
      pattern: String.raw`^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$`,
      description: 'Matches an email address.',
    },
  ],
  [
    'url',
    {
      label: 'URL',
      pattern: String.raw`^https?:\/\/(?:www\.)?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*(?:\.[A-Za-z]{2,})(?:[/?#]\S*)?$`,
      description: 'Matches an http or https URL.',
    },
  ],
  [
    'ipv4',
    {
      label: 'IPv4 address',
      pattern: `^${IPV4_CORE}$`,
      description: 'Matches an IPv4 address with octets between 0 and 255.',
    },
  ],
  [
    'ipv6',
    {
      label: 'IPv6 address',
      pattern: IPV6_PATTERN,
      description: 'Matches a full or compressed IPv6 address.',
    },
  ],
  [
    'uuidv4',
    {
      label: 'UUID v4',
      pattern: String.raw`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$`,
      description: 'Matches a version 4 UUID.',
    },
  ],
  [
    'semver',
    {
      label: 'Semantic version',
      pattern: String.raw`^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$`,
      description: 'Matches a semantic version such as 1.2.3-beta.1+build.',
    },
  ],
  [
    'hex-color',
    {
      label: 'Hex color',
      pattern: String.raw`^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$`,
      description: 'Matches a hex color such as #1a2b3c or #abc.',
    },
  ],
  [
    'iso-date',
    {
      label: 'ISO date',
      pattern: String.raw`^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$`,
      description: 'Matches an ISO calendar date in YYYY-MM-DD form.',
    },
  ],
  [
    'time-24h',
    {
      label: '24-hour time',
      pattern: String.raw`^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$`,
      description: 'Matches a 24-hour time such as 23:59 or 23:59:58.',
    },
  ],
  [
    'slug',
    {
      label: 'Slug',
      pattern: String.raw`^[a-z0-9]+(?:-[a-z0-9]+)*$`,
      description: 'Matches a lowercase hyphenated slug.',
    },
  ],
  [
    'username',
    {
      label: 'Username',
      pattern: String.raw`^[A-Za-z0-9_]{3,20}$`,
      description: 'Matches a username of 3 to 20 letters, digits or underscores.',
    },
  ],
  [
    'hashtags',
    {
      label: 'Hashtag',
      pattern: String.raw`#[A-Za-z0-9_]+`,
      description: 'Matches a hashtag such as #coding.',
    },
  ],
  [
    'mentions',
    {
      label: 'Mention',
      pattern: String.raw`@[A-Za-z0-9_]+`,
      description: 'Matches an @mention such as @ada_lovelace.',
    },
  ],
  [
    'credit-card',
    {
      label: 'Credit card number',
      pattern: String.raw`^(?:\d{4}[- ]?){3}\d{4}$`,
      description: 'Matches a 16-digit card number, optionally grouped by spaces or hyphens.',
    },
  ],
  [
    'integer',
    {
      label: 'Integer',
      pattern: String.raw`^-?\d+$`,
      description: 'Matches an optionally negative integer.',
    },
  ],
  [
    'decimal',
    {
      label: 'Decimal number',
      pattern: String.raw`^-?\d*\.\d+$`,
      description: 'Matches an optionally negative decimal number such as -3.14 or .5.',
    },
  ],
  [
    'html-tag',
    {
      label: 'HTML tag',
      pattern: String.raw`<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?\/?>`,
      description: 'Matches an opening, closing or self-closing HTML tag.',
    },
  ],
  [
    'json-string',
    {
      label: 'JSON string',
      pattern: String.raw`"(?:\\.|[^"\\])*"`,
      description: 'Matches a double-quoted JSON string with escape sequences.',
    },
  ],
];

export const regexLibrary: Record<string, RegexPatternEntry> =
  Object.fromEntries(ENTRIES);

export function regexPatternLibrary(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const key = String(options.pattern ?? 'email');
  const entry = regexLibrary[key] ?? regexLibrary.email;
  return { status: 'ok', output: `${entry.pattern}\n${entry.description}` };
}

const tool: ToolModule = {
  id: 'regex-library',
  name: 'Regex Pattern Library',
  category: 'Test & compare',
  description:
    'Look up ready-made regular expressions for common formats such as email, UUID and IPv4.',
  keywords: ['regex', 'pattern', 'library', 'email', 'uuid', 'ipv4'],
  sample: 'email',
  outputExtension: '.txt',
  options: [
    {
      key: 'pattern',
      label: 'Pattern',
      kind: 'select',
      choices: ENTRIES.map(([value, entry]) => ({
        value,
        label: entry.label,
      })),
      default: 'email',
    },
  ],
  transform: regexPatternLibrary,
};

export default tool;
