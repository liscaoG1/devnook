export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export interface PipelineStep {
  toolId: string;
  options: Record<string, string | number | boolean>;
}

export interface SavedPipeline {
  id: string;
  name: string;
  steps: PipelineStep[];
}

export interface Store {
  loadFavorites(): string[];
  toggleFavorite(id: string): string[];
  loadRecents(): string[];
  recordRecent(id: string): void;
  loadTheme(): string;
  saveTheme(t: string): void;
  loadDensity(): string;
  saveDensity(d: string): void;
  loadSplit(): number;
  saveSplit(ratio: number): void;
  loadHighlight(): boolean;
  saveHighlight(enabled: boolean): void;
  loadPipelines(): SavedPipeline[];
  savePipelines(pipelines: SavedPipeline[]): void;
}

const FAVORITES_KEY = 'devnook.favorites';
const RECENTS_KEY = 'devnook.recents';
const THEME_KEY = 'devnook.theme';
const DENSITY_KEY = 'devnook.density';
const SPLIT_KEY = 'devnook.split';
const HIGHLIGHT_KEY = 'devnook.highlight';
const PIPELINES_KEY = 'devnook.pipelines';
const DEFAULT_DENSITY = 'comfortable';
const DEFAULT_THEME = 'system';
const DEFAULT_SPLIT = 50;
const MIN_SPLIT = 30;
const MAX_SPLIT = 70;
const MAX_RECENTS = 10;
const MAX_PIPELINES = 20;

function sanitizeStepOptions(raw: unknown): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (
      typeof v === 'string' ||
      typeof v === 'boolean' ||
      (typeof v === 'number' && Number.isFinite(v))
    ) {
      clean[k] = v;
    }
  }
  return clean;
}

function sanitizePipelines(raw: unknown): SavedPipeline[] {
  if (!Array.isArray(raw)) return [];
  const out: SavedPipeline[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.id !== 'string' || !rec.id.trim()) continue;
    if (typeof rec.name !== 'string' || !rec.name.trim()) continue;
    if (!Array.isArray(rec.steps)) continue;
    const steps: PipelineStep[] = [];
    for (const step of rec.steps) {
      if (!step || typeof step !== 'object' || Array.isArray(step)) continue;
      const s = step as Record<string, unknown>;
      if (typeof s.toolId !== 'string' || !s.toolId.trim()) continue;
      steps.push({
        toolId: s.toolId.trim(),
        options: sanitizeStepOptions(s.options),
      });
    }
    if (steps.length === 0) continue;
    out.push({
      id: rec.id.trim(),
      name: rec.name.trim().slice(0, 80),
      steps,
    });
    if (out.length >= MAX_PIPELINES) break;
  }
  return out;
}

/** Rounds and clamps a workbench split ratio to the supported 30–70 range. */
export function clampSplit(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SPLIT;
  return Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, Math.round(value)));
}

/** In-memory StorageLike used when localStorage is unavailable. */
function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem(k: string): string | null {
      return map.get(k) ?? null;
    },
    setItem(k: string, v: string): void {
      map.set(k, v);
    },
  };
}

/**
 * Resolves the default storage: window.localStorage when available
 * (accessing it can throw in some browser contexts), else in-memory.
 */
function defaultStorage(): StorageLike {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Fall through to in-memory storage.
  }
  return createMemoryStorage();
}

/**
 * Creates the preferences store. Only tool ids and preferences are ever
 * written, under `devnook.*` keys — never user content.
 */
export function createStore(storage?: StorageLike): Store {
  const backing = storage ?? defaultStorage();

  function readIds(key: string): string[] {
    try {
      const raw = backing.getItem(key);
      if (raw === null) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((v): v is string => typeof v === 'string');
    } catch {
      return [];
    }
  }

  function writeIds(key: string, ids: string[]): void {
    try {
      backing.setItem(key, JSON.stringify(ids));
    } catch {
      // Storage unavailable/full: preferences simply do not persist.
    }
  }

  return {
    loadFavorites(): string[] {
      return readIds(FAVORITES_KEY);
    },

    toggleFavorite(id: string): string[] {
      const favorites = readIds(FAVORITES_KEY);
      const next = favorites.includes(id)
        ? favorites.filter((f) => f !== id)
        : [...favorites, id];
      writeIds(FAVORITES_KEY, next);
      return next;
    },

    loadRecents(): string[] {
      return readIds(RECENTS_KEY);
    },

    recordRecent(id: string): void {
      const recents = readIds(RECENTS_KEY).filter((r) => r !== id);
      recents.unshift(id);
      writeIds(RECENTS_KEY, recents.slice(0, MAX_RECENTS));
    },

    loadTheme(): string {
      try {
        return backing.getItem(THEME_KEY) ?? DEFAULT_THEME;
      } catch {
        return DEFAULT_THEME;
      }
    },

    saveTheme(t: string): void {
      try {
        backing.setItem(THEME_KEY, t);
      } catch {
        // Storage unavailable/full: preference does not persist.
      }
    },

    loadDensity(): string {
      try {
        const value = backing.getItem(DENSITY_KEY) ?? DEFAULT_DENSITY;
        return value === 'compact' ? 'compact' : DEFAULT_DENSITY;
      } catch {
        return DEFAULT_DENSITY;
      }
    },

    saveDensity(d: string): void {
      try {
        backing.setItem(DENSITY_KEY, d === 'compact' ? 'compact' : 'comfortable');
      } catch {
        // Storage unavailable/full: preference does not persist.
      }
    },

    loadSplit(): number {
      try {
        const raw = backing.getItem(SPLIT_KEY);
        if (raw === null || raw.trim() === '') return DEFAULT_SPLIT;
        const value = Number(raw);
        return Number.isFinite(value) ? clampSplit(value) : DEFAULT_SPLIT;
      } catch {
        return DEFAULT_SPLIT;
      }
    },

    saveSplit(ratio: number): void {
      try {
        backing.setItem(SPLIT_KEY, String(clampSplit(ratio)));
      } catch {
        // Storage unavailable/full: preference does not persist.
      }
    },

    loadHighlight(): boolean {
      try {
        return backing.getItem(HIGHLIGHT_KEY) === 'true';
      } catch {
        return false;
      }
    },

    saveHighlight(enabled: boolean): void {
      try {
        backing.setItem(HIGHLIGHT_KEY, enabled ? 'true' : 'false');
      } catch {
        // Storage unavailable/full: preference does not persist.
      }
    },

    loadPipelines(): SavedPipeline[] {
      try {
        const raw = backing.getItem(PIPELINES_KEY);
        if (raw === null) return [];
        const parsed: unknown = JSON.parse(raw);
        return sanitizePipelines(parsed);
      } catch {
        return [];
      }
    },

    savePipelines(pipelines: SavedPipeline[]): void {
      try {
        backing.setItem(PIPELINES_KEY, JSON.stringify(sanitizePipelines(pipelines)));
      } catch {
        // Storage unavailable/full: recipes do not persist.
      }
    },
  };
}
