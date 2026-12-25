import type { ToolModule, ToolOptions, TransformResult } from './types';
import { formatIpv4, parseIpv4 } from './ip-subnet-calculator';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function splitCidr(input: string, options: ToolOptions): TransformResult {
  const text = input.trim();
  if (text === '') return fail('Input is empty');
  const parts = text.split('/');
  if (parts.length !== 2) {
    return fail('Expected IPv4 CIDR like 192.168.1.0/24');
  }
  const [ipText, prefixText] = parts;
  const ip = parseIpv4(ipText);
  if (ip === null || !/^\d+$/.test(prefixText)) {
    return fail('Expected IPv4 CIDR like 192.168.1.0/24');
  }
  const prefix = Number(prefixText);
  if (prefix > 32) return fail(`Invalid prefix /${prefix}; expected 0-32`);
  const newPrefix = Math.floor(Number(options.newPrefix ?? 26));
  if (!Number.isFinite(newPrefix) || newPrefix <= prefix || newPrefix > 32) {
    return fail(`New prefix must be greater than /${prefix} and at most /32`);
  }
  const count = 2 ** (newPrefix - prefix);
  const warnings: string[] = [];
  const capped = Math.min(count, 1024);
  if (count > capped) {
    warnings.push(`Output capped at ${capped} of ${count} subnets`);
  }
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const network = (ip & mask) >>> 0;
  const size = 2 ** (32 - newPrefix);
  const lines: string[] = [];
  for (let i = 0; i < capped; i += 1) {
    const start = (network + i * size) >>> 0;
    lines.push(
      `${formatIpv4(start)}/${newPrefix} (${formatIpv4(start)} - ${formatIpv4((start + size - 1) >>> 0)})`,
    );
  }
  return {
    status: 'ok',
    output: lines.join('\n'),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

const tool: ToolModule = {
  id: 'cidr-splitter',
  name: 'CIDR Splitter',
  category: 'Calculators',
  description: 'Divide a network into equal smaller subnets.',
  keywords: ['cidr', 'subnet', 'split', 'network', 'ip'],
  sample: '192.168.1.0/24',
  outputExtension: '.txt',
  options: [{ key: 'newPrefix', label: 'New prefix length', kind: 'number', default: 26 }],
  transform: splitCidr,
};

export default tool;
