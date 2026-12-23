import { describe, expect, test } from 'vitest';
import { convertChmod } from './chmod-calculator';

describe('convertChmod', () => {
  test('octal renders all three forms', () => {
    const result = convertChmod('755');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Octal: 0755');
      expect(result.output).toContain('rwxr-xr-x');
      expect(result.output).toContain('u=rwx,g=rx,o=rx');
    }
  });

  test('long form parses to octal', () => {
    const result = convertChmod('rwxr-xr-x');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output).toContain('Octal: 0755');
  });

  test('symbolic ops apply from mode 000', () => {
    const a = convertChmod('u+rwx,go=rx');
    expect(a.status).toBe('ok');
    if (a.status === 'ok') expect(a.output).toContain('Octal: 0755');
    const b = convertChmod('a=rwx');
    expect(b.status).toBe('ok');
    if (b.status === 'ok') expect(b.output).toContain('Octal: 0777');
  });

  test('setuid is named', () => {
    const result = convertChmod('4755');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('setuid');
      expect(result.output).toContain('rwsr-xr-x');
    }
  });

  test('invalid octal errors', () => {
    expect(convertChmod('888').status).toBe('error');
  });

  test('unsupported symbolic perm X errors', () => {
    expect(convertChmod('u+X').status).toBe('error');
  });

  test('empty input errors', () => {
    expect(convertChmod('  ').status).toBe('error');
  });
});
