import type { ToolModule, ToolOptions, TransformResult } from './types';

const CONTROL_NAMES = [
  'NUL', 'SOH', 'STX', 'ETX', 'EOT', 'ENQ', 'ACK', 'BEL', 'BS', 'HT',
  'LF', 'VT', 'FF', 'CR', 'SO', 'SI', 'DLE', 'DC1', 'DC2', 'DC3', 'DC4',
  'NAK', 'SYN', 'ETB', 'CAN', 'EM', 'SUB', 'ESC', 'FS', 'GS', 'RS', 'US',
];

export function asciiTable(_input: string, options: ToolOptions): TransformResult {
  const format = String(options.format ?? 'full');
  const lines = ['DEC OCT HEX CHAR'];
  const start = format === 'short' ? 32 : 0;
  const end = format === 'short' ? 126 : 127;
  for (let code = start; code <= end; code += 1) {
    const label =
      code === 32 ? '(space)' :
      code < 32 ? CONTROL_NAMES[code] :
      code === 127 ? 'DEL' :
      String.fromCharCode(code);
    const oct = code.toString(8).padStart(3, '0');
    const hex = code.toString(16).toUpperCase().padStart(2, '0');
    lines.push(`${code} ${oct} ${hex} ${label}`);
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'ascii-table',
  name: 'ASCII Table',
  category: 'Encode & inspect',
  description: 'All 128 ASCII characters with decimal, octal, and hex codes.',
  keywords: ['ascii', 'table', 'codes', 'reference', 'characters'],
  sample: 'Generate table',
  outputExtension: '.txt',
  options: [
    {
      key: 'format',
      label: 'Format',
      kind: 'select',
      choices: [
        { value: 'full', label: 'Full (0-127)' },
        { value: 'short', label: 'Short (printable)' },
      ],
      default: 'full',
    },
  ],
  transform: asciiTable,
};

export default tool;
