import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseIpv4 } from './ip-subnet-calculator';

export function convertIp(input: string, _options: ToolOptions = {}): TransformResult {
  const text = input.trim().split('/')[0];
  if (text === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const value = parseIpv4(text);
  if (value === null) {
    return { status: 'error', error: { message: `Invalid IPv4 address "${text}"` } };
  }
  const octets = [24, 16, 8, 0].map((s) => (value >>> s) & 0xff);
  const output = [
    `Dotted: ${text}`,
    `Integer: ${value >>> 0}`,
    `Hex: 0x${(value >>> 0).toString(16).toUpperCase().padStart(8, '0')}`,
    `Binary: ${octets.map((o) => o.toString(2).padStart(8, '0')).join('.')}`,
    `IPv4-mapped IPv6: ::ffff:${text}`,
  ].join('\n');
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'ip-converter',
  name: 'IP Converter',
  category: 'Calculators',
  description: 'Show an IPv4 address as integer, hex, binary, and IPv4-mapped IPv6.',
  keywords: ['ip', 'converter', 'integer', 'hex', 'binary'],
  sample: '192.168.1.1',
  outputExtension: '.txt',
  options: [],
  transform: convertIp,
};

export default tool;
