import type { FileToolModule } from '../types';
import {
  conversionJob,
  createBatchImageView,
  type ConversionOptions,
} from '../imageBatch';
import type { ImageOutputFormat } from '../image/pipeline';

const FORMAT_CHOICES: ReadonlyArray<{ value: ImageOutputFormat; label: string }> = [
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

const module: FileToolModule = {
  id: 'image-converter',
  name: 'Image Converter',
  category: 'Files & assets',
  description: 'Convert PNG, JPEG and WebP assets locally with quality and background controls.',
  keywords: ['image', 'convert', 'png', 'jpeg', 'webp', 'format', 'batch', 'asset'],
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
    formatSelect.value = 'png';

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

    const flattenNote = document.createElement('span');
    flattenNote.className = 'jk-field-note';
    flattenNote.textContent =
      'Transparent areas in PNG or WebP images will be flattened onto the background colour.';

    const grid = document.createElement('div');
    grid.className = 'jk-field-grid';
    grid.append(
      field('Target format', formatSelect),
      field('Quality', qualityRow),
      field('JPEG background', background),
    );
    grid.append(qualityNote, flattenNote);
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
      const format = formatSelect.value as ImageOutputFormat;
      const lossless = format === 'png';
      qualityRange.disabled = lossless;
      qualityNumber.disabled = lossless;
      qualityNote.hidden = !lossless;
      background.disabled = format !== 'jpeg';
      flattenNote.hidden = format !== 'jpeg';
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
      processLabel: 'Convert images',
      archiveName: 'devnook-converted-images.zip',
      entryWarning: (entry) =>
        formatSelect.value === 'jpeg' && entry.mayHaveAlpha
          ? 'Transparent pixels will be flattened onto the background colour.'
          : undefined,
      readOptions(): { state: ConversionOptions; error?: string } {
        const format = formatSelect.value as ImageOutputFormat;
        if (format !== 'png' && format !== 'jpeg' && format !== 'webp') {
          return {
            state: { format: 'png', quality: 82, background: '#ffffff' },
            error: 'Choose PNG, JPEG or WebP output.',
          };
        }
        return {
          state: {
            format,
            quality: Number.isFinite(qualityNumber.valueAsNumber)
              ? qualityNumber.valueAsNumber
              : 82,
            background: background.value,
          },
        };
      },
      plan: (entry, state) =>
        conversionJob(
          {
            name: entry.file.name,
            kind: entry.kind,
            width: entry.width,
            height: entry.height,
            mayHaveAlpha: entry.mayHaveAlpha,
          },
          state,
        ),
    });

    formatSelect.addEventListener('change', () => view.refresh());

    return {
      destroy(): void {
        view.destroy();
      },
    };
  },
};

export default module;
