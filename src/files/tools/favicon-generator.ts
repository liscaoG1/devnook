import { copyText, createObjectUrlTracker, downloadBlob } from '../downloads';
import { createDropzone } from '../dropzone';
import { createFileToolUi, makeBadge, makeButton } from '../fileUi';
import { formatForFile } from '../imageBatch';
import { buildIco } from '../ico';
import { checkPixels, checkSize, MAX_IMAGE_BYTES } from '../guards';
import { parseImageDimensions } from '../image/pipeline';
import { createImageJobQueue } from '../image/queue';
import { createTwoPaneLayout } from '../layout';
import { formatBytes } from '../paths';
import type { FileToolModule } from '../types';

const PNG_SIZES = [16, 32, 48, 180, 192, 512] as const;
const ICO_SIZES = [16, 32, 48] as const;

type GeneratedFile =
  | {
      kind: 'binary';
      name: string;
      bytes: Uint8Array;
      mimeType: string;
      meta: string;
      previewUrl: string;
    }
  | {
      kind: 'text';
      name: string;
      text: string;
      mimeType: string;
    };

interface LoadedImage {
  file: File;
  width: number;
  height: number;
  previewUrl: string;
}

function heading(text: string): HTMLHeadingElement {
  const element = document.createElement('h2');
  element.className = 'jk-batch-heading';
  element.textContent = text;
  return element;
}

function blobFromBytes(bytes: Uint8Array, type: string): Blob {
  return new Blob([bytes as unknown as BlobPart], { type });
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function buildManifest(backgroundColor: string): string {
  return `${JSON.stringify(
    {
      name: 'App',
      short_name: 'App',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
      display: 'standalone',
      background_color: backgroundColor,
      theme_color: backgroundColor,
    },
    null,
    2,
  )}\n`;
}

const SNIPPET = [
  '<link rel="icon" href="/favicon.ico" sizes="any">',
  '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
].join('\n');

const module: FileToolModule = {
  id: 'favicon-generator',
  name: 'Favicon & App Icons',
  category: 'Files & assets',
  description:
    'Generate favicon ICO, app icon PNGs, manifest and HTML snippet from one image.',
  keywords: [
    'favicon',
    'icon',
    'ico',
    'apple-touch',
    'manifest',
    'pwa',
    'asset',
    'image',
  ],
  inputDescription: 'One PNG, JPEG or WebP image up to 50 MB.',
  mount(container, context) {
    const abort = new AbortController();
    const { signal } = abort;
    const ui = createFileToolUi(container, { className: 'jk-favicon-tool' });
    const layout = createTwoPaneLayout({
      className: 'jk-favicon-layout',
      inputLabel: 'Source image',
      outputLabel: 'Generated files',
      getSplit: context.getSplit,
      saveSplit: context.saveSplit,
    });
    ui.body.appendChild(layout.element);

    const previews = createObjectUrlTracker();
    const jobQueue = createImageJobQueue();
    let loaded: LoadedImage | null = null;
    let outputs: GeneratedFile[] = [];
    let loadSeq = 0;
    let generating = false;
    let zipping = false;
    let destroyed = false;

    // --- input pane ---------------------------------------------------------

    const dropzone = createDropzone({
      accept: 'image/png,image/jpeg,image/webp',
      multiple: false,
      label: 'Drop a PNG, JPEG or WebP image here',
      hint: 'One image up to 50 MB · icons are generated locally',
      allowPaste: true,
      onFiles: (files) => {
        const file = files[0];
        if (file) void loadFile(file);
      },
    });

    const previewBox = document.createElement('figure');
    previewBox.className = 'jk-favicon-preview';
    const previewImage = document.createElement('img');
    previewImage.alt = '';
    const previewCaption = document.createElement('figcaption');
    previewCaption.className = 'jk-favicon-file-info';
    const fileName = document.createElement('span');
    fileName.className = 'jk-batch-name';
    const fileMeta = document.createElement('span');
    fileMeta.className = 'jk-batch-meta';
    previewCaption.append(fileName, fileMeta);
    previewBox.append(previewImage, previewCaption);
    previewBox.hidden = true;

    const emptyInput = document.createElement('p');
    emptyInput.className = 'jk-favicon-empty';
    emptyInput.textContent = 'No image selected yet.';

    const backgroundControls = document.createElement('div');
    backgroundControls.className = 'jk-favicon-background';
    const fillLabel = document.createElement('label');
    fillLabel.className = 'jk-field jk-check-field';
    const fillBackground = document.createElement('input');
    fillBackground.type = 'checkbox';
    fillLabel.append(fillBackground, document.createTextNode('Fill background'));
    const backgroundColor = document.createElement('input');
    backgroundColor.type = 'color';
    backgroundColor.value = '#ffffff';
    backgroundColor.className = 'jk-color';
    const backgroundField = document.createElement('label');
    backgroundField.className = 'jk-field';
    const backgroundFieldLabel = document.createElement('span');
    backgroundFieldLabel.textContent = 'Background colour';
    backgroundField.append(backgroundFieldLabel, backgroundColor);
    backgroundControls.append(fillLabel, backgroundField);

    const actions = document.createElement('div');
    actions.className = 'jk-batch-actions';
    const generateButton = makeButton('Generate icons', 'jk-favicon-generate', 'sparkles');
    const clearButton = makeButton('Clear', 'jk-favicon-clear', 'trash');
    actions.append(generateButton, clearButton);
    generateButton.disabled = true;
    clearButton.disabled = true;

    layout.primaryPane.append(
      dropzone.element,
      emptyInput,
      previewBox,
      backgroundControls,
      actions,
    );

    // --- output pane --------------------------------------------------------

    const outputHead = document.createElement('div');
    outputHead.className = 'jk-batch-results-head';
    const downloadZipButton = makeButton(
      'Download all (.zip)',
      'jk-favicon-download-zip',
      'zip',
    );
    downloadZipButton.disabled = true;
    outputHead.append(heading('Generated files'), downloadZipButton);

    const outputsList = document.createElement('ul');
    outputsList.className = 'jk-batch-results';
    outputsList.setAttribute('aria-label', 'Generated files');

    const outputsEmpty = document.createElement('p');
    outputsEmpty.className = 'jk-favicon-empty';
    outputsEmpty.textContent = 'Generated icons will appear here.';

    function textSection(title: string): {
      section: HTMLElement;
      textarea: HTMLTextAreaElement;
      copyButton: HTMLButtonElement;
      downloadButton: HTMLButtonElement;
    } {
      const section = document.createElement('section');
      section.className = 'jk-favicon-text-section';
      const textarea = document.createElement('textarea');
      textarea.className = 'jk-favicon-text';
      textarea.readOnly = true;
      textarea.rows = 5;
      textarea.spellcheck = false;
      const buttons = document.createElement('div');
      buttons.className = 'jk-batch-actions';
      const copyButton = makeButton('Copy', 'jk-favicon-copy', 'copy');
      const downloadButton = makeButton('Download', 'jk-favicon-download-text', 'download');
      buttons.append(copyButton, downloadButton);
      section.append(heading(title), textarea, buttons);
      return { section, textarea, copyButton, downloadButton };
    }

    const manifestSection = textSection('Web app manifest');
    const snippetSection = textSection('HTML snippet');

    layout.outputPane.append(
      outputHead,
      outputsEmpty,
      outputsList,
      manifestSection.section,
      snippetSection.section,
    );

    // --- rendering and state ----------------------------------------------------

    function updateControls(): void {
      if (destroyed) return;
      generateButton.disabled = !loaded || generating;
      clearButton.disabled = !loaded || generating;
      fillBackground.disabled = !loaded || generating;
      backgroundColor.disabled = !loaded || generating || !fillBackground.checked;
      backgroundControls.inert = !loaded || generating;
      backgroundControls.classList.toggle('is-disabled', !loaded || generating);
      dropzone.element.classList.toggle('is-disabled', generating);
      downloadZipButton.disabled = outputs.length === 0 || generating || zipping;
    }

    function renderFileInfo(): void {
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
        `${formatBytes(loaded.file.size)} · ${loaded.width} × ${loaded.height}`;
    }

    function clearOutputs(): void {
      for (const output of outputs) {
        if (output.kind === 'binary') previews.revoke(output.previewUrl);
      }
      outputs = [];
      outputsList.replaceChildren();
      outputsEmpty.hidden = false;
      manifestSection.textarea.value = '';
      snippetSection.textarea.value = '';
      downloadZipButton.disabled = true;
    }

    function renderOutputs(): void {
      outputsList.replaceChildren();
      outputsEmpty.hidden = outputs.some((output) => output.kind === 'binary');

      for (const output of outputs) {
        if (output.kind !== 'binary') continue;
        const item = document.createElement('li');
        item.className = 'jk-batch-result';

        const thumb = document.createElement('img');
        thumb.className = 'jk-batch-thumb';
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
        meta.textContent = output.meta;
        info.append(name, meta);

        const download = makeButton('Download', 'jk-favicon-download', 'download');
        download.addEventListener(
          'click',
          () => {
            downloadBlob(blobFromBytes(output.bytes, output.mimeType), output.name);
          },
          { signal },
        );

        item.append(thumb, info, makeBadge('Ready', 'success'), download);
        outputsList.appendChild(item);
      }

      const manifest = outputs.find(
        (output): output is Extract<GeneratedFile, { kind: 'text' }> =>
          output.kind === 'text' && output.name === 'site.webmanifest',
      );
      const snippet = outputs.find(
        (output): output is Extract<GeneratedFile, { kind: 'text' }> =>
          output.kind === 'text' && output.name === 'snippet.html',
      );
      manifestSection.textarea.value = manifest?.text ?? '';
      snippetSection.textarea.value = snippet?.text ?? '';
      manifestSection.section.hidden = manifest === undefined;
      snippetSection.section.hidden = snippet === undefined;
      downloadZipButton.disabled = outputs.length === 0 || generating || zipping;
    }

    function clearLoaded(): void {
      loadSeq += 1;
      jobQueue.cancelAll();
      generating = false;
      if (loaded) previews.revoke(loaded.previewUrl);
      loaded = null;
      clearOutputs();
      renderFileInfo();
      updateControls();
    }

    // --- loading ------------------------------------------------------------------

    async function loadFile(file: File): Promise<void> {
      if (destroyed) return;
      const seq = ++loadSeq;
      jobQueue.cancelAll();
      generating = false;
      clearOutputs();
      ui.clearError();
      updateControls();

      const isSvg =
        file.type.toLowerCase() === 'image/svg+xml' ||
        file.name.toLowerCase().endsWith('.svg');
      if (isSvg) {
        ui.showError(
          'SVG inputs are not supported here. Use SVG → PNG to rasterise it first.',
        );
        return;
      }

      const sizeGuard = checkSize(file.size, MAX_IMAGE_BYTES, `"${file.name}"`);
      if (!sizeGuard.ok) {
        ui.showError(sizeGuard.error.message);
        return;
      }

      if (!formatForFile(file)) {
        ui.showError(`"${file.name}" is not a PNG, JPEG or WebP image.`);
        return;
      }

      ui.setStatus('Reading image…');
      let header: Uint8Array;
      try {
        header = new Uint8Array(await file.slice(0, 1024 * 1024).arrayBuffer());
      } catch {
        if (!destroyed && seq === loadSeq) ui.showError('The image could not be read.');
        return;
      }
      if (destroyed || seq !== loadSeq) return;

      const dimensions = parseImageDimensions(header);
      if (
        !dimensions ||
        (dimensions.kind !== 'png' &&
          dimensions.kind !== 'jpeg' &&
          dimensions.kind !== 'webp')
      ) {
        ui.showError(`"${file.name}" could not be read as a PNG, JPEG or WebP image.`);
        return;
      }

      const pixelGuard = checkPixels(dimensions.width, dimensions.height);
      if (!pixelGuard.ok) {
        ui.showError(`"${file.name}": ${pixelGuard.error.message}`);
        return;
      }

      if (loaded) previews.revoke(loaded.previewUrl);
      loaded = {
        file,
        width: dimensions.width,
        height: dimensions.height,
        previewUrl: previews.create(file),
      };
      renderFileInfo();
      updateControls();
      ui.setStatus('Image loaded. Choose Generate icons to create the set.');
    }

    // --- generation -----------------------------------------------------------------

    async function generate(): Promise<void> {
      if (!loaded || generating || destroyed) return;
      const current = loaded;
      const seq = loadSeq;
      generating = true;
      clearOutputs();
      ui.clearError();
      updateControls();

      const background = fillBackground.checked ? backgroundColor.value : undefined;
      const rendered = new Map<number, { bytes: Uint8Array; mimeType: string }>();

      try {
        for (const size of PNG_SIZES) {
          if (destroyed || seq !== loadSeq || loaded !== current) return;
          ui.setStatus(`Generating ${size} × ${size}…`);
          const result = await jobQueue.enqueue({
            id: `favicon-${seq}-${size}`,
            file: current.file,
            job: {
              format: 'png',
              width: size,
              height: size,
              fit: 'cover',
              background,
            },
          });
          if (destroyed || seq !== loadSeq || loaded !== current) return;
          rendered.set(size, result);
        }

        const frame = (size: number) => {
          const result = rendered.get(size);
          if (!result) throw new Error(`The ${size} pixel icon could not be generated.`);
          return result;
        };

        const ico = buildIco(
          ICO_SIZES.map((size) => ({
            width: size,
            height: size,
            png: frame(size).bytes,
          })),
        );

        const binary = (
          name: string,
          bytes: Uint8Array,
          mimeType: string,
          meta: string,
          previewBytes: Uint8Array,
          previewType: string,
        ): GeneratedFile => ({
          kind: 'binary',
          name,
          bytes,
          mimeType,
          meta,
          previewUrl: previews.create(blobFromBytes(previewBytes, previewType)),
        });

        outputs = [
          binary(
            'favicon.ico',
            ico,
            'image/x-icon',
            `${formatBytes(ico.length)} · 16 × 16, 32 × 32, 48 × 48`,
            frame(32).bytes,
            'image/png',
          ),
          binary(
            'favicon-32x32.png',
            frame(32).bytes,
            'image/png',
            `${formatBytes(frame(32).bytes.length)} · 32 × 32 · PNG`,
            frame(32).bytes,
            'image/png',
          ),
          binary(
            'apple-touch-icon.png',
            frame(180).bytes,
            'image/png',
            `${formatBytes(frame(180).bytes.length)} · 180 × 180 · PNG`,
            frame(180).bytes,
            'image/png',
          ),
          binary(
            'icon-192.png',
            frame(192).bytes,
            'image/png',
            `${formatBytes(frame(192).bytes.length)} · 192 × 192 · PNG`,
            frame(192).bytes,
            'image/png',
          ),
          binary(
            'icon-512.png',
            frame(512).bytes,
            'image/png',
            `${formatBytes(frame(512).bytes.length)} · 512 × 512 · PNG`,
            frame(512).bytes,
            'image/png',
          ),
          {
            kind: 'text',
            name: 'site.webmanifest',
            text: buildManifest(background ?? '#ffffff'),
            mimeType: 'application/manifest+json',
          },
          {
            kind: 'text',
            name: 'snippet.html',
            text: `${SNIPPET}\n`,
            mimeType: 'text/html',
          },
        ];

        renderOutputs();
        ui.setStatus('Icon set ready.');
      } catch (error) {
        if (destroyed || seq !== loadSeq || loaded !== current) return;
        if (!isAbortError(error)) {
          ui.showError(
            error instanceof Error
              ? error.message
              : 'The icons could not be generated.',
          );
        }
      } finally {
        if (!destroyed && seq === loadSeq) {
          generating = false;
          updateControls();
        }
      }
    }

    async function downloadZip(): Promise<void> {
      if (outputs.length === 0 || generating || zipping || destroyed) return;
      zipping = true;
      updateControls();
      ui.setStatus('Building ZIP…');
      try {
        const { zipSync } = await import('fflate');
        const files: Record<string, Uint8Array> = {};
        for (const output of outputs) {
          files[output.name] =
            output.kind === 'binary'
              ? output.bytes
              : new TextEncoder().encode(output.text);
        }
        const archive = zipSync(files, { level: 0 });
        downloadBlob(blobFromBytes(archive, 'application/zip'), 'devnook-favicons.zip');
        ui.setStatus('Downloaded the icon set as a ZIP.');
      } catch (error) {
        ui.showError(
          error instanceof Error
            ? `Could not create the ZIP: ${error.message}`
            : 'Could not create the ZIP.',
        );
      } finally {
        if (!destroyed) {
          zipping = false;
          updateControls();
        }
      }
    }

    // --- wiring -----------------------------------------------------------------------

    function handleOptionsChanged(): void {
      if (destroyed || generating) return;
      if (outputs.length > 0) {
        clearOutputs();
        ui.setStatus('Options changed. Generate again to refresh the icon set.');
      }
      updateControls();
    }

    fillBackground.addEventListener('change', handleOptionsChanged, { signal });
    backgroundColor.addEventListener('input', handleOptionsChanged, { signal });
    generateButton.addEventListener('click', () => void generate(), { signal });
    clearButton.addEventListener(
      'click',
      () => {
        clearLoaded();
        ui.clearError();
        ui.setStatus('');
      },
      { signal },
    );
    downloadZipButton.addEventListener('click', () => void downloadZip(), { signal });

    manifestSection.copyButton.addEventListener(
      'click',
      () => {
        void copyText(manifestSection.textarea.value).then((copied) => {
          if (!destroyed) ui.setStatus(copied ? 'Manifest copied.' : 'Copy failed.');
        });
      },
      { signal },
    );
    snippetSection.copyButton.addEventListener(
      'click',
      () => {
        void copyText(snippetSection.textarea.value).then((copied) => {
          if (!destroyed) ui.setStatus(copied ? 'Snippet copied.' : 'Copy failed.');
        });
      },
      { signal },
    );
    manifestSection.downloadButton.addEventListener(
      'click',
      () => {
        downloadBlob(
          new Blob([manifestSection.textarea.value], {
            type: 'application/manifest+json',
          }),
          'site.webmanifest',
        );
      },
      { signal },
    );
    snippetSection.downloadButton.addEventListener(
      'click',
      () => {
        downloadBlob(
          new Blob([snippetSection.textarea.value], { type: 'text/html' }),
          'snippet.html',
        );
      },
      { signal },
    );

    renderFileInfo();
    clearOutputs();
    manifestSection.section.hidden = true;
    snippetSection.section.hidden = true;
    updateControls();
    ui.setStatus('');

    return {
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loadSeq += 1;
        abort.abort();
        jobQueue.destroy();
        dropzone.destroy();
        layout.destroy();
        if (loaded) previews.revoke(loaded.previewUrl);
        for (const output of outputs) {
          if (output.kind === 'binary') previews.revoke(output.previewUrl);
        }
        loaded = null;
        outputs = [];
        previews.revokeAll();
        ui.root.remove();
      },
    };
  },
};

export default module;
