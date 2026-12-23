import { describe, expect, test } from 'vitest';
import { asciiTable } from './ascii-table';

describe('asciiTable', () => {
  test('full table has header and all 128 rows', () => {
    const result = asciiTable('', { format: 'full' });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      const lines = result.output.split('\n');
      expect(lines[0]).toContain('DEC');
      expect(lines).toHaveLength(129);
      expect(result.output).toContain('65 101 41 A');
      expect(result.output).toContain('127 177 7F DEL');
    }
  });

  test('short table only printable characters', () => {
    const result = asciiTable('', { format: 'short' });
    if (result.status === 'ok') {
      const lines = result.output.split('\n');
      expect(lines).toHaveLength(96); // header + 95 printable
      expect(result.output).toContain('126 176 7E ~');
    }
  });
});
