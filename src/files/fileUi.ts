import { createIcon, type IconName } from '../components/icons';
import { sortRows, type SortDirection, type SortValue } from './tableModel';

export interface FileToolUi {
  root: HTMLDivElement;
  body: HTMLDivElement;
  status: HTMLDivElement;
  error: HTMLDivElement;
  setStatus(text: string): void;
  showError(message: string): void;
  clearError(): void;
}

/**
 * Creates the common file-tool frame: body, polite live status and an alert
 * box. It never interprets tool or file content as HTML.
 */
export function createFileToolUi(
  container: HTMLElement,
  options: { className?: string } = {},
): FileToolUi {
  const root = document.createElement('div');
  root.className = `jk-file-tool${options.className ? ` ${options.className}` : ''}`;

  const body = document.createElement('div');
  body.className = 'jk-file-body';

  const status = document.createElement('div');
  status.className = 'jk-file-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.hidden = true;

  const error = document.createElement('div');
  error.className = 'jk-file-error';
  error.setAttribute('role', 'alert');
  error.hidden = true;

  root.append(body, status, error);
  container.appendChild(root);

  return {
    root,
    body,
    status,
    error,
    setStatus(text: string): void {
      status.textContent = text;
      status.hidden = text.trim() === '';
    },
    showError(message: string): void {
      error.textContent = message;
      error.hidden = false;
    },
    clearError(): void {
      error.textContent = '';
      error.hidden = true;
    },
  };
}

/** Builds a button with optional leading icon, all via safe DOM APIs. */
export function makeButton(
  label: string,
  className: string,
  iconName?: IconName,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `jk-button ${className}`.trim();
  if (iconName) button.appendChild(createIcon(iconName, 15));
  button.appendChild(document.createTextNode(label));
  return button;
}

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

/** Builds a small text badge. */
export function makeBadge(text: string, tone: BadgeTone = 'neutral'): HTMLSpanElement {
  const badge = document.createElement('span');
  badge.className = `jk-badge jk-badge-${tone}`;
  badge.textContent = text;
  return badge;
}

export interface TableColumn<T> {
  key: string;
  label: string;
  value(row: T): SortValue;
  render?(row: T): Node | string;
  sortable?: boolean;
  className?: string;
}

export interface SortableTableOptions<T> {
  caption: string;
  columns: ReadonlyArray<TableColumn<T>>;
  rows: ReadonlyArray<T>;
  rowKey(row: T): string;
  onSelect?(row: T): void;
  selectedKey?: string | null;
  emptyMessage?: string;
  initialSort?: { key: string; direction: SortDirection };
}

export interface SortableTableHandle<T> {
  element: HTMLTableElement;
  setRows(rows: ReadonlyArray<T>): void;
  setSelected(key: string | null): void;
  destroy(): void;
}

function displayValue(value: SortValue): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'number' && !Number.isFinite(value)) return '—';
  if (typeof value === 'string' && value.trim() === '') return '—';
  return String(value);
}

/**
 * Builds a semantic sortable table with keyboard-selectable rows. Cells are
 * set with textContent (or an explicit Node) and never HTML.
 */
export function createSortableTable<T>(
  options: SortableTableOptions<T>,
): SortableTableHandle<T> {
  const controller = new AbortController();
  const { signal } = controller;

  let rows: T[] = [...options.rows];
  let selected: string | null = options.selectedKey ?? null;
  let sort: { key: string; direction: SortDirection } | null = options.initialSort
    ? { ...options.initialSort }
    : null;
  let rowElements = new Map<string, HTMLTableRowElement>();
  let hadEmptyRow = false;

  const table = document.createElement('table');
  table.className = 'jk-table';

  function updateSelection(): void {
    for (const [key, row] of rowElements) {
      const isSelected = key === selected;
      row.classList.toggle('jk-table-row-selected', isSelected);
      if (isSelected) row.setAttribute('aria-selected', 'true');
      else row.removeAttribute('aria-selected');
    }
  }

  function select(row: T): void {
    const key = options.rowKey(row);
    selected = key;
    updateSelection();
    options.onSelect?.(row);
  }

  function getValue(row: T, key: string): SortValue {
    const column = options.columns.find((candidate) => candidate.key === key);
    return column ? column.value(row) : null;
  }

  function render(): void {
    table.replaceChildren();
    rowElements = new Map();

    const caption = document.createElement('caption');
    caption.className = 'jk-table-caption';
    caption.textContent = options.caption;
    table.appendChild(caption);

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    for (const column of options.columns) {
      const th = document.createElement('th');
      th.scope = 'col';
      if (column.className) th.className = column.className;

      const sortable = column.sortable !== false;
      if (sortable) {
        th.setAttribute(
          'aria-sort',
          sort?.key === column.key
            ? sort.direction === 'asc'
              ? 'ascending'
              : 'descending'
            : 'none',
        );
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'jk-table-sort';
        const label = document.createElement('span');
        label.textContent = column.label;
        const mark = document.createElement('span');
        mark.className = 'jk-table-sort-mark';
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent =
          sort?.key === column.key ? (sort.direction === 'asc' ? '↑' : '↓') : '';
        button.append(label, mark);
        button.addEventListener(
          'click',
          () => {
            sort =
              sort?.key === column.key
                ? { key: column.key, direction: sort.direction === 'asc' ? 'desc' : 'asc' }
                : { key: column.key, direction: 'asc' };
            render();
          },
          { signal },
        );
        th.appendChild(button);
      } else {
        th.textContent = column.label;
      }
      headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    const displayRows = sort
      ? sortRows(rows, (row, key) => getValue(row, key), sort.key, sort.direction)
      : rows;

    if (displayRows.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.className = hadEmptyRow ? 'jk-table-empty is-steady' : 'jk-table-empty';
      hadEmptyRow = true;
      td.colSpan = options.columns.length;
      td.textContent = options.emptyMessage ?? 'No rows to show.';
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      hadEmptyRow = false;
      for (const row of displayRows) {
        const key = options.rowKey(row);
        const tr = document.createElement('tr');
        tr.dataset.key = key;
        rowElements.set(key, tr);

        if (options.onSelect) {
          tr.tabIndex = 0;
          tr.classList.add('jk-table-row-selectable');
          tr.addEventListener('click', () => select(row), { signal });
          tr.addEventListener(
            'keydown',
            (event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              select(row);
            },
            { signal },
          );
        }

        for (const column of options.columns) {
          const td = document.createElement('td');
          if (column.className) td.className = column.className;
          if (column.render) {
            const rendered = column.render(row);
            if (rendered instanceof Node) td.appendChild(rendered);
            else td.textContent = rendered;
          } else {
            td.textContent = displayValue(column.value(row));
          }
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
    }

    table.appendChild(tbody);
    updateSelection();
  }

  render();

  return {
    element: table,
    setRows(nextRows: ReadonlyArray<T>): void {
      rows = [...nextRows];
      render();
    },
    setSelected(key: string | null): void {
      selected = key;
      updateSelection();
    },
    destroy(): void {
      controller.abort();
    },
  };
}

export interface TableDetailHandle {
  element: HTMLElement;
  setContent(content: Node | string | null): void;
}

/** Builds a detail panel that shows a placeholder until a row is selected. */
export function createTableDetail(
  title: string,
  emptyMessage = 'Select a row to see details.',
): TableDetailHandle {
  const element = document.createElement('aside');
  element.className = 'jk-table-detail';

  const heading = document.createElement('h2');
  heading.className = 'jk-table-detail-title';
  heading.textContent = title;

  const body = document.createElement('div');
  body.className = 'jk-table-detail-body';

  element.append(heading, body);

  function setContent(content: Node | string | null): void {
    if (content === null || content === '') {
      const existing = body.firstElementChild;
      if (
        existing?.classList.contains('jk-table-detail-empty') &&
        existing.textContent === emptyMessage
      ) {
        return;
      }
      body.replaceChildren();
      const empty = document.createElement('p');
      empty.className = 'jk-table-detail-empty';
      empty.textContent = emptyMessage;
      body.appendChild(empty);
      return;
    }
    body.replaceChildren();
    if (typeof content === 'string') {
      const text = document.createElement('p');
      text.className = 'jk-table-detail-text';
      text.textContent = content;
      body.appendChild(text);
      return;
    }
    body.appendChild(content);
  }

  setContent(null);

  return { element, setContent };
}
