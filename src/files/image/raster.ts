import { checkPixels } from '../guards';
import {
  DEFAULT_QUALITY,
  mimeForFormat,
  normalizeQuality,
  type ImageDimensions,
  type ImageOutputFormat,
} from './pipeline';

const SUPPORTED_INPUT_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const SUPPORTED_OUTPUT_FORMAT = new Set<ImageOutputFormat>(['png', 'jpeg', 'webp']);
const DEFAULT_BACKGROUND = '#ffffff';

export type RasterFit = 'stretch' | 'contain' | 'cover';

export interface RasterJob {
  bytes: Uint8Array;
  mimeType: string;
  format: ImageOutputFormat;
  width?: number;
  height?: number;
  fit?: RasterFit;
  quality?: number;
  background?: string;
  stripMetadata?: boolean;
}

export interface RasterResult {
  bytes: Uint8Array;
  width: number;
  height: number;
  format: ImageOutputFormat;
  mimeType: string;
}

class RasterUnsupportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RasterUnsupportedError';
  }
}

export function isRasterUnsupportedError(error: unknown): boolean {
  return (
    error instanceof RasterUnsupportedError ||
    (error instanceof Error && error.name === 'RasterUnsupportedError')
  );
}

interface DecodedImage {
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  close(): void;
}

interface CanvasTarget {
  canvas: OffscreenCanvas | HTMLCanvasElement;
  context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
}

function normalizeInputMime(mimeType: string): string {
  return mimeType.split(';')[0].trim().toLowerCase();
}

function normalizeTarget(value: number | undefined, label: string): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive number.`);
  }
  return Math.max(1, Math.round(value));
}

async function decodeWithBitmap(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    return createImageBitmap(blob);
  }
}

function loadWithImageElement(blob: Blob): Promise<DecodedImage> {
  if (typeof Image === 'undefined' || typeof URL === 'undefined') {
    throw new RasterUnsupportedError('This browser cannot decode images for processing.');
  }
  const url = URL.createObjectURL(blob);
  return new Promise<DecodedImage>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      resolve({
        source: image,
        width: image.naturalWidth || image.width,
        height: image.naturalHeight || image.height,
        close: () => URL.revokeObjectURL(url),
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('The image could not be decoded.'));
    };
    image.src = url;
  });
}

async function decodeImage(blob: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await decodeWithBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to an <img> decode where the DOM is available.
    }
  }
  return loadWithImageElement(blob);
}

function createCanvas(width: number, height: number): CanvasTarget {
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d');
      if (context) return { canvas, context };
    } catch {
      // Fall through to a DOM canvas.
    }
  }

  if (typeof document === 'undefined') {
    throw new RasterUnsupportedError('This browser cannot create an image canvas.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new RasterUnsupportedError('This browser cannot create a 2D canvas.');
  return { canvas, context };
}

function encodeCanvas(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  if ('convertToBlob' in canvas) {
    return canvas.convertToBlob({ type: mimeType, quality });
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The image could not be encoded.'));
      },
      mimeType,
      quality,
    );
  });
}

function planTarget(source: ImageDimensions, job: RasterJob): ImageDimensions & { fit: RasterFit } {
  const targetWidth = normalizeTarget(job.width, 'Target width');
  const targetHeight = normalizeTarget(job.height, 'Target height');
  const fit = job.fit ?? 'stretch';

  if (targetWidth !== undefined && targetHeight !== undefined) {
    return { width: targetWidth, height: targetHeight, fit };
  }
  if (targetWidth !== undefined) {
    const scale = targetWidth / source.width;
    return {
      width: targetWidth,
      height: Math.max(1, Math.round(source.height * scale)),
      fit: 'stretch',
    };
  }
  if (targetHeight !== undefined) {
    const scale = targetHeight / source.height;
    return {
      width: Math.max(1, Math.round(source.width * scale)),
      height: targetHeight,
      fit: 'stretch',
    };
  }
  return { width: source.width, height: source.height, fit: 'stretch' };
}

function drawImage(
  context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  source: DecodedImage,
  target: ImageDimensions,
  fit: RasterFit,
): void {
  const sourceWidth = source.width;
  const sourceHeight = source.height;

  if (fit === 'cover') {
    const scale = Math.max(target.width / sourceWidth, target.height / sourceHeight);
    const cropWidth = Math.min(sourceWidth, target.width / scale);
    const cropHeight = Math.min(sourceHeight, target.height / scale);
    const sx = (sourceWidth - cropWidth) / 2;
    const sy = (sourceHeight - cropHeight) / 2;
    context.drawImage(
      source.source,
      sx,
      sy,
      cropWidth,
      cropHeight,
      0,
      0,
      target.width,
      target.height,
    );
    return;
  }

  if (fit === 'contain') {
    const scale = Math.min(target.width / sourceWidth, target.height / sourceHeight);
    const drawWidth = Math.max(1, Math.round(sourceWidth * scale));
    const drawHeight = Math.max(1, Math.round(sourceHeight * scale));
    const dx = Math.round((target.width - drawWidth) / 2);
    const dy = Math.round((target.height - drawHeight) / 2);
    context.drawImage(
      source.source,
      0,
      0,
      sourceWidth,
      sourceHeight,
      dx,
      dy,
      drawWidth,
      drawHeight,
    );
    return;
  }

  context.drawImage(source.source, 0, 0, sourceWidth, sourceHeight, 0, 0, target.width, target.height);
}

/**
 * Decodes, transforms and cleanly re-encodes one image entirely in memory.
 * Output never carries the source metadata because it is a fresh encode.
 */
export async function rasterizeImageJob(job: RasterJob): Promise<RasterResult> {
  const mimeType = normalizeInputMime(job.mimeType);
  if (!SUPPORTED_INPUT_MIME.has(mimeType)) {
    throw new RasterUnsupportedError('Only PNG, JPEG and WebP images can be processed here.');
  }
  if (!SUPPORTED_OUTPUT_FORMAT.has(job.format)) {
    throw new RasterUnsupportedError('This output format is not supported.');
  }
  if (job.bytes.byteLength === 0) {
    throw new Error('The image file is empty.');
  }

  let decoded: DecodedImage | null = null;
  let target: CanvasTarget | null = null;

  try {
    decoded = await decodeImage(
      new Blob([job.bytes as unknown as BlobPart], { type: mimeType }),
    );
    if (decoded.width <= 0 || decoded.height <= 0) {
      throw new Error('The image has invalid dimensions.');
    }
    const sourceGuard = checkPixels(decoded.width, decoded.height);
    if (!sourceGuard.ok) throw new Error(sourceGuard.error.message);

    const plan = planTarget(decoded, job);
    const outputGuard = checkPixels(plan.width, plan.height);
    if (!outputGuard.ok) throw new Error(outputGuard.error.message);

    target = createCanvas(plan.width, plan.height);
    const { context } = target;

    const background = job.background?.trim() ?? '';
    const fill = background || (job.format === 'jpeg' ? DEFAULT_BACKGROUND : '');
    if (fill) {
      context.fillStyle = DEFAULT_BACKGROUND;
      context.fillStyle = fill;
      context.fillRect(0, 0, plan.width, plan.height);
    }

    drawImage(context, decoded, plan, plan.fit);

    const outputMime = mimeForFormat(job.format);
    const quality = normalizeQuality(job.quality ?? DEFAULT_QUALITY);
    const blob = await encodeCanvas(target.canvas, outputMime, quality);
    const bytes = new Uint8Array(await blob.arrayBuffer());

    return {
      bytes,
      width: plan.width,
      height: plan.height,
      format: job.format,
      mimeType: outputMime,
    };
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('The image could not be processed.');
  } finally {
    decoded?.close();
    if (target) {
      target.canvas.width = 0;
      target.canvas.height = 0;
    }
  }
}
