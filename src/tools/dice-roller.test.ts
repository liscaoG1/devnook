import { describe, expect, test } from 'vitest';
import { rollDice } from './dice-roller';

describe('rollDice', () => {
  test('2d6 rolls in range and total matches', () => {
    const result = rollDice('', { notation: '2d6' });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const rolls = result.output.match(/Rolls: (.+)/)?.[1].split(', ').map(Number) ?? [];
    expect(rolls).toHaveLength(2);
    for (const r of rolls) {
      expect(r).toBeGreaterThanOrEqual(1);
      expect(r).toBeLessThanOrEqual(6);
    }
    const total = rolls.reduce((a, b) => a + b, 0);
    expect(result.output).toContain(`Total: ${total}`);
  });

  test('modifier applies', () => {
    const result = rollDice('', { notation: '1d20+5' });
    if (result.status === 'ok') {
      const total = Number(result.output.match(/Total: (-?\d+)/)?.[1]);
      const roll = Number(result.output.match(/Rolls: (\d+)/)?.[1]);
      expect(total).toBe(roll + 5);
    }
  });

  test('single d defaults to one die; bad notation errors', () => {
    const ok = rollDice('', { notation: 'd8' });
    expect(ok.status).toBe('ok');
    expect(rollDice('', { notation: 'abc' }).status).toBe('error');
    expect(rollDice('', { notation: '0d6' }).status).toBe('error');
    expect(rollDice('', { notation: '2d1' }).status).toBe('error');
    expect(rollDice('', { notation: '9999d6' }).status).toBe('error');
  });
});
