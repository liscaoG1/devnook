import { describe, expect, test } from 'vitest';
import { convertUnit } from './unit-converter';

describe('convertUnit', () => {
  test('length conversion', () => {
    expect(convertUnit('5 km', { to: 'm' })).toEqual({ status: 'ok', output: '5000 m' });
    expect(convertUnit('100 cm', { to: 'in' })).toEqual({
      status: 'ok',
      output: '39.3701 in',
    });
  });

  test('temperature handles offsets', () => {
    expect(convertUnit('100 °C', { to: '°F' })).toEqual({
      status: 'ok',
      output: '212 °F',
    });
    expect(convertUnit('32 fahrenheit', { to: 'c' })).toEqual({
      status: 'ok',
      output: '0 °C',
    });
  });

  test('data units distinguish KB and KiB', () => {
    expect(convertUnit('1 KiB', { to: 'b' })).toEqual({ status: 'ok', output: '1024 B' });
    expect(convertUnit('1 KB', { to: 'B' })).toEqual({ status: 'ok', output: '1000 B' });
  });

  test('resolves bare m to meters by default and to minutes when paired with time', () => {
    expect(convertUnit('5 m', { to: 'km' })).toEqual({ status: 'ok', output: '0.005 km' });
    expect(convertUnit('5 m', {})).toEqual({ status: 'ok', output: '5 m' });
    expect(convertUnit('5 m', { to: 's' })).toEqual({ status: 'ok', output: '300 s' });
    expect(convertUnit('90 m', { to: 'h' })).toEqual({ status: 'ok', output: '1.5 h' });
    expect(convertUnit('5 m', { to: 'min' })).toEqual({ status: 'ok', output: '5 min' });
    expect(convertUnit('120 s', { to: 'm' })).toEqual({ status: 'ok', output: '2 min' });
    expect(convertUnit('5 meters', { to: 's' }).status).toBe('error');
    expect(convertUnit('5 m', { to: 'kg' }).status).toBe('error');
  });

  test('cross-category target errors', () => {
    expect(convertUnit('5 km', { to: 'kg' }).status).toBe('error');
  });

  test('unknown unit and garbage error', () => {
    expect(convertUnit('5 furlongs', { to: 'm' }).status).toBe('error');
    expect(convertUnit('abc', { to: 'm' }).status).toBe('error');
    expect(convertUnit('  ', { to: 'm' }).status).toBe('error');
  });
});
