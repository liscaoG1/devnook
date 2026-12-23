import { describe, expect, test } from 'vitest';
import { optimizeSvg } from './svg-optimizer';
import tool from './svg-optimizer';
import { defaultOptions } from './types';

const ok = (input: string): string => {
  const result = optimizeSvg(input, {});
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('optimizeSvg', () => {
  const messy = [
    '<svg xmlns="http://www.w3.org/2000/svg"',
    '     xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"',
    '     xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"',
    '     viewBox="0 0 24 24" width="24" sodipodi:docname="icon.svg" inkscape:version="1.0">',
    '  <!-- created in an editor -->',
    '  <title>Icon</title>',
    '  <path id="p" data-keep="yes" inkscape:label="Layer 1" sodipodi:nodes="n1,n2" d="M0 0 L24 24" />',
    '</svg>',
  ].join('\n');

  test('strips comments and editor cruft, collapses between-tag whitespace', () => {
    expect(ok(messy)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24">' +
        '<title>Icon</title><path id="p" data-keep="yes" d="M0 0 L24 24"/></svg>',
    );
  });

  test('keeps viewBox, geometry, ids and non-editor data attributes', () => {
    const output = ok(messy);
    expect(output).toContain('viewBox="0 0 24 24"');
    expect(output).toContain('d="M0 0 L24 24"');
    expect(output).toContain('id="p"');
    expect(output).toContain('data-keep="yes"');
    expect(output).not.toContain('sodipodi');
    expect(output).not.toContain('inkscape');
    expect(output).not.toContain('created in an editor');
    expect(output).not.toContain('\n');
  });

  test('removes cruft attributes from child elements, any quoting or case', () => {
    const output = ok(
      "<svg viewBox='0 0 10 10'><g INKSCAPE:label='layer'><rect sodipodi:role='x' width='10'/></g></svg>",
    );
    expect(output).not.toContain('INKSCAPE');
    expect(output).not.toContain('sodipodi');
    expect(output).toContain("viewBox='0 0 10 10'");
    expect(output).toContain("width='10'");
  });

  test('preserves text content between tags', () => {
    const output = ok('<svg>\n  <title> Hello   World </title>\n  <text>Hi there</text>\n</svg>');
    expect(output).toBe('<svg><title> Hello   World </title><text>Hi there</text></svg>');
  });

  test('does not treat comment-like or > text inside attributes as markup', () => {
    const output = ok('<svg><path data-note="a > b <!-- keep -->" d="M0 0"/></svg>');
    expect(output).toContain('data-note="a > b <!-- keep -->"');
  });

  test('preserves CDATA sections verbatim', () => {
    const output = ok('<svg><style><![CDATA[ .a > .b { fill: red; } ]]></style></svg>');
    expect(output).toContain('<![CDATA[ .a > .b { fill: red; } ]]>');
  });

  test('keeps the XML declaration and the default/xlink namespaces', () => {
    const output = ok(
      '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="#a"/></svg>',
    );
    expect(output.startsWith('<?xml version="1.0" encoding="UTF-8"?><svg')).toBe(true);
    expect(output).toContain('xmlns:xlink=');
    expect(output).toContain('xlink:href="#a"');
  });

  test('trims surrounding whitespace', () => {
    expect(ok('  \n <svg><rect/></svg> \n ')).toBe('<svg><rect/></svg>');
  });

  test('errors on empty and non-SVG input', () => {
    expect(optimizeSvg('  ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(optimizeSvg('<div>hi</div>', {}).status).toBe('error');
    expect(optimizeSvg('<rect width="1"/>', {}).status).toBe('error');
  });

  test('tool metadata: Design category and working sample', async () => {
    expect(tool.id).toBe('svg-optimizer');
    expect(tool.category).toBe('Design');
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output.startsWith('<svg')).toBe(true);
    expect(tool.keywords.length).toBeGreaterThan(0);
  });
});
