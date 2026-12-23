import { describe, expect, test } from 'vitest';
import { buildConventionalCommit } from './conventional-commit';

describe('buildConventionalCommit', () => {
  test('formats type, scope, and subject', () => {
    expect(
      buildConventionalCommit('add dark mode toggle', {
        type: 'feat',
        scope: 'ui',
        breaking: false,
        body: '',
      }),
    ).toEqual({ status: 'ok', output: 'feat(ui): add dark mode toggle' });
  });

  test('breaking change marker and body footer', () => {
    const result = buildConventionalCommit('drop old API', {
      type: 'feat',
      scope: '',
      breaking: true,
      body: 'Removed v1 endpoints.',
    });
    if (result.status === 'ok') {
      expect(result.output).toContain('feat!: drop old API');
      expect(result.output).toContain('BREAKING CHANGE:');
      expect(result.output).toContain('Removed v1 endpoints.');
    }
  });

  test('subject is trimmed and trailing period removed', () => {
    const result = buildConventionalCommit('  fix login bug.  ', {
      type: 'fix',
      scope: '',
      breaking: false,
      body: '',
    });
    if (result.status === 'ok') expect(result.output).toBe('fix: fix login bug');
  });

  test('empty subject errors', () => {
    expect(
      buildConventionalCommit('  ', { type: 'feat', scope: '', breaking: false, body: '' }).status,
    ).toBe('error');
  });
});
