import { createObjectUrlTracker, downloadBlob } from '../downloads';
import { createDropzone } from '../dropzone';
import { normalizeExif, type NormalizedExif } from '../exif';
import { createFileToolUi, makeButton } from '../fileUi';
import { formatForFile, outputFilename } from '../imageBatch';
import {
  checkPixels,
  checkSize,
  MAX_IMAGE_BYTES,
} from '../guards';
import {
  normalizeQuality,
  parseImageDimensions,
  type ImageOutputFormat,
  type ParsedImageDimensions,
} from '../image/pipeline';
import { createImageJobQueue } from '../image/queue';
import { createTwoPaneLayout } from '../layout';
import { formatBytes } from '../paths';
import type { FileToolModule } from '../types';

type StripFormatChoice = ImageOutputFormat | 'keep';

const FORMAT_CHOICES: ReadonlyArray<{ value: StripFormatChoice; label: string }> = [
  { value: 'keep', label: 'Keep source format' },
  { value: 'png', label: 'PNG' },
  { value: 'jpeg', label: 'JPEG' },
  { value: 'webp', label: 'WebP' },
];

function field(labelText: string, control: HTMLElement): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'jk-field';
  const text = document.createElement('span');
  text.textContent = labelText;
  label.append(text, control);
  return label;
}

function heading(text: string): HTMLHeadingElement {
  const element = document.createElement('h2');
  element.className = 'jk-batch-heading';
  element.textContent = text;
  return element;
}

function formatLabel(format: string): string {
  return format === 'jpeg' ? 'JPEG' : format.toUpperCase();
}

function blobFromBytes(bytes: Uint8Array, type: string): Blob {
  return new Blob([bytes as unknown as BlobPart], { type });
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

interface LoadedImage {
  file: File;
  kind: ParsedImageDimensions['kind'];
  width: number;
  height: number;
  previewUrl: string;
  metadata: NormalizedExif;
}

interface StripOutput {
  filename: string;
  bytes: Uint8Array;
  mimeType: string;
  width: number;
  height: number;
  format: ImageOutputFormat;
  inputBytes: number;
  previewUrl: string;
}

const module: FileToolModule = {
  id: 'image-metadata',
  name: 'Image Metadata',
  category: 'Files & assets',
  description:
    'Inspect EXIF fields and strip metadata from images by clean re-encoding.',
  keywords: [
    'image',
    'exif',
    'metadata',
    'gps',
    'strip',
    'privacy',
    'jpeg',
    'png',
    'webp',
    'orientation',
  ],
  inputDescription: 'One PNG, JPEG or WebP image up to 50 MB.',
  mount(container, context) {
    const abort = new AbortController();
    const { signal } = abort;
    const ui = createFileToolUi(container, { className: 'jk-metadata-tool' });
    const layout = createTwoPaneLayout({
      className: 'jk-metadata-layout',
      inputLabel: 'Image',
      outputLabel: 'Metadata',
      getSplit: context.getSplit,
      saveSplit: context.saveSplit,
    });
    ui.body.appendChild(layout.element);

    const previews = createObjectUrlTracker();
    const jobQueue = createImageJobQueue();
    let loaded: LoadedImage | null = null;
    let output: StripOutput | null = null;
    let loadSeq = 0;
    let stripping = false;
    let destroyed = false;

    // --- input pane ---------------------------------------------------------

    const dropzone = createDropzone({
      accept: 'image/png,image/jpeg,image/webp',
      multiple: false,
      label: 'Drop a PNG, JPEG or WebP image here',
      hint: 'One image up to 50 MB · metadata is read locally',
      allowPaste: true,
      onFiles: (files) => {
        const file = files[0];
        if (file) void loadFile(file);
      },
    });

    const previewBox = document.createElement('figure');
    previewBox.className = 'jk-metadata-preview';
    const previewImage = document.createElement('img');
    previewImage.alt = '';
    const previewCaption = document.createElement('figcaption');
    previewCaption.className = 'jk-metadata-file-info';
    const fileName = document.createElement('span');
    fileName.className = 'jk-batch-name';
    const fileMeta = document.createElement('span');
    fileMeta.className = 'jk-batch-meta';
    previewCaption.append(fileName, fileMeta);
    previewBox.append(previewImage, previewCaption);
    previewBox.hidden = true;

    const emptyInput = document.createElement('p');
    emptyInput.className = 'jk-metadata-empty';
    emptyInput.textContent = 'No image selected yet.';

    const clearButton = makeButton('Clear', 'jk-metadata-clear', 'trash');
    clearButton.disabled = true;

    layout.primaryPane.append(dropzone.element, emptyInput, previewBox, clearButton);

    // --- metadata pane --------------------------------------------------------

    const metadataHeading = heading('EXIF metadata');
    const gpsWarning = document.createElement('p');
    gpsWarning.className = 'jk-metadata-gps-warning';
    gpsWarning.setAttribute('role', 'alert');
    gpsWarning.hidden = true;

    const metadataEmpty = document.createElement('p');
    metadataEmpty.className = 'jk-metadata-empty';
    metadataEmpty.textContent = 'Choose an image to inspect its metadata.';

    const metadataFields = document.createElement('dl');
    metadataFields.className = 'jk-metadata-fields';

    // --- strip controls --------------------------------------------------------

    const stripHeading = heading('Strip metadata');
    const controls = document.createElement('div');
    controls.className = 'jk-image-options';

    const formatSelect = document.createElement('select');
    formatSelect.className = 'jk-field-select';
    for (const choice of FORMAT_CHOICES) {
      const option = document.createElement('option');
      option.value = choice.value;
      option.textContent = choice.label;
      formatSelect.appendChild(option);
    }

    const qualityRange = document.createElement('input');
    qualityRange.type = 'range';
    qualityRange.min = '0';
    qualityRange.max = '100';
    qualityRange.step = '1';
    qualityRange.value = '82';
    qualityRange.className = 'jk-range';

    const qualityNumber = document.createElement('input');
    qualityNumber.type = 'number';
    qualityNumber.min = '0';
    qualityNumber.max = '100';
    qualityNumber.step = '1';
    qualityNumber.value = '82';
    qualityNumber.className = 'jk-number';
    qualityNumber.inputMode = 'numeric';

    const qualityRow = document.createElement('span');
    qualityRow.className = 'jk-range-row';
    qualityRow.append(qualityRange, qualityNumber);

    const background = document.createElement('input');
    background.type = 'color';
    background.value = '#ffffff';
    background.className = 'jk-color';

    const qualityNote = document.createElement('span');
    qualityNote.className = 'jk-field-note';
    qualityNote.textContent = 'PNG is lossless; quality applies to JPEG and WebP only.';

    const controlGrid = document.createElement('div');
    controlGrid.className = 'jk-field-grid';
    controlGrid.append(
      field('Output format', formatSelect),
      field('Quality', qualityRow),
      field('JPEG background', background),
      qualityNote,
    );
    controls.appendChild(controlGrid);

    const stripButton = makeButton('Strip metadata', 'jk-metadata-strip', 'shield');
    stripButton.disabled = true;

    const stripNote = document.createElement('p');
    stripNote.className = 'jk-metadata-note';
    stripNote.textContent =
      'Stripping re-encodes the image, so it is not byte-for-byte lossless. The clean copy drops EXIF and other source metadata.';

    const outputBox = document.createElement('div');
    outputBox.className = 'jk-metadata-output';
    outputBox.hidden = true;
    const outputImage = document.createElement('img');
    outputImage.className = 'jk-metadata-output-thumb';
    outputImage.alt = '';
    outputImage.loading = 'lazy';
    const outputInfo = document.createElement('div');
    outputInfo.className = 'jk-batch-item-info';
    const outputName = document.createElement('span');
    outputName.className = 'jk-batch-name';
    const outputMeta = document.createElement('span');
    outputMeta.className = 'jk-batch-meta';
    outputInfo.append(outputName, outputMeta);
    const outputDownload = makeButton('Download', 'jk-metadata-download', 'download');
    outputBox.append(outputImage, outputInfo, outputDownload);

    const stripSection = document.createElement('section');
    stripSection.className = 'jk-metadata-strip-section';
    stripSection.append(
      stripHeading,
      controls,
      stripButton,
      stripNote,
      outputBox,
    );

    layout.outputPane.append(
      metadataHeading,
      gpsWarning,
      metadataEmpty,
      metadataFields,
      stripSection,
    );

    // --- rendering ------------------------------------------------------------

    function resolvedFormat(): ImageOutputFormat | null {
      if (!loaded) return null;
      const choice = formatSelect.value as StripFormatChoice;
      if (choice === 'keep') {
        return loaded.kind === 'png' || loaded.kind === 'jpeg' || loaded.kind === 'webp'
          ? loaded.kind
          : null;
      }
      return choice;
    }

    function updateControls(): void {
      if (destroyed) return;
      const format = resolvedFormat();
      const lossless = format === 'png';
      qualityRange.disabled = !loaded || lossless;
      qualityNumber.disabled = !loaded || lossless;
      qualityNote.hidden = !lossless;
      background.disabled = !loaded || format !== 'jpeg';
      formatSelect.disabled = !loaded || stripping;
      controls.inert = !loaded || stripping;
      controls.classList.toggle('is-disabled', !loaded || stripping);
      stripButton.disabled = !loaded || stripping;
      clearButton.disabled = !loaded || stripping;
      dropzone.element.classList.toggle('is-disabled', stripping);
    }

    function renderFileInfo(): void {
      if (!loaded) {
        previewBox.hidden = true;
        emptyInput.hidden = false;
        previewImage.removeAttribute('src');
        return;
      }
      emptyInput.hidden = true;
      previewBox.hidden = false;
      previewImage.src = loaded.previewUrl;
      fileName.textContent = loaded.file.name;
      fileMeta.textContent =
        `${formatBytes(loaded.file.size)} · ${loaded.width} × ${loaded.height} · ` +
        formatLabel(loaded.kind);
    }

    function renderMetadata(): void {
      metadataFields.replaceChildren();
      const metadata = loaded?.metadata ?? { fields: [] };

      if (metadata.gps) {
        gpsWarning.textContent =
          `GPS location found: ${metadata.gps.text}. ` +
          'Strip metadata before sharing this image.';
        gpsWarning.hidden = false;
      } else {
        gpsWarning.hidden = true;
        gpsWarning.textContent = '';
      }

      if (!loaded) {
        metadataEmpty.textContent = 'Choose an image to inspect its metadata.';
        metadataEmpty.hidden = false;
        return;
      }

      if (metadata.fields.length === 0) {
        metadataEmpty.textContent =
          'No EXIF metadata found in this file. You can still create a clean copy below.';
        metadataEmpty.hidden = false;
        return;
      }

      metadataEmpty.hidden = true;
      for (const field of metadata.fields) {
        const row = document.createElement('div');
        if (field.sensitive) row.className = 'is-sensitive';
        const term = document.createElement('dt');
        term.textContent = field.label;
        const description = document.createElement('dd');
        description.textContent = field.value;
        row.append(term, description);
        metadataFields.appendChild(row);
      }
    }

    function clearOutput(): void {
      if (output) previews.revoke(output.previewUrl);
      output = null;
      outputBox.hidden = true;
      outputImage.removeAttribute('src');
      outputName.textContent = '';
      outputMeta.textContent = '';
    }

    function renderOutput(): void {
      if (!output) {
        clearOutput();
        return;
      }
      outputBox.hidden = false;
      outputImage.src = output.previewUrl;
      outputName.textContent = output.filename;
      outputMeta.textContent =
        `${formatBytes(output.inputBytes)} → ${formatBytes(output.bytes.byteLength)} · ` +
        `${output.width} × ${output.height} · ${formatLabel(output.format)}`;
    }

    function clearLoaded(): void {
      loadSeq += 1;
      jobQueue.cancelAll();
      stripping = false;
      if (loaded) previews.revoke(loaded.previewUrl);
      loaded = null;
      clearOutput();
      renderFileInfo();
      renderMetadata();
      updateControls();
    }

    // --- loading ---------------------------------------------------------------

    async function loadFile(file: File): Promise<void> {
      if (destroyed) return;
      const seq = ++loadSeq;
      jobQueue.cancelAll();
      stripping = false;
      clearOutput();
      ui.clearError();

      const sizeGuard = checkSize(file.size, MAX_IMAGE_BYTES, `"${file.name}"`);
      if (!sizeGuard.ok) {
        ui.showError(sizeGuard.error.message);
        return;
      }

      const guessed = formatForFile(file);
      if (!guessed) {
        ui.showError(`"${file.name}" is not a PNG, JPEG or WebP image.`);
        return;
      }

      ui.setStatus('Reading image…');
      updateControls();

      let bytes: Uint8Array;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch {
        if (!destroyed && seq === loadSeq) ui.showError('The image could not be read.');
        return;
      }
      if (destroyed || seq !== loadSeq) return;

      const dimensions = parseImageDimensions(bytes.subarray(0, 1024 * 1024));
      if (
        !dimensions ||
        (dimensions.kind !== 'png' &&
          dimensions.kind !== 'jpeg' &&
          dimensions.kind !== 'webp')
      ) {
        ui.showError(`"${file.name}" could not be read as a PNG, JPEG or WebP image.`);
        return;
      }

      const pixelGuard = checkPixels(dimensions.width, dimensions.height);
      if (!pixelGuard.ok) {
        ui.showError(`"${file.name}": ${pixelGuard.error.message}`);
        return;
      }

      if (loaded) previews.revoke(loaded.previewUrl);
      loaded = {
        file,
        kind: dimensions.kind,
        width: dimensions.width,
        height: dimensions.height,
        previewUrl: previews.create(file),
        metadata: { fields: [] },
      };
      renderFileInfo();
      renderMetadata();
      updateControls();
      ui.setStatus('Reading metadata…');

      let parsed: unknown;
      try {
        const { parse } = await import('exifr');
        parsed = await parse(bytes, { gps: true, tiff: true });
      } catch {
        parsed = undefined;
      }
      if (destroyed || seq !== loadSeq || !loaded) return;

      loaded.metadata = normalizeExif(parsed);
      renderMetadata();
      updateControls();
      ui.setStatus(
        loaded.metadata.fields.length > 0
          ? 'Metadata loaded.'
          : 'No EXIF metadata found.',
      );
    }

    async function stripMetadata(): Promise<void> {
      if (!loaded || stripping || destroyed) return;
      const current = loaded;
      const seq = loadSeq;
      const format = resolvedFormat();
      if (!format) {
        ui.showError('Choose PNG, JPEG or WebP output.');
        return;
      }

      stripping = true;
      clearOutput();
      ui.clearError();
      updateControls();
      ui.setStatus('Stripping metadata…');

      try {
        const result = await jobQueue.enqueue({
          id: `metadata-strip-${seq}`,
          file: current.file,
          job: {
            format,
            quality: normalizeQuality(qualityNumber.valueAsNumber / 100),
            background: format === 'jpeg' ? background.value : undefined,
            stripMetadata: true,
          },
        });
        if (destroyed || seq !== loadSeq || loaded !== current) return;

        const filename = outputFilename(current.file.name, result.format, new Set());
        const blob = blobFromBytes(result.bytes, result.mimeType);
        output = {
          filename,
          bytes: result.bytes,
          mimeType: result.mimeType,
          width: result.width,
          height: result.height,
          format: result.format,
          inputBytes: current.file.size,
          previewUrl: previews.create(blob),
        };
        renderOutput();
        ui.setStatus('Clean copy ready. Metadata has been removed by re-encoding.');
      } catch (error) {
        if (destroyed || seq !== loadSeq || loaded !== current) return;
        if (!isAbortError(error)) {
          ui.showError(
            error instanceof Error
              ? error.message
              : 'The image could not be processed.',
          );
        }
      } finally {
        if (!destroyed && seq === loadSeq) {
          stripping = false;
          updateControls();
        }
      }
    }

    // --- wiring ------------------------------------------------------------------

    function syncQuality(source: 'range' | 'number'): void {
      if (source === 'range') {
        qualityNumber.value = qualityRange.value;
        return;
      }
      const value = qualityNumber.valueAsNumber;
      if (Number.isFinite(value)) {
        qualityRange.value = String(Math.min(100, Math.max(0, Math.round(value))));
      }
    }

    function handleControlsChanged(): void {
      if (destroyed || stripping) return;
      if (output) {
        clearOutput();
        ui.setStatus('Options changed. Strip again to refresh the clean copy.');
      }
      updateControls();
    }

    qualityRange.addEventListener('input', () => syncQuality('range'), { signal });
    qualityNumber.addEventListener('input', () => syncQuality('number'), { signal });
    qualityNumber.addEventListener(
      'change',
      () => {
        const value = qualityNumber.valueAsNumber;
        if (!Number.isFinite(value)) {
          qualityNumber.value = '82';
          qualityRange.value = '82';
          return;
        }
        const clamped = Math.min(100, Math.max(0, Math.round(value)));
        qualityNumber.value = String(clamped);
        qualityRange.value = String(clamped);
      },
      { signal },
    );
    formatSelect.addEventListener('change', handleControlsChanged, { signal });
    controls.addEventListener('input', handleControlsChanged, { signal });
    controls.addEventListener('change', handleControlsChanged, { signal });

    stripButton.addEventListener('click', () => void stripMetadata(), { signal });
    clearButton.addEventListener(
      'click',
      () => {
        clearLoaded();
        ui.clearError();
        ui.setStatus('');
      },
      { signal },
    );
    outputDownload.addEventListener(
      'click',
      () => {
        if (!output || destroyed) return;
        downloadBlob(blobFromBytes(output.bytes, output.mimeType), output.filename);
      },
      { signal },
    );

    renderFileInfo();
    renderMetadata();
    updateControls();
    ui.setStatus('');

    return {
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loadSeq += 1;
        abort.abort();
        jobQueue.destroy();
        dropzone.destroy();
        layout.destroy();
        if (loaded) previews.revoke(loaded.previewUrl);
        if (output) previews.revoke(output.previewUrl);
        loaded = null;
        output = null;
        previews.revokeAll();
        ui.root.remove();
      },
    };
  },
};

export default module;
