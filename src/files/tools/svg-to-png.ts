import { createObjectUrlTracker, downloadBlob } from '../downloads';
import { createDropzone } from '../dropzone';
import { createFileToolUi, makeBadge, makeButton } from '../fileUi';
import { checkPixels, checkSize, MAX_IMAGE_BYTES } from '../guards';
import { createTwoPaneLayout } from '../layout';
import { formatBytes, sanitizeBaseName, uniqueName } from '../paths';
import {
  rasterizeSvg,
  sanitizeSvg,
} from '../svg';
import type { FileToolModule } from '../types';

interface LoadedSvg {
  file: File;
  svg: string;
  width: number;
  height: number;
  previewUrl: string;
}

interface RasterOutput {
  name: string;
  blob: Blob;
  width: number;
  height: number;
  previewUrl: string;
}

interface TargetSize {
  width: number;
  height: number;
}

type TargetPlan =
  | { ok: true; targets: TargetSize[] }
  | { ok: false; error: string };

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

function numberInput(placeholder = ''): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '1';
  input.step = '1';
  input.placeholder = placeholder;
  input.className = 'jk-number';
  input.inputMode = 'numeric';
  return input;
}

const module: FileToolModule = {
  id: 'svg-to-png',
  name: 'SVG → PNG',
  category: 'Files & assets',
  description: 'Sanitise an SVG and rasterise it to PNG at target sizes with optional background.',
  keywords: ['svg', 'png', 'rasterize', 'convert', 'vector', 'icon', 'asset', 'image'],
  inputDescription: 'One SVG file up to 50 MB; rasterised locally.',
  mount(container, context) {
    const abort = new AbortController();
    const { signal } = abort;
    const ui = createFileToolUi(container, { className: 'jk-svg-tool' });
    const layout = createTwoPaneLayout({
      className: 'jk-svg-layout',
      inputLabel: 'SVG',
      outputLabel: 'PNG output',
      getSplit: context.getSplit,
      saveSplit: context.saveSplit,
    });
    ui.body.appendChild(layout.element);

    const previews = createObjectUrlTracker();
    let loaded: LoadedSvg | null = null;
    let outputs: RasterOutput[] = [];
    let generation = 0;
    let rasterising = false;
    let destroyed = false;

    // --- input pane ---------------------------------------------------------

    const dropzone = createDropzone({
      accept: '.svg,image/svg+xml',
      multiple: false,
      label: 'Drop an SVG file here',
      hint: 'One SVG up to 50 MB · scripts and external references are removed',
      allowPaste: false,
      onFiles: (files) => {
        const file = files[0];
        if (file) void loadFile(file);
      },
    });

    const previewBox = document.createElement('figure');
    previewBox.className = 'jk-svg-preview';
    const previewImage = document.createElement('img');
    previewImage.alt = '';
    const previewCaption = document.createElement('figcaption');
    previewCaption.className = 'jk-svg-file-info';
    const fileName = document.createElement('span');
    fileName.className = 'jk-batch-name';
    const fileMeta = document.createElement('span');
    fileMeta.className = 'jk-batch-meta';
    previewCaption.append(fileName, fileMeta);
    previewBox.append(previewImage, previewCaption);
    previewBox.hidden = true;

    const emptyInput = document.createElement('p');
    emptyInput.className = 'jk-svg-empty';
    emptyInput.textContent = 'No SVG selected yet.';

    const controls = document.createElement('div');
    controls.className = 'jk-image-options';

    const widthInput = numberInput('512');
    const heightInput = numberInput('Auto');

    const scaleSelect = document.createElement('select');
    scaleSelect.className = 'jk-field-select';
    for (const choice of [
      { value: '1', label: '1×' },
      { value: '2', label: '2×' },
      { value: '3', label: '3×' },
      { value: 'custom', label: 'Custom' },
    ]) {
      const option = document.createElement('option');
      option.value = choice.value;
      option.textContent = choice.label;
      scaleSelect.appendChild(option);
    }

    const customScaleInput = numberInput('2');
    customScaleInput.value = '2';
    customScaleInput.step = '0.1';
    const customScaleField = field('Custom scale', customScaleInput);
    customScaleField.hidden = true;

    const multipleWidthsInput = document.createElement('input');
    multipleWidthsInput.type = 'text';
    multipleWidthsInput.placeholder = '256, 512, 1024';
    multipleWidthsInput.className = 'jk-number jk-svg-multiple';
    multipleWidthsInput.inputMode = 'text';

    const backgroundModeSelect = document.createElement('select');
    backgroundModeSelect.className = 'jk-field-select';
    for (const choice of [
      { value: 'transparent', label: 'Transparent' },
      { value: 'solid', label: 'Solid colour' },
    ]) {
      const option = document.createElement('option');
      option.value = choice.value;
      option.textContent = choice.label;
      backgroundModeSelect.appendChild(option);
    }

    const backgroundColor = document.createElement('input');
    backgroundColor.type = 'color';
    backgroundColor.value = '#ffffff';
    backgroundColor.className = 'jk-color';
    backgroundColor.disabled = true;

    const controlGrid = document.createElement('div');
    controlGrid.className = 'jk-field-grid';
    controlGrid.append(
      field('Width (px)', widthInput),
      field('Height (px, optional)', heightInput),
      field('Scale', scaleSelect),
      customScaleField,
      field('Multiple widths (optional)', multipleWidthsInput),
      field('Background', backgroundModeSelect),
      field('Background colour', backgroundColor),
    );
    controls.appendChild(controlGrid);

    const multipleNote = document.createElement('p');
    multipleNote.className = 'jk-svg-note';
    multipleNote.textContent =
      'Multiple widths are exact pixel widths and ignore the single scale. Leave the list empty to use Width, Height and Scale.';

    const optionError = document.createElement('p');
    optionError.className = 'jk-svg-option-error';
    optionError.setAttribute('role', 'alert');
    optionError.hidden = true;

    const actions = document.createElement('div');
    actions.className = 'jk-batch-actions';
    const rasteriseButton = makeButton('Rasterise', 'jk-svg-rasterise', 'image');
    const cancelButton = makeButton('Cancel', 'jk-svg-cancel', 'x');
    const clearButton = makeButton('Clear', 'jk-svg-clear', 'trash');
    rasteriseButton.disabled = true;
    cancelButton.disabled = true;
    clearButton.disabled = true;
    actions.append(rasteriseButton, cancelButton, clearButton);

    layout.primaryPane.append(
      dropzone.element,
      emptyInput,
      previewBox,
      heading('Output size'),
      controls,
      multipleNote,
      optionError,
      actions,
    );

    // --- output pane --------------------------------------------------------

    const outputsHeading = heading('PNG output');
    const outputsEmpty = document.createElement('p');
    outputsEmpty.className = 'jk-svg-empty';
    outputsEmpty.textContent = 'Rasterised PNGs will appear here.';
    const outputsList = document.createElement('ul');
    outputsList.className = 'jk-batch-results';
    outputsList.setAttribute('aria-label', 'Rasterised PNG images');
    layout.outputPane.append(outputsHeading, outputsEmpty, outputsList);

    // --- target planning -----------------------------------------------------------

    function parsePositive(input: HTMLInputElement, label: string): number | string {
      const raw = input.value.trim();
      if (raw === '') return `${label} is required.`;
      const value = Number(raw);
      if (!Number.isFinite(value) || value <= 0) {
        return `${label} must be a positive number.`;
      }
      return value;
    }

    function computeTargets(): TargetPlan {
      if (!loaded) return { ok: false, error: 'Choose an SVG file first.' };
      const ratio = loaded.height / loaded.width;

      const multipleRaw = multipleWidthsInput.value.trim();
      let targets: TargetSize[];
      if (multipleRaw !== '') {
        const parts = multipleRaw.split(',').map((part) => part.trim());
        if (parts.some((part) => part === '')) {
          return {
            ok: false,
            error: 'Multiple widths must be comma-separated integers greater than zero.',
          };
        }
        const widths = parts.map(Number);
        if (widths.some((value) => !Number.isInteger(value) || value <= 0)) {
          return {
            ok: false,
            error: 'Multiple widths must be comma-separated integers greater than zero.',
          };
        }
        const uniqueWidths = [...new Set(widths)];
        if (uniqueWidths.length > 20) {
          return { ok: false, error: 'Add at most 20 output widths.' };
        }
        targets = uniqueWidths.map((width) => ({
          width,
          height: Math.max(1, Math.round(width * ratio)),
        }));
      } else {
        const width = parsePositive(widthInput, 'Width');
        if (typeof width === 'string') return { ok: false, error: width };

        let explicitHeight: number | undefined;
        if (heightInput.value.trim() !== '') {
          const parsedHeight = parsePositive(heightInput, 'Height');
          if (typeof parsedHeight === 'string') return { ok: false, error: parsedHeight };
          explicitHeight = parsedHeight;
        }

        let scale: number;
        if (scaleSelect.value === 'custom') {
          const parsedScale = parsePositive(customScaleInput, 'Custom scale');
          if (typeof parsedScale === 'string') return { ok: false, error: parsedScale };
          scale = parsedScale;
        } else {
          scale = Number(scaleSelect.value);
          if (!Number.isFinite(scale) || scale <= 0) {
            return { ok: false, error: 'Choose a scale of 1×, 2×, 3× or Custom.' };
          }
        }

        const targetWidth = Math.max(1, Math.round(width * scale));
        const targetHeight =
          explicitHeight !== undefined
            ? Math.max(1, Math.round(explicitHeight * scale))
            : Math.max(1, Math.round(targetWidth * ratio));
        targets = [{ width: targetWidth, height: targetHeight }];
      }

      for (const target of targets) {
        const guard = checkPixels(target.width, target.height);
        if (!guard.ok) {
          return { ok: false, error: `${target.width} × ${target.height}: ${guard.error.message}` };
        }
      }
      return { ok: true, targets };
    }

    // --- rendering and state ----------------------------------------------------------

    function updateControls(): void {
      if (destroyed) return;
      customScaleField.hidden = scaleSelect.value !== 'custom';
      const plan = loaded && !rasterising ? computeTargets() : null;

      if (!loaded) {
        optionError.hidden = true;
        optionError.textContent = '';
      } else if (!rasterising && plan && !plan.ok) {
        optionError.textContent = plan.error;
        optionError.hidden = false;
      } else {
        optionError.hidden = true;
        optionError.textContent = '';
      }

      rasteriseButton.disabled = !loaded || rasterising || (plan !== null && !plan.ok);
      cancelButton.disabled = !rasterising;
      clearButton.disabled = !loaded || rasterising;
      widthInput.disabled = !loaded || rasterising;
      heightInput.disabled = !loaded || rasterising;
      scaleSelect.disabled = !loaded || rasterising;
      customScaleInput.disabled = !loaded || rasterising;
      multipleWidthsInput.disabled = !loaded || rasterising;
      backgroundModeSelect.disabled = !loaded || rasterising;
      backgroundColor.disabled =
        !loaded || rasterising || backgroundModeSelect.value !== 'solid';
      controls.inert = !loaded || rasterising;
      controls.classList.toggle('is-disabled', !loaded || rasterising);
      dropzone.element.classList.toggle('is-disabled', rasterising);
    }

    function renderPreview(): void {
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
        `${formatBytes(loaded.file.size)} · ${Math.round(loaded.width)} × ${Math.round(loaded.height)} · SVG`;
    }

    function clearOutputs(): void {
      for (const output of outputs) previews.revoke(output.previewUrl);
      outputs = [];
      outputsList.replaceChildren();
      outputsEmpty.hidden = false;
    }

    function renderOutputs(): void {
      outputsList.replaceChildren();
      outputsEmpty.hidden = outputs.length > 0;
      for (const output of outputs) {
        const item = document.createElement('li');
        item.className = 'jk-batch-result';

        const thumb = document.createElement('img');
        thumb.className = 'jk-batch-thumb jk-svg-output-thumb';
        thumb.src = output.previewUrl;
        thumb.alt = '';
        thumb.loading = 'lazy';

        const info = document.createElement('div');
        info.className = 'jk-batch-item-info';
        const name = document.createElement('span');
        name.className = 'jk-batch-name';
        name.textContent = output.name;
        const meta = document.createElement('span');
        meta.className = 'jk-batch-meta';
        meta.textContent =
          `${formatBytes(output.blob.size)} · ${output.width} × ${output.height} · PNG`;
        info.append(name, meta);

        const download = makeButton('Download', 'jk-svg-download', 'download');
        download.addEventListener(
          'click',
          () => downloadBlob(output.blob, output.name),
          { signal },
        );
        item.append(thumb, info, makeBadge('Ready', 'success'), download);
        outputsList.appendChild(item);
      }
    }

    function clearLoaded(): void {
      generation += 1;
      rasterising = false;
      if (loaded) previews.revoke(loaded.previewUrl);
      loaded = null;
      clearOutputs();
      widthInput.value = '';
      heightInput.value = '';
      multipleWidthsInput.value = '';
      renderPreview();
      updateControls();
    }

    // --- loading ---------------------------------------------------------------------

    async function loadFile(file: File): Promise<void> {
      if (destroyed) return;
      generation += 1;
      rasterising = false;
      clearOutputs();
      ui.clearError();
      updateControls();

      const isSvg =
        file.type.toLowerCase() === 'image/svg+xml' ||
        file.name.toLowerCase().endsWith('.svg');
      if (!isSvg) {
        ui.showError('Choose an SVG file.');
        return;
      }

      const sizeGuard = checkSize(file.size, MAX_IMAGE_BYTES, `"${file.name}"`);
      if (!sizeGuard.ok) {
        ui.showError(sizeGuard.error.message);
        return;
      }

      ui.setStatus('Reading SVG…');
      let text: string;
      try {
        const bytes = await file.arrayBuffer();
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        if (!destroyed) ui.showError('The SVG file is not valid UTF-8 text.');
        return;
      }
      if (destroyed) return;

      const sanitized = sanitizeSvg(text);
      if (!sanitized.ok) {
        ui.showError(sanitized.error.message);
        return;
      }

      if (loaded) previews.revoke(loaded.previewUrl);
      const previewBlob = new Blob([sanitized.svg], {
        type: 'image/svg+xml;charset=utf-8',
      });
      loaded = {
        file,
        svg: sanitized.svg,
        width: sanitized.width,
        height: sanitized.height,
        previewUrl: previews.create(previewBlob),
      };
      widthInput.value = String(Math.max(1, Math.round(sanitized.width)));
      heightInput.value = '';
      multipleWidthsInput.value = '';
      scaleSelect.value = '1';
      customScaleInput.value = '2';
      renderPreview();
      updateControls();
      ui.setStatus('SVG loaded and sanitised.');
    }

    // --- rasterising --------------------------------------------------------------------

    function outputNameFor(file: File, width: number, height: number, used: Set<string>): string {
      const stem = sanitizeBaseName(file.name).replace(/\.[^.]*$/, '') || 'image';
      return uniqueName(`${stem}-${width}x${height}.png`, used);
    }

    async function rasterise(): Promise<void> {
      if (!loaded || rasterising || destroyed) return;
      const plan = computeTargets();
      if (!plan.ok) {
        ui.showError(plan.error);
        updateControls();
        return;
      }

      const current = loaded;
      const seq = ++generation;
      rasterising = true;
      clearOutputs();
      ui.clearError();
      updateControls();

      const background =
        backgroundModeSelect.value === 'solid' ? backgroundColor.value : null;
      const usedNames = new Set<string>();
      let completed = 0;

      try {
        for (const target of plan.targets) {
          if (destroyed || seq !== generation || loaded !== current) return;
          ui.setStatus(`Rasterising ${target.width} × ${target.height}…`);
          const result = await rasterizeSvg(current.svg, {
            width: target.width,
            height: target.height,
            background,
          });
          if (destroyed || seq !== generation || loaded !== current) return;

          outputs.push({
            name: outputNameFor(current.file, target.width, target.height, usedNames),
            blob: result.blob,
            width: result.width,
            height: result.height,
            previewUrl: previews.create(result.blob),
          });
          completed += 1;
          renderOutputs();
        }
        ui.setStatus(
          completed === 1
            ? 'Rasterised 1 PNG.'
            : `Rasterised ${completed} PNG images.`,
        );
      } catch (error) {
        if (destroyed || seq !== generation || loaded !== current) return;
        ui.showError(
          error instanceof Error ? error.message : 'The SVG could not be rasterised.',
        );
      } finally {
        if (!destroyed && seq === generation) {
          rasterising = false;
          updateControls();
        }
      }
    }

    function cancelRasterise(): void {
      if (!rasterising || destroyed) return;
      generation += 1;
      rasterising = false;
      updateControls();
      ui.setStatus('Rasterising cancelled.');
    }

    // --- wiring ---------------------------------------------------------------------------

    function handleOptionsChanged(): void {
      if (destroyed || rasterising) return;
      customScaleField.hidden = scaleSelect.value !== 'custom';
      if (outputs.length > 0) {
        clearOutputs();
        ui.setStatus('Options changed. Rasterise again to refresh the PNG output.');
      }
      updateControls();
    }

    scaleSelect.addEventListener('change', handleOptionsChanged, { signal });
    backgroundModeSelect.addEventListener('change', handleOptionsChanged, { signal });
    controls.addEventListener('input', handleOptionsChanged, { signal });
    controls.addEventListener('change', handleOptionsChanged, { signal });
    rasteriseButton.addEventListener('click', () => void rasterise(), { signal });
    cancelButton.addEventListener('click', cancelRasterise, { signal });
    clearButton.addEventListener(
      'click',
      () => {
        clearLoaded();
        ui.clearError();
        ui.setStatus('');
      },
      { signal },
    );

    clearOutputs();
    renderPreview();
    updateControls();
    ui.setStatus('');

    return {
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        generation += 1;
        abort.abort();
        dropzone.destroy();
        layout.destroy();
        if (loaded) previews.revoke(loaded.previewUrl);
        for (const output of outputs) previews.revoke(output.previewUrl);
        loaded = null;
        outputs = [];
        previews.revokeAll();
        ui.root.remove();
      },
    };
  },
};

export default module;
