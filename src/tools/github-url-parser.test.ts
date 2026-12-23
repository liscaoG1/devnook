import { describe, expect, test } from 'vitest';
import { parseGithubUrl } from './github-url-parser';

describe('parseGithubUrl', () => {
  test('parses a blob URL into parts and derived links', () => {
    const result = parseGithubUrl(
      'https://github.com/facebook/react/blob/main/packages/react/src/React.js',
    );
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Owner: facebook');
      expect(result.output).toContain('Repo: react');
      expect(result.output).toContain('Branch: main');
      expect(result.output).toContain('Path: packages/react/src/React.js');
      expect(result.output).toContain(
        'Raw: https://raw.githubusercontent.com/facebook/react/main/packages/react/src/React.js',
      );
      expect(result.output).toContain('Clone: https://github.com/facebook/react.git');
    }
  });

  test('parses a repo root URL', () => {
    const result = parseGithubUrl('github.com/facebook/react');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Owner: facebook');
      expect(result.output).not.toContain('Branch:');
      expect(result.output).toContain('SSH clone: git@github.com:facebook/react.git');
    }
  });

  test('tree URL with nested path', () => {
    const result = parseGithubUrl('https://github.com/o/r/tree/dev/docs/guide');
    if (result.status === 'ok') {
      expect(result.output).toContain('Branch: dev');
      expect(result.output).toContain('Path: docs/guide');
    }
  });

  test('non-GitHub hosts and garbage error', () => {
    expect(parseGithubUrl('https://example.com/a/b').status).toBe('error');
    expect(parseGithubUrl('nope').status).toBe('error');
    expect(parseGithubUrl('  ').status).toBe('error');
  });
});
