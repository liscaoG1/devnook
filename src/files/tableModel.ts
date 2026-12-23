export type SortDirection = 'asc' | 'desc';
export type SortValue = string | number | null | undefined;

function isMissing(value: SortValue): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'number') return !Number.isFinite(value);
  return value.trim() === '';
}

function compareValues(a: SortValue, b: SortValue): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

/**
 * Returns a stable sorted copy. Missing, empty and non-finite values always
 * sort last, regardless of direction.
 */
export function sortRows<T, K extends string>(
  rows: readonly T[],
  valueOf: (row: T, key: K) => SortValue,
  key: K,
  direction: SortDirection,
): T[] {
  const indexed = rows.map((row, index) => ({
    row,
    index,
    value: valueOf(row, key),
  }));

  indexed.sort((a, b) => {
    const aMissing = isMissing(a.value);
    const bMissing = isMissing(b.value);
    if (aMissing || bMissing) {
      if (aMissing && bMissing) return a.index - b.index;
      return aMissing ? 1 : -1;
    }

    const comparison = compareValues(a.value, b.value);
    if (comparison === 0) return a.index - b.index;
    return direction === 'asc' ? comparison : -comparison;
  });

  return indexed.map((entry) => entry.row);
}
