import { describe, expect, test } from 'vitest';
import { rangeToCidr } from './ip-range-to-cidr';

describe('rangeToCidr', () => {
  test('aligned /24 range', () => {
    expect(rangeToCidr('192.168.1.0-192.168.1.255')).toEqual({
      status: 'ok',
      output: '192.168.1.0/24',
    });
  });

  test('unaligned range decomposes minimally', () => {
    const result = rangeToCidr('192.168.1.10 - 192.168.1.20');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      const lines = result.output.split('\n');
      expect(lines).toContain('192.168.1.10/31');
      expect(lines).toContain('192.168.1.20/32');
    }
  });

  test('two-line input form', () => {
    expect(rangeToCidr('10.0.0.0\n10.0.0.255')).toEqual({
      status: 'ok',
      output: '10.0.0.0/24',
    });
  });

  test('reversed range errors', () => {
    expect(rangeToCidr('10.0.0.9-10.0.0.1').status).toBe('error');
  });

  test('invalid IP, extra dash segments, and empty input error', () => {
    expect(rangeToCidr('999.0.0.1-10.0.0.2').status).toBe('error');
    expect(rangeToCidr('192.168.1.1-192.168.1.5-9').status).toBe('error');
    expect(rangeToCidr('  ').status).toBe('error');
  });
});
