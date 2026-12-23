import { copyText } from '../downloads';
import { createDropzone } from '../dropzone';
import {
  createFileToolUi,
  makeBadge,
  makeButton,
  type BadgeTone,
} from '../fileUi';
import {
  DIGEST_ALGORITHMS,
  checkHashFileSize,
  computeDigests,
  matchExpectedHash,
  normalizeExpectedHash,
  type DigestAlgorithm,
  type DigestSet,
} from '../checksum';
import { createTwoPaneLayout } from '../layout';
import { formatBytes } from '../paths';
import type { FileToolModule } from '../types';

type HashState = 'idle' | 'queued' | 'working' | 'done' | 'error';

interface DigestRow {
  algorithm: DigestAlgorithm;
  value: HTMLElement;
  copy: HTMLButtonElement;
}

const COPY_FEEDBACK_MS = 1_400;

const ALGORITHM_SLUG: Record<DigestAlgorithm, string> = {
  'SHA-256': 'sha256',
  'SHA-384': 'sha384',
  'SHA-512': 'sha512',
};

const STATE_PRESENTATION: Record<
  HashState,
  { label: string; tone: BadgeTone }
> = {
  idle: { label: 'No file', tone: 'neutral' },
  queued: { label: 'Queued', tone: 'neutral' },
  working: { label: 'Hashing…', tone: 'info' },
  done: { label: 'Done', tone: 'success' },
  error: { label: 'Error', tone: 'danger' },
};

function heading(text: string): HTMLHeadingElement {
  const element = document.createElement('h2');
  element.className = 'jk-batch-heading';
  element.textContent = text;
  return element;
}

function formatModified(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '—';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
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

function setButtonLabel(button: HTMLButtonElement, text: string): void {
  const last = button.lastChild;
  if (last && last.nodeType === Node.TEXT_NODE) {
    last.textContent = text;
  } else {
    button.appendChild(document.createTextNode(text));
  }
}

const module: FileToolModule = {
  id: 'file-checksum',
  name: 'Checksum Verifier',
  category: 'Files & assets',
  description:
    'Compute SHA-256, SHA-384 and SHA-512 locally and verify an expected hash.',
  keywords: [
    'checksum',
    'hash',
    'sha256',
    'sha384',
    'sha512',
    'verify',
    'integrity',
    'artifact',
    'file',
  ],
  inputDescription: 'One file up to 100 MB.',
  mount(container, context) {
    const abort = new AbortController();
    const { signal } = abort;
    const ui = createFileToolUi(container, { className: 'jk-checksum-tool' });
    const layout = createTwoPaneLayout({
      className: 'jk-checksum-layout',
      inputLabel: 'File',
      outputLabel: 'Digests',
      getSplit: context.getSplit,
      saveSplit: context.saveSplit,
    });
    ui.body.appendChild(layout.element);

    let loadedFile: File | null = null;
    let hashState: HashState = 'idle';
    let digests: DigestSet | null = null;
    let runSeq = 0;
    let destroyed = false;
    const copyTimers = new Map<DigestAlgorithm, number>();

    // --- input pane ---------------------------------------------------------

    const dropzone = createDropzone({
      accept: '',
      multiple: false,
      label: 'Drop any file here',
      hint: 'One file up to 100 MB · hashed locally with Web Crypto, never uploaded',
      onFiles: (files) => {
        const file = files[0];
        if (file) void loadFile(file);
      },
    });

    const emptyInput = document.createElement('p');
    emptyInput.className = 'jk-checksum-empty';
    emptyInput.textContent = 'No file selected yet.';

    const fileCard = document.createElement('section');
    fileCard.className = 'jk-checksum-file';
    fileCard.hidden = true;

    const fileHead = document.createElement('div');
    fileHead.className = 'jk-checksum-file-head';
    const fileName = document.createElement('p');
    fileName.className = 'jk-checksum-file-name';
    const stateBadge = document.createElement('span');
    fileHead.append(fileName, stateBadge);

    const fileMeta = document.createElement('dl');
    fileMeta.className = 'jk-metadata-fields jk-checksum-file-meta';

    fileCard.append(fileHead, fileMeta);

    const clearButton = makeButton('Clear', 'jk-checksum-clear', 'trash');
    clearButton.disabled = true;

    layout.primaryPane.append(
      dropzone.element,
      emptyInput,
      fileCard,
      clearButton,
    );

    // --- output pane --------------------------------------------------------

    const expectedSection = document.createElement('section');
    expectedSection.className = 'jk-checksum-expected-section';

    const expectedField = document.createElement('label');
    expectedField.className = 'jk-field jk-checksum-expected-field';
    const expectedLabel = document.createElement('span');
    expectedLabel.textContent = 'Expected hash (optional)';
    const expectedInput = document.createElement('input');
    expectedInput.type = 'text';
    expectedInput.className = 'jk-checksum-expected';
    expectedInput.placeholder = 'Paste a SHA-256, SHA-384 or SHA-512 hash';
    expectedInput.spellcheck = false;
    expectedInput.autocomplete = 'off';
    expectedInput.autocapitalize = 'off';
    expectedInput.setAttribute('aria-describedby', 'jk-checksum-match-hint');
    expectedField.append(expectedLabel, expectedInput);

    const matchRow = document.createElement('div');
    matchRow.className = 'jk-checksum-match-row';
    const matchBadge = document.createElement('span');
    matchBadge.className = 'jk-checksum-match';
    matchBadge.setAttribute('role', 'status');
    matchBadge.hidden = true;
    const matchHint = document.createElement('p');
    matchHint.className = 'jk-checksum-match-hint';
    matchHint.id = 'jk-checksum-match-hint';
    matchHint.hidden = true;
    matchRow.append(matchBadge, matchHint);

    const expectedNote = document.createElement('p');
    expectedNote.className = 'jk-checksum-note';
    expectedNote.textContent =
      'Whitespace and letter case are ignored when comparing. The expected ' +
      'hash never leaves this page.';

    expectedSection.append(
      heading('Verify expected hash'),
      expectedField,
      matchRow,
      expectedNote,
    );

    const digestsSection = document.createElement('section');
    digestsSection.className = 'jk-checksum-digests-section';
    const digestsList = document.createElement('div');
    digestsList.className = 'jk-checksum-digests';

    const digestRows: DigestRow[] = DIGEST_ALGORITHMS.map((algorithm) => {
      const slug = ALGORITHM_SLUG[algorithm];
      const row = document.createElement('article');
      row.className = 'jk-checksum-digest-row';
      row.dataset.algorithm = algorithm;

      const rowHead = document.createElement('div');
      rowHead.className = 'jk-checksum-digest-head';
      const algorithmLabel = document.createElement('span');
      algorithmLabel.className = 'jk-checksum-digest-label';
      algorithmLabel.textContent = algorithm;
      const copy = makeButton(
        'Copy',
        `jk-checksum-copy jk-checksum-copy-${slug}`,
        'copy',
      );
      copy.dataset.algorithm = algorithm;
      copy.disabled = true;
      rowHead.append(algorithmLabel, copy);

      const value = document.createElement('code');
      value.className = `jk-checksum-digest jk-checksum-digest-${slug}`;
      value.textContent = '—';

      row.append(rowHead, value);
      digestsList.appendChild(row);
      return { algorithm, value, copy };
    });

    digestsSection.append(heading('Digests'), digestsList);

    layout.outputPane.append(expectedSection, digestsSection);

    // --- rendering --------------------------------------------------------------

    function setStateBadge(): void {
      const presentation = STATE_PRESENTATION[hashState];
      stateBadge.className = `jk-badge jk-badge-${presentation.tone} jk-checksum-state`;
      stateBadge.textContent = presentation.label;
    }

    function renderFile(): void {
      if (!loadedFile) {
        emptyInput.hidden = false;
        fileCard.hidden = true;
        fileName.textContent = '';
        fileMeta.replaceChildren();
        setStateBadge();
        return;
      }

      emptyInput.hidden = true;
      fileCard.hidden = false;
      fileName.textContent = loadedFile.name;
      fileName.title = loadedFile.name;
      fileMeta.replaceChildren(
        metaRow('Size', formatBytes(loadedFile.size)),
        metaRow('Last modified', formatModified(loadedFile.lastModified)),
      );
      setStateBadge();
    }

    function placeholderForState(): string {
      if (hashState === 'working' || hashState === 'queued') return 'Computing…';
      if (hashState === 'error') return 'Not computed';
      return '—';
    }

    function renderDigests(): void {
      const placeholder = placeholderForState();
      for (const row of digestRows) {
        const value = digests?.[row.algorithm];
        row.value.textContent = value ?? placeholder;
        row.copy.disabled = !value || hashState !== 'done';
      }
    }

    function showMatch(text: string, tone: BadgeTone): void {
      matchBadge.className = `jk-badge jk-checksum-match jk-badge-${tone}`;
      matchBadge.textContent = text;
      matchBadge.hidden = false;
    }

    function mismatchHint(expected: string): string {
      const normalized = normalizeExpectedHash(expected);
      const length = normalized.length;
      const nonHex = /[^0-9a-f]/.test(normalized);
      if (nonHex) {
        return `${length} character${length === 1 ? '' : 's'}, including characters that are not hexadecimal (0–9, a–f).`;
      }
      if (length === 64) {
        return '64 characters — the length of a SHA-256 hash. Check for a typo or a different file.';
      }
      if (length === 96) {
        return '96 characters — the length of a SHA-384 hash. Check for a typo or a different file.';
      }
      if (length === 128) {
        return '128 characters — the length of a SHA-512 hash. Check for a typo or a different file.';
      }
      return `${length} character${length === 1 ? '' : 's'} — SHA-256 hashes have 64 characters, SHA-384 have 96 and SHA-512 have 128.`;
    }

    function renderMatch(): void {
      const expected = expectedInput.value;
      const normalized = normalizeExpectedHash(expected);
      matchBadge.hidden = true;
      matchBadge.className = 'jk-checksum-match';
      matchBadge.textContent = '';
      matchHint.hidden = true;
      matchHint.textContent = '';

      if (normalized === '') return;

      if (hashState !== 'done' || !digests) {
        showMatch(
          hashState === 'error' ? 'No digests to compare' : 'Waiting for digests',
          'neutral',
        );
        return;
      }

      const result = matchExpectedHash(expected, digests);
      if (result.status === 'empty') return;
      if (result.status === 'match') {
        showMatch(`Matches ${result.algorithm}`, 'success');
        return;
      }

      showMatch('Does not match', 'danger');
      matchHint.textContent = mismatchHint(expected);
      matchHint.hidden = false;
    }

    function updateControls(): void {
      clearButton.disabled = loadedFile === null && hashState === 'idle';
      expectedInput.disabled = destroyed;
    }

    function renderAll(): void {
      renderFile();
      renderDigests();
      renderMatch();
      updateControls();
    }

    // --- copy feedback ----------------------------------------------------------

    function clearCopyTimers(): void {
      for (const timer of copyTimers.values()) window.clearTimeout(timer);
      copyTimers.clear();
      for (const row of digestRows) {
        row.copy.classList.remove('is-copied');
        setButtonLabel(row.copy, 'Copy');
      }
    }

    async function copyDigest(row: DigestRow): Promise<void> {
      if (destroyed || hashState !== 'done' || !digests) return;
      const value = digests[row.algorithm];
      const copied = await copyText(value);
      if (destroyed) return;
      if (!copied) {
        ui.setStatus(`Could not copy ${row.algorithm}.`);
        return;
      }

      ui.setStatus(`${row.algorithm} copied to the clipboard.`);
      const existing = copyTimers.get(row.algorithm);
      if (existing !== undefined) window.clearTimeout(existing);
      row.copy.classList.add('is-copied');
      setButtonLabel(row.copy, 'Copied');
      const timer = window.setTimeout(() => {
        copyTimers.delete(row.algorithm);
        if (destroyed) return;
        row.copy.classList.remove('is-copied');
        setButtonLabel(row.copy, 'Copy');
      }, COPY_FEEDBACK_MS);
      copyTimers.set(row.algorithm, timer);
    }

    // --- loading -----------------------------------------------------------------

    function resetDigests(): void {
      digests = null;
      clearCopyTimers();
    }

    async function loadFile(file: File): Promise<void> {
      if (destroyed) return;
      runSeq += 1;
      const seq = runSeq;

      ui.clearError();
      ui.setStatus('');
      loadedFile = null;
      hashState = 'idle';
      resetDigests();
      renderAll();

      const sizeGuard = checkHashFileSize(file.size);
      if (!sizeGuard.ok) {
        ui.showError(sizeGuard.error.message);
        return;
      }

      loadedFile = file;
      hashState = 'queued';
      renderAll();
      ui.setStatus(`Queued ${file.name}.`);

      hashState = 'working';
      renderAll();
      ui.setStatus(`Reading ${file.name}…`);

      let bytes: Uint8Array;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch {
        if (destroyed || seq !== runSeq) return;
        hashState = 'error';
        ui.setStatus('');
        ui.showError(`"${file.name}" could not be read.`);
        renderAll();
        return;
      }
      if (destroyed || seq !== runSeq) return;

      ui.setStatus('Computing SHA-256, SHA-384 and SHA-512 locally…');
      try {
        const computed = await computeDigests(bytes);
        if (destroyed || seq !== runSeq) return;
        digests = computed;
        hashState = 'done';
        renderAll();
        ui.setStatus(`Computed 3 digests for ${file.name}.`);
      } catch (error) {
        if (destroyed || seq !== runSeq) return;
        digests = null;
        hashState = 'error';
        ui.showError(
          error instanceof Error
            ? error.message
            : 'The digests could not be computed.',
        );
        ui.setStatus('');
        renderAll();
      }
    }

    function clearAll(): void {
      runSeq += 1;
      loadedFile = null;
      hashState = 'idle';
      resetDigests();
      expectedInput.value = '';
      dropzone.reset();
      ui.clearError();
      ui.setStatus('');
      renderAll();
    }

    // --- wiring -------------------------------------------------------------------

    expectedInput.addEventListener('input', renderMatch, { signal });
    clearButton.addEventListener('click', clearAll, { signal });

    for (const row of digestRows) {
      row.copy.addEventListener(
        'click',
        () => {
          void copyDigest(row);
        },
        { signal },
      );
    }

    renderAll();
    ui.setStatus('');

    return {
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        runSeq += 1;
        abort.abort();
        clearCopyTimers();
        dropzone.destroy();
        layout.destroy();
        loadedFile = null;
        digests = null;
        ui.root.remove();
      },
    };
  },
};

export default module;
