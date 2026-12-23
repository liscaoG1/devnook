import { describe, expect, it } from 'vitest';
import tool, { convertYaml } from './yaml-json';
import { defaultOptions } from './types';

describe('convertYaml yaml-to-json', () => {
  it('converts YAML to JSON that parses back to the same value', () => {
    const result = convertYaml('a: 1\nb: [1, 2]', {
      direction: 'yaml-to-json',
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toEqual({ a: 1, b: [1, 2] });
  });

  it('expands scalar anchors/aliases into repeated values', () => {
    const result = convertYaml('x: &v 1\ny: *v', {
      direction: 'yaml-to-json',
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toEqual({ x: 1, y: 1 });
  });

  it('expands mapping anchors into repeated values', () => {
    const result = convertYaml('x: &v\n  p: 1\ny: *v', {
      direction: 'yaml-to-json',
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toEqual({ x: { p: 1 }, y: { p: 1 } });
  });

  it('returns an error for invalid YAML', () => {
    const result = convertYaml('a: [1,\n', { direction: 'yaml-to-json' });
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message.length).toBeGreaterThan(0);
  });

  it('returns an error instead of crashing on a circular anchor', () => {
    const result = convertYaml('a: &x\n  self: *x', {
      direction: 'yaml-to-json',
    });
    expect(result.status).toBe('error');
  });

  it('converts an empty YAML document to null', () => {
    const result = convertYaml('', { direction: 'yaml-to-json' });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toBeNull();
  });
});

describe('convertYaml json-to-yaml', () => {
  it('round-trips JSON through YAML and back', () => {
    const yamlResult = convertYaml('{"a":1,"b":[1,2]}', {
      direction: 'json-to-yaml',
    });
    expect(yamlResult.status).toBe('ok');
    if (yamlResult.status !== 'ok') return;
    expect(yamlResult.output).toContain('a: 1');

    const back = convertYaml(yamlResult.output, {
      direction: 'yaml-to-json',
    });
    expect(back.status).toBe('ok');
    if (back.status !== 'ok') return;
    expect(JSON.parse(back.output)).toEqual({ a: 1, b: [1, 2] });
  });

  it('returns an error for invalid JSON input', () => {
    const result = convertYaml('{"a":}', { direction: 'json-to-yaml' });
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message.length).toBeGreaterThan(0);
  });
});

describe('convertYaml defaults', () => {
  it('defaults to yaml-to-json when direction is missing', () => {
    const result = convertYaml('a: 1', {});
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toEqual({ a: 1 });
  });
});

describe('tool module', () => {
  it('transform delegates to convertYaml using default options', async () => {
    const result = await tool.transform('a: 1', defaultOptions(tool));
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toEqual({ a: 1 });
  });

  it('exposes a direction select defaulting to yaml-to-json', () => {
    const spec = tool.options.find((o) => o.key === 'direction');
    expect(spec?.kind).toBe('select');
    expect(spec).toMatchObject({ default: 'yaml-to-json' });
  });
});
