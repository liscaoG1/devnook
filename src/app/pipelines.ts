import type { PipelineStep, SavedPipeline } from './store';
import type { ToolModule, ToolOptions } from '../tools/types';

export const PIPELINE_MAX_CHARS = 1_000_000;

export interface PipelineStepResult {
  index: number;
  toolId: string;
  status: 'ok' | 'error';
  output?: string;
  error?: { code?: string; message: string };
}

export interface PipelineRunResult {
  ok: boolean;
  finalOutput: string;
  steps: PipelineStepResult[];
  failedStepIndex?: number;
}

/**
 * Executes a sequence of tool steps in memory, feeding each step's output
 * into the next step's input and halting on the first error.
 */
export async function runPipeline(
  steps: readonly PipelineStep[],
  initialInput: string,
  loadTool: (toolId: string) => Promise<ToolModule | null>,
  maxChars = PIPELINE_MAX_CHARS,
): Promise<PipelineRunResult> {
  if (steps.length === 0) {
    return { ok: true, finalOutput: initialInput, steps: [] };
  }

  if (initialInput.length > maxChars) {
    return {
      ok: false,
      finalOutput: '',
      failedStepIndex: 0,
      steps: [
        {
          index: 0,
          toolId: steps[0].toolId,
          status: 'error',
          error: {
            code: 'INPUT_TOO_LARGE',
            message: `Input exceeds the ${maxChars.toLocaleString()} character limit.`,
          },
        },
      ],
    };
  }

  const results: PipelineStepResult[] = [];
  let current = initialInput;

  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    const mod = await loadTool(step.toolId);
    if (!mod) {
      results.push({
        index: i,
        toolId: step.toolId,
        status: 'error',
        error: {
          code: 'TOOL_NOT_FOUND',
          message: `Unknown or unavailable tool "${step.toolId}".`,
        },
      });
      return {
        ok: false,
        finalOutput: '',
        steps: results,
        failedStepIndex: i,
      };
    }

    const mergedOptions: ToolOptions = {};
    for (const def of mod.options ?? []) {
      mergedOptions[def.key] = def.default;
    }
    for (const [k, v] of Object.entries(step.options ?? {})) {
      mergedOptions[k] = v;
    }

    try {
      const res = await mod.transform(current, mergedOptions);
      if (res.status === 'error') {
        results.push({
          index: i,
          toolId: step.toolId,
          status: 'error',
          error: res.error,
        });
        return {
          ok: false,
          finalOutput: '',
          steps: results,
          failedStepIndex: i,
        };
      }

      if (res.output.length > maxChars) {
        results.push({
          index: i,
          toolId: step.toolId,
          status: 'error',
          error: {
            code: 'INPUT_TOO_LARGE',
            message: `Step ${i + 1} output exceeds the ${maxChars.toLocaleString()} character limit.`,
          },
        });
        return {
          ok: false,
          finalOutput: '',
          steps: results,
          failedStepIndex: i,
        };
      }

      results.push({
        index: i,
        toolId: step.toolId,
        status: 'ok',
        output: res.output,
      });
      current = res.output;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected tool error.';
      results.push({
        index: i,
        toolId: step.toolId,
        status: 'error',
        error: { code: 'STEP_FAILED', message },
      });
      return {
        ok: false,
        finalOutput: '',
        steps: results,
        failedStepIndex: i,
      };
    }
  }

  return {
    ok: true,
    finalOutput: current,
    steps: results,
  };
}

/** Serializes saved pipeline recipes (never user payloads) as portable JSON. */
export function serializePipelineExport(pipelines: readonly SavedPipeline[]): string {
  return JSON.stringify(
    {
      version: 1,
      pipelines: pipelines.map((p) => ({
        id: p.id,
        name: p.name,
        steps: p.steps.map((s) => ({
          toolId: s.toolId,
          options: { ...s.options },
        })),
      })),
    },
    null,
    2,
  );
}

/** Validates and parses imported pipeline recipe JSON against known tool IDs. */
export function parsePipelineImport(
  raw: string,
  knownToolIds: ReadonlySet<string>,
): { ok: true; pipelines: SavedPipeline[] } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Invalid JSON file or text.' };
  }

  let list: unknown[];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray((parsed as Record<string, unknown>).pipelines)
  ) {
    list = (parsed as Record<string, unknown>).pipelines as unknown[];
  } else {
    return { ok: false, error: 'Expected a JSON array or an object with a "pipelines" array.' };
  }

  const imported: SavedPipeline[] = [];
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.name !== 'string' || !rec.name.trim()) continue;
    if (!Array.isArray(rec.steps) || rec.steps.length === 0) continue;

    const steps: PipelineStep[] = [];
    let allToolsValid = true;
    for (const rawStep of rec.steps) {
      if (!rawStep || typeof rawStep !== 'object' || Array.isArray(rawStep)) {
        allToolsValid = false;
        break;
      }
      const s = rawStep as Record<string, unknown>;
      if (typeof s.toolId !== 'string' || !knownToolIds.has(s.toolId)) {
        allToolsValid = false;
        break;
      }
      const cleanOpts: Record<string, string | number | boolean> = {};
      if (s.options && typeof s.options === 'object' && !Array.isArray(s.options)) {
        for (const [k, v] of Object.entries(s.options as Record<string, unknown>)) {
          if (
            typeof v === 'string' ||
            typeof v === 'boolean' ||
            (typeof v === 'number' && Number.isFinite(v))
          ) {
            cleanOpts[k] = v;
          }
        }
      }
      steps.push({ toolId: s.toolId, options: cleanOpts });
    }
    if (!allToolsValid || steps.length === 0) continue;

    const id =
      typeof rec.id === 'string' && rec.id.trim()
        ? rec.id.trim()
        : `imported-${i + 1}-${Date.now()}`;
    imported.push({
      id,
      name: rec.name.trim().slice(0, 80),
      steps,
    });
    if (imported.length >= 20) break;
  }

  if (imported.length === 0) {
    return {
      ok: false,
      error: 'No valid pipeline recipes found (check tool IDs and step definitions).',
    };
  }

  return { ok: true, pipelines: imported };
}
