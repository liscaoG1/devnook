import type { ToolModule, ToolOptions, TransformResult } from './types';

function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds} sec`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m} min` : `${m} min ${s} sec`;
}

export function analyzeText(input: string, _options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const words = input.match(/\S+/g) ?? [];
  const wordCount = words.length;
  const sentences = input
    .split(/[.!?]+/)
    .filter((seg) => /[\p{L}\p{N}]/u.test(seg)).length;
  const paragraphs = input
    .split(/\n\s*\n/)
    .filter((p) => p.trim() !== '').length;
  const lines = input.split('\n').length;
  const charsNoSpaces = input.replace(/\s/g, '').length;
  const readingSeconds = Math.max(1, Math.ceil((wordCount / 200) * 60));
  const speakingSeconds = Math.max(1, Math.ceil((wordCount / 130) * 60));
  const avgWords = sentences > 0 ? Math.round((wordCount / sentences) * 10) / 10 : 0;
  const sentenceList = input
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s !== '');
  const longest =
    sentenceList.length > 0
      ? Math.max(...sentenceList.map((s) => (s.match(/\S+/g) ?? []).length))
      : 0;

  const output = [
    `Words: ${wordCount}`,
    `Characters: ${input.length}`,
    `Characters (no spaces): ${charsNoSpaces}`,
    `Sentences: ${sentences}`,
    `Paragraphs: ${paragraphs}`,
    `Lines: ${lines}`,
    `Reading time: ${formatSeconds(readingSeconds)}`,
    `Speaking time: ${formatSeconds(speakingSeconds)}`,
    `Avg. words / sentence: ${avgWords}`,
    `Longest sentence: ${longest} words`,
  ].join('\n');
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'text-analyzer',
  name: 'Text Analyzer',
  category: 'Text',
  description: 'Words, sentences, paragraphs, reading time, and averages for any text.',
  keywords: ['text', 'analyzer', 'word counter', 'reading time', 'sentences'],
  sample: 'Hello world. This is a test!\n\nSecond paragraph here.',
  outputExtension: '.txt',
  options: [],
  transform: analyzeText,
};

export default tool;
