import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const TYPES = ['feat', 'fix', 'hotfix', 'chore', 'docs', 'test'] as const;

/** Lowercase slug: strip diacritics, collapse non-alphanumeric runs to hyphens. */
export function slugifyTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normaliseTicket(raw: string): string {
  return raw
    .trim()
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function gitBranchName(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');

  const slug = slugifyTitle(input);
  if (slug === '') return fail('No valid characters in title');

  const typeOption = String(options.type ?? 'feat');
  const type = (TYPES as readonly string[]).includes(typeOption)
    ? typeOption
    : 'feat';

  const ticket = normaliseTicket(String(options.ticket ?? ''));
  const output =
    ticket === '' ? `${type}/${slug}` : `${type}/${ticket}-${slug}`;
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'git-branch-name',
  name: 'Git Branch Name Generator',
  category: 'Generate',
  description:
    'Build a conventional branch name like feat/PROJ-123-add-dark-mode from a title.',
  keywords: ['git', 'branch', 'conventional', 'slug'],
  sample: 'Add dark mode',
  outputExtension: '.txt',
  options: [
    {
      key: 'type',
      label: 'Type',
      kind: 'select',
      choices: TYPES.map((value) => ({ value, label: value })),
      default: 'feat',
    },
    { key: 'ticket', label: 'Ticket', kind: 'text', default: '' },
  ],
  transform: gitBranchName,
};

export default tool;
