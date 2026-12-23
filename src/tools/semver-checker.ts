import type { ToolModule, ToolOptions, TransformResult } from './types';

interface Semver {
  major: number;
  minor: number;
  patch: number;
  prerelease: Array<number | string>;
  raw: string; // normalized, without leading v
}

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const NUMERIC = /^(0|[1-9]\d*)$/;

export function parseSemver(text: string): Semver | { error: string } {
  const trimmed = text.trim().replace(/^v/i, '');
  const match =
    /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-.]+))?(?:\+([0-9A-Za-z-.]+))?$/.exec(trimmed);
  if (!match) return { error: `Not a valid semantic version: ${text.trim()}` };
  const [, majorS, minorS, patchS, preS] = match;
  for (const part of [majorS, minorS, patchS]) {
    if (!NUMERIC.test(part)) {
      return { error: `Leading zeros are not allowed in version ${text.trim()}` };
    }
  }
  const prerelease: Array<number | string> = [];
  if (preS !== undefined) {
    for (const id of preS.split('.')) {
      if (id === '') return { error: `Empty prerelease identifier in ${text.trim()}` };
      if (/^\d+$/.test(id)) {
        if (!NUMERIC.test(id)) {
          return { error: `Leading zeros are not allowed in prerelease ${text.trim()}` };
        }
        prerelease.push(Number(id));
      } else if (/^[0-9A-Za-z-]+$/.test(id)) {
        prerelease.push(id);
      } else {
        return { error: `Invalid prerelease identifier "${id}" in ${text.trim()}` };
      }
    }
  }
  return {
    major: Number(majorS),
    minor: Number(minorS),
    patch: Number(patchS),
    prerelease,
    raw: trimmed,
  };
}

function compareSemver(a: Semver, b: Semver): -1 | 0 | 1 {
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1;
  const ap = a.prerelease;
  const bp = b.prerelease;
  if (ap.length === 0 && bp.length === 0) return 0;
  if (ap.length === 0) return 1;
  if (bp.length === 0) return -1;
  const len = Math.min(ap.length, bp.length);
  for (let i = 0; i < len; i += 1) {
    const x = ap[i];
    const y = bp[i];
    if (x === y) continue;
    if (typeof x === 'number' && typeof y === 'number') return x < y ? -1 : 1;
    if (typeof x === 'number') return -1;
    if (typeof y === 'number') return 1;
    return x < y ? -1 : 1;
  }
  if (ap.length === bp.length) return 0;
  return ap.length < bp.length ? -1 : 1;
}

export function checkSemver(
  input: string,
  options: ToolOptions,
  secondary?: string,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const mode = String(options.mode ?? 'compare');

  if (mode === 'compare') {
    if (secondary === undefined || secondary.trim() === '') {
      return fail('Second input is empty; provide a version to compare against');
    }
    const a = parseSemver(input);
    if ('error' in a) return fail(a.error);
    const b = parseSemver(secondary);
    if ('error' in b) return fail(b.error);
    const cmp = compareSemver(a, b);
    const symbol = cmp < 0 ? '<' : cmp > 0 ? '>' : '=';
    return { status: 'ok', output: `${a.raw} ${symbol} ${b.raw}` };
  }

  if (mode === 'validate') {
    const lines = input.split('\n').map((l) => l.trim()).filter((l) => l !== '');
    const output = lines
      .map((line) => {
        const parsed = parseSemver(line);
        return 'error' in parsed
          ? `${line} — invalid (${parsed.error})`
          : `${parsed.raw} — valid`;
      })
      .join('\n');
    return { status: 'ok', output };
  }

  // sort
  const descending = Boolean(options.descending);
  const parsedLines: Array<{ text: string; version: Semver | null }> = input
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '')
    .map((line) => {
      const parsed = parseSemver(line);
      return { text: line, version: 'error' in parsed ? null : parsed };
    });
  const valid = parsedLines.filter((l) => l.version !== null);
  const invalid = parsedLines.filter((l) => l.version === null);
  valid.sort((x, y) => {
    const cmp = compareSemver(x.version as Semver, y.version as Semver);
    return descending ? -cmp : cmp;
  });
  const output = [...valid.map((l) => (l.version as Semver).raw), ...invalid.map((l) => l.text)].join('\n');
  const warnings =
    invalid.length > 0
      ? [`Not valid semver, kept last: ${invalid.map((l) => l.text).join(', ')}`]
      : undefined;
  return { status: 'ok', output, ...(warnings ? { warnings } : {}) };
}

const tool: ToolModule = {
  id: 'semver-checker',
  name: 'Semver Checker',
  category: 'Test & compare',
  description: 'Compare, validate, and sort semantic versions.',
  keywords: ['semver', 'version', 'compare', 'sort', 'validate'],
  sample: '1.2.3',
  secondarySample: '1.2.4',
  outputExtension: '.txt',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'compare', label: 'Compare (uses second input)' },
        { value: 'validate', label: 'Validate lines' },
        { value: 'sort', label: 'Sort lines' },
      ],
      default: 'compare',
    },
    { key: 'descending', label: 'Descending (sort)', kind: 'checkbox', default: false },
  ],
  transform: checkSemver,
};

export default tool;
