import type { ToolModule, ToolOptions, TransformResult } from './types';
import { formatIpv4, parseIpv4 } from './ip-subnet-calculator';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function rangeToCidr(input: string, _options: ToolOptions = {}): TransformResult {
  const text = input.trim();
  if (text === '') return fail('Input is empty');

  let startText: string;
  let endText: string;
  if (text.includes('-')) {
    const parts = text.split('-').map((p) => p.trim());
    if (parts.length !== 2) {
      return fail('Expected two IPs: "start - end" or two lines');
    }
    [startText, endText] = parts;
  } else {
    const lines = text.split(/\s+/).filter(Boolean);
    if (lines.length !== 2) {
      return fail('Expected two IPs: "start - end" or two lines');
    }
    [startText, endText] = lines;
  }
  const start = parseIpv4(startText);
  const end = parseIpv4(endText);
  if (start === null) return fail(`Invalid start IP "${startText}"`);
  if (end === null) return fail(`Invalid end IP "${endText}"`);
  if (start > end) return fail('Start IP must not be greater than end IP');

  const lines: string[] = [];
  let current = start;
  while (current <= end) {
    let prefix = 32;
    // Largest block aligned at `current` that fits the remaining range:
    // scan from the biggest block (smallest prefix) downwards.
    for (let p = 0; p <= 32; p += 1) {
      const size = 2 ** (32 - p);
      const aligned = p === 32 || current % size === 0;
      if (aligned && current + size - 1 <= end) {
        prefix = p;
        break;
      }
    }
    lines.push(`${formatIpv4(current)}/${prefix}`);
    current += 2 ** (32 - prefix);
    if (lines.length > 10000) return fail('Range is too large to enumerate');
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'ip-range-to-cidr',
  name: 'IP Range → CIDR',
  category: 'Calculators',
  description: 'Find the smallest set of CIDR blocks covering an IPv4 range.',
  keywords: ['ip', 'range', 'cidr', 'convert', 'subnet'],
  sample: '192.168.1.0-192.168.1.255',
  outputExtension: '.txt',
  options: [],
  transform: rangeToCidr,
};

export default tool;
