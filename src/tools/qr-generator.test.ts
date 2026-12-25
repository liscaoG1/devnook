import { describe, expect, test } from 'vitest';
import { generateQr, renderQrText } from './qr-generator';

describe('generateQr', () => {
  test('renders unicode block QR without ANSI codes', async () => {
    const result = await generateQr('https://example.com', {
      level: 'M',
      margin: true,
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).not.toContain('\x1b[');
      expect(/[\u2588\u2584\u2580]/.test(result.output)).toBe(true);
    }
  });

  test('margin adds blank quiet-zone lines', async () => {
    const withMargin = await generateQr('https://example.com', {
      level: 'M',
      margin: true,
    });
    const without = await generateQr('https://example.com', {
      level: 'M',
      margin: false,
    });
    expect(withMargin.status).toBe('ok');
    expect(without.status).toBe('ok');
    if (withMargin.status === 'ok' && without.status === 'ok') {
      const withLines = withMargin.output.split('\n');
      const withoutLines = without.output.split('\n');
      expect(withLines.length).toBeGreaterThan(withoutLines.length);
      expect(withLines[0].trim()).toBe('');
    }
  });

  test('empty input errors', async () => {
    expect(await generateQr('  ', { level: 'M', margin: true })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('over-long input errors with capacity message', async () => {
    const result = await generateQr('x'.repeat(5000), {
      level: 'M',
      margin: true,
    });
    expect(result.status).toBe('error');
  });

  test('renderQrText supports error correction levels and quiet zone', () => {
    const out = renderQrText('HELLO WORLD', 'H');
    expect(out).not.toContain('\x1b[');
    expect(/[\u2588\u2584\u2580]/.test(out)).toBe(true);
    expect(out.split('\n')[0].trim()).toBe('');
  });
});
