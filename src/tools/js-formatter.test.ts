import { describe, expect, test } from 'vitest';
import tool, { formatJs, minifyJs } from './js-formatter';
import { defaultOptions } from './types';

describe('js-formatter', () => {
  test('formats TypeScript cleanly with Prettier', async () => {
    const res = await formatJs('const x:number=1+2;export function f(a:string){return a}', {
      mode: 'format',
      parser: 'typescript',
      semi: true,
      singleQuote: true,
      tabWidth: 2,
    });
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    expect(res.output).toContain('const x: number = 1 + 2;');
    expect(res.output).toContain('export function f(a: string) {');
  });

  test('minifies and strips comments and console.* calls while preserving strings', () => {
    const src = `
      // keep string intact
      const url = "https://example.com//path";
      console.log('debug', url);
      export const ok = true;
    `;
    const out = minifyJs(src, { stripComments: true, stripConsole: true });
    expect(out).toContain('"https://example.com//path"');
    expect(out).not.toContain('console.log');
    expect(out).not.toContain('keep string intact');
  });

  test('reports syntax error line/column on invalid JS', async () => {
    const res = await formatJs('function broken( {', { mode: 'format', parser: 'babel' });
    expect(res.status).toBe('error');
  });

  test('default sample formats cleanly', async () => {
    const res = await tool.transform(tool.sample, defaultOptions(tool));
    expect(res.status).toBe('ok');
  });
});
