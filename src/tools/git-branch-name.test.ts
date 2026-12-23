import { describe, expect, test } from 'vitest';
import tool, { gitBranchName, slugifyTitle } from './git-branch-name';
import type { ToolOptions } from './types';

const output = (input: string, options: ToolOptions = {}): string => {
  const result = gitBranchName(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('slugifyTitle', () => {
  test.each([
    ['Add dark mode', 'add-dark-mode'],
    ['Café déjà vu: Part 2!', 'cafe-deja-vu-part-2'],
    ['add_new   FEATURE', 'add-new-feature'],
    ['---trim hyphens---', 'trim-hyphens'],
  ])('%s -> %s', (input, expected) => {
    expect(slugifyTitle(input)).toBe(expected);
  });
});

describe('gitBranchName', () => {
  test('defaults to feat/ without a ticket', () => {
    expect(output('Add dark mode')).toBe('feat/add-dark-mode');
  });

  test('inserts the ticket keeping its case', () => {
    expect(output('Add dark mode', { ticket: 'PROJ-123' })).toBe(
      'feat/PROJ-123-add-dark-mode',
    );
  });

  test.each(['feat', 'fix', 'hotfix', 'chore', 'docs', 'test'])(
    'supports the %s type',
    (type) => {
      expect(output('Fix login bug!', { type })).toBe(`${type}/fix-login-bug`);
    },
  );

  test('falls back to feat for an unknown type', () => {
    expect(output('Add dark mode', { type: 'bogus' })).toBe(
      'feat/add-dark-mode',
    );
  });

  test('normalises ticket separators to hyphens', () => {
    expect(output('Add dark mode', { ticket: ' PROJ 123 ' })).toBe(
      'feat/PROJ-123-add-dark-mode',
    );
    expect(output('Add dark mode', { ticket: 'PROJ/123' })).toBe(
      'feat/PROJ-123-add-dark-mode',
    );
  });

  test('ignores a whitespace-only ticket', () => {
    expect(output('Add dark mode', { ticket: '   ' })).toBe(
      'feat/add-dark-mode',
    );
  });

  test('errors on empty input', () => {
    expect(gitBranchName('   ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('errors when the title has no usable characters', () => {
    expect(gitBranchName('!!!', {})).toEqual({
      status: 'error',
      error: { message: 'No valid characters in title' },
    });
  });
});

describe('git-branch-name tool metadata', () => {
  test('matches the spec', () => {
    expect(tool.id).toBe('git-branch-name');
    expect(tool.name).toBe('Git Branch Name Generator');
    expect(tool.category).toBe('Generate');
    expect(tool.options).toEqual([
      {
        key: 'type',
        label: 'Type',
        kind: 'select',
        choices: [
          { value: 'feat', label: 'feat' },
          { value: 'fix', label: 'fix' },
          { value: 'hotfix', label: 'hotfix' },
          { value: 'chore', label: 'chore' },
          { value: 'docs', label: 'docs' },
          { value: 'test', label: 'test' },
        ],
        default: 'feat',
      },
      { key: 'ticket', label: 'Ticket', kind: 'text', default: '' },
    ]);
    expect(output(tool.sample)).toBe('feat/add-dark-mode');
  });
});
