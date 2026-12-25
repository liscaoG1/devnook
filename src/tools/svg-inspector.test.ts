import { describe, expect, test } from 'vitest';
import tool, { inspectSvg } from './svg-inspector';
import { defaultOptions } from './types';

const ok = (input: string): string => {
  const result = inspectSvg(input, {});
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('inspectSvg', () => {
  const sample =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">' +
    '<title>Star</title><path id="star-path" d="M12 2 L15 9 L22 9 L16 13 L18 21 L12 17 L6 21 L8 13 L2 9 L9 9 Z"/>' +
    '<circle id="dot" cx="12" cy="12" r="2"/><circle cx="5" cy="5" r="1"/></svg>';

  test('reports bytes, viewBox, dimensions, elements, ids and title', () => {
    const output = ok(sample);
    const bytes = new TextEncoder().encode(sample).length;
    expect(output).toContain(`Bytes: ${bytes}`);
    expect(output).toContain('viewBox: 0 0 24 24');
    expect(output).toContain('Width: 24');
    expect(output).toContain('Height: 24');
    expect(output).toContain('\nsvg: 1');
    expect(output).toContain('\ntitle: 1');
    expect(output).toContain('\npath: 1');
    expect(output).toContain('\ncircle: 2');
    expect(output).toContain('IDs: star-path, dot');
    expect(output).toContain('Title: Star');
    expect(output).not.toContain('WARNINGS');
  });

  test('counts UTF-8 bytes, not characters', () => {
    const input = '<svg viewBox="0 0 10 10"><title>Café ☕</title><rect width="10" height="10"/></svg>';
    const output = ok(input);
    const bytes = new TextEncoder().encode(input).length;
    expect(bytes).toBeGreaterThan(input.length);
    expect(output).toContain(`Bytes: ${bytes}`);
    expect(output).toContain('Title: Café ☕');
  });

  test('missing viewBox is omitted and missing dimensions report none', () => {
    const output = ok('<svg><rect width="5" height="5"/></svg>');
    expect(output).not.toContain('viewBox');
    expect(output).toContain('Width: none');
    expect(output).toContain('Height: none');
    expect(output).toContain('IDs: none');
    expect(output).not.toContain('Title:');
  });

  test('width/height units are reported as written', () => {
    const output = ok('<svg width="2rem" height="50%"><rect/></svg>');
    expect(output).toContain('Width: 2rem');
    expect(output).toContain('Height: 50%');
  });

  test('decodes entities in the title', () => {
    const output = ok('<svg><title>Tom &amp; Jerry &lt;3</title></svg>');
    expect(output).toContain('Title: Tom & Jerry <3');
  });

  test('preserves out-of-range numeric entities without throwing RangeError', () => {
    const output = ok('<svg><title>&#99999999; &#x110000;</title></svg>');
    expect(output).toContain('Title: &#99999999; &#x110000;');
  });

  test('lists at most 50 ids, in document order', () => {
    const rects = Array.from({ length: 60 }, (_, i) => `<rect id="id-${i}"/>`).join('');
    const output = ok(`<svg>${rects}</svg>`);
    const idsLine = output.split('\n').find((line) => line.startsWith('IDs:'));
    expect(idsLine).toBeDefined();
    const ids = (idsLine ?? '').slice('IDs: '.length).split(', ');
    expect(ids).toHaveLength(50);
    expect(ids[0]).toBe('id-0');
    expect(ids[49]).toBe('id-49');
    expect(output).not.toContain('id-50');
  });

  test('duplicate ids are listed once', () => {
    const output = ok('<svg><rect id="a"/><circle id="a"/><path id="b"/></svg>');
    expect(output).toContain('IDs: a, b');
  });

  test('sorts element counts by frequency then name', () => {
    const output = ok('<svg><rect/><rect/><rect/><circle/><path/></svg>');
    const lines = output.split('\n');
    expect(lines.indexOf('rect: 3')).toBeLessThan(lines.indexOf('circle: 1'));
    expect(lines.indexOf('circle: 1')).toBeLessThan(lines.indexOf('path: 1'));
  });

  test('ignores tags and ids inside comments', () => {
    const output = ok('<svg><!-- <rect id="ghost"/><script>alert(1)</script> --><rect/></svg>');
    expect(output).toContain('\nrect: 1');
    expect(output).not.toContain('ghost');
    expect(output).not.toContain('WARNINGS');
  });

  test('warns about scripts, event handlers and javascript: hrefs', () => {
    const input =
      '<svg onload="boot()">' +
      '<script>alert(1)</script>' +
      '<rect onclick="go()" width="5"/>' +
      '<a href="javascript:steal()"><text>x</text></a>' +
      '<image onerror="oops()" href="#ok"/>' +
      '</svg>';
    const output = ok(input);
    expect(output).toContain('WARNINGS');
    expect(output).toContain('<script>');
    expect(output).toContain('onload');
    expect(output).toContain('onclick');
    expect(output).toContain('onerror');
    expect(output).toContain('javascript:');
  });

  test('warning detection is case-insensitive', () => {
    const output = ok('<svg ONLOAD="x()"><a xlink:href="JaVaScRiPt:bad()">y</a></svg>');
    expect(output).toContain('WARNINGS');
    expect(output.toLowerCase()).toContain('onload');
    expect(output.toLowerCase()).toContain('javascript:');
  });

  test('ignores > inside declarations, DOCTYPE internal subsets, and closing/open tag quotes', () => {
    const input =
      '<!DOCTYPE svg [ <!ENTITY trap "<script>alert(1)</script>"> ]>' +
      '<svg viewBox="0 0 10 10" data-cond="2 > 1">' +
      '<rect id="r1" data-note=\'a > b\'/></rect data-x=">">' +
      '</svg>';
    const output = ok(input);
    expect(output).toContain('viewBox: 0 0 10 10');
    expect(output).toContain('\nsvg: 1');
    expect(output).toContain('\nrect: 1');
    expect(output).toContain('IDs: r1');
    expect(output).not.toContain('WARNINGS');
  });

  test('extracts <title> cleanly when attributes contain > in double or single quotes or self-closing <title/> precedes it', () => {
    const dq = ok('<svg><title data-x=">">My Icon</title></svg>');
    expect(dq).toContain('Title: My Icon');
    expect(dq).not.toContain('">');

    const sq = ok("<svg><TITLE data-x='>'>Single &amp; Quote</TITLE></svg>");
    expect(sq).toContain('Title: Single & Quote');
    expect(sq).not.toContain("'>");

    const selfClosingFirst = ok('<svg><title data-x=">"/><title data-y="a > b"><tspan data-z=">">Real</tspan> Title</title></svg>');
    expect(selfClosingFirst).toContain('Title: Real Title');
  });

  test('errors on empty and non-SVG input', () => {
    expect(inspectSvg('   ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(inspectSvg('<div>hello</div>', {}).status).toBe('error');
    expect(inspectSvg('plain text', {}).status).toBe('error');
    const bad = inspectSvg('<html><body/></html>', {});
    expect(bad.status).toBe('error');
    if (bad.status === 'error') expect(bad.error.message).toMatch(/svg/i);
  });

  test('tool metadata: Design category and working sample', async () => {
    expect(tool.id).toBe('svg-inspector');
    expect(tool.category).toBe('Design');
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
    expect(tool.keywords.length).toBeGreaterThan(0);
  });
});
