import type { FileToolModule } from '../types';
import {
  createBatchImageView,
  resizerJob,
  type BatchOutputFormat,
  type ResizerOptions,
} from '../imageBatch';
import type { ResizeMode } from '../image/pipeline';

const FORMAT_CHOICES: ReadonlyArray<{ value: BatchOutputFormat; label: string }> = [
  { value: 'keep', label: 'Keep source format' },
  { value: 'png', label: 'PNG' },
  { value: 'jpeg', label: 'JPEG' },
  { value: 'webp', label: 'WebP' },
];

type ResizeUiMode = 'dimensions' | 'percent' | 'scale';

function field(labelText: string, control: HTMLElement): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'jk-field';
  const text = document.createElement('span');
  text.textContent = labelText;
  label.append(text, control);
  return label;
}

function checkboxField(text: string, checked: boolean): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'jk-field jk-check-field';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = checked;
  label.append(input, document.createTextNode(text));
  return label;
}

function dimensionValue(
  input: HTMLInputElement,
  label: string,
): number | undefined | string {
  const raw = input.value.trim();
  if (raw === '') return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return `${label} must be a positive number.`;
  }
  return value;
}

const module: FileToolModule = {
  id: 'image-resizer',
  name: 'Image Resizer',
  category: 'Files & assets',
  description:
    'Resize PNG, JPEG and WebP assets by dimensions, percentage or density scale.',
  keywords: [
    'image',
    'resize',
    'scale',
    'dimensions',
    'width',
    'height',
    'retina',
    'asset',
    'batch',
  ],
  inputDescription:
    'PNG, JPEG or WebP images up to 50 MB each; up to 20 files / 100 MB per batch.',
  mount(container, context) {
    const controls = document.createElement('div');
    controls.className = 'jk-image-options';

    const modeSelect = document.createElement('select');
    modeSelect.className = 'jk-field-select';
    for (const choice of [
      { value: 'dimensions', label: 'Dimensions' },
      { value: 'percent', label: 'Percentage' },
      { value: 'scale', label: 'Scale' },
    ] as const) {
      const option = document.createElement('option');
      option.value = choice.value;
      option.textContent = choice.label;
      modeSelect.appendChild(option);
    }

    const formatSelect = document.createElement('select');
    formatSelect.className = 'jk-field-select';
    for (const choice of FORMAT_CHOICES) {
      const option = document.createElement('option');
      option.value = choice.value;
      option.textContent = choice.label;
      formatSelect.appendChild(option);
    }

    const widthInput = document.createElement('input');
    widthInput.type = 'number';
    widthInput.min = '1';
    widthInput.step = '1';
    widthInput.placeholder = 'Auto';
    widthInput.className = 'jk-number';
    widthInput.inputMode = 'numeric';

    const heightInput = document.createElement('input');
    heightInput.type = 'number';
    heightInput.min = '1';
    heightInput.step = '1';
    heightInput.placeholder = 'Auto';
    heightInput.className = 'jk-number';
    heightInput.inputMode = 'numeric';

    const lockAspectLabel = checkboxField('Lock aspect ratio', true);
    const lockAspect = lockAspectLabel.querySelector<HTMLInputElement>('input')!;

    const dimensionsGroup = document.createElement('div');
    dimensionsGroup.className = 'jk-resize-fields';
    dimensionsGroup.append(
      field('Width (px)', widthInput),
      field('Height (px)', heightInput),
      lockAspectLabel,
    );

    const percentInput = document.createElement('input');
    percentInput.type = 'number';
    percentInput.min = '1';
    percentInput.step = '1';
    percentInput.value = '50';
    percentInput.className = 'jk-number';
    percentInput.inputMode = 'numeric';

    const percentGroup = document.createElement('div');
    percentGroup.className = 'jk-resize-fields';
    percentGroup.appendChild(field('Percentage (%)', percentInput));

    const scaleSelect = document.createElement('select');
    scaleSelect.className = 'jk-field-select';
    for (const choice of [
      { value: '1', label: '1×' },
      { value: '2', label: '2×' },
      { value: '3', label: '3×' },
    ]) {
      const option = document.createElement('option');
      option.value = choice.value;
      option.textContent = choice.label;
      scaleSelect.appendChild(option);
    }

    const scaleGroup = document.createElement('div');
    scaleGroup.className = 'jk-resize-fields';
    scaleGroup.appendChild(field('Density scale', scaleSelect));

    const noEnlargeLabel = checkboxField('Do not enlarge', false);
    const noEnlarge = noEnlargeLabel.querySelector<HTMLInputElement>('input')!;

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
    qualityNote.hidden = true;

    const grid = document.createElement('div');
    grid.className = 'jk-field-grid';
    grid.append(
      field('Resize mode', modeSelect),
      field('Output format', formatSelect),
      dimensionsGroup,
      percentGroup,
      scaleGroup,
      noEnlargeLabel,
      field('Quality', qualityRow),
      field('JPEG background', background),
      qualityNote,
    );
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

    function updateModeControls(): void {
      const mode = modeSelect.value as ResizeUiMode;
      dimensionsGroup.hidden = mode !== 'dimensions';
      percentGroup.hidden = mode !== 'percent';
      scaleGroup.hidden = mode !== 'scale';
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
    modeSelect.addEventListener('change', updateModeControls);
    formatSelect.addEventListener('change', updateFormatControls);
    updateModeControls();
    updateFormatControls();

    const fallbackState = (): ResizerOptions => ({
      mode: { kind: 'dimensions', width: 100, lockAspect: true },
      noEnlarge: false,
      format: 'keep',
      quality: 82,
      background: background.value,
    });

    const view = createBatchImageView(container, {
      getSplit: context.getSplit,
      saveSplit: context.saveSplit,
      optionControls: controls,
      dropLabel: 'Drop PNG, JPEG or WebP images here',
      dropHint: 'Up to 50 MB each · 20 files / 100 MB per batch · processed locally',
      processLabel: 'Resize images',
      archiveName: 'devnook-resized-images.zip',
      readOptions(): { state: ResizerOptions; error?: string } {
        const uiMode = modeSelect.value as ResizeUiMode;
        let mode: ResizeMode;

        if (uiMode === 'dimensions') {
          const width = dimensionValue(widthInput, 'Width');
          if (typeof width === 'string') {
            return { state: fallbackState(), error: width };
          }
          const height = dimensionValue(heightInput, 'Height');
          if (typeof height === 'string') {
            return { state: fallbackState(), error: height };
          }
          if (width === undefined && height === undefined) {
            return {
              state: fallbackState(),
              error: 'Enter a width or height greater than zero.',
            };
          }
          mode = {
            kind: 'dimensions',
            width,
            height,
            lockAspect: lockAspect.checked,
          };
        } else if (uiMode === 'percent') {
          const percent = percentInput.valueAsNumber;
          if (!Number.isFinite(percent) || percent <= 0) {
            return {
              state: fallbackState(),
              error: 'Percentage must be a positive number.',
            };
          }
          mode = { kind: 'percent', percent };
        } else {
          const scale = Number(scaleSelect.value);
          if (!Number.isFinite(scale) || scale <= 0) {
            return {
              state: fallbackState(),
              error: 'Choose a density scale of 1×, 2× or 3×.',
            };
          }
          mode = { kind: 'scale', scale };
        }

        return {
          state: {
            mode,
            noEnlarge: noEnlarge.checked,
            format: formatSelect.value as BatchOutputFormat,
            quality: Number.isFinite(qualityNumber.valueAsNumber)
              ? qualityNumber.valueAsNumber
              : 82,
            background: background.value,
          },
        };
      },
      plan: (entry, state) =>
        resizerJob(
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

    return {
      destroy(): void {
        view.destroy();
      },
    };
  },
};

export default module;
