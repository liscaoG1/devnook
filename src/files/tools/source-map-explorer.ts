import { copyText, downloadBlob } from '../downloads';
import { checkJsonFile } from '../guards';
import { createDropzone } from '../dropzone';
import {
  createFileToolUi,
  createSortableTable,
  createTableDetail,
  makeBadge,
  makeButton,
  type BadgeTone,
} from '../fileUi';
import { createJsonTaskRunner } from '../jsonTask';
import { formatBytes, sanitizeBaseName } from '../paths';
import {
  filterSources,
  sourceZipEntries,
  type SourceEntry,
  type SourceMapDocument,
} from '../sourceMap';
import type { FileToolModule } from '../types';

type SourceStatusFilter = 'all' | 'embedded' | 'missing';

const STATUS_OPTIONS: ReadonlyArray<{
  value: SourceStatusFilter;
  label: string;
}> = [
  { value: 'all', label: 'All sources' },
  { value: 'embedded', label: 'Embedded content' },
  { value: 'missing', label: 'No content' },
];

function blobFromBytes(bytes: Uint8Array, type: string): Blob {
  return new Blob([bytes as unknown as BlobPart], { type });
}

function statusTone(embedded: boolean): BadgeTone {
  return embedded ? 'success' : 'warning';
}

function statTile(label: string, value: string, detail: string): HTMLElement {
  const tile = document.createElement('article');
  tile.className = 'jk-sourcemap-stat';
  const term = document.createElement('p');
  term.className = 'jk-sourcemap-stat-label';
  term.textContent = label;
  const amount = document.createElement('p');
  amount.className = 'jk-sourcemap-stat-value';
  amount.textContent = value;
  const note = document.createElement('p');
  note.className = 'jk-sourcemap-stat-detail';
  note.textContent = detail;
  tile.append(term, amount, note);
  return tile;
}

function metaItem(label: string, value: string): HTMLSpanElement {
  const item = document.createElement('span');
  item.className = 'jk-sourcemap-meta-item';
  const term = document.createElement('span');
  term.className = 'jk-sourcemap-meta-label';
  term.textContent = label;
  const description = document.createElement('span');
  description.className = 'jk-sourcemap-meta-value';
  description.textContent = value === '' ? '—' : value;
  item.append(term, description);
  return item;
}

function zipFilename(sourceMapName: string): string {
  const base = sanitizeBaseName(sourceMapName, 'source-map')
    .replace(/\.map$/i, '')
    .replace(/\.json$/i, '')
    .trim();
  return `${base || 'source-map'}-sources.zip`;
}

const module: FileToolModule = {
  id: 'source-map-explorer',
  name: 'Source Map Explorer',
  category: 'Files & assets',
  description:
    'Inspect Source Map v3 metadata and recover embedded original sources locally.',
  keywords: [
    'source map',
    'map',
    'sourcescontent',
    'javascript',
    'bundle',
    'debug',
    'webpack',
    'vite',
    'source',
  ],
  inputDescription: 'One Source Map v3 .map JSON file up to 100 MB; up to 2,000 sources.',
  mount(container, context) {
    void context;
    const abort = new AbortController();
    const { signal } = abort;
    const ui = createFileToolUi(container, { className: 'jk-sourcemap-tool' });
    const runner = createJsonTaskRunner();

    let document_: SourceMapDocument | null = null;
    let loadedFileName = '';
    let selectedIndex: number | null = null;
    let loading = false;
    let zipping = false;
    let zipGeneration = 0;
    let loadSeq = 0;
    let destroyed = false;

    // --- loader ---------------------------------------------------------------

    const loader = document.createElement('section');
    loader.className = 'jk-sourcemap-loader';

    const dropzone = createDropzone({
      accept: '.map,application/json',
      multiple: false,
      label: 'Drop a source map here',
      hint: 'One Source Map v3 file up to 100 MB · parsed locally, never uploaded',
      onFiles: (files) => {
        const file = files[0];
        if (file) void loadFile(file);
      },
    });

    const loaderNote = document.createElement('p');
    loaderNote.className = 'jk-sourcemap-loader-note';
    loaderNote.textContent =
      'Usually a .js.map file next to a bundle. Mappings are ignored: only the ' +
      'source paths and embedded sourcesContent are read, never executed.';

    loader.append(dropzone.element, loaderNote);

    // --- workspace ------------------------------------------------------------

    const workspace = document.createElement('section');
    workspace.className = 'jk-sourcemap-workspace';
    workspace.hidden = true;

    const localNote = document.createElement('p');
    localNote.className = 'jk-sourcemap-local';
    localNote.textContent =
      'Parsed locally. Source text is displayed as literal text and is never ' +
      'executed, fetched or rendered as HTML.';

    const meta = document.createElement('div');
    meta.className = 'jk-sourcemap-meta';

    const summaryGrid = document.createElement('div');
    summaryGrid.className = 'jk-sourcemap-summary';

    const noContentNote = document.createElement('p');
    noContentNote.className = 'jk-sourcemap-note';
    noContentNote.setAttribute('role', 'note');
    noContentNote.textContent =
      'This source map has no embedded sourcesContent. Only the source path ' +
      'index is available to inspect.';
    noContentNote.hidden = true;

    const emptyNote = document.createElement('p');
    emptyNote.className = 'jk-sourcemap-empty';
    emptyNote.setAttribute('role', 'status');
    emptyNote.textContent = 'This source map contains no sources.';
    emptyNote.hidden = true;

    const toolbar = document.createElement('div');
    toolbar.className = 'jk-sourcemap-toolbar';

    const searchField = document.createElement('label');
    searchField.className = 'jk-field jk-sourcemap-search-field';
    const searchLabel = document.createElement('span');
    searchLabel.textContent = 'Filter sources';
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'jk-sourcemap-search';
    searchInput.placeholder = 'Source path';
    searchInput.autocomplete = 'off';
    searchField.append(searchLabel, searchInput);

    const statusField = document.createElement('label');
    statusField.className = 'jk-field';
    const statusLabel = document.createElement('span');
    statusLabel.textContent = 'Content';
    const statusSelect = document.createElement('select');
    statusSelect.className = 'jk-field-select';
    for (const option of STATUS_OPTIONS) {
      const element = document.createElement('option');
      element.value = option.value;
      element.textContent = option.label;
      statusSelect.appendChild(element);
    }
    statusField.append(statusLabel, statusSelect);

    const actions = document.createElement('div');
    actions.className = 'jk-sourcemap-actions';
    const zipButton = makeButton('Download .zip', 'jk-sourcemap-zip', 'download');
    const loadAnotherButton = makeButton(
      'Load another',
      'jk-sourcemap-load-another',
      'upload',
    );
    const clearButton = makeButton('Clear', 'jk-sourcemap-clear', 'trash');
    actions.append(zipButton, loadAnotherButton, clearButton);

    toolbar.append(searchField, statusField, actions);

    const countLine = document.createElement('p');
    countLine.className = 'jk-sourcemap-count';
    countLine.setAttribute('aria-live', 'polite');

    const results = document.createElement('div');
    results.className = 'jk-sourcemap-results';

    const tableWrap = document.createElement('div');
    tableWrap.className = 'jk-sourcemap-table-wrap';

    const table = createSortableTable<SourceEntry>({
      caption: 'Sources',
      columns: [
        {
          key: 'path',
          label: 'Source path',
          value: (entry) => entry.path,
          className: 'jk-sourcemap-col-path',
          render: (entry) => {
            const cell = document.createElement('span');
            cell.className = 'jk-sourcemap-path';
            cell.textContent = entry.path === '' ? '(unnamed source)' : entry.path;
            return cell;
          },
        },
        {
          key: 'status',
          label: 'Status',
          value: (entry) => (entry.embedded ? 'embedded' : 'missing'),
          className: 'jk-sourcemap-col-status',
          render: (entry) =>
            makeBadge(
              entry.embedded ? 'Embedded' : 'Missing',
              statusTone(entry.embedded),
            ),
        },
        {
          key: 'size',
          label: 'Size',
          value: (entry) => entry.byteSize,
          className: 'jk-sourcemap-col-size',
          render: (entry) =>
            entry.byteSize === null ? '—' : formatBytes(entry.byteSize),
        },
      ],
      rows: [],
      rowKey: (entry) => String(entry.index),
      emptyMessage: 'No sources match the current filters.',
      onSelect: (entry) => {
        selectedIndex = entry.index;
        detail.setContent(sourceDetail(entry));
      },
    });

    tableWrap.appendChild(table.element);
    const detail = createTableDetail(
      'Source details',
      'Select a source to preview its embedded content.',
    );
    results.append(tableWrap, detail.element);

    workspace.append(
      localNote,
      meta,
      summaryGrid,
      noContentNote,
      emptyNote,
      toolbar,
      countLine,
      results,
    );
    ui.body.append(loader, workspace);

    // --- helpers -----------------------------------------------------------------

    function placeholderMessage(): string {
      if (!document_) return 'Select a source to preview its embedded content.';
      if (document_.sources.length === 0) {
        return 'This source map contains no sources.';
      }
      if (document_.embeddedCount === 0) {
        return 'No embedded source content — only the source path index is available.';
      }
      return 'Select a source to preview its embedded content.';
    }

    function sourceDetail(entry: SourceEntry): HTMLElement {
      const wrapper = document.createElement('div');
      wrapper.className = 'jk-sourcemap-detail';

      const path = document.createElement('p');
      path.className = 'jk-sourcemap-detail-path';
      path.textContent = entry.path === '' ? '(unnamed source)' : entry.path;

      const badges = document.createElement('div');
      badges.className = 'jk-sourcemap-detail-badges';
      badges.append(
        makeBadge(entry.embedded ? 'Embedded' : 'No content', statusTone(entry.embedded)),
        makeBadge(
          entry.byteSize === null ? 'Size unknown' : formatBytes(entry.byteSize),
          'neutral',
        ),
      );

      wrapper.append(path, badges);

      if (entry.embedded && entry.content !== null) {
        const preview = document.createElement('textarea');
        preview.className = 'jk-sourcemap-preview';
        preview.readOnly = true;
        preview.spellcheck = false;
        preview.rows = 14;
        preview.setAttribute(
          'aria-label',
          `Embedded source: ${entry.path === '' ? 'unnamed source' : entry.path}`,
        );
        preview.value = entry.content;

        const buttonRow = document.createElement('div');
        buttonRow.className = 'jk-sourcemap-detail-actions';
        const copyButton = makeButton('Copy source', 'jk-sourcemap-copy', 'copy');
        const downloadButton = makeButton(
          'Download source',
          'jk-sourcemap-download',
          'download',
        );
        buttonRow.append(copyButton, downloadButton);

        copyButton.addEventListener('click', () => {
          const content = entry.content;
          if (content === null || destroyed) return;
          void copyText(content).then((copied) => {
            if (!destroyed) ui.setStatus(copied ? 'Source copied.' : 'Copy failed.');
          });
        });

        downloadButton.addEventListener('click', () => {
          if (destroyed) return;
          const filename = sanitizeBaseName(
            entry.path,
            `source-${entry.index}.txt`,
          );
          downloadBlob(
            new Blob([entry.content ?? ''], { type: 'text/plain;charset=utf-8' }),
            filename,
          );
          ui.setStatus(`Downloaded ${filename}.`);
        });

        wrapper.append(preview, buttonRow);
      } else {
        const missing = document.createElement('p');
        missing.className = 'jk-sourcemap-missing';
        missing.textContent =
          'No embedded source text in this map. Only the source path index is available.';
        wrapper.appendChild(missing);
      }

      return wrapper;
    }

    // --- rendering ---------------------------------------------------------------

    function renderVisibility(): void {
      loader.hidden = document_ !== null;
      workspace.hidden = document_ === null;
    }

    function renderMeta(documentValue: SourceMapDocument): void {
      meta.replaceChildren(
        metaItem('File', documentValue.file ?? ''),
        metaItem('Source root', documentValue.sourceRoot ?? ''),
      );
    }

    function renderSummary(documentValue: SourceMapDocument): void {
      summaryGrid.replaceChildren(
        statTile(
          'Sources',
          documentValue.sources.length.toLocaleString('en-US'),
          `${documentValue.embeddedCount.toLocaleString('en-US')} embedded · ${documentValue.missingCount.toLocaleString('en-US')} missing`,
        ),
        statTile(
          'Embedded',
          documentValue.embeddedCount.toLocaleString('en-US'),
          formatBytes(documentValue.totalEmbeddedBytes),
        ),
        statTile(
          'Missing',
          documentValue.missingCount.toLocaleString('en-US'),
          'No source text',
        ),
        statTile(
          'Names',
          documentValue.namesCount.toLocaleString('en-US'),
          'Mappings ignored',
        ),
      );
    }

    function resetFilters(): void {
      searchInput.value = '';
      statusSelect.value = 'all';
    }

    function applyFilters(): void {
      if (!document_) {
        table.setRows([]);
        countLine.textContent = '';
        return;
      }

      const filtered = filterSources(document_, {
        query: searchInput.value,
        status: statusSelect.value as SourceStatusFilter,
      });
      table.setRows(filtered);

      const total = document_.sources.length;
      countLine.textContent =
        filtered.length === total
          ? `${total.toLocaleString('en-US')} source${total === 1 ? '' : 's'}`
          : `${filtered.length.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} sources`;

      if (
        selectedIndex !== null &&
        !filtered.some((entry) => entry.index === selectedIndex)
      ) {
        selectedIndex = null;
        table.setSelected(null);
        detail.setContent(placeholderMessage());
      }
    }

    function updateControls(): void {
      dropzone.element.classList.toggle('is-disabled', loading);
      loadAnotherButton.disabled = loading;
      clearButton.disabled = loading;

      const hasSources = Boolean(document_ && document_.sources.length > 0);
      searchInput.disabled = loading || !hasSources;
      statusSelect.disabled = loading || !hasSources;
      zipButton.disabled =
        !document_ ||
        document_.embeddedCount === 0 ||
        loading ||
        zipping;
    }

    function setDocument(next: SourceMapDocument, fileName: string): void {
      document_ = next;
      loadedFileName = fileName;
      selectedIndex = null;
      resetFilters();

      renderMeta(next);
      renderSummary(next);
      noContentNote.hidden = !(
        next.sources.length > 0 && next.embeddedCount === 0
      );
      emptyNote.hidden = next.sources.length > 0;
      results.hidden = next.sources.length === 0;
      countLine.hidden = next.sources.length === 0;

      table.setSelected(null);
      detail.setContent(placeholderMessage());
      applyFilters();
      renderVisibility();
      updateControls();
    }

    // --- loading ------------------------------------------------------------------

    async function loadFile(file: File): Promise<void> {
      if (destroyed || loading) return;
      const seq = ++loadSeq;
      ui.clearError();

      const sizeGuard = checkJsonFile(file.size);
      if (!sizeGuard.ok) {
        ui.showError(sizeGuard.error.message);
        return;
      }

      loading = true;
      zipping = false;
      zipGeneration += 1;
      updateControls();
      ui.setStatus(`Reading ${file.name}…`);

      let bytes: Uint8Array;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch {
        if (!destroyed && seq === loadSeq) {
          loading = false;
          updateControls();
          ui.showError('The file could not be read.');
          ui.setStatus('');
        }
        return;
      }
      if (destroyed || seq !== loadSeq) return;

      ui.setStatus('Parsing source map locally…');
      try {
        const parsed = await runner.parseSourceMap(bytes);
        if (destroyed || seq !== loadSeq) return;
        setDocument(parsed, file.name);
        if (parsed.sources.length === 0) {
          ui.setStatus('Source map loaded, but it lists no sources.');
        } else {
          ui.setStatus(
            `Source map loaded: ${parsed.sources.length.toLocaleString('en-US')} source${parsed.sources.length === 1 ? '' : 's'}, ` +
              `${parsed.embeddedCount.toLocaleString('en-US')} embedded.`,
          );
        }
      } catch (error) {
        if (destroyed || seq !== loadSeq) return;
        ui.showError(
          error instanceof Error
            ? error.message
            : 'The source map could not be parsed.',
        );
        ui.setStatus('');
      } finally {
        if (!destroyed && seq === loadSeq) {
          loading = false;
          updateControls();
        }
      }
    }

    async function downloadZip(): Promise<void> {
      if (destroyed || zipping || loading || !document_) return;
      if (document_.embeddedCount === 0) return;

      const seq = loadSeq;
      const current = document_;
      const entries = sourceZipEntries(current);
      if (entries.length === 0) return;
      const filename = zipFilename(loadedFileName);
      const zipToken = ++zipGeneration;

      zipping = true;
      updateControls();
      ui.clearError();
      ui.setStatus('Building ZIP of embedded sources…');

      try {
        const { zipSync } = await import('fflate');
        if (destroyed || seq !== loadSeq || zipToken !== zipGeneration) return;
        const files = Object.fromEntries(
          entries.map((entry) => [entry.path, entry.bytes]),
        ) as Record<string, Uint8Array>;
        const archive = zipSync(files, { level: 6 });
        if (destroyed || seq !== loadSeq || zipToken !== zipGeneration) return;
        downloadBlob(blobFromBytes(archive, 'application/zip'), filename);
        ui.setStatus(
          `Downloaded ${entries.length.toLocaleString('en-US')} embedded source${entries.length === 1 ? '' : 's'} as ${filename}.`,
        );
      } catch (error) {
        if (destroyed || seq !== loadSeq || zipToken !== zipGeneration) return;
        ui.showError(
          error instanceof Error
            ? `Could not create the source ZIP: ${error.message}`
            : 'Could not create the source ZIP.',
        );
        ui.setStatus('');
      } finally {
        if (!destroyed && zipToken === zipGeneration) {
          zipping = false;
          updateControls();
        }
      }
    }

    function clearDocument(): void {
      loadSeq += 1;
      loading = false;
      zipping = false;
      zipGeneration += 1;
      document_ = null;
      loadedFileName = '';
      selectedIndex = null;
      table.setRows([]);
      table.setSelected(null);
      detail.setContent(placeholderMessage());
      summaryGrid.replaceChildren();
      meta.replaceChildren();
      countLine.textContent = '';
      noContentNote.hidden = true;
      emptyNote.hidden = true;
      results.hidden = false;
      countLine.hidden = false;
      resetFilters();
      dropzone.reset();
      renderVisibility();
      updateControls();
      ui.clearError();
      ui.setStatus('');
    }

    // --- wiring -------------------------------------------------------------------

    searchInput.addEventListener('input', applyFilters, { signal });
    statusSelect.addEventListener('change', applyFilters, { signal });

    zipButton.addEventListener('click', () => void downloadZip(), { signal });
    loadAnotherButton.addEventListener(
      'click',
      () => {
        if (!loading) dropzone.open();
      },
      { signal },
    );
    clearButton.addEventListener('click', clearDocument, { signal });

    renderVisibility();
    updateControls();
    ui.setStatus('');

    return {
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loadSeq += 1;
        abort.abort();
        runner.destroy();
        table.destroy();
        dropzone.destroy();
        document_ = null;
        ui.root.remove();
      },
    };
  },
};

export default module;
