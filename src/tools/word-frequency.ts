import type { ToolModule, ToolOptions, TransformResult } from './types';

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []).map((w) =>
    w.replace(/^'+|'+$/g, ''),
  ).filter(Boolean);
}

export function wordFrequency(input: string, _options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const words = tokenize(input);
  const counts = new Map<string, number>();
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  const sorted = [...counts.entries()].sort(
    (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1),
  );

  const sections: string[] = [
    sorted.map(([word, count]) => `${word} ×${count}`).join('\n'),
  ];

  // Repeated phrases: n-grams of length 2..4 occurring at least twice.
  const phraseCounts = new Map<string, { count: number; n: number }>();
  for (let n = 2; n <= 4; n += 1) {
    for (let i = 0; i + n <= words.length; i += 1) {
      const phrase = words.slice(i, i + n).join(' ');
      const existing = phraseCounts.get(phrase);
      if (existing) {
        existing.count += 1;
      } else {
        phraseCounts.set(phrase, { count: 1, n });
      }
    }
  }
  const phrases = [...phraseCounts.entries()]
    .filter(([, entry]) => entry.count >= 2)
    .sort((a, b) => b[1].n - a[1].n || b[1].count - a[1].count);
  if (phrases.length > 0) {
    sections.push(
      `Repeated phrases:\n${phrases.map(([p, entry]) => `${p} ×${entry.count}`).join('\n')}`,
    );
  }

  const doubles: string[] = [];
  for (let i = 1; i < words.length; i += 1) {
    if (words[i] === words[i - 1]) doubles.push(`${words[i - 1]} ${words[i]}`);
  }
  if (doubles.length > 0) {
    sections.push(`Adjacent duplicates:\n${[...new Set(doubles)].join('\n')}`);
  }

  return { status: 'ok', output: sections.join('\n\n') };
}

const tool: ToolModule = {
  id: 'word-frequency',
  name: 'Word Frequency',
  category: 'Text',
  description: 'Count word frequencies and find repeated phrases or doubled words.',
  keywords: ['word', 'frequency', 'count', 'phrases', 'duplicates'],
  sample: 'the quick brown fox jumps over the lazy dog. the quick brown fox sleeps.',
  outputExtension: '.txt',
  options: [],
  transform: wordFrequency,
};

export default tool;
