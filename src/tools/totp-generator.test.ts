import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { generateTotp } from './totp-generator';

describe('generateTotp', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('matches RFC 6238 SHA1 test vector at t=59', async () => {
    vi.setSystemTime(new Date(59_000));
    const result = await generateTotp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', {
      digits: '8',
      algorithm: 'SHA1',
      step: 30,
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('94287082');
      expect(result.output).toContain('Counter: 1');
    }
  });

  test('produces a 6-digit code by default shape', async () => {
    vi.setSystemTime(new Date(1_700_000_000_000));
    const result = await generateTotp('JBSWY3DPEHPK3PXP', {});
    if (result.status === 'ok') {
      const codeLine = result.output.split('\n')[0];
      expect(codeLine).toMatch(/^\d{6}$/);
    }
  });

  test('otpauth URL secret is extracted', async () => {
    vi.setSystemTime(new Date(59_000));
    const result = await generateTotp(
      'otpauth://totp/Example:ada?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&digits=8',
      {},
    );
    if (result.status === 'ok') expect(result.output).toContain('94287082');
  });

  test('invalid secret and empty input error', async () => {
    expect((await generateTotp('!!!not-base32!!!', {})).status).toBe('error');
    expect((await generateTotp('  ', {})).status).toBe('error');
  });
});
