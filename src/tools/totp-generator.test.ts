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

  test('otpauth URL parameters apply under default auto UI options and yield to explicit overrides', async () => {
    vi.setSystemTime(new Date(59_000));
    const uri =
      'otpauth://totp/Test?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&digits=8&algorithm=SHA256&period=60';
    const autoResult = await generateTotp(uri, {
      digits: 'auto',
      algorithm: 'auto',
      step: 0,
    });
    expect(autoResult.status).toBe('ok');
    if (autoResult.status === 'ok') {
      expect(autoResult.output).toContain('Algorithm: SHA256, digits: 8, step: 60s');
    }

    const overrideResult = await generateTotp(uri, {
      digits: '6',
      algorithm: 'SHA1',
      step: 30,
    });
    expect(overrideResult.status).toBe('ok');
    if (overrideResult.status === 'ok') {
      expect(overrideResult.output).toContain('Algorithm: SHA1, digits: 6, step: 30s');
    }
  });

  test('invalid secret and empty input error', async () => {
    expect((await generateTotp('!!!not-base32!!!', {})).status).toBe('error');
    expect((await generateTotp('  ', {})).status).toBe('error');
  });
});
