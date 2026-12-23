import { checkPixels } from './guards';

const SAFE_DATA_URI = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/i;
const SAFE_FRAGMENT = /^#[A-Za-z][A-Za-z0-9_.:-]*$/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

function hasControlChars(value: string): boolean {
  return CONTROL_CHARS.test(value);
}

/**
 * Allows only same-document fragments and embedded raster data URIs. Every
 * external, script, file or otherwise active reference is rejected.
 */
export function isSafeSvgReference(value: string): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed === '' || hasControlChars(trimmed) || /\s/.test(trimmed)) return false;
  if (SAFE_FRAGMENT.test(trimmed)) return true;
  return SAFE_DATA_URI.test(trimmed);
}

function splitDeclarations(style: string): string[] {
  const declarations: string[] = [];
  let current = '';
  let depth = 0;
  let quote = '';

  for (const char of style) {
    if (quote !== '') {
      current += char;
      if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (char === ';' && depth === 0) {
      declarations.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim() !== '') declarations.push(current);
  return declarations;
}

function declarationColon(declaration: string): number {
  let depth = 0;
  let quote = '';
  for (let index = 0; index < declaration.length; index += 1) {
    const char = declaration[index];
    if (quote !== '') {
      if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === '(') depth += 1;
    else if (char === ')') depth = Math.max(0, depth - 1);
    else if (char === ':' && depth === 0) return index;
  }
  return -1;
}

function urlReferences(value: string): string[] | null {
  const matches = [...value.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\)/gi)];
  if (matches.length === 0 && /url\s*\(/i.test(value)) return null;
  return matches.map((match) => (match[1] ?? match[2] ?? match[3] ?? '').trim());
}

/**
 * Keeps safe style declarations and strips @import, script-like expressions
 * and any declaration referencing something other than a local fragment or an
 * embedded raster image.
 */
export function sanitizeSvgStyle(style: string): string {
  if (typeof style !== 'string' || style.trim() === '') return '';

  const kept: string[] = [];
  for (const rawDeclaration of splitDeclarations(style)) {
    const colon = declarationColon(rawDeclaration);
    if (colon < 0) continue;

    const property = rawDeclaration.slice(0, colon).trim().toLowerCase();
    const value = rawDeclaration.slice(colon + 1).trim();
    if (!/^(--)?[a-z][a-z0-9-]*$/i.test(property) || value === '') continue;

    const lowerValue = value.toLowerCase();
    if (
      lowerValue.includes('@import') ||
      lowerValue.includes('javascript:') ||
      lowerValue.includes('expression(') ||
      lowerValue.includes('behavior:') ||
      value.includes('<')
    ) {
      continue;
    }

    const references = urlReferences(value);
    if (references === null || references.some((reference) => !isSafeSvgReference(reference))) {
      continue;
    }

    kept.push(`${property}: ${value}`);
  }

  return kept.join('; ');
}

export interface SvgIntrinsicSize {
  width: number;
  height: number;
  viewBox?: string;
}

function parseLength(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i.exec(value);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseViewBox(value: string | undefined): SvgIntrinsicSize | null {
  if (!value) return null;
  const parts = value.trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) return null;
  if (parts[2] <= 0 || parts[3] <= 0) return null;
  return { width: parts[2], height: parts[3], viewBox: value.trim() };
}

/** Reads explicit numeric dimensions, falling back to the viewBox ratio. */
export function parseSvgIntrinsicSize(svgText: string): SvgIntrinsicSize | null {
  if (typeof svgText !== 'string') return null;
  const svgMatch = /<svg\b([^>]*)>/i.exec(svgText);
  if (!svgMatch) return null;

  const attributes = new Map<string, string>();
  const attributePattern = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attributePattern.exec(svgMatch[1])) !== null) {
    attributes.set(match[1].toLowerCase(), match[2] ?? match[3] ?? '');
  }

  const viewBox = parseViewBox(attributes.get('viewbox'));
  const width = parseLength(attributes.get('width'));
  const height = parseLength(attributes.get('height'));

  if (width !== null && height !== null) {
    return viewBox ? { width, height, viewBox: viewBox.viewBox } : { width, height };
  }
  if (width !== null && viewBox) {
    return {
      width,
      height: (width * viewBox.height) / viewBox.width,
      viewBox: viewBox.viewBox,
    };
  }
  if (height !== null && viewBox) {
    return {
      width: (height * viewBox.width) / viewBox.height,
      height,
      viewBox: viewBox.viewBox,
    };
  }
  return viewBox;
}

export type SanitizeSvgResult =
  | { ok: true; svg: string; width: number; height: number }
  | { ok: false; error: { message: string } };

const DANGEROUS_ELEMENTS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'link',
  'meta',
  'base',
  'audio',
  'video',
  'canvas',
  'set',
  'handler',
]);

function sanitizeFailure(message: string): SanitizeSvgResult {
  return { ok: false, error: { message } };
}

function localName(element: Element): string {
  return (element.localName ?? element.tagName).toLowerCase();
}

function removeCommentsAndProcessingInstructions(node: Node): void {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === Node.COMMENT_NODE || child.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
      child.remove();
    } else {
      removeCommentsAndProcessingInstructions(child);
    }
  }
}

function attributeIsSafe(name: string, value: string): boolean {
  const lowerValue = value.toLowerCase();
  if (
    lowerValue.includes('javascript:') ||
    lowerValue.includes('expression(') ||
    lowerValue.includes('@import')
  ) {
    return false;
  }
  if (!lowerValue.includes('url(')) return true;
  const references = urlReferences(value);
  return references !== null && references.every(isSafeSvgReference);
}

/**
 * Removes active and external constructs from an SVG document before it is
 * ever rendered as an image. This is a pragmatic blocker for stored-XSS and
 * external-reference payloads, not a general-purpose XML security scanner.
 */
export function sanitizeSvg(svgText: string): SanitizeSvgResult {
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') {
    return sanitizeFailure('SVG sanitisation is not available in this browser.');
  }
  if (typeof svgText !== 'string' || svgText.trim() === '') {
    return sanitizeFailure('The SVG file is empty.');
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(svgText)) {
    return sanitizeFailure('SVG documents with a DOCTYPE or entities are not accepted.');
  }

  let documentNode: Document;
  try {
    documentNode = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  } catch {
    return sanitizeFailure('The SVG could not be parsed.');
  }

  if (documentNode.querySelector('parsererror')) {
    return sanitizeFailure('The SVG could not be parsed.');
  }
  const root = documentNode.documentElement;
  if (!root || localName(root) !== 'svg') {
    return sanitizeFailure('The file does not contain an SVG document.');
  }

  removeCommentsAndProcessingInstructions(root);

  const elements = [root, ...Array.from(root.querySelectorAll('*'))];
  for (const element of elements) {
    const name = localName(element);
    if (DANGEROUS_ELEMENTS.has(name) || name.startsWith('animate')) {
      element.remove();
      continue;
    }

    for (const attribute of [...element.attributes]) {
      const attributeName = attribute.name.toLowerCase();
      const value = attribute.value;
      if (
        attributeName.startsWith('on') ||
        attributeName === 'href' ||
        attributeName === 'xlink:href' ||
        attributeName === 'src'
      ) {
        const isReference =
          attributeName === 'href' ||
          attributeName === 'xlink:href' ||
          attributeName === 'src';
        if (!isReference || !isSafeSvgReference(value)) {
          element.removeAttribute(attribute.name);
        }
        continue;
      }
      if (attributeName === 'style') {
        const sanitizedStyle = sanitizeSvgStyle(value);
        if (sanitizedStyle === '') element.removeAttribute(attribute.name);
        else element.setAttribute('style', sanitizedStyle);
        continue;
      }
      if (!attributeIsSafe(attribute.name, value)) {
        element.removeAttribute(attribute.name);
      }
    }
  }

  let svg: string;
  try {
    svg = new XMLSerializer().serializeToString(root);
  } catch {
    return sanitizeFailure('The SVG could not be prepared for rendering.');
  }

  const intrinsic = parseSvgIntrinsicSize(svgText) ?? { width: 512, height: 512 };
  return { ok: true, svg, width: intrinsic.width, height: intrinsic.height };
}

export interface RasterizeSvgOptions {
  width: number;
  height: number;
  background: string | null;
}

export interface RasterizeSvgResult {
  blob: Blob;
  width: number;
  height: number;
}

function svgSizedForRaster(svg: string, width: number, height: number): string {
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') return svg;
  try {
    const documentNode = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const root = documentNode.documentElement;
    if (!root || localName(root) !== 'svg') return svg;
    root.setAttribute('width', String(width));
    root.setAttribute('height', String(height));
    return new XMLSerializer().serializeToString(root);
  } catch {
    return svg;
  }
}

function encodePng(canvas: OffscreenCanvas | HTMLCanvasElement): Promise<Blob> {
  if ('convertToBlob' in canvas) {
    return canvas.convertToBlob({ type: 'image/png' });
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The PNG could not be encoded.'))),
      'image/png',
    );
  });
}

/** Rasterises a sanitised SVG string to PNG entirely in the browser. */
export async function rasterizeSvg(
  svg: string,
  options: RasterizeSvgOptions,
): Promise<RasterizeSvgResult> {
  if (
    !Number.isFinite(options.width) ||
    !Number.isFinite(options.height) ||
    options.width <= 0 ||
    options.height <= 0
  ) {
    throw new Error('Output width and height must be positive numbers.');
  }
  const width = Math.max(1, Math.round(options.width));
  const height = Math.max(1, Math.round(options.height));
  const guard = checkPixels(width, height);
  if (!guard.ok) throw new Error(guard.error.message);
  if (typeof Image === 'undefined' || typeof URL === 'undefined') {
    throw new Error('This browser cannot rasterise SVG images.');
  }

  const sizedSvg = svgSizedForRaster(svg, width, height);
  const url = URL.createObjectURL(
    new Blob([sizedSvg], { type: 'image/svg+xml;charset=utf-8' }),
  );

  let canvas: OffscreenCanvas | HTMLCanvasElement | null = null;
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('The SVG image could not be loaded.'));
      element.src = url;
    });

    if (typeof OffscreenCanvas !== 'undefined') {
      canvas = new OffscreenCanvas(width, height);
    }
    if (!canvas) {
      if (typeof document === 'undefined') {
        throw new Error('This browser cannot create an image canvas.');
      }
      canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext('2d') as unknown as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (!context) throw new Error('This browser cannot create a 2D canvas.');

    if (options.background) {
      context.fillStyle = options.background;
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(image, 0, 0, width, height);

    const blob = await encodePng(canvas);
    return { blob, width, height };
  } finally {
    URL.revokeObjectURL(url);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
