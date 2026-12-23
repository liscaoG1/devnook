import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

/** Round to 10 significant digits, trailing zeros trimmed. */
const fmt = (n: number): string => String(Number(n.toPrecision(10)));

export function calculateLogarithm(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const valueText = input.trim();
  const value = Number(valueText);
  if (!Number.isFinite(value)) return fail(`"${valueText}" is not a number`);
  if (value <= 0) return fail('Logarithm input must be greater than zero');

  const base = String(options.base ?? '10');
  let result: number;
  switch (base) {
    case 'e':
      result = Math.log(value);
      break;
    case '2':
      result = Math.log2(value);
      break;
    case 'custom': {
      const customBase = Number(options.customBase ?? 10);
      if (!Number.isFinite(customBase)) return fail('Custom base is not a number');
      if (customBase <= 0 || customBase === 1) {
        return fail('Custom base must be greater than zero and not equal to 1');
      }
      result = Math.log(value) / Math.log(customBase);
      break;
    }
    case '10':
    default:
      result = Math.log10(value);
      break;
  }
  if (!Number.isFinite(result)) return fail('Result is not finite');
  return { status: 'ok', output: fmt(result) };
}

const tool: ToolModule = {
  id: 'logarithm-calculator',
  name: 'Logarithm Calculator',
  category: 'Calculators',
  description: 'Logarithms in base e, 10, 2, or a custom base. Input must be greater than zero.',
  keywords: ['logarithm', 'log', 'ln', 'natural log', 'base'],
  sample: '1000',
  outputExtension: '.txt',
  options: [
    {
      key: 'base',
      label: 'Base',
      kind: 'select',
      choices: [
        { value: 'e', label: 'e (natural log)' },
        { value: '10', label: '10' },
        { value: '2', label: '2' },
        { value: 'custom', label: 'Custom base' },
      ],
      default: '10',
    },
    {
      key: 'customBase',
      label: 'Custom base',
      kind: 'number',
      default: 10,
    },
  ],
  transform: calculateLogarithm,
};

export default tool;
