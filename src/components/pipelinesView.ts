import {
  parsePipelineImport,
  runPipeline,
  serializePipelineExport,
  type PipelineRunResult,
} from '../app/pipelines';
import type { RegistryEntry } from '../app/registry';
import type { PipelineStep, SavedPipeline } from '../app/store';
import type { ToolModule } from '../tools/types';
import { createIcon } from './icons';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface PipelinesViewOptions {
  tools: readonly RegistryEntry[];
  loadTool: (id: string) => Promise<ToolModule | null>;
  loadPipelines: () => SavedPipeline[];
  savePipelines: (pipelines: SavedPipeline[]) => void;
  draftSteps?: PipelineStep[];
}

/**
 * Renders the Saved Pipelines view (`#/pipelines`): build, save, import/export,
 * and run multi-step local tool recipes with collapsible intermediate outputs.
 */
export function renderPipelinesView(
  container: HTMLElement,
  options: PipelinesViewOptions,
): void {
  const textTools = options.tools.filter((t) => t.kind === 'text');
  const toolNameById = new Map(textTools.map((t) => [t.id, t.name]));
  const knownIds = new Set(textTools.map((t) => t.id));

  let pipelines = options.loadPipelines();
  let selectedId: string | null = pipelines[0]?.id ?? null;

  let draftName = 'New pipeline';
  let draftSteps: PipelineStep[] = options.draftSteps?.length
    ? options.draftSteps.map((s) => ({ toolId: s.toolId, options: { ...s.options } }))
    : [{ toolId: textTools[0]?.id ?? 'json-formatter', options: {} }];
  let isEditingNew = Boolean(options.draftSteps?.length) || pipelines.length === 0;

  const root = el('section', 'jk-pipelines-view');

  const header = el('div', 'jk-pipelines-header');
  const titleWrap = el('div', 'jk-pipelines-title-wrap');
  titleWrap.append(
    el('h1', 'jk-pipelines-title', 'Saved Pipelines'),
    el(
      'p',
      'jk-pipelines-sub',
      'Chain multiple text tools into reusable local recipes. Only tool IDs and options are saved — never your input data.',
    ),
  );

  const headerActions = el('div', 'jk-pipelines-header-actions');
  const newBtn = el('button', 'jk-btn jk-btn-primary', 'New pipeline');
  newBtn.type = 'button';

  const exportBtn = el('button', 'jk-btn', 'Export JSON');
  exportBtn.type = 'button';

  const importLabel = el('label', 'jk-btn', 'Import JSON');
  const importInput = document.createElement('input');
  importInput.type = 'file';
  importInput.accept = '.json,application/json';
  importInput.className = 'jk-sr-only';
  importLabel.appendChild(importInput);

  headerActions.append(newBtn, exportBtn, importLabel);
  header.append(titleWrap, headerActions);

  const statusLine = el('p', 'jk-pipelines-status');
  statusLine.setAttribute('role', 'status');
  statusLine.hidden = true;

  function showStatus(msg: string, isError = false): void {
    statusLine.textContent = msg;
    statusLine.classList.toggle('is-error', isError);
    statusLine.hidden = false;
  }

  const layout = el('div', 'jk-pipelines-layout');
  const listCol = el('aside', 'jk-pipelines-list-col');
  const workCol = el('div', 'jk-pipelines-work-col');
  layout.append(listCol, workCol);

  root.append(header, statusLine, layout);
  container.replaceChildren(root);

  function renderList(): void {
    listCol.replaceChildren();
    const listHeading = el('h2', 'jk-pipelines-section-title', `Recipes (${pipelines.length}/20)`);
    listCol.appendChild(listHeading);

    if (pipelines.length === 0) {
      listCol.appendChild(
        el('p', 'jk-pipelines-empty', 'No saved recipes yet. Create one on the right or use "Save as pipeline…" from any tool.'),
      );
      return;
    }

    const ul = el('ul', 'jk-pipelines-list');
    for (const pipe of pipelines) {
      const li = el('li', 'jk-pipelines-list-item');
      const btn = el('button', 'jk-pipelines-recipe-btn');
      btn.type = 'button';
      if (!isEditingNew && pipe.id === selectedId) {
        btn.classList.add('is-active');
      }
      const nameSpan = el('span', 'jk-pipelines-recipe-name', pipe.name);
      const countSpan = el('span', 'jk-pipelines-recipe-meta', `${pipe.steps.length} step${pipe.steps.length === 1 ? '' : 's'}`);
      btn.append(nameSpan, countSpan);
      btn.addEventListener('click', () => {
        isEditingNew = false;
        selectedId = pipe.id;
        draftName = pipe.name;
        draftSteps = pipe.steps.map((s) => ({ toolId: s.toolId, options: { ...s.options } }));
        renderList();
        renderWorkspace();
      });
      li.appendChild(btn);
      ul.appendChild(li);
    }
    listCol.appendChild(ul);
  }

  function renderWorkspace(): void {
    workCol.replaceChildren();

    const activePipe = !isEditingNew
      ? pipelines.find((p) => p.id === selectedId) ?? null
      : null;
    if (activePipe) {
      draftName = activePipe.name;
      draftSteps = activePipe.steps.map((s) => ({ toolId: s.toolId, options: { ...s.options } }));
    }

    // Recipe editor card
    const editorCard = el('div', 'jk-pipelines-card');
    const nameRow = el('div', 'jk-pipelines-name-row');
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'jk-pipelines-name-input';
    nameInput.value = draftName;
    nameInput.placeholder = 'Pipeline name';
    nameInput.maxLength = 80;
    nameInput.setAttribute('aria-label', 'Pipeline name');
    nameInput.addEventListener('input', () => {
      draftName = nameInput.value;
    });

    const saveBtn = el('button', 'jk-btn jk-btn-primary', activePipe ? 'Update recipe' : 'Save recipe');
    saveBtn.type = 'button';

    nameRow.append(nameInput, saveBtn);
    if (activePipe) {
      const delBtn = el('button', 'jk-btn jk-btn-danger', 'Delete');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        pipelines = pipelines.filter((p) => p.id !== activePipe.id);
        options.savePipelines(pipelines);
        selectedId = pipelines[0]?.id ?? null;
        isEditingNew = pipelines.length === 0;
        showStatus(`Deleted "${activePipe.name}".`);
        renderList();
        renderWorkspace();
      });
      nameRow.appendChild(delBtn);
    }

    const stepsWrap = el('div', 'jk-pipelines-steps');

    function renderSteps(): void {
      stepsWrap.replaceChildren();
      draftSteps.forEach((step, idx) => {
        const row = el('div', 'jk-pipelines-step-row');
        const badge = el('span', 'jk-pipelines-step-num', `${idx + 1}`);
        const select = document.createElement('select');
        select.className = 'jk-pipelines-step-select';
        select.setAttribute('aria-label', `Step ${idx + 1} tool`);
        for (const t of textTools) {
          const opt = document.createElement('option');
          opt.value = t.id;
          opt.textContent = `${t.name} (${t.category})`;
          if (t.id === step.toolId) opt.selected = true;
          select.appendChild(opt);
        }
        select.addEventListener('change', () => {
          draftSteps[idx] = { toolId: select.value, options: {} };
        });

        const removeBtn = el('button', 'jk-btn jk-btn-icon');
        removeBtn.type = 'button';
        removeBtn.setAttribute('aria-label', `Remove step ${idx + 1}`);
        removeBtn.appendChild(createIcon('x', 14));
        removeBtn.disabled = draftSteps.length <= 1;
        removeBtn.addEventListener('click', () => {
          draftSteps.splice(idx, 1);
          renderSteps();
        });

        row.append(badge, select, removeBtn);
        stepsWrap.appendChild(row);
      });
    }

    renderSteps();

    const addStepBtn = el('button', 'jk-btn', '+ Add step');
    addStepBtn.type = 'button';
    addStepBtn.addEventListener('click', () => {
      draftSteps.push({ toolId: textTools[0]?.id ?? 'json-formatter', options: {} });
      renderSteps();
    });

    saveBtn.addEventListener('click', () => {
      const cleanName = draftName.trim();
      if (!cleanName) {
        showStatus('Please enter a pipeline name.', true);
        return;
      }
      if (draftSteps.length === 0) {
        showStatus('Add at least one step.', true);
        return;
      }
      if (activePipe) {
        pipelines = pipelines.map((p) =>
          p.id === activePipe.id
            ? { ...p, name: cleanName, steps: draftSteps.map((s) => ({ ...s })) }
            : p,
        );
        options.savePipelines(pipelines);
        showStatus(`Updated "${cleanName}".`);
      } else {
        if (pipelines.length >= 20) {
          showStatus('Maximum of 20 saved pipelines reached. Delete one first.', true);
          return;
        }
        const id = `pipe-${Date.now()}`;
        const created: SavedPipeline = {
          id,
          name: cleanName,
          steps: draftSteps.map((s) => ({ ...s })),
        };
        pipelines = [created, ...pipelines];
        options.savePipelines(pipelines);
        selectedId = id;
        isEditingNew = false;
        showStatus(`Saved "${cleanName}".`);
      }
      renderList();
      renderWorkspace();
    });

    editorCard.append(nameRow, stepsWrap, addStepBtn);

    // Runner card
    const runnerCard = el('div', 'jk-pipelines-card');
    const runnerTitle = el('h2', 'jk-pipelines-section-title', 'Run Pipeline');

    const inputArea = document.createElement('textarea');
    inputArea.className = 'jk-pipelines-textarea';
    inputArea.rows = 6;
    inputArea.placeholder = 'Paste input for Step 1 (runs locally in memory)…';
    inputArea.setAttribute('aria-label', 'Pipeline input');

    const runBar = el('div', 'jk-pipelines-run-bar');
    const runBtn = el('button', 'jk-btn jk-btn-primary', 'Run pipeline');
    runBtn.type = 'button';
    runBtn.prepend(createIcon('play', 14));
    runBar.appendChild(runBtn);

    const resultsArea = el('div', 'jk-pipelines-results');

    function renderRunResult(result: PipelineRunResult): void {
      resultsArea.replaceChildren();

      if (result.ok) {
        const outHead = el('div', 'jk-pipelines-out-head');
        outHead.appendChild(el('span', 'jk-pipelines-out-label', 'Final output'));
        const copyOutBtn = el('button', 'jk-btn', 'Copy');
        copyOutBtn.type = 'button';
        copyOutBtn.addEventListener('click', () => {
          void navigator.clipboard?.writeText(result.finalOutput);
          copyOutBtn.textContent = 'Copied';
          setTimeout(() => {
            copyOutBtn.textContent = 'Copy';
          }, 1200);
        });
        outHead.appendChild(copyOutBtn);

        const outPre = el('pre', 'jk-pipelines-pre', result.finalOutput);
        resultsArea.append(outHead, outPre);
      } else {
        const errBanner = el(
          'div',
          'jk-pipelines-err-banner',
          `Pipeline halted at Step ${(result.failedStepIndex ?? 0) + 1}.`,
        );
        resultsArea.appendChild(errBanner);
      }

      const traceHeading = el('h3', 'jk-pipelines-trace-title', 'Step trace');
      resultsArea.appendChild(traceHeading);

      for (const stepRes of result.steps) {
        const details = document.createElement('details');
        details.className = `jk-pipelines-step-trace ${stepRes.status === 'error' ? 'is-error' : 'is-ok'}`;
        if (stepRes.status === 'error') details.open = true;

        const summary = document.createElement('summary');
        const label = toolNameById.get(stepRes.toolId) ?? stepRes.toolId;
        summary.textContent = `Step ${stepRes.index + 1}: ${label} — ${stepRes.status === 'ok' ? 'OK' : 'Error'}`;
        details.appendChild(summary);

        if (stepRes.status === 'ok') {
          details.appendChild(el('pre', 'jk-pipelines-pre', stepRes.output ?? ''));
        } else {
          details.appendChild(
            el('p', 'jk-pipelines-step-err-msg', stepRes.error?.message ?? 'Step failed.'),
          );
        }
        resultsArea.appendChild(details);
      }
    }

    runBtn.addEventListener('click', async () => {
      runBtn.disabled = true;
      runBtn.textContent = 'Running…';
      try {
        const res = await runPipeline(draftSteps, inputArea.value, options.loadTool);
        renderRunResult(res);
      } finally {
        runBtn.disabled = false;
        runBtn.textContent = 'Run pipeline';
        runBtn.prepend(createIcon('play', 14));
      }
    });

    runnerCard.append(runnerTitle, inputArea, runBar, resultsArea);
    workCol.append(editorCard, runnerCard);
  }

  newBtn.addEventListener('click', () => {
    isEditingNew = true;
    selectedId = null;
    draftName = 'New pipeline';
    draftSteps = [{ toolId: textTools[0]?.id ?? 'json-formatter', options: {} }];
    renderList();
    renderWorkspace();
  });

  exportBtn.addEventListener('click', () => {
    const json = serializePipelineExport(pipelines);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'devnook-pipelines.json';
    a.click();
    URL.revokeObjectURL(url);
    showStatus(`Exported ${pipelines.length} recipe(s).`);
  });

  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    importInput.value = '';
    if (!file) return;
    const text = await file.text();
    const parsed = parsePipelineImport(text, knownIds);
    if (!parsed.ok) {
      showStatus(parsed.error, true);
      return;
    }
    const existingIds = new Set(pipelines.map((p) => p.id));
    const merged = [
      ...parsed.pipelines.filter((p) => !existingIds.has(p.id)),
      ...pipelines,
    ].slice(0, 20);
    pipelines = merged;
    options.savePipelines(pipelines);
    selectedId = pipelines[0]?.id ?? null;
    isEditingNew = false;
    showStatus(`Imported ${parsed.pipelines.length} recipe(s).`);
    renderList();
    renderWorkspace();
  });

  renderList();
  renderWorkspace();
}
