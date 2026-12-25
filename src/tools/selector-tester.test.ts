import { describe, expect, test } from 'vitest';
import tool, { testSelector } from './selector-tester';
import { defaultOptions } from './types';

const HTML = `<nav id="main"><ul class="list"><li data-id="1"><a class="nav-link" href="/docs">Docs</a></li><li data-id="2"><a class="nav-link active" href="/tools">Tools</a></li></ul></nav>`;

describe('selector-tester', () => {
  test('matches CSS selectors and extracts text', () => {
    const res = testSelector(HTML, { mode: 'css', extract: 'text' }, 'ul.list > li a.nav-link.active');
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    const parsed = JSON.parse(res.output);
    expect(parsed.matchCount).toBe(1);
    expect(parsed.matches).toEqual(['Tools']);
  });

  test('matches XPath queries with attributes and predicates', () => {
    const res = testSelector(HTML, { mode: 'xpath', extract: 'attributes' }, '//li[@data-id="2"]/a');
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    const parsed = JSON.parse(res.output);
    expect(parsed.matchCount).toBe(1);
    expect(parsed.matches[0].attributes.href).toBe('/tools');
  });

  test('default sample produces matches', async () => {
    const res = await tool.transform(tool.sample, defaultOptions(tool), tool.secondarySample);
    expect(res.status).toBe('ok');
  });
});
