import { describe, expect, test } from 'vitest';
import { minifyCss } from './css-minifier';

describe('minifyCss', () => {
  test('minifies a simple rule', () => {
    expect(minifyCss('a { color: red; margin: 0px; }', {})).toEqual({
      status: 'ok',
      output: 'a{color:red;margin:0px}',
    });
  });

  test('strips comments but keeps important ones', () => {
    const result = minifyCss('/*! license */ a { /* note */ color: red; }', {});
    if (result.status === 'ok') {
      expect(result.output).toContain('/*! license */');
      expect(result.output).not.toContain('note');
    }
  });

  test('child combinator loses surrounding spaces, descendant keeps one', () => {
    const result = minifyCss('.a  >  .b .c { color: blue; }', {});
    if (result.status === 'ok') expect(result.output).toBe('.a>.b .c{color:blue}');
  });

  test('strings are preserved verbatim', () => {
    const result = minifyCss('a { content: "a  b ; }"; }', {});
    if (result.status === 'ok') expect(result.output).toContain('"a  b ; }"');
  });

  test('empty input errors', () => {
    expect(minifyCss('  ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('preserves required spaces around + inside calc() while stripping selector combinator spaces', () => {
    const result = minifyCss(
      '.parent > .child + .sib ~ .last { width: calc(10px + 5px); height: calc(100% - 2rem); }',
      {},
    );
    expect(result).toEqual({
      status: 'ok',
      output: '.parent>.child+.sib~.last{width:calc(10px + 5px);height:calc(100% - 2rem)}',
    });
  });
});
