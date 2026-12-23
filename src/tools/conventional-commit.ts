import type { ToolModule, ToolOptions, TransformResult } from './types';

const TYPES = [
  'feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'chore',
  'build', 'ci', 'revert',
];

export function buildConventionalCommit(
  input: string,
  options: ToolOptions,
): TransformResult {
  const subject = input.trim().replace(/\.$/, '').trim();
  if (subject === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  let type = String(options.type ?? 'feat').toLowerCase();
  if (!TYPES.includes(type)) type = 'feat';
  const scope = String(options.scope ?? '').trim();
  const breaking = Boolean(options.breaking);
  const body = String(options.body ?? '').trim();

  const head = `${type}${scope ? `(${scope})` : ''}${breaking ? '!' : ''}: ${subject}`;
  const parts = [head];
  if (body !== '') parts.push(body);
  if (breaking) {
    parts.push(
      body !== ''
        ? 'BREAKING CHANGE: this change breaks backward compatibility.'
        : 'BREAKING CHANGE: this change breaks backward compatibility.',
    );
  }
  return { status: 'ok', output: parts.join('\n\n') };
}

const tool: ToolModule = {
  id: 'conventional-commit',
  name: 'Conventional Commit Builder',
  category: 'Generate',
  description: 'Build well-formed conventional commit messages.',
  keywords: ['git', 'commit', 'conventional', 'message'],
  sample: 'add dark mode toggle',
  outputExtension: '.txt',
  options: [
    {
      key: 'type',
      label: 'Type',
      kind: 'select',
      choices: TYPES.map((t) => ({ value: t, label: t })),
      default: 'feat',
    },
    { key: 'scope', label: 'Scope (optional)', kind: 'text', default: '' },
    { key: 'breaking', label: 'Breaking change', kind: 'checkbox', default: false },
    { key: 'body', label: 'Body (optional)', kind: 'text', default: '' },
  ],
  transform: buildConventionalCommit,
};

export default tool;
