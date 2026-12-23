import { describe, expect, it } from 'vitest';
import { clampSplitPercent, nextSplitForKey, splitPercentFromClientX } from './splitter';

describe('clampSplitPercent', () => {
  it('clamps to 30–70 and rounds to whole percentages', () => {
    expect(clampSplitPercent(50)).toBe(50);
    expect(clampSplitPercent(29)).toBe(30);
    expect(clampSplitPercent(71)).toBe(70);
    expect(clampSplitPercent(30)).toBe(30);
    expect(clampSplitPercent(70)).toBe(70);
    expect(clampSplitPercent(45.6)).toBe(46);
    expect(clampSplitPercent(45.4)).toBe(45);
  });

  it('falls back to the default for non-finite values', () => {
    expect(clampSplitPercent(Number.NaN)).toBe(50);
    expect(clampSplitPercent(Number.POSITIVE_INFINITY)).toBe(50);
    expect(clampSplitPercent(Number.NEGATIVE_INFINITY)).toBe(50);
  });
});

describe('splitPercentFromClientX', () => {
  it('maps pointer positions to a clamped percentage', () => {
    const rect = { left: 100, width: 1000 };
    expect(splitPercentFromClientX(rect, 600)).toBe(50);
    expect(splitPercentFromClientX(rect, 400)).toBe(30);
    expect(splitPercentFromClientX(rect, 900)).toBe(70);
    expect(splitPercentFromClientX(rect, 0)).toBe(30);
    expect(splitPercentFromClientX(rect, 1200)).toBe(70);
  });

  it('falls back to 50 for a zero-width container', () => {
    expect(splitPercentFromClientX({ left: 0, width: 0 }, 250)).toBe(50);
  });
});

describe('nextSplitForKey', () => {
  it('moves by two percent with arrow keys', () => {
    expect(nextSplitForKey('ArrowLeft', 50)).toBe(48);
    expect(nextSplitForKey('ArrowRight', 50)).toBe(52);
    expect(nextSplitForKey('ArrowLeft', 30)).toBe(30);
    expect(nextSplitForKey('ArrowRight', 70)).toBe(70);
  });

  it('jumps to the limits with Home and End and clamps/rounds other input', () => {
    expect(nextSplitForKey('Home', 50)).toBe(30);
    expect(nextSplitForKey('End', 50)).toBe(70);
    expect(nextSplitForKey('ArrowLeft', 30.4)).toBe(30);
    expect(nextSplitForKey('ArrowRight', 69.7)).toBe(70);
  });

  it('ignores other keys', () => {
    expect(nextSplitForKey('ArrowUp', 50)).toBeNull();
    expect(nextSplitForKey('Enter', 50)).toBeNull();
  });
});
