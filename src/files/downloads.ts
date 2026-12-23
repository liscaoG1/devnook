import { sanitizeBaseName } from './paths';

/** Triggers a local download for a Blob. Content never leaves the browser. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = sanitizeBaseName(filename, 'download');
  anchor.rel = 'noopener';
  anchor.hidden = true;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export interface ObjectUrlTracker {
  create(blob: Blob): string;
  revoke(url: string): void;
  revokeAll(): void;
}

/** Tracks preview/download object URLs so they can be revoked deterministically. */
export function createObjectUrlTracker(): ObjectUrlTracker {
  const urls = new Set<string>();

  return {
    create(blob: Blob): string {
      const url = URL.createObjectURL(blob);
      urls.add(url);
      return url;
    },

    revoke(url: string): void {
      if (!urls.delete(url)) return;
      URL.revokeObjectURL(url);
    },

    revokeAll(): void {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    },
  };
}

/** Copies text via the async clipboard API with a selection fallback. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to the selection-based copy path.
  }

  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    document.body.appendChild(area);
    area.select();
    const copied =
      typeof document.execCommand === 'function' && document.execCommand('copy');
    area.remove();
    return copied;
  } catch {
    return false;
  }
}
