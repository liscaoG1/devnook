import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(
  message: string,
  line?: number,
  column?: number,
): TransformResult {
  return {
    status: 'error',
    error: { message, ...(line ? { line } : {}), ...(column ? { column } : {}) },
  };
}

export function convertTomlJson(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const direction = String(options.direction ?? 'toml-to-json');

  if (direction === 'json-to-toml') {
    let data: unknown;
    try {
      data = JSON.parse(input);
    } catch (err) {
      return fail(err instanceof Error ? err.message : 'Invalid JSON');
    }
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      return fail('Top-level JSON value must be an object to convert to TOML');
    }
    try {
      return { status: 'ok', output: stringifyToml(data as Record<string, unknown>).trimEnd() };
    } catch (err) {
      return fail(err instanceof Error ? err.message : 'Could not serialize to TOML');
    }
  }

  try {
    const data = parseToml(input);
    return { status: 'ok', output: JSON.stringify(data, null, 2) };
  } catch (err) {
    const e = err as { message?: string; line?: number; column?: number };
    return fail(
      e.message ?? 'Invalid TOML',
      typeof e.line === 'number' ? e.line : undefined,
      typeof e.column === 'number' ? e.column : undefined,
    );
  }
}

const tool: ToolModule = {
  id: 'toml-json',
  name: 'TOML ⇄ JSON',
  category: 'Format & convert',
  description: 'Convert between TOML and JSON in either direction.',
  keywords: ['toml', 'json', 'convert', 'config'],
  sample: '[package]\nname = "jelly"\nversion = "0.1.0"',
  outputExtension: '.json',
  options: [
    {
      key: 'direction',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'toml-to-json', label: 'TOML → JSON' },
        { value: 'json-to-toml', label: 'JSON → TOML' },
      ],
      default: 'toml-to-json',
    },
  ],
  transform: convertTomlJson,
};

export default tool;
