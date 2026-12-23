import {
  buildZip,
  extractZipEntries,
  inspectZip,
  type ZipEntryMeta,
} from '../archive';
import { downloadBlob } from '../downloads';
import { createDropzone, type DropzoneHandle } from '../dropzone';
import { createFileToolUi, makeBadge, makeButton } from '../fileUi';
import {
  MAX_ZIP_CREATE_BYTES,
  MAX_ZIP_CREATE_ENTRIES,
  MAX_ZIP_OPEN_BYTES,
  checkSize,
  checkZipCreate,
} from '../guards';
import {
  formatBytes,
  sanitizeBaseName,
  uniqueZipPaths,
} from '../paths';
import type { FileToolModule } from '../types';

type Mode = 'create' | 'open';

interface QueueItem {
  key: number;
  file: File;
}

interface BuiltArchive {
  bytes: Uint8Array;
  entries: ZipEntryMeta[];
}

interface OpenRow {
  meta: ZipEntryMeta;
  row: HTMLTableRowElement;
  checkbox: HTMLInputElement | null;
  download: HTMLButtonElement | null;
  error: HTMLParagraphElement | null;
}

interface StatTile {
  element: HTMLElement;
  value: HTMLParagraphElement;
  detail: HTMLParagraphElement;
}

const DEFAULT_ZIP_NAME = 'archive.zip';

function heading(text: string): HTMLHeadingElement {
  const element = document.createElement('h2');
  element.className = 'jk-batch-heading';
  element.textContent = text;
  return element;
}

function setButtonLabel(button: HTMLButtonElement, text: string): void {
  const last = button.lastChild;
  if (last && last.nodeType === Node.TEXT_NODE) {
    last.textContent = text;
  } else {
    button.appendChild(document.createTextNode(text));
  }
}

function normalizeZipFilename(raw: string): string {
  const base = sanitizeBaseName(raw, DEFAULT_ZIP_NAME).replace(/\.zip$/i, '.zip');
  const withExtension = /\.zip$/.test(base) ? base : `${base}.zip`;
  const normalized = sanitizeBaseName(withExtension, DEFAULT_ZIP_NAME);
  return normalized === '.zip' ? DEFAULT_ZIP_NAME : normalized;
}

function zipStem(name: string): string {
  const base = sanitizeBaseName(name, 'archive');
  const stem = base.replace(/\.zip$/i, '').replace(/[. ]+$/g, '');
  return stem === '' ? 'archive' : stem;
}

function blobFromBytes(bytes: Uint8Array, type: string): Blob {
  return new Blob([bytes as unknown as BlobPart], { type });
}

function methodLabel(method: number): string {
  if (method === 0) return 'Store';
  if (method === 8) return 'Deflate';
  return `Method ${method}`;
}

function formatRatio(
  originalSize: number,
  compressedSize: number,
  ratio: number,
): string {
  if (originalSize <= 0 || compressedSize <= 0 || !Number.isFinite(ratio)) {
    return '—';
  }
  return `${ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(1)}×`;
}

function exactBytes(size: number): string {
  return `${size.toLocaleString('en-US')} byte${size === 1 ? '' : 's'}`;
}

function sizeCell(size: number): HTMLTableCellElement {
  const cell = document.createElement('td');
  cell.className = 'jk-zip-num-cell';
  cell.textContent = formatBytes(size);
  cell.title = exactBytes(size);
  return cell;
}

function setDropzoneDisabled(zone: DropzoneHandle, disabled: boolean): void {
  zone.element.classList.toggle('is-disabled', disabled);
  zone.element.setAttribute('aria-disabled', String(disabled));
  const button = zone.element.querySelector<HTMLButtonElement>(
    '.jk-dropzone-choose',
  );
  if (button) button.disabled = disabled;
}

function createStatTile(label: string): StatTile {
  const element = document.createElement('article');
  element.className = 'jk-zip-stat';
  const term = document.createElement('p');
  term.className = 'jk-zip-stat-label';
  term.textContent = label;
  const value = document.createElement('p');
  value.className = 'jk-zip-stat-value';
  const detail = document.createElement('p');
  detail.className = 'jk-zip-stat-detail';
  element.append(term, value, detail);
  return { element, value, detail };
}

let zipToolInstance = 0;

const module: FileToolModule = {
  id: 'zip-toolkit',
  name: 'ZIP Toolkit',
  category: 'Files & assets',
  description:
    'Create ZIP archives and inspect or extract entries, entirely locally.',
  keywords: [
    'zip',
    'archive',
    'extract',
    'unzip',
    'compress',
    'build',
    'artifact',
    'bundle',
  ],
  inputDescription:
    'Create up to 100 entries / 200 MB; open ZIP up to 200 MB / 1,000 entries.',
  mount(container, context) {
    void context;
    const abort = new AbortController();
    const { signal } = abort;
    const instance = (zipToolInstance += 1);
    const baseId = `jk-zip-tool-${instance}`;

    const ui = createFileToolUi(container, { className: 'jk-zip-tool' });
    let destroyed = false;

    // --- mode tabs -----------------------------------------------------------

    let activeMode: Mode = 'create';
    let createStatus = '';
    let createError = '';
    let openStatus = '';
    let openError = '';

    const modes = document.createElement('div');
    modes.className = 'jk-zip-modes';

    const tablist = document.createElement('div');
    tablist.className = 'jk-zip-tablist';
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', 'ZIP Toolkit mode');

    const createTabId = `${baseId}-tab-create`;
    const openTabId = `${baseId}-tab-open`;
    const createPaneId = `${baseId}-pane-create`;
    const openPaneId = `${baseId}-pane-open`;

    function makeModeTab(
      id: string,
      label: string,
      controls: string,
    ): HTMLButtonElement {
      const button = document.createElement('button');
      button.type = 'button';
      button.id = id;
      button.className = 'jk-zip-tab';
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', controls);
      button.setAttribute('aria-selected', 'false');
      button.tabIndex = -1;
      button.textContent = label;
      return button;
    }

    const createTab = makeModeTab(createTabId, 'Create', createPaneId);
    const openTab = makeModeTab(openTabId, 'Open', openPaneId);
    tablist.append(createTab, openTab);
    modes.appendChild(tablist);
    ui.body.appendChild(modes);

    const createPane = document.createElement('section');
    createPane.className = 'jk-zip-pane';
    createPane.id = createPaneId;
    createPane.setAttribute('role', 'tabpanel');
    createPane.setAttribute('aria-labelledby', createTabId);

    const openPane = document.createElement('section');
    openPane.className = 'jk-zip-pane';
    openPane.id = openPaneId;
    openPane.setAttribute('role', 'tabpanel');
    openPane.setAttribute('aria-labelledby', openTabId);

    ui.body.append(createPane, openPane);

    const modeTabs: ReadonlyArray<{ mode: Mode; button: HTMLButtonElement }> = [
      { mode: 'create', button: createTab },
      { mode: 'open', button: openTab },
    ];

    function syncFeedback(): void {
      ui.clearError();
      if (activeMode === 'create') {
        if (createError !== '') ui.showError(createError);
        ui.setStatus(createStatus);
      } else {
        if (openError !== '') ui.showError(openError);
        ui.setStatus(openStatus);
      }
    }

    function setCreateStatus(text: string): void {
      createStatus = text;
      if (activeMode === 'create') ui.setStatus(text);
    }

    function setCreateError(message: string): void {
      createError = message;
      if (activeMode !== 'create') return;
      if (message === '') ui.clearError();
      else ui.showError(message);
    }

    function clearCreateError(): void {
      setCreateError('');
    }

    function setOpenStatus(text: string): void {
      openStatus = text;
      if (activeMode === 'open') ui.setStatus(text);
    }

    function setOpenError(message: string): void {
      openError = message;
      if (activeMode !== 'open') return;
      if (message === '') ui.clearError();
      else ui.showError(message);
    }

    function clearOpenError(): void {
      setOpenError('');
    }

    function selectMode(mode: Mode, focusTab = false): void {
      if (destroyed) return;
      activeMode = mode;
      const creating = mode === 'create';
      for (const entry of modeTabs) {
        const selected = entry.mode === mode;
        entry.button.setAttribute('aria-selected', String(selected));
        entry.button.tabIndex = selected ? 0 : -1;
      }
      createPane.hidden = !creating;
      openPane.hidden = creating;
      syncFeedback();
      if (focusTab) (creating ? createTab : openTab).focus();
    }

    for (const entry of modeTabs) {
      entry.button.addEventListener(
        'click',
        () => selectMode(entry.mode),
        { signal },
      );
    }

    tablist.addEventListener(
      'keydown',
      (event) => {
        let next: Mode | null = null;
        if (event.key === 'ArrowRight') {
          next = activeMode === 'create' ? 'open' : 'create';
        } else if (event.key === 'ArrowLeft') {
          next = activeMode === 'create' ? 'open' : 'create';
        } else if (event.key === 'Home') {
          next = 'create';
        } else if (event.key === 'End') {
          next = 'open';
        } else {
          return;
        }
        event.preventDefault();
        selectMode(next, true);
      },
      { signal },
    );

    // --- Create mode state ---------------------------------------------------

    let queue: QueueItem[] = [];
    let nextQueueKey = 1;
    let building = false;
    let built: BuiltArchive | null = null;
    let createSeq = 0;

    const createGrid = document.createElement('div');
    createGrid.className = 'jk-zip-create-grid';

    const createInputCard = document.createElement('section');
    createInputCard.className = 'jk-zip-card';

    const createZone = createDropzone({
      accept: '',
      multiple: true,
      label: 'Drop files here to build a ZIP',
      hint: `Up to ${MAX_ZIP_CREATE_ENTRIES} files / ${formatBytes(MAX_ZIP_CREATE_BYTES)} total · archived locally, never uploaded`,
      onFiles: (files) => addCreateFiles(files),
    });

    const createQuota = document.createElement('p');
    createQuota.className = 'jk-zip-quota';

    const createQueueEmpty = document.createElement('p');
    createQueueEmpty.className = 'jk-zip-empty';
    createQueueEmpty.textContent =
      'No files queued yet. Drop files above or choose files to get started.';

    const createQueueList = document.createElement('ul');
    createQueueList.className = 'jk-zip-queue';
    createQueueList.setAttribute('aria-label', 'Queued files');

    createQueueList.addEventListener(
      'click',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const button = target.closest<HTMLButtonElement>(
          'button[data-queue-key]',
        );
        if (!button) return;
        const key = Number(button.dataset.queueKey);
        if (Number.isFinite(key)) removeCreateItem(key);
      },
      { signal },
    );

    const createNameField = document.createElement('label');
    createNameField.className = 'jk-field jk-zip-filename-field';
    const createNameLabel = document.createElement('span');
    createNameLabel.textContent = 'ZIP filename';
    const createNameInput = document.createElement('input');
    createNameInput.type = 'text';
    createNameInput.id = `${baseId}-zip-filename`;
    createNameInput.className = 'jk-zip-filename';
    createNameInput.value = DEFAULT_ZIP_NAME;
    createNameInput.spellcheck = false;
    createNameInput.autocomplete = 'off';
    createNameInput.autocapitalize = 'off';
    createNameField.append(createNameLabel, createNameInput);

    const createActions = document.createElement('div');
    createActions.className = 'jk-zip-actions';
    const createButton = makeButton('Create ZIP', 'jk-zip-primary', 'zip');
    const createClearButton = makeButton('Clear', 'jk-zip-clear', 'trash');
    createButton.disabled = true;
    createActions.append(createButton, createClearButton);

    createInputCard.append(
      heading('Create a ZIP archive'),
      createZone.element,
      createQuota,
      createQueueEmpty,
      createQueueList,
      createNameField,
      createActions,
    );

    const createOutputCard = document.createElement('section');
    createOutputCard.className = 'jk-zip-card';

    const createOutputEmpty = document.createElement('p');
    createOutputEmpty.className = 'jk-zip-empty';
    createOutputEmpty.textContent =
      'Created archive details will appear here with per-entry sizes.';

    const createOutput = document.createElement('div');
    createOutput.className = 'jk-zip-output';
    createOutput.hidden = true;

    const createOutputHead = document.createElement('div');
    createOutputHead.className = 'jk-zip-output-head';
    const createOutputInfo = document.createElement('div');
    createOutputInfo.className = 'jk-zip-output-info';
    const createOutputName = document.createElement('p');
    createOutputName.className = 'jk-zip-output-name';
    const createOutputMeta = document.createElement('p');
    createOutputMeta.className = 'jk-zip-output-meta';
    createOutputInfo.append(createOutputName, createOutputMeta);
    const createDownloadButton = makeButton(
      'Download .zip',
      'jk-zip-download-primary',
      'download',
    );
    createDownloadButton.disabled = true;
    createOutputHead.append(createOutputInfo, createDownloadButton);

    const createTableWrap = document.createElement('div');
    createTableWrap.className = 'jk-zip-table-wrap';

    createOutput.append(createOutputHead, createTableWrap);

    createOutputCard.append(
      heading('Created archive'),
      createOutputEmpty,
      createOutput,
    );

    createGrid.append(createInputCard, createOutputCard);
    createPane.appendChild(createGrid);

    function showCreateError(message: string): void {
      setCreateStatus('');
      setCreateError(message);
    }

    function addCreateFiles(files: File[]): void {
      if (destroyed) return;
      if (building) {
        showCreateError(
          'Wait for the current ZIP to finish, or choose Clear to cancel.',
        );
        return;
      }
      if (files.length === 0) return;

      const prospective = [
        ...queue.map((item) => ({ name: item.file.name, size: item.file.size })),
        ...files.map((file) => ({ name: file.name, size: file.size })),
      ];
      const guard = checkZipCreate(prospective);
      if (!guard.ok) {
        showCreateError(guard.error.message);
        return;
      }

      for (const file of files) {
        queue.push({ key: nextQueueKey, file });
        nextQueueKey += 1;
      }
      built = null;
      clearCreateError();
      renderCreate();
      setCreateStatus(
        `Added ${files.length} file${files.length === 1 ? '' : 's'} to the queue.`,
      );
    }

    function removeCreateItem(key: number): void {
      if (destroyed || building) return;
      const index = queue.findIndex((item) => item.key === key);
      if (index < 0) return;
      const removed = queue.splice(index, 1)[0];
      built = null;
      clearCreateError();
      renderCreate();
      setCreateStatus(
        removed ? `Removed ${removed.file.name} from the queue.` : '',
      );
    }

    function clearCreate(): void {
      if (destroyed) return;
      createSeq += 1;
      building = false;
      queue = [];
      built = null;
      createNameInput.value = DEFAULT_ZIP_NAME;
      createZone.reset();
      clearCreateError();
      setCreateStatus('');
      renderCreate();
    }

    async function createZip(): Promise<void> {
      if (destroyed || building) return;
      if (queue.length === 0) {
        showCreateError('Add at least one file to create a ZIP.');
        return;
      }

      const guard = checkZipCreate(
        queue.map((item) => ({
          name: item.file.name,
          size: item.file.size,
        })),
      );
      if (!guard.ok) {
        showCreateError(guard.error.message);
        return;
      }

      const items = queue.slice();
      const outputName = normalizeZipFilename(createNameInput.value);
      const seq = (createSeq += 1);
      building = true;
      built = null;
      clearCreateError();
      renderCreate();
      setCreateStatus(`Creating ${outputName}…`);

      try {
        const paths = uniqueZipPaths(
          items.map((item) => sanitizeBaseName(item.file.name, 'file')),
        );
        const inputs: Array<{ path: string; bytes: Uint8Array }> = [];

        for (let index = 0; index < items.length; index += 1) {
          const item = items[index];
          setCreateStatus(`Reading ${item.file.name}…`);
          let bytes: Uint8Array;
          try {
            bytes = new Uint8Array(await item.file.arrayBuffer());
          } catch {
            throw new Error(`"${item.file.name}" could not be read.`);
          }
          if (destroyed || seq !== createSeq) return;
          inputs.push({ path: paths[index], bytes });
        }

        setCreateStatus(
          `Compressing ${items.length} file${items.length === 1 ? '' : 's'} into ${outputName}…`,
        );
        const bytes = await buildZip(inputs);
        if (destroyed || seq !== createSeq) return;

        const inspection = inspectZip(bytes);
        if (!inspection.ok) throw new Error(inspection.error.message);

        built = { bytes, entries: inspection.entries };
        building = false;
        renderCreate();
        setCreateStatus(
          `Created ${outputName} with ${inspection.entries.length} entr${
            inspection.entries.length === 1 ? 'y' : 'ies'
          }.`,
        );
      } catch (error) {
        if (destroyed || seq !== createSeq) return;
        building = false;
        built = null;
        setCreateStatus('');
        setCreateError(
          error instanceof Error && error.message
            ? error.message
            : 'The ZIP could not be created.',
        );
        renderCreate();
      }
    }

    function renderCreateQueue(): void {
      const total = queue.reduce((sum, item) => sum + item.file.size, 0);
      createQuota.textContent = `${queue.length} of ${MAX_ZIP_CREATE_ENTRIES} files · ${formatBytes(
        total,
      )} of ${formatBytes(MAX_ZIP_CREATE_BYTES)}`;
      createQueueEmpty.hidden = queue.length > 0;
      createQueueList.hidden = queue.length === 0;
      createQueueList.replaceChildren();

      for (const item of queue) {
        const li = document.createElement('li');
        li.className = 'jk-zip-queue-item';
        li.dataset.queueKey = String(item.key);

        const info = document.createElement('div');
        info.className = 'jk-zip-queue-info';
        const name = document.createElement('span');
        name.className = 'jk-zip-queue-name';
        name.textContent = item.file.name;
        name.title = item.file.name;
        const meta = document.createElement('span');
        meta.className = 'jk-zip-queue-meta';
        meta.textContent = formatBytes(item.file.size);
        meta.title = exactBytes(item.file.size);
        info.append(name, meta);

        const remove = makeButton('Remove', 'jk-zip-remove', 'trash');
        remove.dataset.queueKey = String(item.key);
        remove.setAttribute(
          'aria-label',
          `Remove ${item.file.name} from the queue`,
        );
        remove.disabled = building;

        li.append(info, remove);
        createQueueList.appendChild(li);
      }
    }

    function renderCreateOutput(): void {
      const hasOutput = built !== null;
      createOutput.hidden = !hasOutput;
      createOutputEmpty.hidden = hasOutput;
      createOutputEmpty.textContent = building
        ? 'Creating archive…'
        : 'Created archive details will appear here with per-entry sizes.';
      createDownloadButton.disabled = !hasOutput;

      if (!built) {
        createOutputName.textContent = '';
        createOutputMeta.textContent = '';
        createTableWrap.replaceChildren();
        return;
      }

      const archiveName = normalizeZipFilename(createNameInput.value);
      createOutputName.textContent = archiveName;
      createOutputMeta.textContent = `${built.entries.length} entr${
        built.entries.length === 1 ? 'y' : 'ies'
      } · ${formatBytes(built.bytes.length)} (${exactBytes(built.bytes.length)})`;

      const table = document.createElement('table');
      table.className = 'jk-zip-table';
      const caption = document.createElement('caption');
      caption.className = 'jk-table-caption';
      caption.textContent = 'ZIP contents';
      const thead = document.createElement('thead');
      const headRow = document.createElement('tr');
      for (const label of ['Entry', 'Original', 'Compressed', 'Ratio']) {
        const th = document.createElement('th');
        th.scope = 'col';
        th.textContent = label;
        headRow.appendChild(th);
      }
      thead.appendChild(headRow);

      const tbody = document.createElement('tbody');
      for (const entry of built.entries) {
        const tr = document.createElement('tr');
        const nameCell = document.createElement('td');
        nameCell.className = 'jk-zip-entry-cell';
        const nameText = document.createElement('span');
        nameText.className = 'jk-zip-entry-name';
        nameText.textContent = entry.name;
        nameCell.appendChild(nameText);
        if (entry.directory) {
          nameCell.append(' ', makeBadge('Folder', 'neutral'));
        }

        const ratioCell = document.createElement('td');
        ratioCell.className = 'jk-zip-num-cell';
        ratioCell.textContent = formatRatio(
          entry.originalSize,
          entry.compressedSize,
          entry.ratio,
        );

        tr.append(
          nameCell,
          sizeCell(entry.originalSize),
          sizeCell(entry.compressedSize),
          ratioCell,
        );
        tbody.appendChild(tr);
      }

      table.append(caption, thead, tbody);
      createTableWrap.replaceChildren(table);
    }

    function renderCreate(): void {
      renderCreateQueue();
      setButtonLabel(createButton, building ? 'Creating…' : 'Create ZIP');
      createButton.disabled = queue.length === 0 || building;
      createNameInput.disabled = building;
      setDropzoneDisabled(createZone, building);
      renderCreateOutput();
    }

    createButton.addEventListener(
      'click',
      () => {
        void createZip();
      },
      { signal },
    );
    createClearButton.addEventListener('click', clearCreate, { signal });
    createNameInput.addEventListener(
      'input',
      () => {
        if (built) {
          createOutputName.textContent = normalizeZipFilename(
            createNameInput.value,
          );
        }
      },
      { signal },
    );
    createDownloadButton.addEventListener(
      'click',
      () => {
        if (destroyed || !built) return;
        const zipName = normalizeZipFilename(createNameInput.value);
        downloadBlob(blobFromBytes(built.bytes, 'application/zip'), zipName);
        setCreateStatus(`Downloaded ${zipName}.`);
      },
      { signal },
    );

    // --- Open mode state -----------------------------------------------------

    let openName = '';
    let openBytes: Uint8Array | null = null;
    let openEntries: ZipEntryMeta[] | null = null;
    let openSelected = new Set<string>();
    let openRows = new Map<string, OpenRow>();
    let openLoading = false;
    let openBusy = false;
    let openSeq = 0;

    const openGrid = document.createElement('div');
    openGrid.className = 'jk-zip-open-grid';

    const openInputCard = document.createElement('section');
    openInputCard.className = 'jk-zip-card';

    const openDropzone = createDropzone({
      accept: '.zip,application/zip',
      multiple: false,
      label: 'Drop a .zip archive here',
      hint: `One ZIP up to ${formatBytes(MAX_ZIP_OPEN_BYTES)} · inspected and extracted locally, never uploaded`,
      onFiles: (files) => {
        const file = files[0];
        if (!file) return;
        if (openLoading || openBusy) {
          setOpenStatus('');
          setOpenError(
            'Wait for the current archive operation to finish, or choose Clear.',
          );
          return;
        }
        void loadOpenFile(file);
      },
    });

    const openNote = document.createElement('p');
    openNote.className = 'jk-zip-note';
    openNote.textContent =
      'Archives are validated in memory before extraction. Encrypted, multi-disk and ZIP64 archives are rejected, and entry names are shown as plain text.';

    const openActions = document.createElement('div');
    openActions.className = 'jk-zip-actions';
    const openClearButton = makeButton('Clear', 'jk-zip-open-clear', 'trash');
    openActions.appendChild(openClearButton);

    openInputCard.append(
      heading('Open a ZIP archive'),
      openDropzone.element,
      openNote,
      openActions,
    );

    const openOutputCard = document.createElement('section');
    openOutputCard.className = 'jk-zip-card jk-zip-open-output';

    const openPlaceholder = document.createElement('p');
    openPlaceholder.className = 'jk-zip-empty';
    const defaultOpenPlaceholder =
      'Drop a .zip archive to list its entries and extract downloads locally.';
    openPlaceholder.textContent = defaultOpenPlaceholder;

    const openResults = document.createElement('div');
    openResults.className = 'jk-zip-open-results';
    openResults.hidden = true;

    const openNameEl = document.createElement('p');
    openNameEl.className = 'jk-zip-open-name';

    const openSummary = document.createElement('div');
    openSummary.className = 'jk-zip-summary';
    const archiveSizeTile = createStatTile('Archive size');
    const entriesTile = createStatTile('Entries');
    const originalTile = createStatTile('Original total');
    const compressedTile = createStatTile('Compressed total');
    openSummary.append(
      archiveSizeTile.element,
      entriesTile.element,
      originalTile.element,
      compressedTile.element,
    );

    const openEmptyEntries = document.createElement('p');
    openEmptyEntries.className = 'jk-zip-empty jk-zip-open-empty';
    openEmptyEntries.textContent = 'This ZIP archive has no entries.';
    openEmptyEntries.hidden = true;

    const openTableSection = document.createElement('section');
    openTableSection.className = 'jk-zip-table-section';

    const openEntriesHead = document.createElement('div');
    openEntriesHead.className = 'jk-zip-entries-head';
    const openSelectedCount = document.createElement('span');
    openSelectedCount.className = 'jk-zip-selected-count';
    openSelectedCount.textContent = '0 selected';
    const openBulkButton = makeButton(
      'Download selected (.zip)',
      'jk-zip-bulk-download',
      'download',
    );
    openBulkButton.disabled = true;
    openEntriesHead.append(
      heading('Entries'),
      openSelectedCount,
      openBulkButton,
    );

    const openTableWrap = document.createElement('div');
    openTableWrap.className = 'jk-zip-table-wrap';

    openTableSection.append(openEntriesHead, openTableWrap);

    openResults.append(
      openNameEl,
      openSummary,
      openEmptyEntries,
      openTableSection,
    );
    openOutputCard.append(openPlaceholder, openResults);

    openGrid.append(openInputCard, openOutputCard);
    openPane.appendChild(openGrid);

    function findOpenEntry(name: string): ZipEntryMeta | null {
      if (!openEntries) return null;
      const entry = openEntries.find((candidate) => candidate.name === name);
      return entry ?? null;
    }

    function setOpenEntryError(name: string, message: string): void {
      const row = openRows.get(name);
      if (!row || !row.error) return;
      row.error.textContent = message;
      row.error.hidden = false;
    }

    function clearOpenEntryError(name: string): void {
      const row = openRows.get(name);
      if (!row || !row.error) return;
      row.error.textContent = '';
      row.error.hidden = true;
    }

    function clearAllOpenEntryErrors(): void {
      for (const row of openRows.values()) {
        if (!row.error) continue;
        row.error.textContent = '';
        row.error.hidden = true;
      }
    }

    function renderOpenControls(): void {
      if (destroyed) return;
      const locked = openLoading || openBusy;
      setDropzoneDisabled(openDropzone, locked);
      openResults.setAttribute('aria-busy', String(locked));
      openTableWrap.setAttribute('aria-busy', String(openBusy));

      for (const row of openRows.values()) {
        if (row.checkbox) row.checkbox.disabled = locked;
        if (row.download) row.download.disabled = locked;
      }

      const selectedCount = openSelected.size;
      openSelectedCount.textContent = `${selectedCount} selected`;
      openBulkButton.disabled =
        locked ||
        selectedCount === 0 ||
        openEntries === null ||
        openEntries.length === 0;
    }

    function buildOpenTable(entries: ZipEntryMeta[]): void {
      openRows = new Map();

      const table = document.createElement('table');
      table.className = 'jk-zip-table';

      const caption = document.createElement('caption');
      caption.className = 'jk-table-caption';
      caption.textContent = 'Archive entries';

      const thead = document.createElement('thead');
      const headRow = document.createElement('tr');
      const headers: ReadonlyArray<{ label: string; className?: string }> = [
        { label: 'Select', className: 'jk-zip-select-col' },
        { label: 'Entry' },
        { label: 'Method' },
        { label: 'Original', className: 'jk-zip-num-cell' },
        { label: 'Compressed', className: 'jk-zip-num-cell' },
        { label: 'Ratio', className: 'jk-zip-num-cell' },
        { label: 'Action' },
      ];
      for (const header of headers) {
        const th = document.createElement('th');
        th.scope = 'col';
        if (header.className) th.className = header.className;
        th.textContent = header.label;
        headRow.appendChild(th);
      }
      thead.appendChild(headRow);

      const tbody = document.createElement('tbody');
      for (const entry of entries) {
        const tr = document.createElement('tr');
        if (openSelected.has(entry.name)) tr.classList.add('is-selected');

        const rowState: OpenRow = {
          meta: entry,
          row: tr,
          checkbox: null,
          download: null,
          error: null,
        };

        const selectCell = document.createElement('td');
        selectCell.className = 'jk-zip-select-col';
        if (entry.directory) {
          selectCell.textContent = '—';
        } else {
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.className = 'jk-zip-entry-check';
          checkbox.checked = openSelected.has(entry.name);
          checkbox.setAttribute(
            'aria-label',
            `Select ${entry.name}`,
          );
          checkbox.addEventListener(
            'change',
            () => {
              if (checkbox.checked) openSelected.add(entry.name);
              else openSelected.delete(entry.name);
              tr.classList.toggle('is-selected', checkbox.checked);
              renderOpenControls();
            },
            { signal },
          );
          selectCell.appendChild(checkbox);
          rowState.checkbox = checkbox;
        }

        const nameCell = document.createElement('td');
        nameCell.className = 'jk-zip-entry-cell';
        const nameText = document.createElement('span');
        nameText.className = 'jk-zip-entry-name';
        nameText.textContent = entry.name;
        nameCell.appendChild(nameText);
        if (entry.directory) {
          nameCell.append(' ', makeBadge('Folder', 'neutral'));
        }

        const methodCell = document.createElement('td');
        methodCell.appendChild(
          makeBadge(
            methodLabel(entry.method),
            entry.method === 8 ? 'info' : 'neutral',
          ),
        );

        const ratioCell = document.createElement('td');
        ratioCell.className = 'jk-zip-num-cell';
        ratioCell.textContent = formatRatio(
          entry.originalSize,
          entry.compressedSize,
          entry.ratio,
        );

        const actionCell = document.createElement('td');
        actionCell.className = 'jk-zip-action-cell';
        if (entry.directory) {
          actionCell.textContent = '—';
        } else {
          const actionWrap = document.createElement('div');
          actionWrap.className = 'jk-zip-entry-actions';
          const download = makeButton(
            'Download',
            'jk-zip-entry-download',
            'download',
          );
          download.setAttribute('aria-label', `Download ${entry.name}`);
          download.addEventListener(
            'click',
            () => {
              void downloadOpenEntry(entry.name);
            },
            { signal },
          );
          const error = document.createElement('p');
          error.className = 'jk-zip-entry-error';
          error.setAttribute('role', 'alert');
          error.hidden = true;
          actionWrap.append(download, error);
          actionCell.appendChild(actionWrap);
          rowState.download = download;
          rowState.error = error;
        }

        tr.append(
          selectCell,
          nameCell,
          methodCell,
          sizeCell(entry.originalSize),
          sizeCell(entry.compressedSize),
          ratioCell,
          actionCell,
        );
        tbody.appendChild(tr);
        openRows.set(entry.name, rowState);
      }

      table.append(caption, thead, tbody);
      openTableWrap.replaceChildren(table);
    }

    function clearOpenData(): void {
      openBytes = null;
      openName = '';
      openEntries = null;
      openSelected = new Set();
      openRows = new Map();
      openTableWrap.replaceChildren();
    }

    function renderOpen(): void {
      if (openEntries === null || openBytes === null) {
        openResults.hidden = true;
        openPlaceholder.hidden = false;
        openPlaceholder.textContent = openLoading
          ? 'Reading archive…'
          : defaultOpenPlaceholder;
        openTableSection.hidden = true;
        renderOpenControls();
        return;
      }

      openPlaceholder.hidden = true;
      openResults.hidden = false;

      const entries = openEntries;
      const bytes = openBytes;
      const fileCount = entries.filter((entry) => !entry.directory).length;
      const folderCount = entries.length - fileCount;
      const totalOriginal = entries.reduce(
        (sum, entry) => sum + entry.originalSize,
        0,
      );
      const totalCompressed = entries.reduce(
        (sum, entry) => sum + entry.compressedSize,
        0,
      );

      openNameEl.textContent = openName;
      openNameEl.title = openName;

      archiveSizeTile.value.textContent = formatBytes(bytes.length);
      archiveSizeTile.detail.textContent = exactBytes(bytes.length);
      entriesTile.value.textContent = entries.length.toLocaleString('en-US');
      entriesTile.detail.textContent =
        folderCount > 0
          ? `${fileCount} file${fileCount === 1 ? '' : 's'} · ${folderCount} folder${folderCount === 1 ? '' : 's'}`
          : `${fileCount} file${fileCount === 1 ? '' : 's'}`;
      originalTile.value.textContent = formatBytes(totalOriginal);
      originalTile.detail.textContent = `${exactBytes(totalOriginal)} uncompressed`;
      compressedTile.value.textContent = formatBytes(totalCompressed);
      compressedTile.detail.textContent = `${exactBytes(totalCompressed)} compressed`;

      const empty = entries.length === 0;
      openEmptyEntries.hidden = !empty;
      openTableSection.hidden = empty;
      if (empty) {
        openTableWrap.replaceChildren();
        openRows = new Map();
      } else {
        buildOpenTable(entries);
      }
      renderOpenControls();
    }

    function clearOpen(): void {
      if (destroyed) return;
      openSeq += 1;
      openLoading = false;
      openBusy = false;
      clearOpenData();
      openDropzone.reset();
      clearOpenError();
      setOpenStatus('');
      renderOpen();
    }

    async function loadOpenFile(file: File): Promise<void> {
      if (destroyed || openLoading || openBusy) return;
      const seq = (openSeq += 1);
      openLoading = true;
      openBusy = false;
      clearOpenData();
      clearOpenError();
      setOpenStatus(`Reading ${file.name}…`);
      renderOpen();

      const sizeGuard = checkSize(
        file.size,
        MAX_ZIP_OPEN_BYTES,
        'The ZIP file',
      );
      if (!sizeGuard.ok) {
        if (destroyed || seq !== openSeq) return;
        openLoading = false;
        setOpenStatus('');
        setOpenError(sizeGuard.error.message);
        renderOpen();
        return;
      }

      let bytes: Uint8Array;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch {
        if (destroyed || seq !== openSeq) return;
        openLoading = false;
        setOpenStatus('');
        setOpenError(`"${file.name}" could not be read.`);
        renderOpen();
        return;
      }
      if (destroyed || seq !== openSeq) return;

      const inspection = inspectZip(bytes);
      openLoading = false;
      if (!inspection.ok) {
        clearOpenData();
        setOpenStatus('');
        setOpenError(inspection.error.message);
        renderOpen();
        return;
      }

      openBytes = bytes;
      openName = file.name;
      openEntries = inspection.entries;
      openSelected = new Set();
      clearOpenError();
      renderOpen();

      const count = inspection.entries.length;
      setOpenStatus(
        count === 0
          ? `Opened ${file.name}: this archive has no entries.`
          : `Opened ${file.name}: ${count} entr${count === 1 ? 'y' : 'ies'}.`,
      );
    }

    async function downloadOpenEntry(name: string): Promise<void> {
      if (
        destroyed ||
        openLoading ||
        openBusy ||
        !openBytes ||
        !openEntries
      ) {
        return;
      }
      const entry = findOpenEntry(name);
      if (!entry || entry.directory) return;

      const bytes = openBytes;
      const seq = openSeq;
      openBusy = true;
      clearOpenError();
      clearOpenEntryError(name);
      setOpenStatus(`Extracting "${name}"…`);
      renderOpenControls();

      try {
        const extracted = await extractZipEntries(bytes, [name]);
        if (destroyed || seq !== openSeq) return;
        const data = extracted.get(name);
        if (!data) {
          throw new Error(`Could not extract "${name}" from the ZIP.`);
        }
        const filename = sanitizeBaseName(name, 'entry');
        downloadBlob(blobFromBytes(data, 'application/octet-stream'), filename);
        setOpenStatus(`Downloaded "${name}" (${formatBytes(data.length)}).`);
      } catch (error) {
        if (destroyed || seq !== openSeq) return;
        const message =
          error instanceof Error && error.message
            ? error.message
            : `Could not extract "${name}".`;
        setOpenStatus('');
        setOpenEntryError(name, message);
      } finally {
        if (!destroyed && seq === openSeq) {
          openBusy = false;
          renderOpenControls();
        }
      }
    }

    async function downloadSelectedZip(): Promise<void> {
      if (
        destroyed ||
        openLoading ||
        openBusy ||
        !openBytes ||
        !openEntries
      ) {
        return;
      }
      const archiveBytes = openBytes;
      const selectedEntries = openEntries.filter(
        (entry) => !entry.directory && openSelected.has(entry.name),
      );
      if (selectedEntries.length === 0) return;

      const guard = checkZipCreate(
        selectedEntries.map((entry) => ({
          name: entry.name,
          size: entry.originalSize,
        })),
      );
      if (!guard.ok) {
        setOpenStatus('');
        setOpenError(guard.error.message);
        return;
      }

      const names = selectedEntries.map((entry) => entry.name);
      const filename = `${zipStem(openName)}-selected.zip`;
      const seq = openSeq;
      openBusy = true;
      clearOpenError();
      clearAllOpenEntryErrors();
      setOpenStatus(
        `Extracting ${names.length} selected entr${names.length === 1 ? 'y' : 'ies'}…`,
      );
      renderOpenControls();

      try {
        const extracted = await extractZipEntries(archiveBytes, names);
        if (destroyed || seq !== openSeq) return;
        const paths = uniqueZipPaths(names);
        const files = names.map((name, index) => {
          const data = extracted.get(name);
          if (!data) {
            throw new Error(`Could not extract "${name}" from the ZIP.`);
          }
          return { path: paths[index], bytes: data };
        });
        const rebuilt = await buildZip(files);
        if (destroyed || seq !== openSeq) return;
        downloadBlob(
          blobFromBytes(rebuilt, 'application/zip'),
          filename,
        );
        setOpenStatus(
          `Downloaded ${names.length} selected entr${names.length === 1 ? 'y' : 'ies'} as ${filename}.`,
        );
      } catch (error) {
        if (destroyed || seq !== openSeq) return;
        setOpenStatus('');
        setOpenError(
          error instanceof Error && error.message
            ? error.message
            : 'The selected entries could not be zipped.',
        );
      } finally {
        if (!destroyed && seq === openSeq) {
          openBusy = false;
          renderOpenControls();
        }
      }
    }

    openBulkButton.addEventListener(
      'click',
      () => {
        void downloadSelectedZip();
      },
      { signal },
    );
    openClearButton.addEventListener('click', clearOpen, { signal });

    // --- initial render ------------------------------------------------------

    renderCreate();
    renderOpen();
    selectMode('create');

    return {
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        createSeq += 1;
        openSeq += 1;
        abort.abort();
        createZone.destroy();
        openDropzone.destroy();
        queue = [];
        built = null;
        clearOpenData();
        ui.root.remove();
      },
    };
  },
};

export default module;
