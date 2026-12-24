import type { ToolModule, ToolOptions, TransformResult } from './types';

const SMALL = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight',
  'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen',
  'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const TENS = [
  '', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty',
  'ninety',
];
const SCALES = [
  '',
  'thousand',
  'million',
  'billion',
  'trillion',
  'quadrillion',
  'quintillion',
  'sextillion',
  'septillion',
  'octillion',
  'nonillion',
  'decillion',
];

function underThousand(n: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (hundreds > 0) parts.push(`${SMALL[hundreds]} hundred`);
  if (rest >= 20) {
    const tens = Math.floor(rest / 10);
    const ones = rest % 10;
    parts.push(ones > 0 ? `${TENS[tens]}-${SMALL[ones]}` : TENS[tens]);
  } else if (rest > 0) {
    parts.push(SMALL[rest]);
  }
  return parts.join(' ');
}

function integerToWords(value: bigint): string | null {
  if (value === 0n) return 'zero';
  const groups: string[] = [];
  let remaining = value;
  let scale = 0;
  while (remaining > 0n) {
    if (scale >= SCALES.length) return null;
    const group = Number(remaining % 1000n);
    if (group !== 0) {
      const words = underThousand(group);
      const scaleName = SCALES[scale];
      groups.unshift(scaleName ? `${words} ${scaleName}` : words);
    }
    remaining /= 1000n;
    scale += 1;
  }
  return groups.join(' ');
}

export function numberToWords(
  input: string,
  _options: ToolOptions = {},
): TransformResult {
  const text = input.trim().replace(/,/g, '');
  if (text === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) {
    return { status: 'error', error: { message: `"${text}" is not a number` } };
  }
  const [, sign, intPart, fracPart] = match;
  let words = integerToWords(BigInt(intPart));
  if (words === null) {
    return {
      status: 'error',
      error: { message: 'Number is too large (maximum supported scale is decillion)' },
    };
  }
  if (sign === '-' && !(intPart === '0' && (fracPart ?? '0').replace(/0/g, '') === '')) {
    words = `negative ${words}`;
  }
  if (fracPart !== undefined) {
    const digits = [...fracPart].map((d) => SMALL[Number(d)]).join(' ');
    words = `${words} point ${digits}`;
  }
  return { status: 'ok', output: words };
}

const tool: ToolModule = {
  id: 'number-to-words',
  name: 'Number to Words',
  category: 'Calculators',
  description: 'Write numbers out in English words, including decimals and negatives.',
  keywords: ['number', 'words', 'english', 'spell', 'amount'],
  sample: '1234',
  outputExtension: '.txt',
  options: [],
  transform: numberToWords,
};

export default tool;
