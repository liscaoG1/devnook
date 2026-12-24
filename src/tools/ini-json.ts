import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string, line?: number): TransformResult {
  return { status: 'error', error: { message, ...(line ? { line } : {}) } };
}

function coerceScalar(value: string): string | number | boolean {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^-?\d+$/.test(value)) return Number(value);
  if (/^-?\d+\.\d+$/.test(value)) return Number(value);
  return value;
}

type ParseResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; result: TransformResult };

function setOwnProp(
  target: Record<string, unknown>,
  key: string,
  value: unknown,
): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

function parseIni(input: string): ParseResult {
  const root = Object.create(null) as Record<string, unknown>;
  let current: Record<string, unknown> = root;
  const lines = input.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (line === '' || line.startsWith(';') || line.startsWith('#')) continue;
    const section = /^\[([^\]]+)\]$/.exec(line);
    if (section) {
      const name = section[1].trim();
      const existing = Object.hasOwn(root, name) ? root[name] : undefined;
      current =
        existing !== null && typeof existing === 'object' && !Array.isArray(existing)
          ? (existing as Record<string, unknown>)
          : (Object.create(null) as Record<string, unknown>);
      setOwnProp(root, name, current);
      continue;
    }
    const eq = line.indexOf('=');
    if (eq === -1) {
      return {
        ok: false,
        result: fail(`Malformed INI line ${i + 1}: expected key = value`, i + 1),
      };
    }
    const key = line.slice(0, eq).trim();
    let raw = line.slice(eq + 1).trim();
    if (key === '') {
      return { ok: false, result: fail(`Empty key on line ${i + 1}`, i + 1) };
    }
    if (
      (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) ||
      (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2)
    ) {
      raw = raw.slice(1, -1);
      setOwnProp(current, key, raw);
    } else {
      // Strip trailing inline comment introduced by space + ';' or '#'.
      const commentAt = Math.max(raw.indexOf(' ;'), raw.indexOf(' #'));
      if (commentAt > 0) raw = raw.slice(0, commentAt).trim();
      setOwnProp(current, key, coerceScalar(raw));
    }
  }
  return { ok: true, data: root };
}

function iniValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function stringifyIni(data: Record<string, unknown>): string {
  const lines: string[] = [];
  const sections: Array<[string, Record<string, unknown>]> = [];
  for (const [key, value] of Object.entries(data)) {
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      sections.push([key, value as Record<string, unknown>]);
    } else {
      lines.push(`${key} = ${iniValue(value)}`);
    }
  }
  for (const [name, section] of sections) {
    if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('');
    lines.push(`[${name}]`);
    for (const [key, value] of Object.entries(section)) {
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        lines.push(`; nested object ${key} skipped (not representable in INI)`);
      } else {
        lines.push(`${key} = ${iniValue(value)}`);
      }
    }
  }
  return lines.join('\n');
}

export function convertIni(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const direction = String(options.direction ?? 'ini-to-json');
  if (direction === 'json-to-ini') {
    let data: unknown;
    try {
      data = JSON.parse(input);
    } catch (err) {
      return fail(err instanceof Error ? err.message : 'Invalid JSON');
    }
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      return fail('Top-level JSON value must be an object');
    }
    return { status: 'ok', output: stringifyIni(data as Record<string, unknown>) };
  }
  const parsed = parseIni(input);
  if (!parsed.ok) return parsed.result;
  return { status: 'ok', output: JSON.stringify(parsed.data, null, 2) };
}

const tool: ToolModule = {
  id: 'ini-json',
  name: 'INI ⇄ JSON',
  category: 'Format & convert',
  description: 'Convert between INI config text and JSON.',
  keywords: ['ini', 'config', 'json', 'convert'],
  sample: '[server]\nhost = localhost\nport = 8080',
  outputExtension: '.json',
  options: [
    {
      key: 'direction',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'ini-to-json', label: 'INI → JSON' },
        { value: 'json-to-ini', label: 'JSON → INI' },
      ],
      default: 'ini-to-json',
    },
  ],
  transform: convertIni,
};

export default tool;
