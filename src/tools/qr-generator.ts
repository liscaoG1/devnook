import { create } from 'qrcode/lib/core/qrcode';
import type { ToolModule, ToolOptions, TransformResult } from './types';

/**
 * The `qrcode` package's terminal renderer emits ANSI color codes, which
 * would show as garbage in a textarea. Instead we take the raw module
 * matrix from `qrcode/lib/core/qrcode`'s `create` and render it as Unicode half-blocks.
 */
export function renderQrModules(
  modules: { size: number; data: Uint8Array },
  margin: boolean,
): string {
  const quiet = margin ? 4 : 0;
  const size = modules.size + quiet * 2;
  const at = (x: number, y: number): boolean => {
    const mx = x - quiet;
    const my = y - quiet;
    if (mx < 0 || my < 0 || mx >= modules.size || my >= modules.size) return false;
    return modules.data[my * modules.size + mx] === 1;
  };

  const lines: string[] = [];
  for (let y = 0; y < size; y += 2) {
    let line = '';
    for (let x = 0; x < size; x += 1) {
      const top = at(x, y);
      const bottom = y + 1 < size ? at(x, y + 1) : false;
      if (top && bottom) line += '\u2588';
      else if (top) line += '\u2580';
      else if (bottom) line += '\u2584';
      else line += ' ';
    }
    lines.push(line);
  }
  return lines.join('\n');
}

export async function generateQr(
  input: string,
  options: ToolOptions,
): Promise<TransformResult> {
  const text = input.trim();
  if (text === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const level = String(options.level ?? 'M');
  const levelOption: 'L' | 'M' | 'Q' | 'H' =
    level === 'L' || level === 'Q' || level === 'H' ? level : 'M';
  try {
    const qr = create(text, { errorCorrectionLevel: levelOption });
    const output = renderQrModules(qr.modules, options.margin !== false);
    return { status: 'ok', output };
  } catch (err) {
    return {
      status: 'error',
      error: {
        message: err instanceof Error ? err.message : 'Could not generate QR code',
      },
    };
  }
}

const tool: ToolModule = {
  id: 'qr-generator',
  name: 'QR Code Generator',
  category: 'Generate',
  description: 'Generate a QR code as text blocks from a URL or any input.',
  keywords: ['qr', 'code', 'barcode', 'url', 'scan'],
  sample: 'https://example.com',
  outputExtension: '.txt',
  options: [
    {
      key: 'level',
      label: 'Error correction',
      kind: 'select',
      choices: [
        { value: 'L', label: 'Low (L)' },
        { value: 'M', label: 'Medium (M)' },
        { value: 'Q', label: 'Quartile (Q)' },
        { value: 'H', label: 'High (H)' },
      ],
      default: 'M',
    },
    { key: 'margin', label: 'Quiet-zone margin', kind: 'checkbox', default: true },
  ],
  transform: generateQr,
};

export default tool;

/** Renders any text as Unicode-block QR text (used by Wi-Fi / vCard QR tools). */
export function renderQrText(text: string, level: 'L' | 'M' | 'Q' | 'H' = 'M'): string {
  const qr = create(text, { errorCorrectionLevel: level });
  return renderQrModules(qr.modules, true);
}
