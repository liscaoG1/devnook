import { describe, expect, test } from 'vitest';
import { generateGitignore } from './gitignore-generator';

describe('generateGitignore', () => {
  test('combines selected templates with headers', () => {
    const result = generateGitignore('', { node: true, python: true, macos: false });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('# Node');
      expect(result.output).toContain('node_modules/');
      expect(result.output).toContain('# Python');
      expect(result.output).toContain('__pycache__/');
      expect(result.output).not.toContain('.DS_Store');
    }
  });

  test('no templates selected errors', () => {
    const result = generateGitignore('', {
      node: false, python: false, go: false, rust: false, java: false,
      unity: false, macos: false, windows: false, linux: false,
    });
    expect(result.status).toBe('error');
  });
});
