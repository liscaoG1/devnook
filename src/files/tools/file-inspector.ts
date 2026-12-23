import { copyText } from '../downloads';
import { createDropzone } from '../dropzone';
import {
  checkHashFileSize,
  computeSha256,
} from '../checksum';
import {
  createFileToolUi,
  makeButton,
  type BadgeTone,
} from '../fileUi';
import {
  inspectFile,
  type FormatGuess,
  type Inspection,
} from '../inspect';
import { createTwoPaneLayout } from '../layout';
import { formatBytes } from '../paths';
import type { FileToolModule } from '../types';

type InspectState = 'idle' | 'queued' | 'working' | 'done' | 'error';

const COPY_FEEDBACK_MS = 1_400;

const STATE_PRESENTATION: Record<
  InspectState,
  { label: string; tone: BadgeTone }
> = {
  idle: { label: 'No file', tone: 'neutral' },
  queued: { label: 'Queued', tone: 'neutral' },
  working: { label: 'Inspecting…', tone: 'info' },
  done: { label: 'Done', tone: 'success' },
  error: { label: 'Error', tone: 'danger' },
};

function heading(text: string): HTMLHeadingElement {
  const element = document.createElement('h2');
  element.className = 'jk-batch-heading';
  element.textContent = text;
  return element;
}

function exactSize(size: number): string {
  const bytes = `${Math.trunc(size).toLocaleString('en-US')} byte${size === 1 ? '' : 's'}`;
  return size >= 1024 ? `${bytes} (${formatBytes(size)})` : bytes;
}

function formatModifiedDisplay(timestamp: number): string {
  if (!Number.isFinite(timestamp)) return '—';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
}

function formatModifiedExact(inspection: Inspection): string {
  if (inspection.lastModifiedDisplay === '—') return '—';
  return inspection.lastModifiedIso
    ? `${inspection.lastModifiedDisplay} (${inspection.lastModifiedIso})`
    : inspection.lastModifiedDisplay;
}

function metaRow(label: string, value: string): HTMLDivElement {
  const row = document.createElement('div');
  const term = document.createElement('dt');
  term.textContent = label;
  const description = document.createElement('dd');
  description.textContent = value;
  row.append(term, description);
  return row;
}

function staticRow(label: string, description: HTMLElement): HTMLDivElement {
  const row = document.createElement('div');
  const term = document.createElement('dt');
  term.textContent = label;
  row.append(term, description);
  return row;
}

function guessText(guess: FormatGuess | null, missing: string): string {
  if (!guess) return missing;
  return `${guess.label} · ${guess.mime}`;
}

function sourceLabel(source: FormatGuess['source']): string {
  if (source === 'magic') return 'magic bytes';
  if (source === 'text' || source === 'json') return 'content';
  return 'extension';
}

function detectedText(inspection: Inspection): string {
  const guess = inspection.detectedGuess;
  if (!guess) return 'Unknown';
  return `${guess.label} · ${guess.mime} (${sourceLabel(guess.source)})`;
}

function contentText(inspection: Inspection): string {
  if (inspection.magicGuess) return 'Not checked (binary signature detected)';
  return guessText(inspection.textGuess, 'No text pattern detected');
}

function dimensionsText(inspection: Inspection): string {
  if (!inspection.dimensions) return '—';
  return `${inspection.dimensions.width} × ${inspection.dimensions.height} px`;
}

function setButtonLabel(button: HTMLButtonElement, text: string): void {
  const last = button.lastChild;
  if (last && last.nodeType === Node.TEXT_NODE) {
    last.textContent = text;
  } else {
    button.appendChild(document.createTextNode(text));
  }
}

const module: FileToolModule = {
  id: 'file-inspector',
  name: 'File Inspector',
  category: 'Files & assets',
  description:
    'Inspect file type, magic bytes, size, timestamps, dimensions and SHA-256 locally.',
  keywords: [
    'file',
    'inspect',
    'magic bytes',
    'mime',
    'type',
    'binary',
    'artifact',
    'hash',
    'sha256',
    'dimensions',
  ],
  inputDescription: 'One file up to 100 MB.',
  mount(container, context) {
    const abort = new AbortController();
    const { signal } = abort;
    const ui = createFileToolUi(container, { className: 'jk-inspector-tool' });
    const layout = createTwoPaneLayout({
      className: 'jk-inspector-layout',
      inputLabel: 'File',
      outputLabel: 'Report',
      getSplit: context.getSplit,
      saveSplit: context.saveSplit,
    });
    ui.body.appendChild(layout.element);

    let loadedFile: File | null = null;
    let inspection: Inspection | null = null;
    let sha256: string | null = null;
    let state: InspectState = 'idle';
    let runSeq = 0;
    let destroyed = false;
    let copyTimer: number | null = null;

    // --- input pane -----------------------------------------------------------

    const dropzone = createDropzone({
      accept: '',
      multiple: false,
      label: 'Drop any file here',
      hint: 'One file up to 100 MB · read locally, never uploaded',
      onFiles: (files) => {
        const file = files[0];
        if (file) void loadFile(file);
      },
    });

    const emptyInput = document.createElement('p');
    emptyInput.className = 'jk-inspector-empty';
    emptyInput.textContent = 'No file selected yet.';

    const fileCard = document.createElement('section');
    fileCard.className = 'jk-inspector-file';
    fileCard.hidden = true;

    const fileHead = document.createElement('div');
    fileHead.className = 'jk-inspector-file-head';
    const fileName = document.createElement('p');
    fileName.className = 'jk-inspector-file-name';
    const stateBadge = document.createElement('span');
    fileHead.append(fileName, stateBadge);

    const fileMeta = document.createElement('dl');
    fileMeta.className = 'jk-metadata-fields jk-inspector-file-meta';

    fileCard.append(fileHead, fileMeta);

    const clearButton = makeButton('Clear', 'jk-inspector-clear', 'trash');
    clearButton.disabled = true;

    layout.primaryPane.append(
      dropzone.element,
      emptyInput,
      fileCard,
      clearButton,
    );

    // --- output pane ----------------------------------------------------------

    const placeholder = document.createElement('p');
    placeholder.className = 'jk-inspector-placeholder';
    const defaultPlaceholder =
      'Choose a file to see its type signals, leading bytes and SHA-256 digest.';
    placeholder.textContent = defaultPlaceholder;

    const results = document.createElement('div');
    results.className = 'jk-inspector-results';
    results.hidden = true;

    const conflictNote = document.createElement('p');
    conflictNote.className = 'jk-inspector-conflict';
    conflictNote.setAttribute('role', 'note');
    conflictNote.hidden = true;

    // File facts section.
    const fileSection = document.createElement('section');
    fileSection.className = 'jk-inspector-section';
    const fileFields = document.createElement('dl');
    fileFields.className = 'jk-metadata-fields jk-inspector-fields';
    const outputName = document.createElement('dd');
    outputName.className = 'jk-inspector-name';
    const outputSize = document.createElement('dd');
    outputSize.className = 'jk-inspector-size';
    const outputExtension = document.createElement('dd');
    outputExtension.className = 'jk-inspector-extension';
    const outputModified = document.createElement('dd');
    outputModified.className = 'jk-inspector-modified';
    fileFields.append(
      staticRow('Name', outputName),
      staticRow('Size', outputSize),
      staticRow('Extension', outputExtension),
      staticRow('Last modified', outputModified),
    );
    fileSection.append(heading('File'), fileFields);

    // Type signals section.
    const typeSection = document.createElement('section');
    typeSection.className = 'jk-inspector-section';
    const typeFields = document.createElement('dl');
    typeFields.className = 'jk-metadata-fields jk-inspector-fields';
    const outputDetected = document.createElement('dd');
    outputDetected.className = 'jk-inspector-detected';
    const outputExtensionGuess = document.createElement('dd');
    outputExtensionGuess.className = 'jk-inspector-extension-guess';
    const outputMagicGuess = document.createElement('dd');
    outputMagicGuess.className = 'jk-inspector-magic-guess';
    const outputContent = document.createElement('dd');
    outputContent.className = 'jk-inspector-content';
    const outputDimensions = document.createElement('dd');
    outputDimensions.className = 'jk-inspector-dimensions';
    typeFields.append(
      staticRow('Detected type', outputDetected),
      staticRow('Extension guess', outputExtensionGuess),
      staticRow('Magic bytes', outputMagicGuess),
      staticRow('Content sniffing', outputContent),
      staticRow('Dimensions', outputDimensions),
    );
    typeSection.append(heading('Type signals'), typeFields);

    // SHA-256 section.
    const digestSection = document.createElement('section');
    digestSection.className = 'jk-inspector-section';
    const digestCard = document.createElement('article');
    digestCard.className = 'jk-inspector-digest-card';
    const digestHead = document.createElement('div');
    digestHead.className = 'jk-inspector-digest-head';
    const digestLabel = document.createElement('span');
    digestLabel.className = 'jk-inspector-digest-label';
    digestLabel.textContent = 'SHA-256';
    const copyButton = makeButton('Copy', 'jk-inspector-copy', 'copy');
    copyButton.disabled = true;
    digestHead.append(digestLabel, copyButton);
    const digestValue = document.createElement('code');
    digestValue.className = 'jk-inspector-sha256';
    digestValue.textContent = '—';
    digestCard.append(digestHead, digestValue);
    digestSection.append(heading('Digest'), digestCard);

    // Leading bytes section.
    const hexSection = document.createElement('section');
    hexSection.className = 'jk-inspector-section';
    const hexMeta = document.createElement('p');
    hexMeta.className = 'jk-inspector-hex-meta';
    const hexCard = document.createElement('pre');
    hexCard.className = 'jk-inspector-hex-card';
    const hexValue = document.createElement('code');
    hexValue.className = 'jk-inspector-hex';
    hexValue.textContent = '';
    hexCard.appendChild(hexValue);
    hexSection.append(heading('Leading bytes'), hexMeta, hexCard);

    results.append(conflictNote, fileSection, typeSection, digestSection, hexSection);
    layout.outputPane.append(placeholder, results);

    // --- rendering --------------------------------------------------------------

    function setStateBadge(): void {
      const presentation = STATE_PRESENTATION[state];
      stateBadge.className = `jk-badge jk-badge-${presentation.tone} jk-inspector-state`;
      stateBadge.textContent = presentation.label;
    }

    function renderFileCard(): void {
      if (!loadedFile) {
        emptyInput.hidden = false;
        fileCard.hidden = true;
        fileName.textContent = '';
        fileName.removeAttribute('title');
        fileMeta.replaceChildren();
        setStateBadge();
        return;
      }

      emptyInput.hidden = true;
      fileCard.hidden = false;
      fileName.textContent = loadedFile.name;
      fileName.title = loadedFile.name;
      fileMeta.replaceChildren(
        metaRow('Size', exactSize(loadedFile.size)),
        metaRow('Last modified', formatModifiedDisplay(loadedFile.lastModified)),
      );
      setStateBadge();
    }

    function renderDigest(): void {
      if (state === 'done' && sha256) {
        digestValue.textContent = sha256;
      } else if (state === 'error') {
        digestValue.textContent = 'Not computed';
      } else if (state === 'queued' || state === 'working') {
        digestValue.textContent = 'Computing…';
      } else {
        digestValue.textContent = '—';
      }
      copyButton.disabled = !(state === 'done' && sha256);
      if (copyButton.disabled) resetCopyFeedback();
    }

    function renderInspection(): void {
      if (!inspection) {
        results.hidden = true;
        placeholder.hidden = false;
        placeholder.textContent =
          state === 'error'
            ? 'This file could not be read, so there is nothing to inspect.'
            : defaultPlaceholder;
        conflictNote.hidden = true;
        conflictNote.textContent = '';
        return;
      }

      placeholder.hidden = true;
      results.hidden = false;

      outputName.textContent = inspection.name;
      outputSize.textContent = exactSize(inspection.size);
      outputExtension.textContent = inspection.extension
        ? `.${inspection.extension}`
        : 'None';
      outputModified.textContent = formatModifiedExact(inspection);

      outputDetected.textContent = detectedText(inspection);
      outputExtensionGuess.textContent = guessText(
        inspection.extensionGuess,
        'No known mapping',
      );
      outputMagicGuess.textContent = guessText(
        inspection.magicGuess,
        'Not detected',
      );
      outputContent.textContent = contentText(inspection);
      outputDimensions.textContent = dimensionsText(inspection);

      if (inspection.disagree && inspection.note) {
        conflictNote.textContent = inspection.note;
        conflictNote.hidden = false;
      } else {
        conflictNote.textContent = '';
        conflictNote.hidden = true;
      }

      const byteCount = inspection.hexPreviewByteCount;
      const total = inspection.size.toLocaleString('en-US');
      if (byteCount === 0) {
        hexMeta.textContent = 'No bytes to preview · hexadecimal';
        hexValue.textContent = '(empty file)';
      } else {
        hexMeta.textContent = inspection.previewTruncated
          ? `First ${byteCount} of ${total} bytes · hexadecimal`
          : `${byteCount === 1 ? '1 byte' : `${byteCount} bytes`} · hexadecimal`;
        hexValue.textContent = inspection.hexPreview;
      }
    }

    function updateControls(): void {
      clearButton.disabled = loadedFile === null && state === 'idle';
    }

    function renderAll(): void {
      renderFileCard();
      renderInspection();
      renderDigest();
      updateControls();
    }

    // --- copy feedback ----------------------------------------------------------

    function resetCopyFeedback(): void {
      if (copyTimer !== null) {
        window.clearTimeout(copyTimer);
        copyTimer = null;
      }
      copyButton.classList.remove('is-copied');
      setButtonLabel(copyButton, 'Copy');
    }

    async function copyDigest(): Promise<void> {
      if (destroyed || state !== 'done' || !sha256) return;
      const copied = await copyText(sha256);
      if (destroyed) return;
      if (!copied) {
        ui.setStatus('Could not copy SHA-256.');
        return;
      }

      ui.setStatus('SHA-256 copied to the clipboard.');
      if (copyTimer !== null) window.clearTimeout(copyTimer);
      copyButton.classList.add('is-copied');
      setButtonLabel(copyButton, 'Copied');
      copyTimer = window.setTimeout(() => {
        copyTimer = null;
        if (destroyed) return;
        copyButton.classList.remove('is-copied');
        setButtonLabel(copyButton, 'Copy');
      }, COPY_FEEDBACK_MS);
    }

    // --- loading -----------------------------------------------------------------

    function resetOutput(): void {
      inspection = null;
      sha256 = null;
      resetCopyFeedback();
    }

    async function loadFile(file: File): Promise<void> {
      if (destroyed) return;
      runSeq += 1;
      const seq = runSeq;

      ui.clearError();
      ui.setStatus('');
      loadedFile = null;
      state = 'idle';
      resetOutput();
      renderAll();

      const sizeGuard = checkHashFileSize(file.size);
      if (!sizeGuard.ok) {
        ui.showError(sizeGuard.error.message);
        return;
      }

      loadedFile = file;
      state = 'queued';
      renderAll();
      ui.setStatus(`Queued ${file.name}.`);

      state = 'working';
      renderAll();
      ui.setStatus(`Reading ${file.name}…`);

      let bytes: Uint8Array;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch {
        if (destroyed || seq !== runSeq) return;
        state = 'error';
        ui.setStatus('');
        ui.showError(`"${file.name}" could not be read.`);
        renderAll();
        return;
      }
      if (destroyed || seq !== runSeq) return;

      inspection = inspectFile(file.name, bytes, file.lastModified);
      renderAll();
      ui.setStatus(`Computing SHA-256 for ${file.name}…`);

      try {
        const digest = await computeSha256(bytes);
        if (destroyed || seq !== runSeq) return;
        sha256 = digest;
        state = 'done';
        renderAll();
        ui.setStatus(`Inspected ${file.name} and computed SHA-256.`);
      } catch (error) {
        if (destroyed || seq !== runSeq) return;
        sha256 = null;
        state = 'error';
        ui.showError(
          error instanceof Error
            ? error.message
            : 'The file could not be hashed.',
        );
        ui.setStatus('');
        renderAll();
      }
    }

    function clearAll(): void {
      runSeq += 1;
      loadedFile = null;
      state = 'idle';
      resetOutput();
      dropzone.reset();
      ui.clearError();
      ui.setStatus('');
      renderAll();
    }

    // --- wiring -------------------------------------------------------------------

    copyButton.addEventListener(
      'click',
      () => {
        void copyDigest();
      },
      { signal },
    );
    clearButton.addEventListener('click', clearAll, { signal });

    renderAll();
    ui.setStatus('');

    return {
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        runSeq += 1;
        abort.abort();
        resetCopyFeedback();
        dropzone.destroy();
        layout.destroy();
        loadedFile = null;
        inspection = null;
        sha256 = null;
        ui.root.remove();
      },
    };
  },
};

export default module;
