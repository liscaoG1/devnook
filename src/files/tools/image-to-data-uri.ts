import { buildDataUri, resolveImageMime } from '../dataUri';
import { copyText, createObjectUrlTracker, downloadBlob } from '../downloads';
import { createDropzone } from '../dropzone';
import { createFileToolUi, makeButton } from '../fileUi';
import { checkSize, MAX_DATA_URI_BYTES } from '../guards';
import { parseImageDimensions } from '../image/pipeline';
import { createTwoPaneLayout } from '../layout';
import { formatBytes, sanitizeBaseName } from '../paths';
import { parseSvgIntrinsicSize } from '../svg';
import type { FileToolModule } from '../types';

interface LoadedImage {
  file: File;
  mimeType: string;
  dataUri: string;
  css: string;
  html: string;
  stem: string;
  dimensions: string;
  previewUrl: string | null;
  isSvg: boolean;
}

function heading(text: string): HTMLHeadingElement {
  const element = document.createElement('h2');
  element.className = 'jk-batch-heading';
  element.textContent = text;
  return element;
}

function statRow(label: string, value: string): HTMLDivElement {
  const row = document.createElement('div');
  const term = document.createElement('dt');
  term.textContent = label;
  const description = document.createElement('dd');
  description.textContent = value;
  row.append(term, description);
  return row;
}

function overheadText(originalBytes: number, encodedLength: number): string {
  if (originalBytes <= 0) return '—';
  const difference = encodedLength - originalBytes;
  const percent = (difference / originalBytes) * 100;
  const sign = percent > 0 ? '+' : '';
  return `${sign}${percent.toFixed(1)}%`;
}

const module: FileToolModule = {
  id: 'image-to-data-uri',
  name: 'Image → Data URI',
  category: 'Files & assets',
  description: 'Encode a small image or SVG as a local data URI with CSS and HTML snippets.',
  keywords: ['image', 'data uri', 'base64', 'inline', 'css', 'svg', 'encode', 'asset'],
  inputDescription: 'One PNG, JPEG, WebP, GIF or SVG file up to 5 MB.',
  mount(container, context) {
    const abort = new AbortController();
    const { signal } = abort;
    const ui = createFileToolUi(container, { className: 'jk-datauri-tool' });
    const layout = createTwoPaneLayout({
      className: 'jk-datauri-layout',
      inputLabel: 'Image',
      outputLabel: 'Data URI',
      getSplit: context.getSplit,
      saveSplit: context.saveSplit,
    });
    ui.body.appendChild(layout.element);

    const previews = createObjectUrlTracker();
    let loaded: LoadedImage | null = null;
    let loadSeq = 0;
    let destroyed = false;

    // --- input pane ---------------------------------------------------------

    const dropzone = createDropzone({
      accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg',
      multiple: false,
      label: 'Drop an image or SVG here',
      hint: 'PNG, JPEG, WebP, GIF or SVG up to 5 MB · encoded locally',
      allowPaste: true,
      onFiles: (files) => {
        const file = files[0];
        if (file) void loadFile(file);
      },
    });

    const emptyInput = document.createElement('p');
    emptyInput.className = 'jk-datauri-empty';
    emptyInput.textContent = 'No file selected yet.';

    const previewBox = document.createElement('figure');
    previewBox.className = 'jk-datauri-preview';
    const previewImage = document.createElement('img');
    previewImage.alt = '';
    previewBox.appendChild(previewImage);
    previewBox.hidden = true;

    const svgNote = document.createElement('p');
    svgNote.className = 'jk-datauri-note';
    svgNote.textContent =
      'SVG preview is intentionally not rendered. Only its metadata and encoded bytes are shown.';
    svgNote.hidden = true;

    const clearButton = makeButton('Clear', 'jk-datauri-clear', 'trash');
    clearButton.disabled = true;

    layout.primaryPane.append(dropzone.element, emptyInput, previewBox, svgNote, clearButton);

    // --- output pane --------------------------------------------------------

    const statsEmpty = document.createElement('p');
    statsEmpty.className = 'jk-datauri-empty';
    statsEmpty.textContent = 'Encoded output and statistics will appear here.';

    const stats = document.createElement('dl');
    stats.className = 'jk-metadata-fields';
    stats.hidden = true;

    function textSection(title: string, rows: number): {
      section: HTMLElement;
      textarea: HTMLTextAreaElement;
      copyButton: HTMLButtonElement;
      downloadButton: HTMLButtonElement;
    } {
      const section = document.createElement('section');
      section.className = 'jk-datauri-text-section';
      section.hidden = true;
      const textarea = document.createElement('textarea');
      textarea.className = 'jk-datauri-text';
      textarea.readOnly = true;
      textarea.rows = rows;
      textarea.spellcheck = false;
      const buttons = document.createElement('div');
      buttons.className = 'jk-batch-actions';
      const copyButton = makeButton('Copy', 'jk-datauri-copy', 'copy');
      const downloadButton = makeButton('Download', 'jk-datauri-download', 'download');
      copyButton.disabled = true;
      downloadButton.disabled = true;
      buttons.append(copyButton, downloadButton);
      section.append(heading(title), textarea, buttons);
      return { section, textarea, copyButton, downloadButton };
    }

    const dataUriSection = textSection('Data URI', 6);
    const cssSection = textSection('CSS', 3);
    const htmlSection = textSection('HTML', 3);

    layout.outputPane.append(
      heading('Encoding'),
      statsEmpty,
      stats,
      dataUriSection.section,
      cssSection.section,
      htmlSection.section,
    );

    // --- rendering and state ----------------------------------------------------

    function setSectionsEnabled(enabled: boolean): void {
      for (const section of [dataUriSection, cssSection, htmlSection]) {
        section.copyButton.disabled = !enabled;
        section.downloadButton.disabled = !enabled;
      }
    }

    function render(): void {
      if (!loaded) {
        emptyInput.hidden = false;
        previewBox.hidden = true;
        previewImage.removeAttribute('src');
        svgNote.hidden = true;
        statsEmpty.hidden = false;
        stats.hidden = true;
        stats.replaceChildren();
        for (const section of [dataUriSection, cssSection, htmlSection]) {
          section.textarea.value = '';
          section.section.hidden = true;
        }
        setSectionsEnabled(false);
        clearButton.disabled = true;
        return;
      }

      emptyInput.hidden = true;
      svgNote.hidden = !loaded.isSvg;
      if (loaded.previewUrl) {
        previewBox.hidden = false;
        previewImage.src = loaded.previewUrl;
      } else {
        previewBox.hidden = true;
        previewImage.removeAttribute('src');
      }

      statsEmpty.hidden = true;
      stats.hidden = false;
      stats.replaceChildren(
        statRow('File', loaded.file.name),
        statRow('Size', formatBytes(loaded.file.size)),
        statRow('Type', loaded.mimeType),
        statRow('Dimensions', loaded.dimensions),
        statRow('Data URI length', `${loaded.dataUri.length} chars`),
        statRow(
          'Overhead',
          overheadText(loaded.file.size, loaded.dataUri.length),
        ),
      );

      dataUriSection.textarea.value = loaded.dataUri;
      cssSection.textarea.value = loaded.css;
      htmlSection.textarea.value = loaded.html;
      dataUriSection.section.hidden = false;
      cssSection.section.hidden = false;
      htmlSection.section.hidden = false;
      setSectionsEnabled(true);
      clearButton.disabled = false;
    }

    function clearLoaded(): void {
      loadSeq += 1;
      if (loaded?.previewUrl) previews.revoke(loaded.previewUrl);
      loaded = null;
      render();
    }

    function dimensionsFor(mimeType: string, bytes: Uint8Array): string {
      if (mimeType === 'image/svg+xml') {
        try {
          const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
          const size = parseSvgIntrinsicSize(text);
          return size
            ? `${Math.round(size.width)} × ${Math.round(size.height)}`
            : 'Not specified';
        } catch {
          return 'Not specified';
        }
      }
      const parsed = parseImageDimensions(bytes.subarray(0, 1024 * 1024));
      return parsed ? `${parsed.width} × ${parsed.height}` : 'Unavailable';
    }

    async function loadFile(file: File): Promise<void> {
      if (destroyed) return;
      const seq = ++loadSeq;
      if (loaded?.previewUrl) previews.revoke(loaded.previewUrl);
      loaded = null;
      render();
      ui.clearError();

      const sizeGuard = checkSize(file.size, MAX_DATA_URI_BYTES, `"${file.name}"`);
      if (!sizeGuard.ok) {
        ui.showError(sizeGuard.error.message);
        return;
      }

      const mimeType = resolveImageMime(file);
      if (!mimeType) {
        ui.showError(
          `"${file.name}" is not a PNG, JPEG, WebP, GIF or SVG image.`,
        );
        return;
      }

      ui.setStatus('Encoding image…');
      let bytes: Uint8Array;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch {
        if (!destroyed && seq === loadSeq) ui.showError('The file could not be read.');
        return;
      }
      if (destroyed || seq !== loadSeq) return;

      let dataUri: string;
      try {
        dataUri = buildDataUri(mimeType, bytes);
      } catch (error) {
        ui.showError(
          error instanceof Error ? error.message : 'The file could not be encoded.',
        );
        return;
      }

      const isSvg = mimeType === 'image/svg+xml';
      const stem =
        sanitizeBaseName(file.name).replace(/\.[^.]*$/, '') || 'image';
      loaded = {
        file,
        mimeType,
        dataUri,
        css: `url("${dataUri}")`,
        html: `<img src="${dataUri}" alt="">`,
        stem,
        dimensions: dimensionsFor(mimeType, bytes),
        previewUrl:
          !isSvg && bytes.length > 0 ? previews.create(file) : null,
        isSvg,
      };
      render();
      ui.setStatus('Data URI ready.');
    }

    // --- wiring ------------------------------------------------------------------

    function wireCopy(
      button: HTMLButtonElement,
      textarea: HTMLTextAreaElement,
      label: string,
    ): void {
      button.addEventListener(
        'click',
        () => {
          if (destroyed || !loaded) return;
          void copyText(textarea.value).then((copied) => {
            if (!destroyed) ui.setStatus(copied ? `${label} copied.` : 'Copy failed.');
          });
        },
        { signal },
      );
    }

    function wireDownload(
      button: HTMLButtonElement,
      textarea: HTMLTextAreaElement,
      suffix: string,
    ): void {
      button.addEventListener(
        'click',
        () => {
          if (destroyed || !loaded) return;
          downloadBlob(
            new Blob([textarea.value], { type: 'text/plain;charset=utf-8' }),
            `${loaded.stem}${suffix}`,
          );
        },
        { signal },
      );
    }

    wireCopy(dataUriSection.copyButton, dataUriSection.textarea, 'Data URI');
    wireCopy(cssSection.copyButton, cssSection.textarea, 'CSS snippet');
    wireCopy(htmlSection.copyButton, htmlSection.textarea, 'HTML snippet');
    wireDownload(dataUriSection.downloadButton, dataUriSection.textarea, '.datauri');
    wireDownload(cssSection.downloadButton, cssSection.textarea, '-css.txt');
    wireDownload(htmlSection.downloadButton, htmlSection.textarea, '-html.txt');

    clearButton.addEventListener(
      'click',
      () => {
        clearLoaded();
        ui.clearError();
        ui.setStatus('');
      },
      { signal },
    );

    render();
    ui.setStatus('');

    return {
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loadSeq += 1;
        abort.abort();
        dropzone.destroy();
        layout.destroy();
        if (loaded?.previewUrl) previews.revoke(loaded.previewUrl);
        loaded = null;
        previews.revokeAll();
        ui.root.remove();
      },
    };
  },
};

export default module;
