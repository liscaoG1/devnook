import { describe, expect, it } from 'vitest';
import { sortRows } from './tableModel';

interface Row {
  id: string;
  value: string | number | null | undefined;
}

function sorted(
  rows: Row[],
  direction: 'asc' | 'desc',
): string[] {
  return sortRows(rows, (row) => row.value, 'value', direction).map((row) => row.id);
}

describe('sortRows', () => {
  it('sorts numbers ascending and descending', () => {
    const rows: Row[] = [
      { id: 'a', value: 3 },
      { id: 'b', value: 1 },
      { id: 'e', value: 2 },
      { id: 'f', value: 2 },
    ];

    expect(sorted(rows, 'asc')).toEqual(['b', 'e', 'f', 'a']);
    expect(sorted(rows, 'desc')).toEqual(['a', 'e', 'f', 'b']);
  });

  it('keeps equal values stable in both directions', () => {
    const rows: Row[] = [
      { id: 'first', value: 5 },
      { id: 'second', value: 5 },
      { id: 'third', value: 5 },
    ];

    expect(sorted(rows, 'asc')).toEqual(['first', 'second', 'third']);
    expect(sorted(rows, 'desc')).toEqual(['first', 'second', 'third']);
  });

  it('sorts strings case-insensitively with numeric awareness', () => {
    const rows: Row[] = [
      { id: 'b', value: 'Beta' },
      { id: 'a', value: 'alpha' },
      { id: 'g', value: 'Gamma' },
      { id: 'ten', value: 'item 10' },
      { id: 'two', value: 'item 2' },
    ];

    expect(sorted(rows, 'asc')).toEqual(['a', 'b', 'g', 'two', 'ten']);
  });

  it('places empty, null, undefined and non-finite values last in both directions', () => {
    const rows: Row[] = [
      { id: 'empty', value: '' },
      { id: 'two', value: 2 },
      { id: 'null', value: null },
      { id: 'one', value: 1 },
      { id: 'nan', value: Number.NaN },
      { id: 'undef', value: undefined },
    ];

    expect(sorted(rows, 'asc')).toEqual(['one', 'two', 'empty', 'null', 'nan', 'undef']);
    expect(sorted(rows, 'desc')).toEqual(['two', 'one', 'empty', 'null', 'nan', 'undef']);
  });

  it('does not mutate the input array', () => {
    const rows: Row[] = [
      { id: 'a', value: 2 },
      { id: 'b', value: 1 },
    ];
    const before = rows.map((row) => row.id);

    sorted(rows, 'asc');

    expect(rows.map((row) => row.id)).toEqual(before);
  });

  it('uses the supplied key when reading values', () => {
    const rows: Row[] = [
      { id: 'a', value: 1 },
      { id: 'b', value: 2 },
    ];

    const result = sortRows(
      rows,
      (row, key) => (key === 'id' ? row.id : row.value),
      'id',
      'desc',
    );

    expect(result.map((row) => row.id)).toEqual(['b', 'a']);
  });
});
