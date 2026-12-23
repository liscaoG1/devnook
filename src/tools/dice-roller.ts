import type { ToolModule, ToolOptions, TransformResult } from './types';
import { randomInt } from './random-number';

export function rollDice(_input: string, options: ToolOptions): TransformResult {
  const notation = String(options.notation ?? '2d6').trim().toLowerCase();
  const match = /^(\d*)d(\d+)([+-]\d+)?$/.exec(notation);
  if (!match) {
    return {
      status: 'error',
      error: { message: `Invalid dice notation "${notation}"; expected like 2d6 or 1d20+5` },
    };
  }
  const count = match[1] === '' ? 1 : Number(match[1]);
  const sides = Number(match[2]);
  const modifier = match[3] ? Number(match[3]) : 0;
  if (count < 1 || count > 1000) {
    return { status: 'error', error: { message: 'Dice count must be between 1 and 1000' } };
  }
  if (sides < 2 || sides > 1_000_000) {
    return { status: 'error', error: { message: 'Sides must be between 2 and 1000000' } };
  }
  const rolls = Array.from({ length: count }, () => randomInt(1, sides));
  const total = rolls.reduce((a, b) => a + b, 0) + modifier;
  const lines = [`Rolls: ${rolls.join(', ')}`];
  if (modifier !== 0) {
    lines.push(`Modifier: ${modifier > 0 ? '+' : ''}${modifier}`);
  }
  lines.push(`Total: ${total}`);
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'dice-roller',
  name: 'Dice Roller',
  category: 'Generate',
  description: 'Roll dice in NdS notation with an optional modifier.',
  keywords: ['dice', 'roller', 'random', 'notation', 'd6'],
  sample: 'Roll the dice',
  outputExtension: '.txt',
  options: [
    { key: 'notation', label: 'Notation', kind: 'text', default: '2d6' },
  ],
  transform: rollDice,
};

export default tool;
