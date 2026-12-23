import type { ToolModule, ToolOptions, TransformResult } from './types';

/**
 * Split on runs of non-alphanumerics, then on camel humps:
 * an acronym boundary (HTTPResponse → HTTP Response) and a
 * lower/digit-to-upper boundary (fooBar → foo Bar).
 */
export function splitWords(input: string): string[] {
  return input
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .flatMap((token) =>
      token
        .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .split(' ')
        .filter(Boolean),
    );
}

const capitalize = (word: string): string =>
  word.charAt(0).toUpperCase() + word.slice(1);

export function convertCase(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const words = splitWords(input);
  if (words.length === 0) {
    return { status: 'error', error: { message: 'No words found in input' } };
  }
  const lower = words.map((word) => word.toLowerCase());
  const target = String(options.target ?? 'camelCase');

  if (target === 'slug') {
    const stripped = input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const slugWords = splitWords(stripped).map((word) => word.toLowerCase());
    return { status: 'ok', output: slugWords.join('-') };
  }

  switch (target) {
    case 'PascalCase':
      return { status: 'ok', output: lower.map(capitalize).join('') };
    case 'snake_case':
      return { status: 'ok', output: lower.join('_') };
    case 'kebab-case':
      return { status: 'ok', output: lower.join('-') };
    case 'SCREAMING_SNAKE_CASE':
      return { status: 'ok', output: lower.join('_').toUpperCase() };
    case 'Title Case':
      return { status: 'ok', output: lower.map(capitalize).join(' ') };
    case 'sentence case':
      return {
        status: 'ok',
        output: [capitalize(lower[0]), ...lower.slice(1)].join(' '),
      };
    case 'camelCase':
    default:
      return {
        status: 'ok',
        output: [lower[0], ...lower.slice(1).map(capitalize)].join(''),
      };
  }
}

const tool: ToolModule = {
  id: 'case-converter',
  name: 'Case Converter',
  category: 'Generate',
  description:
    'Convert text between camelCase, PascalCase, snake_case, kebab-case, slug, and more.',
  keywords: ['case', 'camelcase', 'snake', 'kebab', 'pascal', 'title'],
  sample: 'hello_world-fooBar baz',
  outputExtension: '.txt',
  options: [
    {
      key: 'target',
      label: 'Target case',
      kind: 'select',
      choices: [
        { value: 'camelCase', label: 'camelCase' },
        { value: 'PascalCase', label: 'PascalCase' },
        { value: 'snake_case', label: 'snake_case' },
        { value: 'kebab-case', label: 'kebab-case' },
        { value: 'slug', label: 'slug' },
        { value: 'SCREAMING_SNAKE_CASE', label: 'SCREAMING_SNAKE_CASE' },
        { value: 'Title Case', label: 'Title Case' },
        { value: 'sentence case', label: 'sentence case' },
      ],
      default: 'camelCase',
    },
  ],
  transform: convertCase,
};

export default tool;
