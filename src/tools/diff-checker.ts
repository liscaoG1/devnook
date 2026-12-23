import { sortJsonValue } from './json-formatter';
import type { ToolModule, ToolOptions, TransformResult } from './types';

export interface DiffLine {
  type: 'common' | 'remove' | 'add';
  text: string;
}

/**
 * Safety caps for Myers diff. Common prefix/suffix trimming plus linear-space
 * divide-and-conquer lets typical edits across tens of thousands of lines run
 * quickly in O(N + M) memory, while MAX_DIFF_EDITS bounds completely unrelated
 * inputs so the tab never freezes.
 */
export const MAX_DIFF_LINES = 50_000;
export const MAX_DIFF_EDITS = 8_000;

export class DiffLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DiffLimitError';
  }
}

function commonPrefixLength(a: string[], b: string[]): number {
  const limit = Math.min(a.length, b.length);
  let i = 0;
  while (i < limit && a[i] === b[i]) i += 1;
  return i;
}

function commonSuffixLength(a: string[], b: string[], prefix: number): number {
  const limit = Math.min(a.length, b.length) - prefix;
  let i = 0;
  while (i < limit && a[a.length - 1 - i] === b[b.length - 1 - i]) i += 1;
  return i;
}

/**
 * Finds the middle snake of a Myers shortest edit script between
 * `a[aStart..aEnd)` and `b[bStart..bEnd)` using O(N + M) space.
 */
function findMiddleSnake(
  a: string[],
  aStart: number,
  aEnd: number,
  b: string[],
  bStart: number,
  bEnd: number,
  vf: Int32Array,
  vb: Int32Array,
  maxD: number,
): { x: number; y: number; u: number; v: number; d: number } {
  const n = aEnd - aStart;
  const m = bEnd - bStart;
  const delta = n - m;
  const odd = (delta & 1) !== 0;
  const offset = maxD + 1;
  const limit = Math.min(Math.ceil((n + m) / 2), maxD);

  vf[offset + 1] = 0;
  vb[offset + 1] = 0;

  for (let d = 0; d <= limit; d += 1) {
    // Forward pass
    for (let k = -d; k <= d; k += 2) {
      const idx = offset + k;
      let x: number;
      if (k === -d || (k !== d && vf[idx - 1] < vf[idx + 1])) {
        x = vf[idx + 1];
      } else {
        x = vf[idx - 1] + 1;
      }
      let y = x - k;
      const startX = x;
      const startY = y;
      while (x < n && y < m && a[aStart + x] === b[bStart + y]) {
        x += 1;
        y += 1;
      }
      vf[idx] = x;

      if (odd && k >= delta - (d - 1) && k <= delta + (d - 1)) {
        const bIdx = offset + (delta - k);
        if (x + vb[bIdx] >= n) {
          return {
            x: aStart + startX,
            y: bStart + startY,
            u: aStart + x,
            v: bStart + y,
            d: 2 * d - 1,
          };
        }
      }
    }

    // Backward pass
    for (let k = -d; k <= d; k += 2) {
      const idx = offset + k;
      let x: number;
      if (k === -d || (k !== d && vb[idx - 1] < vb[idx + 1])) {
        x = vb[idx + 1];
      } else {
        x = vb[idx - 1] + 1;
      }
      let y = x - k;
      const startX = x;
      const startY = y;
      while (x < n && y < m && a[aEnd - 1 - x] === b[bEnd - 1 - y]) {
        x += 1;
        y += 1;
      }
      vb[idx] = x;

      if (!odd && k >= -d + delta && k <= d + delta) {
        const fIdx = offset + (delta - k);
        if (vf[fIdx] + x >= n) {
          return {
            x: aEnd - x,
            y: bEnd - y,
            u: aEnd - startX,
            v: bEnd - startY,
            d: 2 * d,
          };
        }
      }
    }
  }

  throw new DiffLimitError(
    `Inputs differ by more than ${maxD * 2} edits; trim or compare smaller sections.`,
  );
}

function myersRecurse(
  a: string[],
  aStart: number,
  aEnd: number,
  b: string[],
  bStart: number,
  bEnd: number,
  vf: Int32Array,
  vb: Int32Array,
  maxD: number,
  out: DiffLine[],
): void {
  const n = aEnd - aStart;
  const m = bEnd - bStart;

  if (n === 0) {
    for (let j = bStart; j < bEnd; j += 1) {
      out.push({ type: 'add', text: b[j] });
    }
    return;
  }
  if (m === 0) {
    for (let i = aStart; i < aEnd; i += 1) {
      out.push({ type: 'remove', text: a[i] });
    }
    return;
  }

  const snake = findMiddleSnake(a, aStart, aEnd, b, bStart, bEnd, vf, vb, maxD);

  if (snake.d > 1) {
    myersRecurse(a, aStart, snake.x, b, bStart, snake.y, vf, vb, maxD, out);
    for (let i = snake.x; i < snake.u; i += 1) {
      out.push({ type: 'common', text: a[i] });
    }
    myersRecurse(a, snake.u, aEnd, b, snake.v, bEnd, vf, vb, maxD, out);
  } else if (m > n) {
    for (let i = aStart; i < snake.x; i += 1) {
      out.push({ type: 'common', text: a[i] });
    }
    for (let j = snake.y; j < snake.y + (m - n); j += 1) {
      out.push({ type: 'add', text: b[j] });
    }
    for (let i = snake.x; i < aEnd; i += 1) {
      out.push({ type: 'common', text: a[i] });
    }
  } else if (n > m) {
    for (let i = aStart; i < snake.x; i += 1) {
      out.push({ type: 'common', text: a[i] });
    }
    for (let i = snake.x; i < snake.x + (n - m); i += 1) {
      out.push({ type: 'remove', text: a[i] });
    }
    for (let i = snake.x + (n - m); i < aEnd; i += 1) {
      out.push({ type: 'common', text: a[i] });
    }
  } else {
    for (let i = aStart; i < aEnd; i += 1) {
      out.push({ type: 'common', text: a[i] });
    }
  }
}

/**
 * Reorders contiguous remove/add runs so removals always precede additions
 * (`-old` followed by `+new`), giving clean readable output regardless of
 * divide-and-conquer split points.
 */
function normalizeDiffOrder(lines: DiffLine[]): DiffLine[] {
  const result: DiffLine[] = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].type === 'common') {
      result.push(lines[i]);
      i += 1;
      continue;
    }
    const removes: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (i < lines.length && lines[i].type !== 'common') {
      if (lines[i].type === 'remove') removes.push(lines[i]);
      else adds.push(lines[i]);
      i += 1;
    }
    result.push(...removes, ...adds);
  }
  return result;
}

/**
 * Line-based linear-space Myers diff with common prefix/suffix trimming.
 * Throws `DiffLimitError` if the edit distance exceeds `maxEdits`.
 */
export function diffLines(
  a: string[],
  b: string[],
  maxEdits = MAX_DIFF_EDITS,
): DiffLine[] {
  const prefix = commonPrefixLength(a, b);
  const suffix = commonSuffixLength(a, b, prefix);

  const aEnd = a.length - suffix;
  const bEnd = b.length - suffix;
  const out: DiffLine[] = [];

  for (let i = 0; i < prefix; i += 1) {
    out.push({ type: 'common', text: a[i] });
  }

  const midN = aEnd - prefix;
  const midM = bEnd - prefix;
  if (midN === 0) {
    for (let j = prefix; j < bEnd; j += 1) {
      out.push({ type: 'add', text: b[j] });
    }
  } else if (midM === 0) {
    for (let i = prefix; i < aEnd; i += 1) {
      out.push({ type: 'remove', text: a[i] });
    }
  } else {
    const maxD = Math.max(1, Math.min(Math.ceil((midN + midM) / 2), Math.ceil(maxEdits / 2)));
    const size = 2 * maxD + 3;
    const vf = new Int32Array(size);
    const vb = new Int32Array(size);
    myersRecurse(a, prefix, aEnd, b, prefix, bEnd, vf, vb, maxD, out);
  }

  for (let i = aEnd; i < a.length; i += 1) {
    out.push({ type: 'common', text: a[i] });
  }

  return normalizeDiffOrder(out);
}

const PREFIX: Record<DiffLine['type'], string> = {
  common: ' ',
  remove: '-',
  add: '+',
};

function splitLines(text: string): string[] {
  return text === '' ? [] : text.split('\n');
}

function prettyJson(text: string, side: 'left' | 'right'): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(
      `${side === 'left' ? 'Left' : 'Right'} side is not valid JSON: ${
        error instanceof Error ? error.message : 'parse error'
      }`,
    );
  }
  return JSON.stringify(sortJsonValue(parsed), null, 2);
}

export function diffText(
  input: string,
  options: ToolOptions,
  secondary?: string,
): TransformResult {
  const jsonMode = options.jsonMode === true;
  let left = input;
  let right = secondary ?? '';
  if (jsonMode) {
    try {
      left = prettyJson(left, 'left');
      right = prettyJson(right, 'right');
    } catch (error) {
      return {
        status: 'error',
        error: {
          message:
            error instanceof Error ? error.message : 'Could not parse JSON',
        },
      };
    }
  }

  const lines = splitLines(left);
  const rightLines = splitLines(right);
  if (lines.length > MAX_DIFF_LINES || rightLines.length > MAX_DIFF_LINES) {
    const side =
      lines.length > MAX_DIFF_LINES
        ? `The left side has ${lines.length} lines`
        : `The right side has ${rightLines.length} lines`;
    return {
      status: 'error',
      error: {
        message:
          `${side}; the line limit is ${MAX_DIFF_LINES} per side. ` +
          'Trim the input before diffing.',
      },
    };
  }

  try {
    const diff = diffLines(lines, rightLines);
    return {
      status: 'ok',
      output: diff.map((line) => `${PREFIX[line.type]}${line.text}`).join('\n'),
    };
  } catch (error) {
    if (error instanceof DiffLimitError) {
      return { status: 'error', error: { message: error.message } };
    }
    throw error;
  }
}

const tool: ToolModule = {
  id: 'diff-checker',
  name: 'Diff Checker',
  category: 'Test & compare',
  description:
    'Show a line-by-line diff of two texts, with a JSON-aware mode.',
  keywords: ['diff', 'compare', 'difference'],
  sample: 'alpha\nbravo\ncharlie',
  secondarySample: 'alpha\nbravo changed\ncharlie',
  outputExtension: '.diff',
  options: [
    {
      key: 'jsonMode',
      label: 'Parse both sides as JSON and sort keys first',
      kind: 'checkbox',
      default: false,
    },
  ],
  transform: diffText,
};

export default tool;
