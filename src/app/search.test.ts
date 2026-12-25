import { describe, expect, it } from 'vitest';
import { TOOLS, type RegistryEntry } from './registry';
import { searchTools } from './search';

function entry(id: string, name: string, keywords: string[]): RegistryEntry {
  return {
    kind: 'text',
    id,
    name,
    category: 'Test',
    description: '',
    keywords,
    load: async () => {
      throw new Error('not used in search tests');
    },
  };
}

describe('searchTools ranking', () => {
  const entries = [
    entry('csv-json', 'CSV ⇄ JSON', ['csv', 'comma']),
    entry('json-formatter', 'JSON Formatter', ['json', 'pretty']),
    entry('json-tools', 'All About JSON', ['json']),
    entry('yaml-json', 'YAML ⇄ JSON', ['yaml', 'yml']),
    entry('jwt-inspector', 'JWT Inspector', ['token', 'jwt']),
    entry('base64', 'Base64 Encoder/Decoder', ['base64']),
    entry('exact-json', 'JSON', []),
  ];

  it('ranks exact name first, then prefix name, then substring name, then keywords', () => {
    const ids = searchTools('json', entries).map((e) => e.id);

    expect(ids[0]).toBe('exact-json');
    expect(ids[1]).toBe('json-formatter');
    // Substring name matches keep registry order among themselves.
    expect(ids.indexOf('csv-json')).toBeGreaterThan(ids.indexOf('json-formatter'));
    expect(ids.indexOf('yaml-json')).toBeGreaterThan(ids.indexOf('json-formatter'));
    // Keyword-only matches come after every name match.
    expect(ids).not.toContain('jwt-inspector');
    expect(ids).not.toContain('base64');
  });

  it('puts keyword matches after name substring matches', () => {
    const custom = [
      entry('kw-only', 'Convert Things', ['json']),
      entry('substring', 'My JSON Helper', []),
      entry('prefix', 'JSON Helper', []),
    ];

    expect(searchTools('json', custom).map((e) => e.id)).toEqual([
      'prefix',
      'substring',
      'kw-only',
    ]);
  });

  it('is case-insensitive', () => {
    const upper = searchTools('JSON', entries).map((e) => e.id);
    const lower = searchTools('json', entries).map((e) => e.id);
    expect(upper).toEqual(lower);
    expect(searchTools('Jwt', entries).map((e) => e.id)).toContain('jwt-inspector');
  });

  it('finds a tool by a keyword that is not in its name', () => {
    expect(searchTools('yml', entries).map((e) => e.id)).toContain('yaml-json');
  });

  it('returns entries in registry order for an empty query', () => {
    expect(searchTools('', entries)).toEqual(entries);
    expect(searchTools('   ', entries)).toEqual(entries);
  });

  it('returns [] when nothing matches', () => {
    expect(searchTools('zzzzqqqq', entries)).toEqual([]);
  });
});

describe('searchTools against the real registry', () => {
  it('returns JSON Formatter before CSV ⇄ JSON for query "json"', () => {
    const ids = searchTools('json', TOOLS).map((e) => e.id);

    expect(ids[0]).toBe('json-formatter');
    expect(ids.indexOf('json-formatter')).toBeLessThan(ids.indexOf('csv-json'));
  });

  it('finds JWT Inspector for keyword query "jwt"', () => {
    expect(searchTools('jwt', TOOLS).map((e) => e.id)).toContain('jwt-inspector');
  });

  it('has the 147 text tool ids followed by the appended file tool ids', () => {
    expect(TOOLS.map((e) => e.id)).toEqual([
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
      'unicode-escape',
      'hex-codec',
      'url-cleaner',
      'utm-builder',
      'github-url-parser',
      'text-encodings',
      'jwt-generator',
      'totp-generator',
      'ascii-table',
      'http-status',
      'mime-lookup',
      'http-headers',
      'encrypt-text',
      'decrypt-text',
      'key-pair-generator',
      'user-agent',
      'url-parser',
      'base64',
      'url-codec',
      'jwt-inspector',
      'html-entities',
      'hash-generator',
      'json-path-tester',
      'text-extractor',
      'semver-checker',
      'json-diff',
      'regex-escape',
      'regex-split-extract',
      'regex-library',
      'regex-tester',
      'diff-checker',
      'lorem-generator',
      'qr-generator',
      'http-code-generator',
      'curl-converter',
      'mock-data-generator',
      'gitignore-generator',
      'conventional-commit',
      'random-number',
      'random-color',
      'random-picker',
      'dice-roller',
      'git-branch-name',
      'uuid-generator',
      'password-generator',
      'case-converter',
      'cron-explainer',
      'number-base-converter',
      'ip-subnet-calculator',
      'chmod-calculator',
      'duration-converter',
      'cidr-splitter',
      'ip-range-to-cidr',
      'ipv6-calculator',
      'ip-converter',
      'line-tools',
      'text-analyzer',
      'find-replace',
      'fancy-text',
      'strip-html',
      'word-frequency',
      'string-inspector',
      'text-redactor',
      'contrast-checker',
      'gradient-generator',
      'palette-generator',
      'shadow-generator',
      'border-radius',
      'type-scale-generator',
      'clamp-generator',
      'text-shadow-generator',
      'glassmorphism-generator',
      'blob-generator',
      'button-generator',
      'css-units',
      'unit-converter',
      'percentage-calculator',
      'date-calculator',
      'datetime-formatter',
      'timezone-converter',
      'statistics-calculator',
      'number-to-words',
      'gcd-lcm',
      'prime-checker',
      'factorial-calculator',
      'color-blindness-simulator',
      'mesh-gradient-generator',
      'css-pattern-generator',
      'css-noise-generator',
      'neumorphism-generator',
      'neo-brutalism-generator',
      'exponent-calculator',
      'logarithm-calculator',
      'modulo-calculator',
      'fraction-calculator',
      'quadratic-solver',
      'ratio-proportion',
      'weighted-average',
      'resolution-calculator',
      'golden-ratio',
      'time-calculator',
      'scientific-calculator',
      'svg-inspector',
      'svg-optimizer',
      'barcode-generator',
      'wifi-qr',
      'vcard-qr',
      'smart-quotes',
      'thread-splitter',
      'hashtag-formatter',
      'markdown-to-html',
      'html-to-markdown',
      'markdown-toc',
      'markdown-links',
      'markdown-formatter',
      'x509-inspector',
      'json-to-code',
      'css-layout-generator',
      'selector-tester',
      'js-formatter',
      'image-compressor',
      'image-converter',
      'image-resizer',
      'image-metadata',
      'favicon-generator',
      'svg-to-png',
      'image-to-data-uri',
      'har-analyzer',
      'source-map-explorer',
      'file-checksum',
      'file-inspector',
      'zip-toolkit',
      'keyboard-inspector',
    ]);

  });
});
