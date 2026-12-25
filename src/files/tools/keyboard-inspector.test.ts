import { describe, expect, test } from 'vitest';
import {
  detectShortcutConflicts,
  formatComboLabel,
  formatKeyGuardSnippet,
  formatLocationName,
  type KeyboardSnapshot,
} from './keyboard-inspector';

const CMD_K: KeyboardSnapshot = {
  key: 'k',
  code: 'KeyK',
  location: 0,
  repeat: false,
  ctrlKey: false,
  metaKey: true,
  altKey: false,
  shiftKey: false,
  keyCode: 75,
};

describe('keyboard-inspector helpers', () => {
  test('formats combo label and TS keydown guard snippet', () => {
    expect(formatComboLabel(CMD_K)).toBe('Meta/⌘ + k');
    const snippet = formatKeyGuardSnippet(CMD_K);
    expect(snippet).toContain('e.key === "k"');
    expect(snippet).toContain('(e.metaKey || e.ctrlKey)');
    expect(snippet).toContain('!e.altKey && !e.shiftKey');
  });

  test('detects reserved browser shortcut conflicts', () => {
    expect(detectShortcutConflicts({ ...CMD_K, key: 'w', code: 'KeyW' }).length).toBeGreaterThan(0);
    expect(detectShortcutConflicts(CMD_K)).toEqual([]);
  });

  test('formats key location names', () => {
    expect(formatLocationName(0)).toContain('Standard');
    expect(formatLocationName(3)).toContain('Numpad');
  });
});
