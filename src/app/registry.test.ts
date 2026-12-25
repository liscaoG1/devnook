import { describe, expect, it } from 'vitest';
import { TOOLS } from './registry';
import type { ToolModule } from '../tools/types';
import type { FileToolModule } from '../files/types';

const SPEC_IDS = [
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
];


// Permanent conformance guard (extended in Task 10): every registry entry
// must load a module whose metadata matches the entry. This fails loudly if
// a later tool task replaces a stub with mismatched id/name/category/keywords.
describe('registry conformance', () => {
  it('contains exactly the 150 text tools plus the appended file tools, in registry order', () => {
    expect(TOOLS.map((tool) => tool.id)).toEqual(SPEC_IDS);
  });

  it('marks the original 150 entries as text tools and appended entries as file tools', () => {
    expect(TOOLS.slice(0, 150).every((entry) => entry.kind === 'text')).toBe(true);
    expect(TOOLS.slice(150).every((entry) => entry.kind === 'file')).toBe(true);
  });

  for (const entry of TOOLS) {
    it(`loads ${entry.id} with metadata matching the registry entry`, async () => {
      const loaded = await entry.load();
      const module = loaded.default;

      expect(module).toBeDefined();
      expect(module.id).toBe(entry.id);
      expect(module.name).toBe(entry.name);
      expect(module.category).toBe(entry.category);
      expect(module.keywords).toEqual(entry.keywords);
      if (entry.kind === 'text') {
        expect(typeof (module as ToolModule).transform).toBe('function');
      } else {
        expect(typeof (module as FileToolModule).mount).toBe('function');
      }
    });
  }
});
