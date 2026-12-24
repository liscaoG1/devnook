import { describe, expect, test } from 'vitest';
import { calculateSubnet } from './ip-subnet-calculator';

describe('calculateSubnet', () => {
  test('calculates a /24 network', () => {
    const result = calculateSubnet('192.168.1.10/24');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Network: 192.168.1.0');
      expect(result.output).toContain('Broadcast: 192.168.1.255');
      expect(result.output).toContain('Netmask: 255.255.255.0');
      expect(result.output).toContain('Total addresses: 256');
      expect(result.output).toContain('Usable hosts: 192.168.1.1 - 192.168.1.254 (254)');
    }
  });

  test('/31 point-to-point has 2 usable hosts', () => {
    const result = calculateSubnet('10.0.0.1/31');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Total addresses: 2');
      expect(result.output).toContain('(2)');
    }
  });

  test('/32 is a single host', () => {
    const result = calculateSubnet('10.0.0.5/32');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Total addresses: 1');
      expect(result.output).toContain('Usable hosts: 10.0.0.5 - 10.0.0.5 (1)');
    }
  });

  test('bare IP defaults to /32', () => {
    const result = calculateSubnet('10.0.0.5');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output).toContain('Prefix: /32');
  });

  test('prefix above 32 errors', () => {
    expect(calculateSubnet('10.0.0.1/33').status).toBe('error');
  });

  test('malformed IP and extra slash segments error', () => {
    expect(calculateSubnet('999.1.1.1/24').status).toBe('error');
    expect(calculateSubnet('192.168.1.0/24/99').status).toBe('error');
    expect(calculateSubnet('not-an-ip').status).toBe('error');
  });

  test('empty input errors', () => {
    expect(calculateSubnet('  ').status).toBe('error');
  });
});
