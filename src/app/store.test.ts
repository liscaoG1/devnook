import { describe, expect, it } from 'vitest';
import { createStore, type StorageLike } from './store';

class FakeStorage implements StorageLike {
  readonly map = new Map<string, string>();

  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }

  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }

  rawValues(): string {
    return [...this.map.values()].join('\n');
  }
}

const SAMPLE_CONTENT = 'SECRET_SAMPLE_CONTENT_DO_NOT_STORE';

describe('store favorites', () => {
  it('toggles a favorite on and persists only the tool id', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    expect(store.loadFavorites()).toEqual([]);
    expect(store.toggleFavorite('json-formatter')).toEqual(['json-formatter']);
    expect(store.loadFavorites()).toEqual(['json-formatter']);

    // The raw stored strings contain the tool id and never sample content.
    expect(storage.rawValues()).toContain('json-formatter');
    expect(storage.rawValues()).not.toContain(SAMPLE_CONTENT);
  });

  it('toggles a favorite off again', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    store.toggleFavorite('json-formatter');
    store.toggleFavorite('jwt-inspector');
    expect(store.toggleFavorite('json-formatter')).toEqual(['jwt-inspector']);
    expect(store.loadFavorites()).toEqual(['jwt-inspector']);
  });

  it('persists favorites across store instances over the same storage', () => {
    const storage = new FakeStorage();
    createStore(storage).toggleFavorite('csv-json');

    expect(createStore(storage).loadFavorites()).toEqual(['csv-json']);
  });

  it('returns [] for corrupt stored favorites instead of throwing', () => {
    const storage = new FakeStorage();
    storage.setItem('devnook.favorites', 'not-json{');
    expect(createStore(storage).loadFavorites()).toEqual([]);
  });
});

describe('store recents', () => {
  it('records most-recent-first and de-duplicates', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    store.recordRecent('json-formatter');
    store.recordRecent('jwt-inspector');
    store.recordRecent('json-formatter');

    expect(store.loadRecents()).toEqual(['json-formatter', 'jwt-inspector']);
    expect(storage.rawValues()).toContain('json-formatter');
    expect(storage.rawValues()).not.toContain(SAMPLE_CONTENT);
  });

  it('caps recents at 10, keeping the most recent', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    for (let i = 0; i < 12; i += 1) {
      store.recordRecent(`tool-${i}`);
    }

    const recents = store.loadRecents();
    expect(recents).toHaveLength(10);
    expect(recents[0]).toBe('tool-11');
    expect(recents).not.toContain('tool-0');
    expect(recents).not.toContain('tool-1');
  });
});

describe('store theme and namespacing', () => {
  it('defaults theme to system and round-trips a saved theme', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    expect(store.loadTheme()).toBe('system');
    store.saveTheme('dark');
    expect(store.loadTheme()).toBe('dark');
    expect(createStore(storage).loadTheme()).toBe('dark');
  });

  it('namespaces every storage key with devnook.', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    store.toggleFavorite('json-formatter');
    store.recordRecent('json-formatter');
    store.saveTheme('dark');

    expect(storage.map.size).toBeGreaterThan(0);
    for (const key of storage.map.keys()) {
      expect(key.startsWith('devnook.')).toBe(true);
    }
  });

  it('defaults density to comfortable and round-trips compact', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    expect(store.loadDensity()).toBe('comfortable');
    store.saveDensity('compact');
    expect(store.loadDensity()).toBe('compact');
    expect(createStore(storage).loadDensity()).toBe('compact');
  });

  it('falls back to comfortable for invalid stored density', () => {
    const storage = new FakeStorage();
    storage.map.set('devnook.density', 'bogus');
    const store = createStore(storage);
    expect(store.loadDensity()).toBe('comfortable');
  });

  it('defaults split to 50 and round-trips a saved ratio', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    expect(store.loadSplit()).toBe(50);
    store.saveSplit(64);
    expect(store.loadSplit()).toBe(64);
    expect(createStore(storage).loadSplit()).toBe(64);
  });

  it('clamps saved and loaded split values to 30–70', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    store.saveSplit(10);
    expect(storage.map.get('devnook.split')).toBe('30');
    expect(store.loadSplit()).toBe(30);

    store.saveSplit(99);
    expect(storage.map.get('devnook.split')).toBe('70');
    expect(store.loadSplit()).toBe(70);

    storage.map.set('devnook.split', '5');
    expect(store.loadSplit()).toBe(30);
    storage.map.set('devnook.split', '95');
    expect(store.loadSplit()).toBe(70);
  });

  it('rounds decimal split values', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    store.saveSplit(50.6);
    expect(storage.map.get('devnook.split')).toBe('51');
    expect(store.loadSplit()).toBe(51);
  });

  it('falls back to 50 for corrupt stored split values', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    for (const raw of ['abc', '', 'NaN']) {
      storage.map.set('devnook.split', raw);
      expect(store.loadSplit()).toBe(50);
    }
  });

  it('stores only the number under devnook.split', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    store.saveSplit(42);
    expect(storage.map.get('devnook.split')).toBe('42');
    expect(storage.rawValues()).not.toContain(SAMPLE_CONTENT);
  });

  it('works with in-memory storage when none is injected (node environment)', () => {
    const store = createStore();

    store.toggleFavorite('sql-formatter');
    store.recordRecent('sql-formatter');

    expect(store.loadFavorites()).toEqual(['sql-formatter']);
    expect(store.loadRecents()).toEqual(['sql-formatter']);
  });

  it('persists highlight preference under devnook.highlight defaulting to false', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    expect(store.loadHighlight()).toBe(false);
    store.saveHighlight(true);
    expect(store.loadHighlight()).toBe(true);
    expect(storage.map.get('devnook.highlight')).toBe('true');
    store.saveHighlight(false);
    expect(store.loadHighlight()).toBe(false);
    expect(storage.map.get('devnook.highlight')).toBe('false');
  });
});

describe('store pipelines', () => {
  it('round-trips saved pipeline recipes without storing user payloads', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    expect(store.loadPipelines()).toEqual([]);

    store.savePipelines([
      {
        id: 'p1',
        name: 'Decode & Format',
        steps: [
          { toolId: 'base64-text', options: { mode: 'decode' } },
          { toolId: 'json-formatter', options: { indent: '2' } },
        ],
      },
    ]);

    expect(store.loadPipelines()).toEqual([
      {
        id: 'p1',
        name: 'Decode & Format',
        steps: [
          { toolId: 'base64-text', options: { mode: 'decode' } },
          { toolId: 'json-formatter', options: { indent: '2' } },
        ],
      },
    ]);
    expect(storage.rawValues()).not.toContain(SAMPLE_CONTENT);
  });

  it('caps saved pipelines at 20 and ignores corrupt JSON', () => {
    const storage = new FakeStorage();
    const store = createStore(storage);

    const many = Array.from({ length: 25 }, (_, i) => ({
      id: `p-${i}`,
      name: `Recipe ${i}`,
      steps: [{ toolId: 'json-formatter', options: {} }],
    }));
    store.savePipelines(many);
    expect(store.loadPipelines()).toHaveLength(20);

    storage.setItem('devnook.pipelines', '{corrupt');
    expect(store.loadPipelines()).toEqual([]);
  });
});
