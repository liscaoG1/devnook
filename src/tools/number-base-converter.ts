import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const PREFIXES: Record<number, string> = { 2: '0b', 8: '0o', 16: '0x' };

export function convertNumberBase(
  input: string,
  options: ToolOptions,
): TransformResult {
  const text = input.trim();
  if (text === '') return fail('Input is empty');
  const base = Number(options.fromBase ?? 10);
  if (![2, 8, 10, 16].includes(base)) return fail(`Unsupported base ${base}`);

  let digits = text;
  let negative = false;
  if (digits.startsWith('-')) {
    negative = true;
    digits = digits.slice(1);
  } else if (digits.startsWith('+')) {
    digits = digits.slice(1);
  }
  const prefix = PREFIXES[base];
  if (prefix && digits.toLowerCase().startsWith(prefix)) {
    digits = digits.slice(prefix.length);
  }
  if (digits === '') return fail('Input is empty');
  if (/[.eE]/.test(digits)) {
    return fail('Only integers are supported; fractions are not converted');
  }
  const validDigit = new RegExp(
    base === 10 ? /^[0-9]+$/ : base === 16 ? /^[0-9a-fA-F]+$/ : base === 8 ? /^[0-7]+$/ : /^[01]+$/,
  );
  if (!validDigit.test(digits)) {
    return fail(`"${digits}" is not a valid base-${base} number`);
  }

  const literalPrefix = base === 2 ? '0b' : base === 8 ? '0o' : base === 16 ? '0x' : '';
  const value = BigInt(`${negative ? '-' : ''}${literalPrefix}${digits}`);
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;

  return {
    status: 'ok',
    output: [
      `Binary ${sign}${abs.toString(2)}`,
      `Octal ${sign}${abs.toString(8)}`,
      `Decimal ${value.toString(10)}`,
      `Hex ${sign}${abs.toString(16).toUpperCase()}`,
    ].join('\n'),
  };
}

const tool: ToolModule = {
  id: 'number-base-converter',
  name: 'Number Base Converter',
  category: 'Calculators',
  description: 'Convert integers between binary, octal, decimal, and hex.',
  keywords: ['binary', 'octal', 'decimal', 'hex', 'base', 'converter'],
  sample: '255',
  outputExtension: '.txt',
  options: [
    {
      key: 'fromBase',
      label: 'Input base',
      kind: 'select',
      choices: [
        { value: '2', label: 'Binary (2)' },
        { value: '8', label: 'Octal (8)' },
        { value: '10', label: 'Decimal (10)' },
        { value: '16', label: 'Hex (16)' },
      ],
      default: '10',
    },
  ],
  transform: convertNumberBase,
};

export default tool;
