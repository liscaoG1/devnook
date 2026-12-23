import { createIcon } from '../components/icons';

export interface DropzoneOptions {
  accept: string;
  multiple?: boolean;
  label: string;
  hint: string;
  allowPaste?: boolean;
  onFiles(files: File[]): void;
}

export interface DropzoneHandle {
  element: HTMLElement;
  open(): void;
  reset(): void;
  destroy(): void;
}

/**
 * Creates a keyboard-accessible local file drop target. It only reads the
 * selected File handles; no file content is rendered or uploaded.
 */
export function createDropzone(options: DropzoneOptions): DropzoneHandle {
  const controller = new AbortController();
  const { signal } = controller;

  const element = document.createElement('div');
  element.className = 'jk-dropzone';

  const icon = document.createElement('span');
  icon.className = 'jk-dropzone-icon';
  icon.appendChild(createIcon('upload', 26));

  const label = document.createElement('p');
  label.className = 'jk-dropzone-label';
  label.textContent = options.label;

  const hint = document.createElement('p');
  hint.className = 'jk-dropzone-hint';
  hint.textContent = options.hint;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'jk-button jk-dropzone-choose';
  button.textContent = options.multiple ? 'Choose files' : 'Choose file';

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = options.accept;
  input.multiple = Boolean(options.multiple);
  input.className = 'jk-visually-hidden';
  input.tabIndex = -1;

  element.append(icon, label, hint, button, input);

  function emit(files: FileList | null): void {
    if (!files || files.length === 0) return;
    options.onFiles(Array.from(files));
  }

  button.addEventListener(
    'click',
    (event) => {
      event.stopPropagation();
      input.click();
    },
    { signal },
  );

  element.addEventListener(
    'click',
    (event) => {
      const target = event.target;
      if (target instanceof Element && target.closest('.jk-dropzone-choose')) return;
      input.click();
    },
    { signal },
  );

  input.addEventListener(
    'change',
    () => {
      const files = input.files;
      emit(files);
      input.value = '';
    },
    { signal },
  );

  element.addEventListener(
    'dragenter',
    (event) => {
      event.preventDefault();
      element.classList.add('is-dragover');
    },
    { signal },
  );

  element.addEventListener(
    'dragover',
    (event) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      element.classList.add('is-dragover');
    },
    { signal },
  );

  element.addEventListener(
    'dragleave',
    (event) => {
      const next = event.relatedTarget;
      if (next instanceof Node && element.contains(next)) return;
      element.classList.remove('is-dragover');
    },
    { signal },
  );

  element.addEventListener(
    'drop',
    (event) => {
      event.preventDefault();
      element.classList.remove('is-dragover');
      emit(event.dataTransfer?.files ?? null);
    },
    { signal },
  );

  if (options.allowPaste) {
    document.addEventListener(
      'paste',
      (event) => {
        const files = event.clipboardData?.files;
        if (!files || files.length === 0) return;
        const images = Array.from(files).filter((file) => file.type.startsWith('image/'));
        if (images.length === 0) return;
        event.preventDefault();
        options.onFiles(images);
      },
      { signal },
    );
  }

  return {
    element,
    open(): void {
      input.click();
    },
    reset(): void {
      input.value = '';
      element.classList.remove('is-dragover');
    },
    destroy(): void {
      controller.abort();
      element.remove();
    },
  };
}
