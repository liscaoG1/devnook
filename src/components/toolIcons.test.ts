import { describe, expect, test } from 'vitest';
import { TOOLS } from '../app/registry';
import { createIcon } from './icons';
import { TOOL_ICON_MAP, getToolIcon } from './toolIcons';

describe('toolIcons', () => {
  test('every TOOL_ICON_MAP key matches a real tool in registry', () => {
    const validIds = new Set(TOOLS.map((entry) => entry.id));
    const deadKeys = Object.keys(TOOL_ICON_MAP).filter((id) => !validIds.has(id));
    expect(deadKeys).toEqual([]);
  });

  test('every registered tool resolves to a valid icon path', () => {
    expect(TOOLS.length).toBe(162);
    for (const entry of TOOLS) {
      const iconName = getToolIcon(entry);
      expect(typeof iconName).toBe('string');
      expect(TOOL_ICON_MAP[entry.id]).toBeDefined();
      // Ensure icons.ts actually defines path data for the resolved icon
      if (typeof document !== 'undefined') {
        expect(() => createIcon(iconName, 18)).not.toThrow();
      }
    }
  });
});
