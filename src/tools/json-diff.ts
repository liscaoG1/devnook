import type { ToolModule, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function show(value: unknown): string {
  return JSON.stringify(value);
}

function diffValues(a: unknown, b: unknown, path: string, lines: string[]): void {
  if (Object.is(a, b)) return;
  const bothObjects =
    a !== null && b !== null && typeof a === 'object' && typeof b === 'object';
  if (!bothObjects) {
    lines.push(`~ ${path}: ${show(a)} → ${show(b)}`);
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const len = Math.max(a.length, b.length);
    for (let i = 0; i < len; i += 1) {
      const childPath = `${path}[${i}]`;
      if (i >= b.length) lines.push(`- ${childPath}`);
      else if (i >= a.length) lines.push(`+ ${childPath} = ${show(b[i])}`);
      else diffValues(a[i], b[i], childPath, lines);
    }
    return;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    lines.push(`~ ${path}: ${show(a)} → ${show(b)}`);
    return;
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  for (const key of Object.keys(ao)) {
    const childPath = `${path}.${key}`;
    if (!Object.prototype.hasOwnProperty.call(bo, key)) {
      lines.push(`- ${childPath}`);
    } else {
      diffValues(ao[key], bo[key], childPath, lines);
    }
  }
  for (const key of Object.keys(bo)) {
    if (!Object.prototype.hasOwnProperty.call(ao, key)) {
      lines.push(`+ ${path}.${key} = ${show(bo[key])}`);
    }
  }
}

export function diffJson(
  input: string,
  secondary?: string,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  if (secondary === undefined || secondary.trim() === '') {
    return fail('Second input is empty');
  }
  let left: unknown;
  let right: unknown;
  try {
    left = JSON.parse(input);
  } catch {
    return fail('First input is not valid JSON');
  }
  try {
    right = JSON.parse(secondary);
  } catch {
    return fail('Second input is not valid JSON');
  }
  const lines: string[] = [];
  diffValues(left, right, '$', lines);
  return { status: 'ok', output: lines.length > 0 ? lines.join('\n') : 'No differences' };
}

const tool: ToolModule = {
  id: 'json-diff',
  name: 'JSON Diff',
  category: 'Test & compare',
  description: 'Compare two JSON documents structurally, ignoring key order.',
  keywords: ['json', 'diff', 'compare', 'structure'],
  sample: '{"a":1,"b":2}',
  secondarySample: '{"a":9,"c":3}',
  outputExtension: '.txt',
  options: [],
  transform: (input: string, _options: Record<string, string | number | boolean>, secondary?: string) =>
    diffJson(input, secondary),
};

export default tool;
