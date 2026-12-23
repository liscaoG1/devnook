import { checkJsonFile } from '../guards';
import type {
  HarDocument,
  HarEntrySummary,
  HarFilter,
  HarHeader,
  HarSummary,
} from '../har';
import { filterHar } from '../har';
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
import { formatBytes } from '../paths';
import type { FileToolModule } from '../types';

type StatusClass = NonNullable<HarFilter['statusClass']>;

const STATUS_OPTIONS: ReadonlyArray<{ value: StatusClass; label: string }> = [
  { value: 'all', label: 'All statuses' },
  { value: '1xx', label: '1xx · Informational' },
  { value: '2xx', label: '2xx · Success' },
  { value: '3xx', label: '3xx · Redirect' },
  { value: '4xx', label: '4xx · Client error' },
  { value: '5xx', label: '5xx · Server error' },
  { value: 'failed', label: 'Failed / no response' },
];

function heading(text: string): HTMLHeadingElement {
  const element = document.createElement('h2');
  element.className = 'jk-batch-heading';
  element.textContent = text;
  return element;
}

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 ms';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes}m ${seconds}s`;
}

function statusTone(status: number): BadgeTone {
  if (status >= 200 && status < 300) return 'success';
  if (status >= 300 && status < 400) return 'info';
  if (status >= 400 && status < 500) return 'warning';
  if (status >= 500 || status === 0) return 'danger';
  return 'neutral';
}

function statusText(entry: HarEntrySummary): string {
  if (entry.status === 0) return 'Failed';
  return entry.statusText
    ? `${entry.status} ${entry.statusText}`
    : String(entry.status);
}

function statTile(label: string, value: string, detail: string): HTMLElement {
  const tile = document.createElement('article');
  tile.className = 'jk-har-stat';
  const term = document.createElement('p');
  term.className = 'jk-har-stat-label';
  term.textContent = label;
  const amount = document.createElement('p');
  amount.className = 'jk-har-stat-value';
  amount.textContent = value;
  const note = document.createElement('p');
  note.className = 'jk-har-stat-detail';
  note.textContent = detail;
  tile.append(term, amount, note);
  return tile;
}

function detailRow(term: string, value: string): HTMLDivElement {
  const row = document.createElement('div');
  const name = document.createElement('dt');
  name.textContent = term;
  const description = document.createElement('dd');
  description.textContent = value === '' ? '—' : value;
  row.append(name, description);
  return row;
}

function headersBlock(headers: readonly HarHeader[]): HTMLElement | null {
  if (headers.length === 0) return null;
  const list = document.createElement('dl');
  list.className = 'jk-har-headers';
  for (const header of headers) {
    const row = document.createElement('div');
    const name = document.createElement('dt');
    name.textContent = header.name;
    const value = document.createElement('dd');
    value.textContent = header.value === '' ? '—' : header.value;
    row.append(name, value);
    list.appendChild(row);
  }
  return list;
}

function detailsSection(
  title: string,
  content: Node | null,
  open = false,
): HTMLDetailsElement {
  const details = document.createElement('details');
  details.className = 'jk-har-detail-section';
  details.open = open;
  const summary = document.createElement('summary');
  summary.textContent = title;
  details.appendChild(summary);
  if (content) details.appendChild(content);
  else {
    const empty = document.createElement('p');
    empty.className = 'jk-har-detail-empty';
    empty.textContent = 'None recorded.';
    details.appendChild(empty);
  }
  return details;
}

function timingBlock(entry: HarEntrySummary): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'jk-har-timings';
  const max = Math.max(...entry.timings.map((timing) => timing.ms), 1);

  for (const timing of entry.timings) {
    const row = document.createElement('div');
    row.className = 'jk-har-timing';
    const label = document.createElement('span');
    label.className = 'jk-har-timing-label';
    label.textContent = timing.label;
    const track = document.createElement('span');
    track.className = 'jk-har-timing-track';
    const bar = document.createElement('span');
    bar.className = 'jk-har-timing-bar';
    bar.style.width = `${Math.max(2, Math.round((timing.ms / max) * 100))}%`;
    track.appendChild(bar);
    const value = document.createElement('span');
    value.className = 'jk-har-timing-value';
    value.textContent = formatDuration(timing.ms);
    row.append(label, track, value);
    wrapper.appendChild(row);
  }

  return wrapper;
}

function entryDetail(entry: HarEntrySummary): DocumentFragment {
  const fragment = document.createDocumentFragment();

  const head = document.createElement('div');
  head.className = 'jk-har-detail-head';
  head.append(
    makeBadge(entry.method, 'info'),
    makeBadge(statusText(entry), statusTone(entry.status)),
  );
  if (entry.type) head.appendChild(makeBadge(entry.type, 'neutral'));

  const url = document.createElement('p');
  url.className = 'jk-har-detail-url';
  url.textContent = entry.url === '' ? '(unparsed URL)' : entry.url;

  const overview = document.createElement('dl');
  overview.className = 'jk-metadata-fields';
  overview.append(
    detailRow('Started', entry.startedDateTime),
    detailRow('Domain', entry.domain),
    detailRow('MIME type', entry.mimeType),
    detailRow('Request body', formatBytes(entry.requestBodySize)),
    detailRow('Response body', formatBytes(entry.responseBodySize)),
    detailRow('Decoded content', formatBytes(entry.contentSize)),
    detailRow('Total time', formatDuration(entry.timeMs)),
    detailRow('Cache', entry.cache),
    detailRow('Redirect', entry.redirectUrl),
  );

  fragment.append(head, url, overview);

  if (entry.queryParams.length > 0) {
    const params = document.createElement('dl');
    params.className = 'jk-har-headers';
    for (const param of entry.queryParams) {
      const row = document.createElement('div');
      const name = document.createElement('dt');
      name.textContent = param.name;
      const value = document.createElement('dd');
      value.textContent = param.value === '' ? '—' : param.value;
      row.append(name, value);
      params.appendChild(row);
    }
    fragment.appendChild(
      detailsSection(`Query parameters (${entry.queryParams.length})`, params, true),
    );
  }

  fragment.append(
    detailsSection(
      `Request headers (${entry.requestHeaders.length})`,
      headersBlock(entry.requestHeaders),
    ),
    detailsSection(
      `Response headers (${entry.responseHeaders.length})`,
      headersBlock(entry.responseHeaders),
    ),
  );

  if (entry.timings.length > 0) {
    fragment.appendChild(
      detailsSection('Timings', timingBlock(entry), true),
    );
  }

  return fragment;
}

const module: FileToolModule = {
  id: 'har-analyzer',
  name: 'HAR Analyzer',
  category: 'Files & assets',
  description:
    'Inspect HAR request summaries, headers, sizes and timings locally.',
  keywords: [
    'har',
    'http archive',
    'network',
    'devtools',
    'requests',
    'headers',
    'timings',
    'debug',
    'performance',
  ],
  inputDescription: 'One HAR v1.2 JSON file up to 100 MB; up to 10,000 entries.',
  mount(container, context) {
    void context;
    const abort = new AbortController();
    const { signal } = abort;
    const ui = createFileToolUi(container, { className: 'jk-har-tool' });
    const runner = createJsonTaskRunner();

    let document_: HarDocument | null = null;
    let selectedIndex: number | null = null;
    let loading = false;
    let loadSeq = 0;
    let destroyed = false;

    // --- loader ---------------------------------------------------------------

    const loader = document.createElement('section');
    loader.className = 'jk-har-loader';

    const dropzone = createDropzone({
      accept: '.har,.json,application/json',
      multiple: false,
      label: 'Drop a HAR file here',
      hint: 'One HAR 1.2 capture up to 100 MB · parsed locally, never uploaded',
      onFiles: (files) => {
        const file = files[0];
        if (file) void loadFile(file);
      },
    });

    const loaderNote = document.createElement('p');
    loaderNote.className = 'jk-har-loader-note';
    loaderNote.textContent =
      'In DevTools: Network → right-click a request → Save all as HAR. ' +
      'Only request summaries are read; response bodies are never displayed.';

    loader.append(dropzone.element, loaderNote);

    // --- workspace ------------------------------------------------------------

    const workspace = document.createElement('section');
    workspace.className = 'jk-har-workspace';
    workspace.hidden = true;

    const warning = document.createElement('div');
    warning.className = 'jk-har-warning';
    warning.setAttribute('role', 'note');
    warning.textContent =
      'HAR files often contain cookies, auth tokens and personal data. ' +
      'Everything stays on this device.';

    const summaryGrid = document.createElement('div');
    summaryGrid.className = 'jk-har-summary';

    const toolbar = document.createElement('div');
    toolbar.className = 'jk-har-toolbar';

    const searchField = document.createElement('label');
    searchField.className = 'jk-field jk-har-search-field';
    const searchLabel = document.createElement('span');
    searchLabel.textContent = 'Filter requests';
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'jk-har-search';
    searchInput.placeholder = 'URL, domain, status or type';
    searchInput.autocomplete = 'off';
    searchField.append(searchLabel, searchInput);

    const methodField = document.createElement('label');
    methodField.className = 'jk-field';
    const methodLabel = document.createElement('span');
    methodLabel.textContent = 'Method';
    const methodSelect = document.createElement('select');
    methodSelect.className = 'jk-field-select';
    methodField.append(methodLabel, methodSelect);

    const statusField = document.createElement('label');
    statusField.className = 'jk-field';
    const statusLabel = document.createElement('span');
    statusLabel.textContent = 'Status';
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
    actions.className = 'jk-har-actions';
    const loadAnotherButton = makeButton('Load another', 'jk-har-load-another', 'upload');
    const clearButton = makeButton('Clear', 'jk-har-clear', 'trash');
    actions.append(loadAnotherButton, clearButton);

    toolbar.append(searchField, methodField, statusField, actions);

    const countLine = document.createElement('p');
    countLine.className = 'jk-har-count';
    countLine.setAttribute('aria-live', 'polite');

    const results = document.createElement('div');
    results.className = 'jk-har-results';

    const tableWrap = document.createElement('div');
    tableWrap.className = 'jk-har-table-wrap';

    const table = createSortableTable<HarEntrySummary>({
      caption: 'Requests',
      columns: [
        {
          key: 'url',
          label: 'URL',
          value: (entry) => entry.url,
          className: 'jk-har-col-url',
          render: (entry) => {
            const cell = document.createElement('span');
            cell.className = 'jk-har-url-cell';
            const main = document.createElement('span');
            main.className = 'jk-har-url';
            main.textContent = entry.url === '' ? '(unparsed URL)' : entry.url;
            const sub = document.createElement('span');
            sub.className = 'jk-har-url-sub';
            const inlineMethod = document.createElement('span');
            inlineMethod.className = 'jk-har-url-method';
            inlineMethod.textContent = entry.method;
            const domain = document.createElement('span');
            domain.className = 'jk-har-url-domain';
            domain.textContent = entry.domain;
            sub.append(inlineMethod, domain);
            cell.append(main, sub);
            return cell;
          },
        },
        {
          key: 'method',
          label: 'Method',
          value: (entry) => entry.method,
          className: 'jk-har-col-method',
        },
        {
          key: 'status',
          label: 'Status',
          value: (entry) => (entry.status === 0 ? null : entry.status),
          className: 'jk-har-col-status',
          render: (entry) =>
            makeBadge(statusText(entry), statusTone(entry.status)),
        },
        {
          key: 'type',
          label: 'Type',
          value: (entry) => entry.type,
          className: 'jk-har-col-type',
        },
        {
          key: 'size',
          label: 'Size',
          value: (entry) => entry.responseBodySize,
          className: 'jk-har-col-size',
          render: (entry) => formatBytes(entry.responseBodySize),
        },
        {
          key: 'time',
          label: 'Time',
          value: (entry) => entry.timeMs,
          className: 'jk-har-col-time',
          render: (entry) => formatDuration(entry.timeMs),
        },
      ],
      rows: [],
      rowKey: (entry) => String(entry.index),
      emptyMessage: 'No requests match the current filters.',
      onSelect: (entry) => {
        selectedIndex = entry.index;
        detail.setContent(entryDetail(entry));
      },
    });

    tableWrap.appendChild(table.element);
    const detail = createTableDetail(
      'Request details',
      'Select a request to inspect its headers, sizes and timings.',
    );
    results.append(tableWrap, detail.element);

    workspace.append(warning, summaryGrid, toolbar, countLine, results);
    ui.body.append(loader, workspace);

    // --- rendering ------------------------------------------------------------

    function renderVisibility(): void {
      loader.hidden = document_ !== null;
      workspace.hidden = document_ === null;
    }

    function renderSummary(summary: HarSummary): void {
      const failed = summary.failedCount;
      const methodCount = Object.keys(summary.methods).length;
      const domainPreview =
        summary.domains.length === 0
          ? 'No domains'
          : summary.domains.slice(0, 2).join(' · ') +
            (summary.domains.length > 2 ? ` +${summary.domains.length - 2}` : '');

      summaryGrid.replaceChildren(
        statTile(
          'Requests',
          summary.requestCount.toLocaleString('en-US'),
          failed > 0
            ? `${failed.toLocaleString('en-US')} failed`
            : `${methodCount} method${methodCount === 1 ? '' : 's'}`,
        ),
        statTile(
          'Domains',
          summary.domainCount.toLocaleString('en-US'),
          domainPreview,
        ),
        statTile(
          'Transferred',
          formatBytes(summary.transferredBytes),
          `${formatBytes(summary.decodedBytes)} decoded`,
        ),
        statTile(
          'Total time',
          formatDuration(summary.totalTimeMs),
          `Wall ${formatDuration(summary.wallTimeMs)}`,
        ),
      );
    }

    function renderMethodOptions(summary: HarSummary): void {
      const current = methodSelect.value;
      const all = document.createElement('option');
      all.value = '';
      all.textContent = 'All methods';
      const options = Object.keys(summary.methods)
        .sort((a, b) => a.localeCompare(b))
        .map((method) => {
          const option = document.createElement('option');
          option.value = method;
          option.textContent = method;
          return option;
        });
      methodSelect.replaceChildren(all, ...options);
      methodSelect.value = options.some((option) => option.value === current)
        ? current
        : '';
    }

    function resetFilters(): void {
      searchInput.value = '';
      methodSelect.value = '';
      statusSelect.value = 'all';
    }

    function applyFilters(): void {
      if (!document_) {
        table.setRows([]);
        countLine.textContent = '';
        return;
      }

      const filtered = filterHar(document_.entries, {
        query: searchInput.value,
        method: methodSelect.value,
        statusClass: statusSelect.value as StatusClass,
      });

      table.setRows(filtered);
      countLine.textContent =
        filtered.length === document_.entries.length
          ? `${filtered.length.toLocaleString('en-US')} request${filtered.length === 1 ? '' : 's'}`
          : `${filtered.length.toLocaleString('en-US')} of ${document_.entries.length.toLocaleString('en-US')} requests`;

      if (
        selectedIndex !== null &&
        !filtered.some((entry) => entry.index === selectedIndex)
      ) {
        selectedIndex = null;
        table.setSelected(null);
        detail.setContent(null);
      }
    }

    function setDocument(next: HarDocument): void {
      document_ = next;
      selectedIndex = null;
      table.setSelected(null);
      detail.setContent(null);
      renderSummary(next.summary);
      renderMethodOptions(next.summary);
      resetFilters();
      applyFilters();
      renderVisibility();
    }

    function updateControls(): void {
      dropzone.element.classList.toggle('is-disabled', loading);
      loadAnotherButton.disabled = loading;
      clearButton.disabled = loading;
    }

    // --- loading --------------------------------------------------------------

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

      ui.setStatus('Parsing HAR locally…');
      try {
        const parsed = await runner.parseHar(bytes);
        if (destroyed || seq !== loadSeq) return;
        setDocument(parsed);
        ui.setStatus(
          `HAR loaded: ${parsed.entries.length.toLocaleString('en-US')} requests.`,
        );
      } catch (error) {
        if (destroyed || seq !== loadSeq) return;
        ui.showError(
          error instanceof Error
            ? error.message
            : 'The HAR file could not be parsed.',
        );
        ui.setStatus('');
      } finally {
        if (!destroyed && seq === loadSeq) {
          loading = false;
          updateControls();
        }
      }
    }

    function clearDocument(): void {
      loadSeq += 1;
      loading = false;
      document_ = null;
      selectedIndex = null;
      table.setRows([]);
      table.setSelected(null);
      detail.setContent(null);
      summaryGrid.replaceChildren();
      countLine.textContent = '';
      resetFilters();
      dropzone.reset();
      renderVisibility();
      updateControls();
      ui.clearError();
      ui.setStatus('');
    }

    // --- wiring ---------------------------------------------------------------

    searchInput.addEventListener('input', applyFilters, { signal });
    methodSelect.addEventListener('change', applyFilters, { signal });
    statusSelect.addEventListener('change', applyFilters, { signal });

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
