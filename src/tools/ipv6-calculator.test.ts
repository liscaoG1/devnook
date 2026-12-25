import { describe, expect, test } from 'vitest';
import { calculateIpv6 } from './ipv6-calculator';

describe('calculateIpv6', () => {
  test('expands and compresses loopback', () => {
    const result = calculateIpv6('0:0:0:0:0:0:0:1');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Compressed: ::1');
      expect(result.output).toContain('Expanded: 0000:0000:0000:0000:0000:0000:0000:0001');
      expect(result.output).toContain('Type: Loopback');
    }
  });

  test('embedded IPv4 tail', () => {
    const result = calculateIpv6('::ffff:192.0.2.1');
    if (result.status === 'ok') {
      expect(result.output).toContain('Expanded: 0000:0000:0000:0000:0000:ffff:c000:0201');
    }
  });

  test('types: link-local, unique-local, multicast, global', () => {
    const typeOf = (ip: string): string => {
      const r = calculateIpv6(ip);
      return r.status === 'ok' ? (r.output.match(/Type: (.+)/)?.[1] ?? '') : '';
    };
    expect(typeOf('fe80::1')).toBe('Link-local');
    expect(typeOf('fd00::1')).toBe('Unique-local');
    expect(typeOf('ff02::1')).toBe('Multicast');
    expect(typeOf('2606:4700:4700::1111')).toBe('Global unicast');
  });

  test('prefix shows network and address count', () => {
    const result = calculateIpv6('2001:db8:1:2::/64');
    if (result.status === 'ok') {
      expect(result.output).toContain('Network: 2001:db8:1:2::');
      expect(result.output).toContain('Addresses: 18446744073709551616');
      expect(result.output).toContain('Type: Documentation');
    }
  });

  test('invalid addresses and extra slash segments error', () => {
    expect(calculateIpv6('12345::1').status).toBe('error');
    expect(calculateIpv6('gg::1').status).toBe('error');
    expect(calculateIpv6('1::2::3').status).toBe('error');
    expect(calculateIpv6('2001:db8::/64/99').status).toBe('error');
    expect(calculateIpv6('  ').status).toBe('error');
  });
});
