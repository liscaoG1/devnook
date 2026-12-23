import type { FileToolModule } from '../types';
import {
  compressionJob,
  createBatchImageView,
  type BatchOutputFormat,
  type CompressionOptions,
} from '../imageBatch';

const FORMAT_CHOICES: ReadonlyArray<{ value: BatchOutputFormat; label: string }> = [
  { value: 'keep', label: 'Keep source format' },
  { value: 'png', label: 'PNG' },
  { value: 'jpeg', label: 'JPEG' },
  { value: 'webp', label: 'WebP' },
];

function field(labelText: string, control: HTMLElement, className = ''): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = `jk-field${className ? ` ${className}` : ''}`;
  const text = document.createElement('span');
  text.textContent = labelText;
  label.append(text, control);
  return label;
}

function dimensionValue(
  input: HTMLInputElement,
  label: string,
): number | string | undefined {
  const raw = input.value.trim();
  if (raw === '') return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return `${label} must be a positive number.`;
  }
  return value;
}

const module: FileToolModule = {
  id: 'image-compressor',
  name: 'Image Compressor',
  category: 'Files & assets',
  description:
    'Compress PNG, JPEG and WebP assets locally with quality and maximum-dimension controls.',
  keywords: ['image', 'png', 'jpeg', 'webp', 'compress', 'optimize', 'asset', 'batch'],
  inputDescription:
    'PNG, JPEG or WebP images up to 50 MB each; up to 20 files / 100 MB per batch.',
  mount(container, context) {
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

    const qualityNote = document.createElement('span');
    qualityNote.className = 'jk-field-note';
    qualityNote.textContent = 'PNG is lossless; quality applies to JPEG and WebP only.';
    qualityNote.hidden = true;

    const maxWidth = document.createElement('input');
    maxWidth.type = 'number';
    maxWidth.min = '1';
    maxWidth.step = '1';
    maxWidth.placeholder = 'Original';
    maxWidth.className = 'jk-number';
    maxWidth.inputMode = 'numeric';

    const maxHeight = document.createElement('input');
    maxHeight.type = 'number';
    maxHeight.min = '1';
    maxHeight.step = '1';
    maxHeight.placeholder = 'Original';
    maxHeight.className = 'jk-number';
    maxHeight.inputMode = 'numeric';

    const background = document.createElement('input');
    background.type = 'color';
    background.value = '#ffffff';
    background.className = 'jk-color';

    const backgroundNote = document.createElement('span');
    backgroundNote.className = 'jk-field-note';
    backgroundNote.textContent = 'Used only when flattening to JPEG.';

    const grid = document.createElement('div');
    grid.className = 'jk-field-grid';
    grid.append(
      field('Output format', formatSelect),
      field('Quality', qualityRow, 'jk-field-quality'),
    );
    const sizeRow = document.createElement('div');
    sizeRow.className = 'jk-field-pair';
    sizeRow.append(
      field('Max width (px)', maxWidth),
      field('Max height (px)', maxHeight),
    );
    grid.append(sizeRow, field('JPEG background', background));
    grid.appendChild(qualityNote);
    grid.appendChild(backgroundNote);

    controls.appendChild(grid);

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

    function updateFormatControls(): void {
      const format = formatSelect.value as BatchOutputFormat;
      const lossless = format === 'png';
      qualityRange.disabled = lossless;
      qualityNumber.disabled = lossless;
      qualityNote.hidden = !lossless;
      background.disabled = format === 'png' || format === 'webp';
    }

    qualityRange.addEventListener('input', () => syncQuality('range'));
    qualityNumber.addEventListener('input', () => syncQuality('number'));
    qualityNumber.addEventListener('change', () => {
      const value = qualityNumber.valueAsNumber;
      if (!Number.isFinite(value)) {
        qualityNumber.value = '82';
        qualityRange.value = '82';
        return;
      }
      const clamped = Math.min(100, Math.max(0, Math.round(value)));
      qualityNumber.value = String(clamped);
      qualityRange.value = String(clamped);
    });
    formatSelect.addEventListener('change', updateFormatControls);
    updateFormatControls();

    const view = createBatchImageView(container, {
      getSplit: context.getSplit,
      saveSplit: context.saveSplit,
      optionControls: controls,
      dropLabel: 'Drop PNG, JPEG or WebP images here',
      dropHint: 'Up to 50 MB each · 20 files / 100 MB per batch · processed locally',
      readOptions(): { state: CompressionOptions; error?: string } {
        const width = dimensionValue(maxWidth, 'Maximum width');
        if (typeof width === 'string') {
          return {
            state: { format: 'keep', quality: 82 },
            error: width,
          };
        }
        const height = dimensionValue(maxHeight, 'Maximum height');
        if (typeof height === 'string') {
          return {
            state: { format: 'keep', quality: 82 },
            error: height,
          };
        }

        const quality = Number.isFinite(qualityNumber.valueAsNumber)
          ? qualityNumber.valueAsNumber
          : 82;
        const state: CompressionOptions = {
          format: formatSelect.value as BatchOutputFormat,
          quality,
          background: background.value,
        };
        if (typeof width === 'number') state.maxWidth = width;
        if (typeof height === 'number') state.maxHeight = height;
        return { state };
      },
      plan: (entry, state) =>
        compressionJob(
          {
            name: entry.file.name,
            kind: entry.kind,
            width: entry.width,
            height: entry.height,
          },
          state,
        ),
    });

    return {
      destroy(): void {
        view.destroy();
      },
    };
  },
};

export default module;
