import { describe, expect, test } from 'vitest';
import { convertIp } from './ip-converter';

describe('convertIp', () => {
  test('shows all numeric forms', () => {
    const result = convertIp('192.168.1.1');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Integer: 3232235777');
      expect(result.output).toContain('Hex: 0xC0A80101');
      expect(result.output).toContain('Binary: 11000000.10101000.00000001.00000001');
      expect(result.output).toContain('IPv4-mapped IPv6: ::ffff:192.168.1.1');
    }
  });

  test('invalid IP errors', () => {
    expect(convertIp('999.1.1.1').status).toBe('error');
    expect(convertIp('  ').status).toBe('error');
  });
});
