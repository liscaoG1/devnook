import { describe, expect, test } from 'vitest';
import csvToChartTool, { csvToChart } from './csv-chart';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  labelColumn: '1',
  valueColumn: '2',
  title: '',
  ...overrides,
});

const output = (input: string, options: ToolOptions): string => {
  const result = csvToChart(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

const rectHeights = (svg: string): number[] =>
  [...svg.matchAll(/<rect[^>]*\bheight="([\d.]+)"/g)].map((m) =>
    Number(m[1]),
  );

describe('csvToChart', () => {
  const input = 'name,score\nAda,10\nBob,20\nLin,40';

  test('produces a standalone SVG with the fixed viewBox', () => {
    const svg = output(input, opts());
    expect(svg).toContain('<svg');
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('viewBox="0 0 800 450"');
    expect(svg.trimEnd().endsWith('</svg>')).toBe(true);
  });

  test('emits one rect per data row, scaled so the maximum fills the plot', () => {
    const svg = output(input, opts());
    const heights = rectHeights(svg);
    expect(heights).toHaveLength(3);
    // Plot height is 350 (fixed margins: top 50, baseline 400).
    expect(heights[2]).toBe(350);
    expect(heights[1] / heights[2]).toBeCloseTo(0.5, 5);
    expect(heights[0] / heights[2]).toBeCloseTo(0.25, 5);
  });

  test('renders category labels and value labels as text', () => {
    const svg = output(input, opts());
    expect(svg).toContain('>Ada</text>');
    expect(svg).toContain('>Bob</text>');
    expect(svg).toContain('>Lin</text>');
    expect(svg).toContain('>10</text>');
    expect(svg).toContain('>40</text>');
  });

  test('selects columns by header name', () => {
    const svg = output('score,name\n10,Ada\n20,Bob', opts({
      labelColumn: 'name',
      valueColumn: 'score',
    }));
    expect(svg).toContain('>Ada</text>');
    expect(rectHeights(svg)).toHaveLength(2);
  });

  test('selects columns by 1-based index in any order', () => {
    const svg = output('score,name\n10,Ada\n20,Bob', opts({
      labelColumn: '2',
      valueColumn: '1',
    }));
    expect(svg).toContain('>Bob</text>');
    expect(svg).toContain('>20</text>');
  });

  test('renders the title when provided and omits it when empty', () => {
    const titled = output(input, opts({ title: 'Scores' }));
    expect(titled).toContain('<title>Scores</title>');
    expect(titled).toContain('>Scores</text>');
    const untitled = output(input, opts({ title: '' }));
    expect(untitled).not.toContain('<title>');
  });

  test('escapes XML-special characters in labels and title', () => {
    const svg = output('name,score\n"<Ada & Bob>",10', opts({
      title: '<script>alert(1)</script>',
    }));
    expect(svg).toContain('&lt;Ada &amp; Bob&gt;');
    expect(svg).not.toContain('<Ada');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).not.toContain('<script>');
  });

  test('zero values produce zero-height bars', () => {
    const svg = output('name,score\nZero,0\nTen,10', opts());
    const heights = rectHeights(svg);
    expect(heights[0]).toBe(0);
    expect(heights[1]).toBe(350);
  });

  test('negative values are drawn below the axis scaled by magnitude', () => {
    const svg = output('name,score\nDown,-10\nUp,10', opts());
    const heights = rectHeights(svg);
    expect(heights[0]).toBeCloseTo(175, 5);
    expect(heights[1]).toBeCloseTo(175, 5);
  });

  test('errors on empty input', () => {
    const result = csvToChart('   ', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toBe('Input is empty');
  });

  test('errors on a non-numeric value, naming its line', () => {
    const result = csvToChart('name,score\nAda,10\nBob,abc', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/line 3/i);
    expect(result.error.message).toMatch(/abc/);
  });

  test('errors on an empty value cell', () => {
    const result = csvToChart('name,score\nAda,', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/not a number/i);
  });

  test('errors when there are no data rows', () => {
    const result = csvToChart('name,score', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/no data rows/i);
  });

  test('errors on unknown or out-of-range columns', () => {
    const unknown = csvToChart(input, opts({ valueColumn: 'nope' }));
    expect(unknown.status).toBe('error');
    const zero = csvToChart(input, opts({ labelColumn: '0' }));
    expect(zero.status).toBe('error');
    const tooFar = csvToChart(input, opts({ valueColumn: '9' }));
    expect(tooFar.status).toBe('error');
    if (tooFar.status !== 'error') return;
    expect(tooFar.error.message).toMatch(/out of range/i);
  });

  test('errors on an unterminated quoted field', () => {
    const result = csvToChart('name,score\nAda,"10', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/quoted field unterminated/i);
  });

  test('tool metadata sample produces output with default options', async () => {
    expect(csvToChartTool.id).toBe('csv-chart');
    expect(csvToChartTool.category).toBe('Format & convert');
    const result = await csvToChartTool.transform(
      csvToChartTool.sample,
      defaultOptions(csvToChartTool),
    );
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('viewBox="0 0 800 450"');
  });

  test('handles 150,000 rows without call-stack overflow', () => {
    const rows = ['name,score'];
    for (let i = 0; i < 150_000; i += 1) rows.push(`r${i},${i % 100}`);
    const result = csvToChart(rows.join('\n'), opts());
    expect(result.status).toBe('ok');
  });
});
