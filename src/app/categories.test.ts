import { describe, expect, test } from 'vitest';
import { TOOLS } from './registry';
import { CATEGORY_META, getCategoryMeta, groupByCategory } from './categories';

describe('category metadata', () => {
  test('lists the developer categories in registry order', () => {
    expect(CATEGORY_META.map((c) => c.name)).toEqual([
      'Format & convert',
      'Encode & inspect',
      'Test & compare',
      'Generate',
      'Calculators',
      'Text',
      'Design',
      'Files & assets',
    ]);
  });

  test('returns the Files & assets metadata including slug and icon', () => {
    expect(getCategoryMeta('Files & assets')).toMatchObject({
      slug: 'files',
      icon: 'files',
      description:
        'Local image assets, archives, HAR captures and source maps for development.',
    });
  });

  test('returns the Text and Design metadata including slug and icon', () => {
    expect(getCategoryMeta('Text')).toMatchObject({ slug: 'text', icon: 'text' });
    expect(getCategoryMeta('Design')).toMatchObject({
      slug: 'design',
      icon: 'palette',
    });
  });

  test('returns the Calculators metadata including slug and icon', () => {
    expect(getCategoryMeta('Calculators')).toMatchObject({
      slug: 'calculators',
      icon: 'calculator',
    });
  });

  test('returns the matching metadata including slug and icon', () => {
    expect(getCategoryMeta('Format & convert')).toMatchObject({
      slug: 'format',
      icon: 'braces',
    });
  });

  test('falls back for an unknown category instead of throwing', () => {
    const meta = getCategoryMeta('Other stuff');
    expect(meta.slug).toBe('other-stuff');
    expect(meta.icon).toBe('sparkles');
  });
});

describe('groupByCategory', () => {
  test('groups all tools in category order with counts', () => {
    const groups = groupByCategory(TOOLS);
    expect(groups.map((g) => [g.meta.name, g.tools.length])).toEqual([
      ['Format & convert', 34],
      ['Encode & inspect', 23],
      ['Test & compare', 11],
      ['Generate', 15],
      ['Calculators', 30],
      ['Text', 16],
      ['Design', 24],
      ['Files & assets', 12],
    ]);
  });

  test('preserves registry order within each group', () => {
    const groups = groupByCategory(TOOLS);
    expect(groups[0].tools.map((t) => t.id)).toEqual([
      'json-formatter',
      'json-flatten',
      'yaml-json',
      'sql-formatter',
      'csv-json',
      'xml-formatter',
      'color-converter',
      'toml-json',
      'timestamp-converter',
      'json-escape',
      'json-to-typescript',
      'json-schema',
      'json-to-sql',
      'csv-to-sql',
      'html-formatter',
      'html-minifier',
      'css-formatter',
      'css-minifier',
      'ini-json',
      'query-string',
      'csv-sort-filter',
      'csv-validator',
      'csv-formatter',
      'csv-delimiter',
      'csv-chart',
      'csv-analyzer',
      'csv-cleaner',
      'csv-duplicates',
      'csv-missing',
      'csv-split-column',
      'csv-merge-columns',
      'sql-in-clause',
      'json-to-code',
      'js-formatter',
    ]);
  });
});
