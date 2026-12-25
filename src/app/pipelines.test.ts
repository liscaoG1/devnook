import { describe, expect, test } from 'vitest';
import {
  parsePipelineImport,
  runPipeline,
  serializePipelineExport,
} from './pipelines';
import type { ToolModule } from '../tools/types';

function makeTool(
  id: string,
  fn: (input: string, opts: Record<string, string | number | boolean>) => string,
): ToolModule {
  return {
    id,
    name: id,
    description: id,
    category: 'Text',
    keywords: [],
    sample: '',
    options: [{ key: 'prefix', label: 'Prefix', kind: 'text', default: '' }],
    transform(input, options) {
      if (input === 'FAIL') {
        return { status: 'error', error: { message: 'Boom!' } };
      }
      return { status: 'ok', output: fn(input, options) };
    },
  };
}

describe('runPipeline', () => {
  test('executes steps sequentially and records intermediate outputs', async () => {
    const tools = new Map<string, ToolModule>([
      ['upper', makeTool('upper', (s) => s.toUpperCase())],
      ['wrap', makeTool('wrap', (s, opts) => `${opts.prefix ?? '['}${s}]`)],
    ]);

    const res = await runPipeline(
      [
        { toolId: 'upper', options: {} },
        { toolId: 'wrap', options: { prefix: '<' } },
      ],
      'hello',
      async (id) => tools.get(id) ?? null,
    );

    expect(res.ok).toBe(true);
    expect(res.finalOutput).toBe('<HELLO]');
    expect(res.steps).toHaveLength(2);
    expect(res.steps[0].output).toBe('HELLO');
    expect(res.steps[1].output).toBe('<HELLO]');
  });

  test('halts on first error with step index', async () => {
    const tools = new Map<string, ToolModule>([
      ['pass', makeTool('pass', () => 'FAIL')],
      ['never', makeTool('never', (s) => s)],
    ]);

    const res = await runPipeline(
      [
        { toolId: 'pass', options: {} },
        { toolId: 'never', options: {} },
      ],
      'ok',
      async (id) => tools.get(id) ?? null,
    );

    expect(res.ok).toBe(false);
    expect(res.failedStepIndex).toBe(1);
    expect(res.steps).toHaveLength(2);
    expect(res.steps[0].status).toBe('ok');
    expect(res.steps[1].status).toBe('error');
    expect(res.steps[1].error?.message).toBe('Boom!');
  });

  test('enforces max character guard', async () => {
    const res = await runPipeline(
      [{ toolId: 'upper', options: {} }],
      'a'.repeat(50),
      async () => makeTool('upper', (s) => s),
      10,
    );
    expect(res.ok).toBe(false);
    expect(res.failedStepIndex).toBe(0);
    expect(res.steps[0].error?.code).toBe('INPUT_TOO_LARGE');
  });
});

describe('pipeline export/import', () => {
  test('round-trips valid recipes and rejects unknown tools or invalid JSON', () => {
    const known = new Set(['base64-text', 'json-formatter']);
    const json = serializePipelineExport([
      {
        id: 'p1',
        name: 'Base64 -> JSON',
        steps: [
          { toolId: 'base64-text', options: { mode: 'decode' } },
          { toolId: 'json-formatter', options: { indent: '2' } },
        ],
      },
    ]);

    const parsed = parsePipelineImport(json, known);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.pipelines).toHaveLength(1);
    expect(parsed.pipelines[0].name).toBe('Base64 -> JSON');

    expect(parsePipelineImport('{bad', known).ok).toBe(false);
    expect(
      parsePipelineImport(
        JSON.stringify([{ name: 'Bad', steps: [{ toolId: 'unknown-tool', options: {} }] }]),
        known,
      ).ok,
    ).toBe(false);
  });
});
