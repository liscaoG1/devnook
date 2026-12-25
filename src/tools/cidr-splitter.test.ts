import { describe, expect, test } from 'vitest';
import { splitCidr } from './cidr-splitter';

describe('splitCidr', () => {
  test('splits /24 into four /26 networks', () => {
    const result = splitCidr('192.168.1.0/24', { newPrefix: 26 });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      const lines = result.output.split('\n');
      expect(lines).toHaveLength(4);
      expect(lines[0]).toContain('192.168.1.0/26');
      expect(lines[1]).toContain('192.168.1.64/26');
      expect(lines[3]).toContain('192.168.1.192/26');
    }
  });

  test('new prefix must be greater than the original', () => {
    expect(splitCidr('192.168.1.0/24', { newPrefix: 24 }).status).toBe('error');
    expect(splitCidr('192.168.1.0/24', { newPrefix: 20 }).status).toBe('error');
    expect(splitCidr('192.168.1.0/24', { newPrefix: 33 }).status).toBe('error');
  });

  test('host bits are masked to the network first', () => {
    const result = splitCidr('192.168.1.77/24', { newPrefix: 25 });
    if (result.status === 'ok') {
      expect(result.output).toContain('192.168.1.0/25');
      expect(result.output).toContain('192.168.1.128/25');
    }
  });

  test('invalid CIDR, extra slash segments, and empty input error', () => {
    expect(splitCidr('999.0.0.0/24', { newPrefix: 26 }).status).toBe('error');
    expect(splitCidr('192.168.1.0/24/99', { newPrefix: 26 }).status).toBe('error');
    expect(splitCidr('  ', { newPrefix: 26 }).status).toBe('error');
  });
});
