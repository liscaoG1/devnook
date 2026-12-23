export function countDisplayLines(text: string): number {
  if (text === '') return 1;
  let lines = 1;
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) lines += 1;
  }
  return lines;
}

/**
 * Builds the gutter string for a contiguous range of 1-based line numbers.
 * Also works as `buildLineNumberText(lineCount)` starting from line 1.
 */
export function buildLineNumberText(
  lineCount: number,
  maxLines = 50_000,
  startLine = 1,
): string {
  const safeStart = Math.max(1, startLine);
  const count = Math.max(1, Math.min(lineCount, maxLines));
  const numbers = new Array<string>(count);
  for (let i = 0; i < count; i += 1) {
    numbers[i] = String(safeStart + i);
  }
  return numbers.join('\n');
}

export interface VisibleLineWindow {
  startLine: number;
  endLine: number;
  offsetY: number;
}

/**
 * Computes the visible 1-based line window for a virtualized gutter so huge
 * files (50k+ lines) only ever render a few dozen DOM lines.
 */
export function visibleLineWindow(
  scrollTop: number,
  viewportHeight: number,
  lineHeight: number,
  totalLines: number,
  overscan = 2,
): VisibleLineWindow {
  const safeLines = Math.max(1, totalLines);
  const safeLineHeight = lineHeight > 0 ? lineHeight : 20.15;
  const safeScrollTop = Math.max(0, scrollTop);
  const safeHeight = viewportHeight > 0 ? viewportHeight : 400;

  const firstVisible = Math.floor(safeScrollTop / safeLineHeight) + 1;
  const visibleCount = Math.ceil(safeHeight / safeLineHeight) + 1;
  const startLine = Math.max(1, Math.min(safeLines, firstVisible - overscan));
  const endLine = Math.max(
    startLine,
    Math.min(safeLines, firstVisible + visibleCount + overscan - 1),
  );
  const offsetY = (startLine - 1) * safeLineHeight - safeScrollTop;
  return { startLine, endLine, offsetY };
}

export interface LineNumberGutter {
  element: HTMLDivElement;
  update(): void;
  destroy(): void;
}

/**
 * Attaches a lightweight, virtualized, scroll-synced line-number gutter
 * beside a native textarea with zero external dependencies.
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

  let totalLines = 1;
  let lastStart = -1;
  let lastEnd = -1;
  let lastDigits = -1;

  function readLineHeight(): number {
    if (typeof window === 'undefined' || !window.getComputedStyle) return 20.15;
    const raw = Number.parseFloat(window.getComputedStyle(textarea).lineHeight);
    return Number.isFinite(raw) && raw > 0 ? raw : 20.15;
  }

  function renderWindow(): void {
    const lineHeight = readLineHeight();
    const { startLine, endLine, offsetY } = visibleLineWindow(
      textarea.scrollTop,
      textarea.clientHeight,
      lineHeight,
      totalLines,
    );

    const digits = Math.max(2, String(totalLines).length);
    if (digits !== lastDigits) {
      lastDigits = digits;
      gutter.style.minWidth = `calc(${digits}ch + 16px)`;
    }

    if (startLine !== lastStart || endLine !== lastEnd) {
      lastStart = startLine;
      lastEnd = endLine;
      content.textContent = buildLineNumberText(
        endLine - startLine + 1,
        endLine - startLine + 1,
        startLine,
      );
    }
    content.style.transform = `translateY(${offsetY}px)`;
  }

  function update(): void {
    totalLines = countDisplayLines(textarea.value);
    renderWindow();
  }

  textarea.addEventListener('scroll', renderWindow, { passive: true, signal });

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(renderWindow);
    resizeObserver.observe(textarea);
  }

  update();

  return {
    element: gutter,
    update,
    destroy(): void {
      resizeObserver?.disconnect();
      resizeObserver = null;
      gutter.remove();
    },
  };
}
