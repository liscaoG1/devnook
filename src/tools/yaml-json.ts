import { parse, stringify } from 'yaml';
import type { ToolModule, ToolOptions, TransformResult } from './types';

function firstLine(message: string): string {
  const line = message.split('\n')[0].trim().replace(/:\s*$/, '');
  return line.length > 0 ? line : message;
}

function toYamlErrorResult(err: unknown): TransformResult {
  const message =
    err instanceof Error ? firstLine(err.message) : String(err);
  const linePos = (
    err as { linePos?: { line?: unknown; col?: unknown }[] } | null
  )?.linePos;
  const first = Array.isArray(linePos) ? linePos[0] : undefined;
  if (
    first &&
    typeof first.line === 'number' &&
    typeof first.col === 'number'
  ) {
    return {
      status: 'error',
      error: { message, line: first.line, column: first.col },
    };
  }
  return { status: 'error', error: { message } };
}

export function convertYaml(
  input: string,
  options: ToolOptions = {},
): TransformResult {
  const direction =
    options.direction === 'json-to-yaml' ? 'json-to-yaml' : 'yaml-to-json';

  if (direction === 'json-to-yaml') {
    let value: unknown;
    try {
      value = JSON.parse(input);
    } catch (err) {
      return {
        status: 'error',
        error: {
          message: err instanceof Error ? err.message : String(err),
        },
      };
    }
    try {
      const output = stringify(value);
      if (typeof output !== 'string') {
        return {
          status: 'error',
          error: { message: 'Could not convert the JSON value to YAML.' },
        };
      }
      return { status: 'ok', output };
    } catch (err) {
      return {
        status: 'error',
        error: {
          message:
            err instanceof Error ? firstLine(err.message) : String(err),
        },
      };
    }
  }

  let value: unknown;
  try {
    // Anchors/aliases resolve to their (expanded) values here.
    value = parse(input);
  } catch (err) {
    return toYamlErrorResult(err);
  }

  try {
    const output = JSON.stringify(value, null, 2);
    // JSON.stringify returns undefined for undefined values; an empty
    // YAML document parses to null, but guard anyway.
    return {
      status: 'ok',
      output: typeof output === 'string' ? output : 'null',
    };
  } catch (err) {
    // e.g. a circular anchor (self-referencing alias) cannot be JSON.
    return {
      status: 'error',
      error: {
        message: err instanceof Error ? firstLine(err.message) : String(err),
      },
    };
  }
}

const tool: ToolModule = {
  id: 'yaml-json',
  name: 'YAML ⇄ JSON',
  category: 'Format & convert',
  description: 'Convert between YAML and JSON in either direction.',
  keywords: ['yaml', 'yml', 'json', 'convert'],
  sample: 'a: 1\nb:\n  - 1\n  - 2\n',
  options: [
    {
      key: 'direction',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'yaml-to-json', label: 'YAML → JSON' },
        { value: 'json-to-yaml', label: 'JSON → YAML' },
      ],
      default: 'yaml-to-json',
    },
  ],
  transform: (input, options) => convertYaml(input, options),
};

export default tool;
