export function countDisplayLines(text: string): number {
  if (text === '') return 1;
  let lines = 1;
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) lines += 1;
  }
  return lines;
}

/**
 * Builds the gutter string for `lineCount` lines, capping rendered DOM rows
 * so million-character single-run pastes stay instant.
 */
export function buildLineNumberText(lineCount: number, maxLines = 50_000): string {
  const total = Math.max(1, Math.min(lineCount, maxLines));
  const numbers = new Array<string>(total);
  for (let i = 0; i < total; i += 1) {
    numbers[i] = String(i + 1);
  }
  return numbers.join('\n');
}

export interface LineNumberGutter {
  element: HTMLDivElement;
  update(): void;
  destroy(): void;
}

/**
 * Attaches a lightweight, scroll-synced line-number gutter beside a native
 * textarea with zero external dependencies.
 */
export function attachLineNumbers(
  textarea: HTMLTextAreaElement,
  signal: AbortSignal,
): LineNumberGutter {
  const gutter = document.createElement('div');
  gutter.className = 'jk-line-gutter';
  gutter.setAttribute('aria-hidden', 'true');

  const content = document.createElement('pre');
  content.className = 'jk-line-gutter-content';
  gutter.appendChild(content);

  let lastCount = -1;

  function syncScroll(): void {
    content.style.transform = `translateY(${-textarea.scrollTop}px)`;
  }

  function update(): void {
    const count = countDisplayLines(textarea.value);
    if (count !== lastCount) {
      lastCount = count;
      content.textContent = buildLineNumberText(count);
    }
    syncScroll();
  }

  textarea.addEventListener('scroll', syncScroll, { passive: true, signal });
  update();

  return {
    element: gutter,
    update,
    destroy(): void {
      gutter.remove();
    },
  };
}
