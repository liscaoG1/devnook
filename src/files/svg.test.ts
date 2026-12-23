import { describe, expect, it } from 'vitest';
import {
  isSafeSvgReference,
  parseSvgIntrinsicSize,
  sanitizeSvgStyle,
} from './svg';

describe('isSafeSvgReference', () => {
  it('allows local fragment references', () => {
    expect(isSafeSvgReference('#gradient')).toBe(true);
    expect(isSafeSvgReference(' #icon-1 ')).toBe(true);
    expect(isSafeSvgReference('#a.b_c:d')).toBe(true);
  });

  it('allows raster data URIs', () => {
    expect(isSafeSvgReference('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafeSvgReference('DATA:IMAGE/JPEG;base64,/9j/4AAQ')).toBe(true);
    expect(isSafeSvgReference('data:image/gif;base64,R0lGODlh')).toBe(true);
    expect(isSafeSvgReference('data:image/webp;base64,UklGRg==')).toBe(true);
  });

  it('rejects scripts, external, relative and unsafe references', () => {
    for (const value of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'https://example.com/x.png',
      'http://example.com/x.png',
      '//example.com/x.png',
      '/local/path.png',
      'relative/path.png',
      'file:///etc/passwd',
      'data:text/html;base64,PHNjcmlwdD4=',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'data:image/png;base64,not*base64',
      'data:image/png,raw',
      '',
      '#',
      '#has space',
      'url(#x)',
      'https://example.com/x.png ',
    ]) {
      // The final value only differs by surrounding whitespace after trim in
      // the first checks; the URL itself is external either way.
      expect(isSafeSvgReference(value)).toBe(false);
    }
  });

  it('rejects control characters and whitespace inside references', () => {
    expect(isSafeSvgReference('#a\u0000b')).toBe(false);
    expect(isSafeSvgReference('#a b')).toBe(false);
    expect(isSafeSvgReference('data:image/png;base64,AA AA')).toBe(false);
  });
});

describe('sanitizeSvgStyle', () => {
  it('preserves safe declarations and local url references', () => {
    expect(sanitizeSvgStyle('fill: red; stroke: blue')).toBe('fill: red; stroke: blue');
    expect(sanitizeSvgStyle('fill:url(#gradient);opacity:0.5')).toBe(
      'fill: url(#gradient); opacity: 0.5',
    );
    expect(sanitizeSvgStyle("fill: url('#shape')")).toBe("fill: url('#shape')");
  });

  it('preserves safe raster data URI urls without splitting on semicolons', () => {
    const style = 'fill: url(data:image/png;base64,iVBORw0KGgo=); stroke: none';
    expect(sanitizeSvgStyle(style)).toBe(style);
  });

  it('removes external and unsafe url declarations', () => {
    expect(
      sanitizeSvgStyle('fill: url(https://evil.example/x.png); color: blue'),
    ).toBe('color: blue');
    expect(sanitizeSvgStyle('background: url(javascript:alert(1)); fill: red')).toBe(
      'fill: red',
    );
    expect(sanitizeSvgStyle('fill: url(data:text/html;base64,PHNjcmlwdD4=)')).toBe('');
  });

  it('removes script-like declarations and imports', () => {
    expect(sanitizeSvgStyle('width: expression(alert(1)); fill: red')).toBe('fill: red');
    expect(sanitizeSvgStyle('behavior: url(x.htc); fill: red')).toBe('fill: red');
    expect(sanitizeSvgStyle('@import "https://evil.example/x.css"; fill: red')).toBe(
      'fill: red',
    );
    expect(sanitizeSvgStyle('fill: javascript:alert(1)')).toBe('');
  });

  it('drops malformed declarations and empty input', () => {
    expect(sanitizeSvgStyle('')).toBe('');
    expect(sanitizeSvgStyle('not-a-declaration')).toBe('');
    expect(sanitizeSvgStyle(': red; fill: blue;')).toBe('fill: blue');
  });
});

describe('parseSvgIntrinsicSize', () => {
  it('reads explicit numeric width and height', () => {
    expect(
      parseSvgIntrinsicSize('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="16"></svg>'),
    ).toEqual({ width: 24, height: 16 });
    expect(parseSvgIntrinsicSize("<svg width='24px' height='16.5px'></svg>")).toEqual({
      width: 24,
      height: 16.5,
    });
  });

  it('falls back to viewBox dimensions and ratios', () => {
    expect(parseSvgIntrinsicSize('<svg viewBox="0 0 300 150"></svg>')).toEqual({
      width: 300,
      height: 150,
      viewBox: '0 0 300 150',
    });
    expect(parseSvgIntrinsicSize('<svg width="64" viewBox="0 0 32 16"></svg>')).toEqual({
      width: 64,
      height: 32,
      viewBox: '0 0 32 16',
    });
    expect(parseSvgIntrinsicSize('<svg height="40" viewBox="0 0 32 16"></svg>')).toEqual({
      width: 80,
      height: 40,
      viewBox: '0 0 32 16',
    });
  });

  it('uses viewBox when a dimension is a percentage', () => {
    expect(
      parseSvgIntrinsicSize('<svg width="100%" height="50" viewBox="0 0 200 100"></svg>'),
    ).toEqual({ width: 100, height: 50, viewBox: '0 0 200 100' });
  });

  it('returns null without enough explicit positive dimensions', () => {
    for (const svg of [
      '<svg></svg>',
      '<svg width="100"></svg>',
      '<svg width="0" height="10"></svg>',
      '<svg width="-5" height="10"></svg>',
      '<svg width="10em" height="10"></svg>',
      '<svg viewBox="0 0 0 10"></svg>',
      '<div width="10" height="10"></div>',
      'not svg',
    ]) {
      expect(parseSvgIntrinsicSize(svg)).toBeNull();
    }
  });
});
