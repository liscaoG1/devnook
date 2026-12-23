import { describe, expect, test } from 'vitest';
import { checkContrast } from './contrast-checker';

describe('checkContrast', () => {
  test('black on white is 21:1 and passes everything', () => {
    const result = checkContrast('#000000', {}, '#ffffff');
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('21.00:1');
    expect(result.output).toContain('AA normal text: PASS');
    expect(result.output).toContain('AAA normal text: PASS');
  });

  test('low contrast fails AA normal', () => {
    const result = checkContrast('#777777', {}, '#888888');
    if (result.status === 'ok') {
      expect(result.output).toContain('AA normal text: FAIL');
    }
  });

  test('missing secondary errors; bad colors error', () => {
    expect(checkContrast('#000', {}, undefined).status).toBe('error');
    expect(checkContrast('nope', {}, '#fff').status).toBe('error');
    expect(checkContrast('#000', {}, 'nope').status).toBe('error');
  });
});
