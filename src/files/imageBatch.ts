import { createObjectUrlTracker, downloadBlob } from './downloads';
import { createDropzone } from './dropzone';
import { createFileToolUi, makeBadge, makeButton, type BadgeTone } from './fileUi';
import { checkImageBatch, checkPixels } from './guards';
import {
  fitWithin,
  normalizeQuality,
  parseImageDimensions,
  extensionForFormat,
  resizeBy,
  type ImageOutputFormat,
  type ParsedImageDimensions,
  type ResizeMode,
} from './image/pipeline';
import { createImageJobQueue } from './image/queue';
import { createTwoPaneLayout } from './layout';
import { formatBytes, replaceExtension, uniqueName } from './paths';

const MB = 1024 * 1024;
const HEADER_BYTES = 1 * MB;
const MIME_FORMATS: Record<string, ImageOutputFormat> = {
  'image/png': 'png',
  'image/jpeg': 'jpeg',
  'image/jpg': 'jpeg',
  'image/webp': 'webp',
};

export type BatchOutputFormat = ImageOutputFormat | 'keep';

export interface BatchPlan {
  format: ImageOutputFormat;
  width: number;
  height: number;
  quality: number;
  background?: string;
}

export type BatchPlanResult =
  | { ok: true; plan: BatchPlan }
  | { ok: false; error: string };

export interface ImageSourceInfo {
  name: string;
  kind: ParsedImageDimensions['kind'];
  width: number;
  height: number;
  mayHaveAlpha?: boolean;
}

export interface CompressionOptions {
  format: BatchOutputFormat;
  /** Quality as a percentage (0–100). */
  quality: number;
  maxWidth?: number;
  maxHeight?: number;
  background?: string;
}

export interface ConversionOptions {
  format: ImageOutputFormat;
  /** Quality as a percentage (0–100). */
  quality: number;
  background?: string;
}

export interface ResizerOptions {
  mode: ResizeMode;
  noEnlarge: boolean;
  format: BatchOutputFormat;
  /** Quality as a percentage (0–100). */
  quality: number;
  background?: string;
}

/** Maps a File-like object to a supported image format using its type then name. */
export function formatForFile(file: { name: string; type: string }): ImageOutputFormat | null {
  const type = (file.type || '').split(';')[0].trim().toLowerCase();
  if (type.startsWith('image/')) return MIME_FORMATS[type] ?? null;

  const dot = file.name.lastIndexOf('.');
  if (dot < 0 || dot === file.name.length - 1) return null;
  const extension = file.name.slice(dot + 1).toLowerCase();
  if (extension === 'png') return 'png';
  if (extension === 'jpg' || extension === 'jpeg') return 'jpeg';
  if (extension === 'webp') return 'webp';
  return null;
}

function isSupportedOutput(kind: string): kind is ImageOutputFormat {
  return kind === 'png' || kind === 'jpeg' || kind === 'webp';
}

/** Resolves the output format, rejecting unsupported keep requests. */
export function resolveOutputFormat(
  sourceFormat: ParsedImageDimensions['kind'] | 'unknown',
  requested: BatchOutputFormat,
): { ok: true; format: ImageOutputFormat } | { ok: false; error: string } {
  if (requested === 'keep') {
    if (isSupportedOutput(sourceFormat)) return { ok: true, format: sourceFormat };
    return {
      ok: false,
      error: 'This image format cannot be kept. Choose PNG, JPEG or WebP output.',
    };
  }
  if (isSupportedOutput(requested)) return { ok: true, format: requested };
  return { ok: false, error: 'Choose PNG, JPEG or WebP output.' };
}

function optionalDimension(
  value: number | undefined,
  label: string,
): { ok: true; value: number | undefined } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, value: undefined };
  if (!Number.isFinite(value) || value <= 0) {
    return { ok: false, error: `${label} must be a positive number.` };
  }
  return { ok: true, value: Math.max(1, Math.round(value)) };
}

/** Plans one compressor job from source dimensions and UI options. */
export function compressionJob(
  entry: ImageSourceInfo,
  options: CompressionOptions,
): BatchPlanResult {
  const format = resolveOutputFormat(entry.kind, options.format);
  if (!format.ok) return format;

  if (
    !Number.isFinite(entry.width) ||
    !Number.isFinite(entry.height) ||
    entry.width <= 0 ||
    entry.height <= 0
  ) {
    return { ok: false, error: 'The image has invalid dimensions.' };
  }

  const maxWidth = optionalDimension(options.maxWidth, 'Maximum width');
  if (!maxWidth.ok) return maxWidth;
  const maxHeight = optionalDimension(options.maxHeight, 'Maximum height');
  if (!maxHeight.ok) return maxHeight;

  const size = fitWithin(
    entry.width,
    entry.height,
    maxWidth.value,
    maxHeight.value,
    true,
  );
  const background =
    format.format === 'jpeg' && options.background?.trim()
      ? options.background.trim()
      : undefined;

  return {
    ok: true,
    plan: {
      format: format.format,
      width: size.width,
      height: size.height,
      quality: normalizeQuality(options.quality / 100),
      background,
    },
  };
}

/** Plans one converter job, preserving dimensions and flattening only JPEG alpha. */
export function conversionJob(
  entry: ImageSourceInfo,
  options: ConversionOptions,
): BatchPlanResult {
  return compressionJob(entry, {
    format: options.format,
    quality: options.quality,
    background:
      options.format === 'jpeg' && entry.mayHaveAlpha
        ? options.background
        : undefined,
  });
}

/** Plans one resizer job from the shared resize math and output controls. */
export function resizerJob(
  entry: ImageSourceInfo,
  options: ResizerOptions,
): BatchPlanResult {
  const format = resolveOutputFormat(entry.kind, options.format);
  if (!format.ok) return format;

  const resized = resizeBy(entry.width, entry.height, options.mode, options.noEnlarge);
  if (!resized.ok) return { ok: false, error: resized.error.message };

  return {
    ok: true,
    plan: {
      format: format.format,
      width: resized.width,
      height: resized.height,
      quality: normalizeQuality(options.quality / 100),
      background:
        format.format === 'jpeg' && options.background?.trim()
          ? options.background.trim()
          : undefined,
    },
  };
}

function readAscii(bytes: Uint8Array, start: number, end: number): string {
  let value = '';
  for (let index = start; index < end; index += 1) {
    value += String.fromCharCode(bytes[index]);
  }
  return value;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] * 0x1000000 +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] |
    (bytes[offset + 1] << 8) |
    (bytes[offset + 2] << 16) |
    (bytes[offset + 3] << 24)
  );
}

function pngMayHaveAlpha(bytes: Uint8Array): boolean {
  if (bytes.length < 26) return false;
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (signature.some((byte, index) => bytes[index] !== byte)) return false;
  if (readAscii(bytes, 12, 16) !== 'IHDR') return false;

  const colorType = bytes[25];
  if (colorType === 4 || colorType === 6) return true;
  if (colorType !== 3) return false;

  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = readUint32BE(bytes, offset);
    const type = readAscii(bytes, offset + 4, offset + 8);
    if (type === 'tRNS') return true;
    if (type === 'IDAT') return false;
    const nextOffset = offset + 12 + length;
    if (nextOffset <= offset || nextOffset > bytes.length) return false;
    offset = nextOffset;
  }
  return false;
}

function webpMayHaveAlpha(bytes: Uint8Array): boolean {
  if (bytes.length < 21) return false;
  if (readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 12) !== 'WEBP') {
    return false;
  }

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunk = readAscii(bytes, offset, offset + 4);
    const size = readUint32LE(bytes, offset + 4);
    const payload = offset + 8;

    if (chunk === 'VP8X') {
      return payload < bytes.length && (bytes[payload] & 0x10) !== 0;
    }
    if (chunk === 'VP8L') {
      if (payload + 5 > bytes.length || bytes[payload] !== 0x2f) return false;
      const packed = readUint32LE(bytes, payload + 1);
      return (packed & (1 << 28)) !== 0;
    }
    if (chunk === 'VP8 ') return false;

    const nextOffset = payload + size + (size % 2);
    if (nextOffset <= offset || nextOffset > bytes.length) return false;
    offset = nextOffset;
  }
  return false;
}

/**
 * Conservatively detects whether encoded PNG/WebP data may contain alpha.
 * JPEG sources are treated as opaque; malformed or truncated data is opaque.
 */
export function sourceMayHaveAlpha(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e) {
    return pngMayHaveAlpha(bytes);
  }
  if (
    bytes.length >= 4 &&
    readAscii(bytes, 0, 4) === 'RIFF' &&
    readAscii(bytes, 8, 12) === 'WEBP'
  ) {
    return webpMayHaveAlpha(bytes);
  }
  return false;
}

/** Produces a sanitised, de-duplicated output filename for one result. */
export function outputFilename(
  name: string,
  format: ImageOutputFormat,
  used: Set<string>,
): string {
  return uniqueName(replaceExtension(name, extensionForFormat(format)), used);
}

function blobFromBytes(bytes: Uint8Array, type: string): Blob {
  return new Blob([bytes as unknown as BlobPart], { type });
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function setButtonLabel(button: HTMLButtonElement, label: string): void {
  const icon = button.querySelector('svg');
  button.replaceChildren();
  if (icon) button.appendChild(icon);
  button.appendChild(document.createTextNode(label));
}

function formatLabel(format: ImageOutputFormat): string {
  return format === 'jpeg' ? 'JPEG' : format.toUpperCase();
}

function sizeChange(before: number, after: number): string {
  if (!Number.isFinite(before) || before <= 0) return formatBytes(after);
  const percent = Math.round(((after - before) / before) * 100);
  if (percent === 0) return 'same size';
  return percent < 0
    ? `${Math.abs(percent)}% smaller`
    : `${percent}% larger`;
}

function resultBadge(inputBytes: number, outputBytes: number): { text: string; tone: BadgeTone } {
  if (!Number.isFinite(inputBytes) || inputBytes <= 0) return { text: 'Done', tone: 'success' };
  const delta = outputBytes - inputBytes;
  if (delta < 0) return { text: 'Saved', tone: 'success' };
  if (delta === 0) return { text: 'Done', tone: 'info' };
  return { text: 'Larger', tone: 'warning' };
}

export interface BatchQueueEntry {
  id: string;
  file: File;
  width: number;
  height: number;
  kind: ParsedImageDimensions['kind'];
  mayHaveAlpha: boolean;
}

export interface BatchViewOptions<TState> {
  getSplit(): number;
  saveSplit(value: number): void;
  optionControls: HTMLElement;
  readOptions(): { state: TState; error?: string };
  plan(entry: BatchQueueEntry, state: TState): BatchPlanResult;
  entryWarning?: (entry: BatchQueueEntry) => string | undefined;
  className?: string;
  accept?: string;
  inputLabel?: string;
  outputLabel?: string;
  dropLabel?: string;
  dropHint?: string;
  allowPaste?: boolean;
  processLabel?: string;
  archiveName?: string;
}

export interface BatchViewHandle {
  element: HTMLElement;
  refresh(): void;
  destroy(): void;
}

interface QueueEntry extends BatchQueueEntry {
  previewUrl: string;
  status: 'queued' | 'working' | 'done' | 'error';
}

interface DoneResult {
  state: 'done';
  entryId: string;
  filename: string;
  bytes: Uint8Array;
  mimeType: string;
  width: number;
  height: number;
  format: ImageOutputFormat;
  inputBytes: number;
  previewUrl: string;
}

interface ErrorResult {
  state: 'error';
  entryId: string;
  filename: string;
  message: string;
}

type ResultRecord = DoneResult | ErrorResult;

/**
 * Shared batch image workbench. It owns queued File handles, preview object
 * URLs and the worker queue; tool-specific controls and job planning are
 * supplied by the caller. Every operation stays inside the browser.
 */
export function createBatchImageView<TState>(
  container: HTMLElement,
  options: BatchViewOptions<TState>,
): BatchViewHandle {
  const abort = new AbortController();
  const { signal } = abort;
  const ui = createFileToolUi(container, {
    className: `jk-batch-view${options.className ? ` ${options.className}` : ''}`,
  });
  const layout = createTwoPaneLayout({
    className: 'jk-batch-layout',
    inputLabel: options.inputLabel ?? 'Files',
    outputLabel: options.outputLabel ?? 'Results',
    getSplit: options.getSplit,
    saveSplit: options.saveSplit,
  });
  ui.body.appendChild(layout.element);

  const previews = createObjectUrlTracker();
  const jobQueue = createImageJobQueue();
  let entries: QueueEntry[] = [];
  const results = new Map<string, ResultRecord>();
  let entrySeq = 0;
  let processing = false;
  let adding = false;
  let stale = false;
  let destroyed = false;
  let generation = 0;

  // --- input pane ---------------------------------------------------------

  const dropzone = createDropzone({
    accept: options.accept ?? 'image/png,image/jpeg,image/webp',
    multiple: true,
    label: options.dropLabel ?? 'Drop images here, or choose files',
    hint:
      options.dropHint ??
      'PNG, JPEG or WebP · up to 50 MB each · 20 files / 100 MB per batch',
    allowPaste: options.allowPaste ?? true,
    onFiles: (files) => {
      void addFiles(files);
    },
  });

  const queueHeading = document.createElement('h2');
  queueHeading.className = 'jk-batch-heading';
  queueHeading.textContent = 'Queue';

  const queueEmpty = document.createElement('p');
  queueEmpty.className = 'jk-batch-empty';
  queueEmpty.textContent = 'No images queued yet.';

  const queueList = document.createElement('ul');
  queueList.className = 'jk-batch-queue';
  queueList.setAttribute('aria-label', 'Queued images');

  const optionsSection = document.createElement('section');
  optionsSection.className = 'jk-batch-options';
  const optionsHeading = document.createElement('h2');
  optionsHeading.className = 'jk-batch-heading';
  optionsHeading.textContent = 'Options';
  optionsSection.append(optionsHeading, options.optionControls);

  const optionNotice = document.createElement('p');
  optionNotice.className = 'jk-batch-option-error';
  optionNotice.setAttribute('role', 'alert');
  optionNotice.hidden = true;

  const actions = document.createElement('div');
  actions.className = 'jk-batch-actions';
  const processButton = makeButton(
    options.processLabel ?? 'Process images',
    'jk-batch-process',
    'play',
  );
  const cancelButton = makeButton('Cancel', 'jk-batch-cancel', 'x');
  const clearButton = makeButton('Clear', 'jk-batch-clear', 'trash');
  actions.append(processButton, cancelButton, clearButton);

  layout.primaryPane.append(
    dropzone.element,
    queueHeading,
    queueEmpty,
    queueList,
    optionsSection,
    optionNotice,
    actions,
  );

  // --- output pane --------------------------------------------------------

  const outputHead = document.createElement('div');
  outputHead.className = 'jk-batch-results-head';
  const outputHeading = document.createElement('h2');
  outputHeading.className = 'jk-batch-heading';
  outputHeading.textContent = 'Results';
  const downloadAllButton = makeButton(
    'Download all (.zip)',
    'jk-batch-download-all',
    'zip',
  );
  outputHead.append(outputHeading, downloadAllButton);

  const staleNote = document.createElement('p');
  staleNote.className = 'jk-batch-stale';
  staleNote.textContent = 'Options changed. Process again to refresh these results.';
  staleNote.hidden = true;

  const resultsList = document.createElement('ul');
  resultsList.className = 'jk-batch-results';
  resultsList.setAttribute('aria-label', 'Processed images');

  const resultsEmpty = document.createElement('p');
  resultsEmpty.className = 'jk-batch-empty';

  layout.outputPane.append(outputHead, staleNote, resultsEmpty, resultsList);

  // --- option state -------------------------------------------------------

  function readOptionsSafe(): { ok: true; state: TState } | { ok: false; error: string } {
    try {
      const read = options.readOptions();
      if (read.error) return { ok: false, error: read.error };
      return { ok: true, state: read.state };
    } catch {
      return { ok: false, error: 'The options could not be read.' };
    }
  }

  function successfulResults(): DoneResult[] {
    const found: DoneResult[] = [];
    for (const entry of entries) {
      const record = results.get(entry.id);
      if (record?.state === 'done') found.push(record);
    }
    return found;
  }

  function refreshActions(): void {
    if (destroyed) return;
    const read = readOptionsSafe();
    optionNotice.hidden = read.ok;
    optionNotice.textContent = read.ok ? '' : read.error;

    processButton.disabled = processing || entries.length === 0 || !read.ok;
    cancelButton.disabled = !processing;
    clearButton.disabled = processing || (entries.length === 0 && results.size === 0);
    downloadAllButton.disabled = processing || successfulResults().length === 0;

    options.optionControls.inert = processing;
    options.optionControls.classList.toggle('is-disabled', processing);
    dropzone.element.classList.toggle('is-disabled', processing || adding);
    dropzone.element.setAttribute('aria-disabled', String(processing || adding));
  }

  function invalidateResults(): void {
    for (const record of results.values()) {
      if (record.state === 'done') previews.revoke(record.previewUrl);
    }
    results.clear();
    for (const entry of entries) entry.status = 'queued';
    stale = false;
    staleNote.hidden = true;
  }

  // --- rendering ----------------------------------------------------------

  function renderQueue(): void {
    queueList.replaceChildren();
    queueEmpty.hidden = entries.length > 0;

    for (const entry of entries) {
      const item = document.createElement('li');
      item.className = 'jk-batch-queue-item';
      item.dataset.status = entry.status;

      const thumb = document.createElement('img');
      thumb.className = 'jk-batch-thumb';
      thumb.src = entry.previewUrl;
      thumb.alt = '';
      thumb.loading = 'lazy';

      const info = document.createElement('div');
      info.className = 'jk-batch-item-info';
      const name = document.createElement('span');
      name.className = 'jk-batch-name';
      name.textContent = entry.file.name;
      const meta = document.createElement('span');
      meta.className = 'jk-batch-meta';
      meta.textContent =
        `${formatBytes(entry.file.size)} · ${entry.width} × ${entry.height} · ` +
        (entry.kind === 'jpeg' ? 'JPEG' : entry.kind.toUpperCase());
      info.append(name, meta);

      const warningText = options.entryWarning?.(entry);
      if (warningText) {
        const warning = document.createElement('span');
        warning.className = 'jk-batch-warning';
        warning.textContent = warningText;
        info.appendChild(warning);
      }

      const state = document.createElement('span');
      state.className = 'jk-batch-state';
      state.textContent =
        entry.status === 'working'
          ? 'Working…'
          : entry.status === 'done'
            ? 'Done'
            : entry.status === 'error'
              ? 'Failed'
              : 'Ready';
      if (entry.status === 'done') state.classList.add('is-success');
      if (entry.status === 'error') state.classList.add('is-danger');

      const remove = makeButton('Remove', 'jk-batch-remove', 'trash');
      remove.disabled = processing;
      remove.setAttribute('aria-label', `Remove ${entry.file.name}`);
      remove.addEventListener('click', () => removeEntry(entry.id), { signal });

      item.append(thumb, info, state, remove);
      queueList.appendChild(item);
    }
  }

  function resultCard(entry: QueueEntry, record: ResultRecord): HTMLLIElement {
    const item = document.createElement('li');
    item.className = 'jk-batch-result';
    item.dataset.status = record.state;

    const thumb = document.createElement('img');
    thumb.className = 'jk-batch-thumb';
    thumb.alt = '';
    thumb.loading = 'lazy';

    const info = document.createElement('div');
    info.className = 'jk-batch-item-info';
    const name = document.createElement('span');
    name.className = 'jk-batch-name';
    const meta = document.createElement('span');
    meta.className = 'jk-batch-meta';
    info.append(name, meta);

    if (record.state === 'done') {
      thumb.src = record.previewUrl;
      name.textContent = record.filename;
      meta.textContent =
        `${formatBytes(record.inputBytes)} → ${formatBytes(record.bytes.byteLength)} · ` +
        `${sizeChange(record.inputBytes, record.bytes.byteLength)} · ` +
        `${entry.width} × ${entry.height} → ${record.width} × ${record.height} · ` +
        formatLabel(record.format);

      const download = makeButton('Download', 'jk-batch-download', 'download');
      download.addEventListener(
        'click',
        () => {
          downloadBlob(blobFromBytes(record.bytes, record.mimeType), record.filename);
        },
        { signal },
      );

      const { text, tone } = resultBadge(record.inputBytes, record.bytes.byteLength);
      item.append(thumb, info, makeBadge(text, tone), download);
      return item;
    }

    thumb.src = entry.previewUrl;
    name.textContent = record.filename;
    meta.textContent = record.message;
    meta.classList.add('is-danger');
    item.append(thumb, info, makeBadge('Failed', 'danger'));
    return item;
  }

  function renderResults(): void {
    resultsList.replaceChildren();
    staleNote.hidden = !stale;

    const hasCards = entries.some(
      (entry) => entry.status === 'working' || results.has(entry.id),
    );
    resultsEmpty.hidden = hasCards;
    if (!hasCards) {
      resultsEmpty.textContent =
        entries.length === 0
          ? 'Add images, then process the batch to see results here.'
          : 'Results will appear here after processing.';
    }

    for (const entry of entries) {
      const record = results.get(entry.id);
      if (record) {
        resultsList.appendChild(resultCard(entry, record));
        continue;
      }
      if (entry.status !== 'working') continue;

      const item = document.createElement('li');
      item.className = 'jk-batch-result';
      item.dataset.status = 'working';

      const thumb = document.createElement('img');
      thumb.className = 'jk-batch-thumb';
      thumb.src = entry.previewUrl;
      thumb.alt = '';
      thumb.loading = 'lazy';

      const info = document.createElement('div');
      info.className = 'jk-batch-item-info';
      const name = document.createElement('span');
      name.className = 'jk-batch-name';
      name.textContent = entry.file.name;
      const meta = document.createElement('span');
      meta.className = 'jk-batch-meta';
      meta.textContent = 'Processing…';
      info.append(name, meta);

      item.append(thumb, info, makeBadge('Working', 'info'));
      resultsList.appendChild(item);
    }

    downloadAllButton.disabled =
      processing || successfulResults().length === 0 || destroyed;
  }

  // --- queue mutation -----------------------------------------------------

  async function addFiles(files: File[]): Promise<void> {
    if (destroyed) return;
    if (processing) {
      ui.showError('Wait for the current batch to finish before adding images.');
      return;
    }
    if (adding) return;
    if (files.length === 0) return;
    adding = true;
    refreshActions();
    try {
      const batchGuard = checkImageBatch([
        ...entries.map((entry) => entry.file),
        ...files,
      ]);
      if (!batchGuard.ok) {
        ui.showError(batchGuard.error.message);
        return;
      }

      const accepted: QueueEntry[] = [];
      const rejected: string[] = [];

      for (const file of files) {
        const format = formatForFile(file);
        if (!format) {
          rejected.push(`"${file.name}" is not a PNG, JPEG or WebP image.`);
          continue;
        }

        let header: Uint8Array;
        try {
          header = new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer());
        } catch {
          rejected.push(`"${file.name}" could not be read.`);
          continue;
        }
        if (destroyed) return;

        const dimensions = parseImageDimensions(header);
        if (!dimensions || !isSupportedOutput(dimensions.kind)) {
          rejected.push(`"${file.name}" could not be read as a PNG, JPEG or WebP image.`);
          continue;
        }
        const pixels = checkPixels(dimensions.width, dimensions.height);
        if (!pixels.ok) {
          rejected.push(`"${file.name}": ${pixels.error.message}`);
          continue;
        }

        entrySeq += 1;
        accepted.push({
          id: `batch-entry-${entrySeq}`,
          file,
          width: dimensions.width,
          height: dimensions.height,
          kind: dimensions.kind,
          mayHaveAlpha: sourceMayHaveAlpha(header),
          previewUrl: previews.create(file),
          status: 'queued',
        });
      }

      if (accepted.length === 0) {
        if (rejected.length > 0) ui.showError(rejected.join(' '));
        return;
      }

      invalidateResults();
      entries = [...entries, ...accepted];
      renderQueue();
      renderResults();
      refreshActions();
      ui.setStatus(
        accepted.length === 1 ? 'Added 1 image.' : `Added ${accepted.length} images.`,
      );
      if (rejected.length > 0) ui.showError(rejected.join(' '));
      else ui.clearError();
    } finally {
      adding = false;
      refreshActions();
    }
  }

  function removeEntry(id: string): void {
    if (processing || destroyed) return;
    const index = entries.findIndex((entry) => entry.id === id);
    if (index < 0) return;
    const [removed] = entries.splice(index, 1);
    previews.revoke(removed.previewUrl);

    const record = results.get(id);
    if (record?.state === 'done') previews.revoke(record.previewUrl);
    results.delete(id);

    renderQueue();
    renderResults();
    refreshActions();
    ui.setStatus(entries.length === 0 ? '' : `Removed ${removed.file.name}.`);
  }

  function clearAll(): void {
    if (processing || destroyed) return;
    generation += 1;
    for (const entry of entries) previews.revoke(entry.previewUrl);
    entries = [];
    invalidateResults();
    renderQueue();
    renderResults();
    refreshActions();
    ui.clearError();
    ui.setStatus('');
  }

  function cancelRun(): void {
    if (!processing || destroyed) return;
    generation += 1;
    jobQueue.cancelAll();
    processing = false;
    for (const entry of entries) {
      if (entry.status === 'working') entry.status = 'queued';
    }
    renderQueue();
    renderResults();
    refreshActions();
    ui.setStatus('Processing cancelled.');
  }

  // --- processing ---------------------------------------------------------

  async function runBatch(): Promise<void> {
    if (processing || destroyed) return;
    const read = readOptionsSafe();
    if (!read.ok) {
      ui.showError(read.error);
      refreshActions();
      return;
    }
    if (entries.length === 0) {
      ui.showError('Add at least one image first.');
      return;
    }

    ui.clearError();
    invalidateResults();
    processing = true;
    const runId = ++generation;
    const usedNames = new Set<string>();
    let doneCount = 0;
    let failedCount = 0;

    for (const entry of entries) entry.status = 'queued';
    renderQueue();
    renderResults();
    refreshActions();

    for (let index = 0; index < entries.length; index += 1) {
      if (destroyed || runId !== generation) return;
      const entry = entries[index];
      entry.status = 'working';
      renderQueue();
      renderResults();
      ui.setStatus(`Processing ${index + 1} of ${entries.length}: ${entry.file.name}`);

      const planned = options.plan(entry, read.state);
      if (!planned.ok) {
        results.set(entry.id, {
          state: 'error',
          entryId: entry.id,
          filename: entry.file.name,
          message: planned.error,
        });
        entry.status = 'error';
        failedCount += 1;
        renderQueue();
        renderResults();
        continue;
      }

      try {
        const output = await jobQueue.enqueue({
          id: entry.id,
          file: entry.file,
          job: {
            format: planned.plan.format,
            width: planned.plan.width,
            height: planned.plan.height,
            quality: planned.plan.quality,
            background: planned.plan.background,
          },
        });
        if (destroyed || runId !== generation) return;

        const filename = outputFilename(entry.file.name, planned.plan.format, usedNames);
        const previewUrl = previews.create(blobFromBytes(output.bytes, output.mimeType));
        results.set(entry.id, {
          state: 'done',
          entryId: entry.id,
          filename,
          bytes: output.bytes,
          mimeType: output.mimeType,
          width: output.width,
          height: output.height,
          format: output.format,
          inputBytes: entry.file.size,
          previewUrl,
        });
        entry.status = 'done';
        doneCount += 1;
      } catch (error) {
        if (destroyed || runId !== generation) return;
        if (isAbortError(error)) return;
        results.set(entry.id, {
          state: 'error',
          entryId: entry.id,
          filename: entry.file.name,
          message:
            error instanceof Error
              ? error.message
              : 'The image could not be processed.',
        });
        entry.status = 'error';
        failedCount += 1;
      }

      renderQueue();
      renderResults();
    }

    processing = false;
    renderQueue();
    renderResults();
    refreshActions();
    if (destroyed) return;
    ui.setStatus(
      `Finished ${doneCount} of ${entries.length} ` +
        `${entries.length === 1 ? 'image' : 'images'}` +
        (failedCount > 0 ? ` — ${failedCount} failed.` : '.'),
    );
  }

  // --- ZIP download -------------------------------------------------------

  async function downloadZip(): Promise<void> {
    const records = successfulResults();
    if (records.length === 0 || processing || destroyed) return;

    const originalLabel = 'Download all (.zip)';
    downloadAllButton.disabled = true;
    setButtonLabel(downloadAllButton, 'Building ZIP…');

    try {
      const { zipSync } = await import('fflate');
      const files: Record<string, Uint8Array> = {};
      for (const record of records) files[record.filename] = record.bytes;
      const archive = zipSync(files, { level: 0 });
      downloadBlob(
        blobFromBytes(archive, 'application/zip'),
        options.archiveName ?? 'devnook-images.zip',
      );
      ui.setStatus(
        `Downloaded ${records.length} ${records.length === 1 ? 'image' : 'images'} as a ZIP.`,
      );
    } catch (error) {
      ui.showError(
        error instanceof Error
          ? `Could not create the ZIP: ${error.message}`
          : 'Could not create the ZIP.',
      );
    } finally {
      if (!destroyed) {
        setButtonLabel(downloadAllButton, originalLabel);
        downloadAllButton.disabled =
          processing || successfulResults().length === 0;
      }
    }
  }

  // --- wiring -------------------------------------------------------------

  function handleOptionsChanged(): void {
    if (destroyed || processing) return;
    if (results.size > 0) {
      stale = true;
      staleNote.hidden = false;
    }
    refreshActions();
  }

  options.optionControls.addEventListener('input', handleOptionsChanged, { signal });
  options.optionControls.addEventListener('change', handleOptionsChanged, { signal });
  processButton.addEventListener('click', () => void runBatch(), { signal });
  cancelButton.addEventListener('click', cancelRun, { signal });
  clearButton.addEventListener('click', clearAll, { signal });
  downloadAllButton.addEventListener('click', () => void downloadZip(), { signal });

  renderQueue();
  renderResults();
  refreshActions();
  ui.setStatus('');

  return {
    element: ui.root,
    refresh(): void {
      if (destroyed) return;
      renderQueue();
      renderResults();
      refreshActions();
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      generation += 1;
      abort.abort();
      jobQueue.destroy();
      dropzone.destroy();
      layout.destroy();
      for (const entry of entries) previews.revoke(entry.previewUrl);
      for (const record of results.values()) {
        if (record.state === 'done') previews.revoke(record.previewUrl);
      }
      results.clear();
      entries = [];
      previews.revokeAll();
      ui.root.remove();
    },
  };
}
