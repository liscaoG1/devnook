import { sanitizeSvg } from '../files/svg';
import { renderJsonTree } from './jsonTree';
import {
  defaultOptions,
  type ToolModule,
  type ToolOptions,
} from '../tools/types';
import type { CodeEditorHandle } from './codeEditor';
import {
  formatLanguageLabel,
  inferPaneLanguages,
  type EditorLanguage,
} from './editorLanguage';
import { createIcon, type IconName } from './icons';
import { attachLineNumbers, type LineNumberGutter } from './lineNumbers';
import {
  createMobilePaneTabs,
  createSplitController,
  type MobilePaneTab,
} from './splitter';

/** Maximum input size accepted before a transform runs (characters). */
export const MAX_INPUT_CHARS = 1_000_000;

export function guardInputSize(
  input: string,
): { ok: true } | { ok: false; error: { message: string } } {
  if (input.length <= MAX_INPUT_CHARS) return { ok: true };
  return {
    ok: false,
    error: {
      message:
        `Input is too large: ${input.length} characters exceeds ` +
        `the ${MAX_INPUT_CHARS} character limit.`,
    },
  };
}

/**
 * UTF-8 never uses fewer than 2 bytes per UTF-16 surrogate pair, so files
 * above twice the character limit are guaranteed to be rejected after
 * decoding. Checking this first avoids reading a huge file into memory.
 */
export const MAX_UPLOAD_BYTES = MAX_INPUT_CHARS * 2;

export function checkUploadSize(
  byteLength: number,
): { ok: true } | { ok: false; error: { message: string } } {
  if (byteLength <= MAX_UPLOAD_BYTES) return { ok: true };
  return {
    ok: false,
    error: {
      message:
        `File is too large: ${byteLength} bytes exceeds ` +
        `the ${MAX_UPLOAD_BYTES} byte upload limit.`,
    },
  };
}

/** Decodes an uploaded file as strict UTF-8; binary files become an error. */
export function decodeUploadText(
  bytes: Uint8Array,
): { ok: true; text: string } | { ok: false; error: { message: string } } {
  try {
    return {
      ok: true,
      text: new TextDecoder('utf-8', { fatal: true }).decode(bytes),
    };
  } catch {
    return {
      ok: false,
      error: {
        message:
          'That file is not valid UTF-8 text; this tool accepts text files.',
      },
    };
  }
}

export function countStats(input: string): { chars: number; lines: number } {
  if (input === '') return { chars: 0, lines: 0 };
  let lines = 1;
  for (let i = 0; i < input.length; i += 1) {
    if (input.charCodeAt(i) === 10) lines += 1;
  }
  return { chars: input.length, lines };
}

/** Input length threshold above which live transforms are debounced. */
export const LARGE_INPUT_DEBOUNCE_THRESHOLD = 20_000;
export const LARGE_INPUT_DEBOUNCE_MS = 150;

export function formatError(error: {
  message: string;
  line?: number;
  column?: number;
}): string {
  if (error.line === undefined) return error.message;
  return error.column === undefined
    ? `line ${error.line}: ${error.message}`
    : `line ${error.line}, col ${error.column}: ${error.message}`;
}

let shellInstanceCount = 0;

export interface SendTarget {
  id: string;
  name: string;
  category: string;
}

const QUICK_SEND_IDS = [
  'json-formatter',
  'json-path-tester',
  'base64',
  'url-codec',
  'jwt-inspector',
  'regex-tester',
  'diff-checker',
  'hash-generator',
  'text-analyzer',
];

export interface ToolShellHandle {
  destroy(): void;
  setInput(text: string): void;
}

/**
 * Renders the reusable input/options/output shell for one tool into
 * `container`. Runs `tool.transform` on Run and on any input/option change,
 * surfacing errors in the banner instead of throwing. User text is only ever
 * assigned via `value`/`textContent` — never `innerHTML`.
 */
export function createToolShell(
  container: HTMLElement,
  tool: ToolModule,
  hooks: {
    onRun?: (output: string) => void;
    onSendTo?: (
      targetId: string,
      output: string,
      optionsSnapshot?: ToolOptions,
    ) => void;
    onSavePipeline?: (
      toolId: string,
      optionsSnapshot: ToolOptions,
    ) => void;
    sendTargets?: ReadonlyArray<SendTarget>;
    preferences?: {
      getSplit(): number;
      saveSplit(ratio: number): void;
      getHighlight?(): boolean;
      saveHighlight?(enabled: boolean): void;
    };
  } = {},
): ToolShellHandle {
  shellInstanceCount += 1;
  const instanceId = shellInstanceCount;

  const abort = new AbortController();
  const signal = abort.signal;
  let destroyed = false;
  let runSeq = 0;
  let copyResetTimer: ReturnType<typeof setTimeout> | undefined;
  let inputDebounceTimer: ReturnType<typeof setTimeout> | undefined;

  function cancelPendingInputRun(): void {
    if (inputDebounceTimer !== undefined) {
      clearTimeout(inputDebounceTimer);
      inputDebounceTimer = undefined;
    }
  }

  function scheduleInputRun(): void {
    cancelPendingInputRun();
    updateCounts();
    const combinedLength =
      primary.textarea.value.length + (secondary?.textarea.value.length ?? 0);
    if (combinedLength <= LARGE_INPUT_DEBOUNCE_THRESHOLD) {
      void run();
      return;
    }
    inputDebounceTimer = setTimeout(() => {
      inputDebounceTimer = undefined;
      if (!destroyed) void run();
    }, LARGE_INPUT_DEBOUNCE_MS);
  }

  const optionsState: ToolOptions = defaultOptions(tool);

  const root = document.createElement('div');
  root.className = 'jk-shell';

  // --- helpers -----------------------------------------------------------

  function makeButton(
    text: string,
    className: string,
    iconName?: IconName,
  ): { button: HTMLButtonElement; label: HTMLSpanElement } {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    const label = document.createElement('span');
    label.className = 'jk-button-label';
    label.textContent = text;
    if (iconName) {
      button.append(createIcon(iconName, 15), label);
    } else {
      button.appendChild(label);
    }
    return { button, label };
  }

  // Number-kind options arrive as strings from form controls; convert to
  // Number here, falling back to the spec default for blank/invalid fields.
  function effectiveOptions(): ToolOptions {
    const effective: ToolOptions = { ...optionsState };
    for (const spec of tool.options) {
      if (spec.kind !== 'number') continue;
      const raw = effective[spec.key];
      const fallback = Number(spec.default);
      if (typeof raw === 'string' && raw.trim() === '') {
        effective[spec.key] = fallback;
      } else {
        const value = Number(raw);
        effective[spec.key] = Number.isNaN(value) ? fallback : value;
      }
    }
    return effective;
  }

  // --- option controls ---------------------------------------------------

  const optionsRoot = document.createElement('div');
  optionsRoot.className = 'jk-options';

  for (const spec of tool.options) {
    const label = document.createElement('label');
    label.className = 'jk-option';

    if (spec.kind === 'select') {
      const select = document.createElement('select');
      for (const choice of spec.choices) {
        const option = document.createElement('option');
        option.value = choice.value;
        option.textContent = choice.label;
        select.appendChild(option);
      }
      select.value = String(spec.default);
      select.addEventListener(
        'change',
        () => {
          optionsState[spec.key] = select.value;
          void run();
        },
        { signal },
      );
      const text = document.createElement('span');
      text.textContent = spec.label;
      label.append(text, select);
    } else if (spec.kind === 'checkbox') {
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = Boolean(spec.default);
      checkbox.addEventListener(
        'change',
        () => {
          optionsState[spec.key] = checkbox.checked;
          void run();
        },
        { signal },
      );
      label.append(checkbox, document.createTextNode(spec.label));
    } else {
      const input = document.createElement('input');
      input.type = spec.kind === 'number' ? 'number' : 'text';
      input.className = 'jk-option-input';
      input.value = String(spec.default);
      input.addEventListener(
        'input',
        () => {
          optionsState[spec.key] = input.value;
          void run();
        },
        { signal },
      );
      const text = document.createElement('span');
      text.textContent = spec.label;
      label.append(text, input);
    }

    optionsRoot.appendChild(label);
  }

  // --- input panes ---------------------------------------------------------

  const paneLanguages = inferPaneLanguages(tool.id, tool.outputExtension);
  const codeEditors = new Set<CodeEditorHandle>();
  const gutters: LineNumberGutter[] = [];

  interface EnhancedPane {
    section: HTMLDivElement;
    textarea: HTMLTextAreaElement;
    stats: HTMLDivElement;
    meta: HTMLDivElement;
    gutter: LineNumberGutter;
    syncVisual(): void;
    setHighlight(enabled: boolean): void;
    destroy(): void;
  }

  function enhancePane(
    section: HTMLDivElement,
    textarea: HTMLTextAreaElement,
    stats: HTMLDivElement,
    meta: HTMLDivElement,
    language: EditorLanguage | null,
    readOnly: boolean,
    labelText: string,
    onEditorChange?: (value: string) => void,
  ): EnhancedPane {
    const frame = document.createElement('div');
    frame.className = 'jk-editor-frame';
    const gutter = attachLineNumbers(textarea, signal);
    gutters.push(gutter);

    const cmHost = document.createElement('div');
    cmHost.className = 'jk-cm-host';
    cmHost.hidden = true;

    frame.append(gutter.element, textarea, cmHost);
    section.appendChild(frame);

    let editor: CodeEditorHandle | null = null;
    let loadSeq = 0;
    let highlightEnabled = false;

    const toggleButton = language
      ? document.createElement('button')
      : null;
    if (toggleButton && language) {
      toggleButton.type = 'button';
      toggleButton.className = 'jk-highlight-toggle';
      toggleButton.textContent = `${formatLanguageLabel(language)}`;
      toggleButton.title = `Toggle ${formatLanguageLabel(language)} syntax highlighting (lazy-loaded CodeMirror)`;
      toggleButton.setAttribute('aria-pressed', 'false');
      toggleButton.addEventListener(
        'click',
        () => {
          const next = !highlightEnabled;
          setHighlight(next);
          hooks.preferences?.saveHighlight?.(next);
        },
        { signal },
      );
      meta.prepend(toggleButton);
    }

    function syncVisual(): void {
      gutter.update();
      if (editor) editor.setValue(textarea.value);
    }

    function teardownEditor(): void {
      if (editor) {
        codeEditors.delete(editor);
        editor.destroy();
        editor = null;
      }
      cmHost.hidden = true;
      gutter.element.hidden = false;
      textarea.hidden = false;
    }

    function setHighlight(enabled: boolean): void {
      if (!language) return;
      highlightEnabled = enabled;
      if (toggleButton) {
        toggleButton.setAttribute('aria-pressed', String(enabled));
        toggleButton.classList.toggle('is-active', enabled);
      }
      loadSeq += 1;
      const mySeq = loadSeq;
      if (!enabled) {
        teardownEditor();
        return;
      }

      void import('./codeEditor')
        .then(({ createCodeEditor }) =>
          createCodeEditor({
            container: cmHost,
            initialValue: textarea.value,
            language,
            readOnly,
            label: `${tool.name} ${labelText}`,
            onChange: (value) => {
              if (destroyed || mySeq !== loadSeq) return;
              textarea.value = value;
              gutter.update();
              onEditorChange?.(value);
            },
          }),
        )
        .then((created) => {
          if (destroyed || mySeq !== loadSeq || !highlightEnabled) {
            created.destroy();
            return;
          }
          teardownEditor();
          editor = created;
          codeEditors.add(created);
          textarea.hidden = true;
          gutter.element.hidden = true;
          cmHost.hidden = false;
        })
        .catch(() => {
          if (mySeq !== loadSeq) return;
          highlightEnabled = false;
          if (toggleButton) {
            toggleButton.setAttribute('aria-pressed', 'false');
            toggleButton.classList.remove('is-active');
          }
          teardownEditor();
        });
    }

    return {
      section,
      textarea,
      stats,
      meta,
      gutter,
      syncVisual,
      setHighlight,
      destroy(): void {
        loadSeq += 1;
        teardownEditor();
        gutter.destroy();
      },
    };
  }

  function makePane(
    labelText: string,
    paneClass: string,
    idSuffix: string,
    language: EditorLanguage | null,
  ): EnhancedPane {
    const section = document.createElement('div');
    section.className = `jk-pane ${paneClass}`;

    const textarea = document.createElement('textarea');
    textarea.className = 'jk-textarea';
    textarea.id = `jk-shell-${instanceId}-${idSuffix}`;
    textarea.rows = 10;
    textarea.spellcheck = false;
    textarea.setAttribute('autocomplete', 'off');
    textarea.setAttribute('autocapitalize', 'off');

    const label = document.createElement('label');
    label.className = 'jk-pane-label';
    label.htmlFor = textarea.id;
    label.textContent = labelText;

    const stats = document.createElement('div');
    stats.className = 'jk-counts';

    const meta = document.createElement('div');
    meta.className = 'jk-pane-meta';
    meta.appendChild(stats);

    const head = document.createElement('div');
    head.className = 'jk-pane-head';
    head.append(label, meta);

    section.appendChild(head);
    return enhancePane(
      section,
      textarea,
      stats,
      meta,
      language,
      false,
      labelText,
      () => {
        scheduleInputRun();
      },
    );
  }

  const primary = makePane('Input', 'jk-primary-pane', 'primary', paneLanguages.input);
  const secondary =
    tool.secondarySample !== undefined
      ? makePane(
          'Second input',
          'jk-secondary-pane',
          'secondary',
          paneLanguages.input,
        )
      : null;

  const swapButton = secondary
    ? makeButton('Swap', 'jk-swap-button', 'swap').button
    : null;

  function updateCounts(): void {
    const p = countStats(primary.textarea.value);
    primary.stats.textContent = `${p.chars} chars · ${p.lines} lines`;
    primary.syncVisual();
    if (secondary) {
      const s = countStats(secondary.textarea.value);
      secondary.stats.textContent = `${s.chars} chars · ${s.lines} lines`;
      secondary.syncVisual();
    }
  }

  // --- error banner / warnings ---------------------------------------------

  const errorBanner = document.createElement('div');
  errorBanner.className = 'jk-error-banner';
  errorBanner.setAttribute('role', 'alert');
  errorBanner.hidden = true;

  const warningsBox = document.createElement('div');
  warningsBox.className = 'jk-warnings';
  warningsBox.hidden = true;

  function hideMessages(): void {
    errorBanner.hidden = true;
    errorBanner.textContent = '';
    warningsBox.hidden = true;
    warningsBox.textContent = '';
  }

  // --- output pane ------------------------------------------------------------

  const outputSection = document.createElement('div');
  outputSection.className = 'jk-pane jk-output-pane';

  const outputLabel = document.createElement('label');
  outputLabel.className = 'jk-pane-label';
  outputLabel.htmlFor = `jk-shell-${instanceId}-output`;
  outputLabel.textContent = 'Output';

  const outputBox = document.createElement('textarea');
  outputBox.className = 'jk-textarea jk-output';
  outputBox.id = `jk-shell-${instanceId}-output`;
  outputBox.rows = 10;
  outputBox.readOnly = true;
  outputBox.spellcheck = false;
  outputBox.setAttribute('autocomplete', 'off');
  outputBox.setAttribute('autocapitalize', 'off');

  const sendTargets = (hooks.sendTargets ?? []).filter(
    (entry) => entry.id !== tool.id,
  );
  const canSendTo = sendTargets.length > 0 && typeof hooks.onSendTo === 'function';

  const outputActions = document.createElement('div');
  outputActions.className = 'jk-output-actions';
  const copyParts = makeButton('Copy', 'jk-copy-button', 'copy');
  const copyButton = copyParts.button;
  const copyLabel = copyParts.label;
  const downloadButton = makeButton(
    'Download',
    'jk-download-button',
    'download',
  ).button;
  copyButton.disabled = true;
  downloadButton.disabled = true;

  let sendButton: HTMLButtonElement | null = null;
  let sendMenu: HTMLDivElement | null = null;
  let sendWrap: HTMLDivElement | null = null;

  function closeSendMenu(): void {
    if (!sendMenu || !sendButton) return;
    sendMenu.hidden = true;
    sendButton.setAttribute('aria-expanded', 'false');
  }

  if (canSendTo) {
    sendWrap = document.createElement('div');
    sendWrap.className = 'jk-send-wrap';
    sendButton = makeButton('Send to…', 'jk-send-button', 'arrow-right').button;
    sendButton.disabled = true;
    sendButton.setAttribute('aria-haspopup', 'true');
    sendButton.setAttribute('aria-expanded', 'false');

    sendMenu = document.createElement('div');
    sendMenu.className = 'jk-send-menu';
    sendMenu.hidden = true;
    sendMenu.setAttribute('role', 'dialog');
    sendMenu.setAttribute('aria-label', 'Send output to another tool');

    const filterInput = document.createElement('input');
    filterInput.type = 'search';
    filterInput.className = 'jk-send-filter';
    filterInput.placeholder = 'Filter tools…';
    filterInput.setAttribute('aria-label', 'Filter destination tools');

    const list = document.createElement('div');
    list.className = 'jk-send-list';
    list.setAttribute('role', 'listbox');

    function renderSendList(query: string): void {
      list.replaceChildren();
      const q = query.trim().toLowerCase();
      let matches: readonly SendTarget[];
      if (q === '') {
        const quick = QUICK_SEND_IDS.map((id) =>
          sendTargets.find((entry) => entry.id === id),
        ).filter((entry): entry is SendTarget => entry !== undefined);
        const rest = sendTargets.filter((entry) => !QUICK_SEND_IDS.includes(entry.id));
        matches = [...quick, ...rest].slice(0, 14);
      } else {
        matches = sendTargets
          .filter(
            (entry) =>
              entry.name.toLowerCase().includes(q) ||
              entry.id.toLowerCase().includes(q) ||
              entry.category.toLowerCase().includes(q),
          )
          .slice(0, 14);
      }

      if (matches.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'jk-send-empty';
        empty.textContent = 'No matching tools.';
        list.appendChild(empty);
        return;
      }

      for (const entry of matches) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'jk-send-item';
        item.setAttribute('role', 'option');
        item.dataset.targetId = entry.id;

        const nameSpan = document.createElement('span');
        nameSpan.className = 'jk-send-item-name';
        nameSpan.textContent = entry.name;

        const catSpan = document.createElement('span');
        catSpan.className = 'jk-send-item-cat';
        catSpan.textContent = entry.category;

        item.append(nameSpan, catSpan);
        item.addEventListener(
          'click',
          () => {
            const text = outputBox.value;
            closeSendMenu();
            if (text !== '') hooks.onSendTo?.(entry.id, text, effectiveOptions());
          },
          { signal },
        );
        list.appendChild(item);
      }
    }

    sendButton.addEventListener(
      'click',
      () => {
        if (!sendMenu || !sendButton || outputBox.value === '') return;
        const opening = sendMenu.hidden;
        if (opening) {
          filterInput.value = '';
          renderSendList('');
          sendMenu.hidden = false;
          sendButton.setAttribute('aria-expanded', 'true');
          filterInput.focus();
        } else {
          closeSendMenu();
        }
      },
      { signal },
    );

    filterInput.addEventListener(
      'input',
      () => renderSendList(filterInput.value),
      { signal },
    );

    filterInput.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeSendMenu();
          sendButton?.focus();
        } else if (event.key === 'Enter') {
          const first = list.querySelector<HTMLButtonElement>('.jk-send-item');
          if (first) {
            event.preventDefault();
            first.click();
          }
        } else if (event.key === 'ArrowDown') {
          const first = list.querySelector<HTMLButtonElement>('.jk-send-item');
          if (first) {
            event.preventDefault();
            first.focus();
          }
        }
      },
      { signal },
    );

    sendMenu.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeSendMenu();
          sendButton?.focus();
        }
      },
      { signal },
    );

    document.addEventListener(
      'pointerdown',
      (event) => {
        if (!sendMenu || sendMenu.hidden || !sendWrap) return;
        if (!sendWrap.contains(event.target as Node)) closeSendMenu();
      },
      { signal },
    );

    sendMenu.append(filterInput, list);
    if (hooks.onSavePipeline) {
      const savePipeBtn = document.createElement('button');
      savePipeBtn.type = 'button';
      savePipeBtn.className = 'jk-send-save-pipeline';
      savePipeBtn.append(
        createIcon('git-branch', 14),
        document.createTextNode('Save as pipeline…'),
      );
      savePipeBtn.addEventListener(
        'click',
        () => {
          closeSendMenu();
          hooks.onSavePipeline?.(tool.id, effectiveOptions());
        },
        { signal },
      );
      sendMenu.appendChild(savePipeBtn);
    }
    sendWrap.append(sendButton, sendMenu);
  }

  outputActions.append(copyButton, downloadButton);
  if (sendWrap) outputActions.appendChild(sendWrap);

  const outputMeta = document.createElement('div');
  outputMeta.className = 'jk-pane-meta';
  outputMeta.appendChild(outputActions);

  const outputHead = document.createElement('div');
  outputHead.className = 'jk-pane-head';
  outputHead.append(outputLabel, outputMeta);

  outputSection.appendChild(outputHead);
  const outputPane = enhancePane(
    outputSection,
    outputBox,
    document.createElement('div'),
    outputMeta,
    paneLanguages.output,
    true,
    'Output',
  );

  // --- live output preview (HTML / Markdown / SVG / JSON Tree) ---------------

  const previewKind: 'html' | 'markdown' | 'svg' | 'json-tree' | null =
    tool.id === 'json-formatter'
      ? 'json-tree'
      : tool.outputExtension === '.svg' || tool.id === 'svg-optimizer'
        ? 'svg'
        : tool.outputExtension === '.html' ||
            tool.id === 'markdown-to-html' ||
            tool.id === 'css-layout-generator'
          ? 'html'
          : tool.outputExtension === '.md' || tool.id === 'html-to-markdown'
            ? 'markdown'
            : null;

  let previewEnabled = false;
  let previewSeq = 0;
  let previewBlobUrl: string | null = null;
  let previewHost: HTMLDivElement | null = null;
  let previewButton: HTMLButtonElement | null = null;

  function revokePreviewBlob(): void {
    if (previewBlobUrl !== null) {
      URL.revokeObjectURL(previewBlobUrl);
      previewBlobUrl = null;
    }
  }

  function renderPreview(): void {
    if (!previewHost || !previewKind) return;
    const outputFrame = outputBox.parentElement;
    if (outputFrame) outputFrame.hidden = previewEnabled;
    previewHost.hidden = !previewEnabled;

    if (!previewEnabled) {
      revokePreviewBlob();
      previewHost.replaceChildren();
      return;
    }

    const raw = outputBox.value;
    if (!raw.trim()) {
      revokePreviewBlob();
      const emptyMsg = document.createElement('p');
      emptyMsg.className = 'jk-preview-empty';
      emptyMsg.textContent = 'Run the tool to preview output.';
      previewHost.replaceChildren(emptyMsg);
      return;
    }

    previewSeq += 1;
    const mySeq = previewSeq;

    if (previewKind === 'json-tree') {
      revokePreviewBlob();
      renderJsonTree(previewHost, raw);
      return;
    }

    if (previewKind === 'html') {
      revokePreviewBlob();
      const iframe = document.createElement('iframe');
      iframe.className = 'jk-preview-frame';
      iframe.setAttribute('sandbox', '');
      iframe.title = `${tool.name} live HTML preview`;
      iframe.srcdoc = raw;
      previewHost.replaceChildren(iframe);
      return;
    }

    if (previewKind === 'markdown') {
      revokePreviewBlob();
      void import('marked').then(({ marked }) => {
        if (destroyed || !previewEnabled || mySeq !== previewSeq || !previewHost) {
          return;
        }
        const html = marked.parse(raw, { async: false }) as string;
        const iframe = document.createElement('iframe');
        iframe.className = 'jk-preview-frame';
        iframe.setAttribute('sandbox', '');
        iframe.title = `${tool.name} live Markdown preview`;
        iframe.srcdoc = `<!doctype html><meta charset="utf-8"><style>body{font-family:system-ui,-apple-system,sans-serif;padding:16px;line-height:1.6;color:#1f2328;margin:0}pre,code{background:#f3f4f6;padding:2px 4px;border-radius:4px}pre{padding:12px;overflow:auto}</style>${html}`;
        previewHost.replaceChildren(iframe);
      });
      return;
    }

    // SVG preview: sanitize first, then render via revocable blob URL in <img>.
    revokePreviewBlob();
    const sanitized = sanitizeSvg(raw);
    if (!sanitized.ok) {
      const errMsg = document.createElement('p');
      errMsg.className = 'jk-preview-empty';
      errMsg.textContent = sanitized.error.message;
      previewHost.replaceChildren(errMsg);
      return;
    }
    const blob = new Blob([sanitized.svg], { type: 'image/svg+xml' });
    previewBlobUrl = URL.createObjectURL(blob);
    const img = document.createElement('img');
    img.className = 'jk-preview-svg';
    img.alt = `${tool.name} SVG preview`;
    img.src = previewBlobUrl;
    previewHost.replaceChildren(img);
  }

  if (previewKind) {
    previewButton = document.createElement('button');
    previewButton.type = 'button';
    previewButton.className = 'jk-preview-toggle';
    previewButton.setAttribute('aria-pressed', 'false');
    previewButton.title = 'Toggle live output preview';
    previewButton.append(
      createIcon('eye', 14),
      document.createTextNode(previewKind === 'json-tree' ? 'Tree' : 'Preview'),
    );
    previewButton.addEventListener(
      'click',
      () => {
        previewEnabled = !previewEnabled;
        previewButton?.setAttribute('aria-pressed', String(previewEnabled));
        previewButton?.classList.toggle('is-active', previewEnabled);
        renderPreview();
      },
      { signal },
    );
    outputMeta.prepend(previewButton);

    previewHost = document.createElement('div');
    previewHost.className = 'jk-preview-host';
    previewHost.hidden = true;
    outputSection.appendChild(previewHost);
  }

  const paneTabs = document.createElement('div');
  paneTabs.className = 'jk-pane-tabs';
  paneTabs.hidden = true;

  function resetCopyFeedback(): void {
    if (copyResetTimer !== undefined) {
      clearTimeout(copyResetTimer);
      copyResetTimer = undefined;
    }
    copyButton.classList.remove('is-copied');
    copyLabel.textContent = 'Copy';
  }

  function syncOutputActions(): void {
    const empty = outputBox.value === '';
    copyButton.disabled = empty;
    downloadButton.disabled = empty;
    if (sendButton) sendButton.disabled = empty;
    if (empty) closeSendMenu();
    outputPane.syncVisual();
    if (previewEnabled) renderPreview();
  }

  function showBanner(message: string): void {
    errorBanner.textContent = message;
    errorBanner.hidden = false;
  }

  function showError(message: string): void {
    outputBox.value = '';
    resetCopyFeedback();
    syncOutputActions();
    syncViewOutput();
    warningsBox.hidden = true;
    warningsBox.textContent = '';
    showBanner(message);
  }

  function showWarnings(warnings: string[]): void {
    if (warnings.length === 0) {
      warningsBox.hidden = true;
      warningsBox.textContent = '';
      return;
    }
    warningsBox.textContent = warnings.join('\n');
    warningsBox.hidden = false;
  }

  // --- transform runner ---------------------------------------------------------

  async function run(): Promise<void> {
    if (destroyed) return;
    const seq = ++runSeq;
    try {
      const primaryGuard = guardInputSize(primary.textarea.value);
      if (!primaryGuard.ok) {
        if (!destroyed && seq === runSeq) {
          showError(formatError(primaryGuard.error));
        }
        return;
      }
      if (secondary) {
        const secondaryGuard = guardInputSize(secondary.textarea.value);
        if (!secondaryGuard.ok) {
          if (!destroyed && seq === runSeq) {
            showError(formatError(secondaryGuard.error));
          }
          return;
        }
      }

      const result = await tool.transform(
        primary.textarea.value,
        effectiveOptions(),
        secondary?.textarea.value,
      );

      if (destroyed || seq !== runSeq) return;

      if (!result || typeof result !== 'object') {
        showError('Unexpected result from tool.');
        return;
      }

      if (result.status === 'ok') {
        const output =
          typeof result.output === 'string'
            ? result.output
            : String(result.output ?? '');
        errorBanner.hidden = true;
        errorBanner.textContent = '';
        outputBox.value = output;
        resetCopyFeedback();
        syncOutputActions();
        syncViewOutput();
        showWarnings(
          (result.warnings ?? []).filter((w) => typeof w === 'string'),
        );
        try {
          hooks.onRun?.(output);
        } catch {
          // A misbehaving page hook must not break the shell.
        }
      } else if (result.status === 'error') {
        showError(
          formatError(result.error ?? { message: 'Unknown error.' }),
        );
      } else {
        showError('Unexpected result from tool.');
      }
    } catch (err) {
      if (destroyed || seq !== runSeq) return;
      showError(
        formatError({
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }

  // --- toolbar ---------------------------------------------------------------------

  const toolbar = document.createElement('div');
  toolbar.className = 'jk-toolbar';

  const sampleButton = makeButton(
    'Sample',
    'jk-sample-button',
    'sparkles',
  ).button;
  const clearButton = makeButton('Clear', 'jk-clear-button', 'trash').button;
  const runButton = makeButton('Run', 'jk-run-button', 'play').button;

  const uploadButton = makeButton(
    'Upload file',
    'jk-upload-button',
    'upload',
  ).button;
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.className = 'jk-file-input';
  fileInput.hidden = true;
  fileInput.style.display = 'none';
  fileInput.tabIndex = -1;
  fileInput.setAttribute('aria-hidden', 'true');

  toolbar.append(sampleButton, uploadButton, fileInput, clearButton);
  if (swapButton) toolbar.appendChild(swapButton);
  toolbar.appendChild(runButton);

  sampleButton.addEventListener(
    'click',
    () => {
      cancelPendingInputRun();
      primary.textarea.value = tool.sample;
      if (secondary) secondary.textarea.value = tool.secondarySample ?? '';
      updateCounts();
      void run();
    },
    { signal },
  );

  uploadButton.addEventListener(
    'click',
    () => {
      fileInput.click();
    },
    { signal },
  );

  fileInput.addEventListener(
    'change',
    () => {
      const file = fileInput.files?.[0] ?? null;
      fileInput.value = '';
      if (!file || destroyed) return;
      const sizeCheck = checkUploadSize(file.size);
      if (!sizeCheck.ok) {
        showError(formatError(sizeCheck.error));
        return;
      }
      void (async () => {
        try {
          const decoded = decodeUploadText(
            new Uint8Array(await file.arrayBuffer()),
          );
          if (destroyed) return;
          if (!decoded.ok) {
            showError(formatError(decoded.error));
            return;
          }
          primary.textarea.value = decoded.text;
          updateCounts();
          await run();
        } catch (err) {
          if (!destroyed) {
            showError(
              formatError({
                message:
                  err instanceof Error
                    ? err.message
                    : 'Could not read the selected file.',
              }),
            );
          }
        }
      })();
    },
    { signal },
  );

  clearButton.addEventListener(
    'click',
    () => {
      cancelPendingInputRun();
      runSeq += 1; // invalidate any in-flight transform
      primary.textarea.value = '';
      if (secondary) secondary.textarea.value = '';
      outputBox.value = '';
      resetCopyFeedback();
      syncOutputActions();
      syncViewOutput();
      hideMessages();
      updateCounts();
    },
    { signal },
  );

  runButton.addEventListener(
    'click',
    () => {
      cancelPendingInputRun();
      void run();
    },
    { signal },
  );

  if (secondary && swapButton) {
    swapButton.addEventListener(
      'click',
      () => {
        cancelPendingInputRun();
        const first = primary.textarea.value;
        primary.textarea.value = secondary.textarea.value;
        secondary.textarea.value = first;
        updateCounts();
        void run();
      },
      { signal },
    );
  }

  // --- input events -------------------------------------------------------------------

  primary.textarea.addEventListener('input', scheduleInputRun, { signal });

  if (secondary) {
    secondary.textarea.addEventListener('input', scheduleInputRun, { signal });
  }

  // --- copy / download ------------------------------------------------------------------

  async function copyOutput(): Promise<void> {
    const text = outputBox.value;
    if (text === '' || destroyed) return;
    try {
      const clipboard = (
        typeof navigator !== 'undefined' ? navigator.clipboard : undefined
      ) as Clipboard | undefined;
      if (clipboard?.writeText) {
        await clipboard.writeText(text);
        markCopied();
        return;
      }
      throw new Error('Clipboard API unavailable');
    } catch {
      // Fallback: select the output text and use the legacy copy command.
      try {
        outputBox.select();
        outputBox.setSelectionRange(0, outputBox.value.length);
        if (document.execCommand('copy')) markCopied();
      } catch {
        // Copy is best-effort; the output remains selectable manually.
      }
    }
  }

  function markCopied(): void {
    if (destroyed) return;
    copyButton.classList.add('is-copied');
    copyLabel.textContent = 'Copied';
    if (copyResetTimer !== undefined) clearTimeout(copyResetTimer);
    copyResetTimer = setTimeout(() => {
      copyResetTimer = undefined;
      copyButton.classList.remove('is-copied');
      copyLabel.textContent = 'Copy';
    }, 1500);
  }

  copyButton.addEventListener('click', () => void copyOutput(), { signal });

  downloadButton.addEventListener(
    'click',
    () => {
      const text = outputBox.value;
      if (text === '' || destroyed) return;
      try {
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${tool.id}-output${tool.outputExtension ?? '.txt'}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (err) {
        // Keep the computed output; only the download itself failed.
        showBanner(
          formatError({
            message:
              err instanceof Error ? err.message : 'Download failed.',
          }),
        );
      }
    },
    { signal },
  );

  // --- assemble ---------------------------------------------------------------------------

  if (secondary) root.classList.add('jk-shell-diff');

  const workbench = document.createElement('div');
  workbench.className = 'jk-workbench';

  const bar = document.createElement('div');
  bar.className = 'jk-workbench-bar';
  if (tool.options.length > 0) bar.appendChild(optionsRoot);
  bar.appendChild(toolbar);

  const editors = document.createElement('div');
  editors.className = 'jk-editors';
  editors.appendChild(primary.section);
  if (secondary) editors.appendChild(secondary.section);

  const separator = document.createElement('div');
  separator.className = 'jk-split-separator';
  separator.hidden = true;
  editors.appendChild(separator);
  editors.appendChild(outputSection);

  const preferences = hooks.preferences ?? {
    getSplit: () => 50,
    saveSplit: () => undefined,
  };
  const splitter = createSplitController({
    container: editors,
    separator,
    getSplit: () => preferences.getSplit(),
    saveSplit: (value) => preferences.saveSplit(value),
  });

  const tabPanes: MobilePaneTab[] = [
    { key: 'primary', label: 'Input', element: primary.section },
  ];
  if (secondary) {
    tabPanes.push({
      key: 'secondary',
      label: 'Second input',
      element: secondary.section,
    });
  }
  tabPanes.push({ key: 'output', label: 'Output', element: outputSection });

  let tabsReady = false;
  const tabs = createMobilePaneTabs({
    idPrefix: `jk-shell-${instanceId}`,
    tablist: paneTabs,
    panes: tabPanes,
    onChange: () => {
      if (!tabsReady) return;
      applyPaneVisibility();
      syncViewOutput();
    },
  });

  const status = document.createElement('div');
  status.className = 'jk-shell-status';
  const dot = document.createElement('span');
  dot.className = 'jk-status-dot';
  dot.setAttribute('aria-hidden', 'true');
  const hint = document.createElement('span');
  hint.className = 'jk-status-hint';
  hint.textContent = '⌘K switches tools';

  const viewOutputButton = makeButton(
    'View output',
    'jk-view-output',
    'arrow-right',
  ).button;
  viewOutputButton.hidden = true;
  viewOutputButton.addEventListener(
    'click',
    () => {
      tabs.setActive('output');
      paneTabs
        .querySelector<HTMLButtonElement>('[data-pane="output"]')
        ?.focus();
    },
    { signal },
  );

  status.append(
    dot,
    document.createTextNode('Runs in this browser — nothing is uploaded.'),
    viewOutputButton,
    hint,
  );

  const mobileQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1023px)')
      : null;
  let mobile = mobileQuery?.matches ?? false;

  function applyPaneVisibility(): void {
    if (!tabsReady) return;
    const active = tabs.activeKey();
    for (const pane of tabPanes) {
      pane.element.hidden = mobile && pane.key !== active;
    }
  }

  function syncViewOutput(): void {
    if (!tabsReady) return;
    viewOutputButton.hidden = !(
      mobile &&
      outputBox.value !== '' &&
      tabs.activeKey() !== 'output'
    );
  }

  function applyResponsiveMode(): void {
    mobile = mobileQuery?.matches ?? false;
    root.classList.toggle('jk-shell-mobile', mobile);
    paneTabs.hidden = !mobile;
    separator.hidden = mobile;
    applyPaneVisibility();
    syncViewOutput();
  }

  if (mobileQuery) {
    mobileQuery.addEventListener('change', applyResponsiveMode, { signal });
  }

  workbench.append(bar, paneTabs, errorBanner, warningsBox, editors, status);
  root.appendChild(workbench);

  tabsReady = true;
  applyResponsiveMode();

  updateCounts();
  container.appendChild(root);

  if (hooks.preferences?.getHighlight?.()) {
    primary.setHighlight(true);
    secondary?.setHighlight(true);
    outputPane.setHighlight(true);
  }

  return {
    setInput(text: string): void {
      if (destroyed) return;
      cancelPendingInputRun();
      primary.textarea.value = text;
      updateCounts();
      void run();
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      cancelPendingInputRun();
      runSeq += 1;
      previewSeq += 1;
      revokePreviewBlob();
      abort.abort();
      primary.destroy();
      secondary?.destroy();
      outputPane.destroy();
      for (const editor of codeEditors) editor.destroy();
      codeEditors.clear();
      tabs.destroy();
      splitter.destroy();
      if (copyResetTimer !== undefined) {
        clearTimeout(copyResetTimer);
        copyResetTimer = undefined;
      }
      root.remove();
    },
  };
}
