import { runDiffInWorker } from './diffTask';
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

function commonPrefixRange(
  a: string[],
  aStart: number,
  aEnd: number,
  b: string[],
  bStart: number,
  bEnd: number,
): number {
  const limit = Math.min(aEnd - aStart, bEnd - bStart);
  let i = 0;
  while (i < limit && a[aStart + i] === b[bStart + i]) i += 1;
  return i;
}

function commonSuffixRange(
  a: string[],
  aStart: number,
  aEnd: number,
  b: string[],
  bStart: number,
  bEnd: number,
  prefix: number,
): number {
  const limit = Math.min(aEnd - aStart, bEnd - bStart) - prefix;
  let i = 0;
  while (i < limit && a[aEnd - 1 - i] === b[bEnd - 1 - i]) i += 1;
  return i;
}

/**
 * Extracts Longest Increasing Subsequence anchors over lines that appear
 * exactly once in both `a[aStart..aEnd)` and `b[bStart..bEnd)` (patience diff).
 */
function findPatienceAnchors(
  a: string[],
  aStart: number,
  aEnd: number,
  b: string[],
  bStart: number,
  bEnd: number,
): { aIndices: number[]; bIndices: number[] } {
  const n = aEnd - aStart;
  const m = bEnd - bStart;
  if (n < 8 || m < 8) return { aIndices: [], bIndices: [] };

  const aPos = new Map<string, number>();
  for (let i = aStart; i < aEnd; i += 1) {
    const line = a[i];
    aPos.set(line, aPos.has(line) ? -1 : i);
  }

  const bPosForA = new Int32Array(n).fill(-1);
  for (let j = bStart; j < bEnd; j += 1) {
    const aIdx = aPos.get(b[j]);
    if (aIdx === undefined || aIdx < 0) continue;
    const slot = aIdx - aStart;
    bPosForA[slot] = bPosForA[slot] === -1 ? j : -2;
  }

  const candA: number[] = [];
  const candB: number[] = [];
  for (let slot = 0; slot < n; slot += 1) {
    const bIdx = bPosForA[slot];
    if (bIdx >= 0) {
      candA.push(aStart + slot);
      candB.push(bIdx);
    }
  }

  const kLen = candA.length;
  if (kLen === 0) return { aIndices: [], bIndices: [] };

  const tailsIdx: number[] = [];
  const prev = new Int32Array(kLen);
  for (let i = 0; i < kLen; i += 1) {
    const val = candB[i];
    let lo = 0;
    let hi = tailsIdx.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (candB[tailsIdx[mid]] < val) lo = mid + 1;
      else hi = mid;
    }
    prev[i] = lo > 0 ? tailsIdx[lo - 1] : -1;
    tailsIdx[lo] = i;
  }

  const lisLen = tailsIdx.length;
  const aIndices = new Array<number>(lisLen);
  const bIndices = new Array<number>(lisLen);
  let curr = tailsIdx[lisLen - 1];
  for (let pos = lisLen - 1; pos >= 0; pos -= 1) {
    aIndices[pos] = candA[curr];
    bIndices[pos] = candB[curr];
    curr = prev[curr];
  }
  return { aIndices, bIndices };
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
  reportMaxEdits: number,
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
    `Inputs differ by more than ${reportMaxEdits} edits; trim or compare smaller sections.`,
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
  reportMaxEdits: number,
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

  const snake = findMiddleSnake(
    a,
    aStart,
    aEnd,
    b,
    bStart,
    bEnd,
    vf,
    vb,
    maxD,
    reportMaxEdits,
  );

  if (snake.d > 1) {
    myersRecurse(a, aStart, snake.x, b, bStart, snake.y, vf, vb, maxD, reportMaxEdits, out);
    for (let i = snake.x; i < snake.u; i += 1) {
      out.push({ type: 'common', text: a[i] });
    }
    myersRecurse(a, snake.u, aEnd, b, snake.v, bEnd, vf, vb, maxD, reportMaxEdits, out);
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
    for (let j = 0; j < removes.length; j += 1) result.push(removes[j]);
    for (let j = 0; j < adds.length; j += 1) result.push(adds[j]);
  }
  return result;
}

/**
 * Line-based linear-space Myers diff with common prefix/suffix trimming and
 * patience unique-line anchor splitting. Enforces `maxEdits` cumulatively
 * across all anchor-split hunks, throwing `DiffLimitError` if exceeded.
 */
export function diffLines(
  a: string[],
  b: string[],
  maxEdits = MAX_DIFF_EDITS,
): DiffLine[] {
  const prefix = commonPrefixRange(a, 0, a.length, b, 0, b.length);
  const suffix = commonSuffixRange(a, 0, a.length, b, 0, b.length, prefix);

  const aEnd = a.length - suffix;
  const bEnd = b.length - suffix;
  const out: DiffLine[] = [];

  for (let i = 0; i < prefix; i += 1) {
    out.push({ type: 'common', text: a[i] });
  }

  const midN = aEnd - prefix;
  const midM = bEnd - prefix;
  if (midN === 0) {
    if (midM > maxEdits) {
      throw new DiffLimitError(
        `Inputs differ by more than ${maxEdits} edits; trim or compare smaller sections.`,
      );
    }
    for (let j = prefix; j < bEnd; j += 1) {
      out.push({ type: 'add', text: b[j] });
    }
  } else if (midM === 0) {
    if (midN > maxEdits) {
      throw new DiffLimitError(
        `Inputs differ by more than ${maxEdits} edits; trim or compare smaller sections.`,
      );
    }
    for (let i = prefix; i < aEnd; i += 1) {
      out.push({ type: 'remove', text: a[i] });
    }
  } else {
    const anchors = findPatienceAnchors(a, prefix, aEnd, b, prefix, bEnd);
    const overallMaxD = Math.max(
      1,
      Math.min(Math.ceil((midN + midM) / 2), Math.ceil(maxEdits / 2)),
    );
    let vf: Int32Array | null = null;
    let vb: Int32Array | null = null;
    let remainingEdits = maxEdits;

    const anchorCount = anchors.aIndices.length;
    let curA = prefix;
    let curB = prefix;

    for (let s = 0; s <= anchorCount; s += 1) {
      const nextA = s < anchorCount ? anchors.aIndices[s] : aEnd;
      const nextB = s < anchorCount ? anchors.bIndices[s] : bEnd;

      const segPrefix = commonPrefixRange(a, curA, nextA, b, curB, nextB);
      const segSuffix = commonSuffixRange(
        a,
        curA,
        nextA,
        b,
        curB,
        nextB,
        segPrefix,
      );

      for (let i = curA; i < curA + segPrefix; i += 1) {
        out.push({ type: 'common', text: a[i] });
      }

      const midAStart = curA + segPrefix;
      const midAEnd = nextA - segSuffix;
      const midBStart = curB + segPrefix;
      const midBEnd = nextB - segSuffix;
      const segN = midAEnd - midAStart;
      const segM = midBEnd - midBStart;

      if (segN === 0 && segM > 0) {
        if (segM > remainingEdits) {
          throw new DiffLimitError(
            `Inputs differ by more than ${maxEdits} edits; trim or compare smaller sections.`,
          );
        }
        remainingEdits -= segM;
        for (let j = midBStart; j < midBEnd; j += 1) {
          out.push({ type: 'add', text: b[j] });
        }
      } else if (segM === 0 && segN > 0) {
        if (segN > remainingEdits) {
          throw new DiffLimitError(
            `Inputs differ by more than ${maxEdits} edits; trim or compare smaller sections.`,
          );
        }
        remainingEdits -= segN;
        for (let i = midAStart; i < midAEnd; i += 1) {
          out.push({ type: 'remove', text: a[i] });
        }
      } else if (segN > 0 && segM > 0) {
        if (remainingEdits <= 0 || Math.abs(segN - segM) > remainingEdits) {
          throw new DiffLimitError(
            `Inputs differ by more than ${maxEdits} edits; trim or compare smaller sections.`,
          );
        }
        if (!vf || !vb) {
          const size = 2 * overallMaxD + 3;
          vf = new Int32Array(size);
          vb = new Int32Array(size);
        }
        const subMaxD = Math.max(
          1,
          Math.min(Math.ceil((segN + segM) / 2), Math.ceil(remainingEdits / 2)),
        );
        const outStart = out.length;
        myersRecurse(
          a,
          midAStart,
          midAEnd,
          b,
          midBStart,
          midBEnd,
          vf,
          vb,
          subMaxD,
          maxEdits,
          out,
        );
        let usedEdits = 0;
        for (let k = outStart; k < out.length; k += 1) {
          if (out[k].type !== 'common') usedEdits += 1;
        }
        if (usedEdits > remainingEdits) {
          throw new DiffLimitError(
            `Inputs differ by more than ${maxEdits} edits; trim or compare smaller sections.`,
          );
        }
        remainingEdits -= usedEdits;
      }

      for (let i = midAEnd; i < nextA; i += 1) {
        out.push({ type: 'common', text: a[i] });
      }

      if (s < anchorCount) {
        out.push({ type: 'common', text: a[nextA] });
        curA = nextA + 1;
        curB = nextB + 1;
      }
    }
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
  transform: (input, options, secondary) =>
    runDiffInWorker(input, options, secondary, diffText),
};

export default tool;
