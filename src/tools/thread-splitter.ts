import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function suffix(index: number, total: number): string {
  return ` (${index}/${total})`;
}

class LimitTooSmallError extends Error {}

/**
 * Greedy word-boundary chunking. `capacityFor(i)` is the maximum content
 * length for the i-th (0-based) chunk, so a numbered suffix can be reserved
 * up front. A single word longer than the capacity is hard-split so no
 * content is ever lost.
 */
function chunkWords(
  words: string[],
  capacityFor: (index: number) => number,
): string[] {
  const chunks: string[] = [];
  let current = '';

  const flush = (): void => {
    if (current !== '') {
      chunks.push(current);
      current = '';
    }
  };

  for (let word of words) {
    // Loop until the (remainder of the) word is placed.
    for (;;) {
      const capacity = capacityFor(chunks.length);
      if (capacity < 1) throw new LimitTooSmallError();

      if (current === '') {
        if (word.length <= capacity) {
          current = word;
          break;
        }
        let sliceEnd = capacity;
        if (
          sliceEnd > 0 &&
          sliceEnd < word.length &&
          word.charCodeAt(sliceEnd - 1) >= 0xd800 &&
          word.charCodeAt(sliceEnd - 1) <= 0xdbff &&
          word.charCodeAt(sliceEnd) >= 0xdc00 &&
          word.charCodeAt(sliceEnd) <= 0xdfff
        ) {
          sliceEnd -= 1;
        }
        if (sliceEnd === 0) throw new LimitTooSmallError();
        chunks.push(word.slice(0, sliceEnd));
        word = word.slice(sliceEnd);
        continue;
      }

      if (current.length + 1 + word.length <= capacity) {
        current = `${current} ${word}`;
        break;
      }

      flush();
    }
  }
  flush();
  return chunks;
}

export function splitThread(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');

  const limit = Math.trunc(Number(options.limit ?? 280));
  if (!Number.isFinite(limit) || limit < 1) {
    return fail('Limit must be a positive number');
  }
  const numbered = options.numbered !== false;

  const collapsed = input.trim().replace(/\s+/g, ' ');
  const words = collapsed.split(' ');

  try {
    if (!numbered) {
      const chunks = chunkWords(words, () => limit);
      return { status: 'ok', output: chunks.join('\n\n') };
    }

    // First pass with no reserve tells us whether numbering is needed at
    // all; a single post needs no suffix.
    let chunks = chunkWords(words, () => limit);
    if (chunks.length === 1) {
      return { status: 'ok', output: chunks[0] };
    }

    // Re-chunk reserving room for the ` (i/n)` suffix. The guessed total
    // only matters through its digit count, so this converges in a couple
    // of passes even across a power-of-ten boundary (9 -> 10 chunks).
    let totalGuess = chunks.length;
    for (let pass = 0; pass < 10; pass += 1) {
      chunks = chunkWords(
        words,
        (index) => limit - suffix(index + 1, totalGuess).length,
      );
      if (chunks.length === totalGuess) break;
      totalGuess = chunks.length;
    }

    const total = chunks.length;
    const posts = chunks.map((chunk, i) =>
      total > 1 ? `${chunk}${suffix(i + 1, total)}` : chunk,
    );
    return { status: 'ok', output: posts.join('\n\n') };
  } catch (err) {
    if (err instanceof LimitTooSmallError) {
      return fail(
        'Limit is too small to fit the post text plus its (i/n) numbering suffix; increase the limit',
      );
    }
    return fail(err instanceof Error ? err.message : 'Failed to split text');
  }
}

const tool: ToolModule = {
  id: 'thread-splitter',
  name: 'Thread Splitter',
  category: 'Text',
  description:
    'Split long text into thread posts at word boundaries, optionally with (1/3) numbering counted against the character limit.',
  keywords: ['thread', 'split', '280', 'twitter', 'posts', 'character limit'],
  sample:
    'Shipping a thread splitter was trickier than it looked because numbering must fit inside the same limit as the text itself, so every post reserves a few characters for its (1/3) suffix before any words are placed into it. That way no post ever overflows when the suffix is finally added.',
  outputExtension: '.txt',
  options: [
    { key: 'limit', label: 'Character limit per post', kind: 'number', default: 280 },
    { key: 'numbered', label: 'Number posts (1/3)', kind: 'checkbox', default: true },
  ],
  transform: splitThread,
};

export default tool;
