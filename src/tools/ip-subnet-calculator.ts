import type { ToolModule, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function parseIpv4(text: string): number | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const n = Number(part);
    if (n > 255) return null;
    value = value * 256 + n;
  }
  return value >>> 0;
}

export function formatIpv4(value: number): string {
  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ].join('.');
}

export function calculateSubnet(input: string): TransformResult {
  const text = input.trim();
  if (text === '') return fail('Input is empty');
  const parts = text.split('/');
  if (parts.length > 2) {
    return fail('Expected IPv4 address or CIDR like 192.168.1.10/24');
  }
  const [ipText, prefixText] = parts;
  let prefix = 32;
  if (prefixText !== undefined) {
    if (!/^\d+$/.test(prefixText) || Number(prefixText) > 32) {
      return fail(`Invalid prefix "${prefixText}"; expected 0-32`);
    }
    prefix = Number(prefixText);
  }
  const ip = parseIpv4(ipText);
  if (ip === null) return fail(`Invalid IPv4 address "${ipText}"`);

  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const wildcard = (~mask) >>> 0;
  const total = 2 ** (32 - prefix);

  let usableLow: number;
  let usableHigh: number;
  let usableCount: number;
  if (prefix <= 30) {
    usableLow = (network + 1) >>> 0;
    usableHigh = (broadcast - 1) >>> 0;
    usableCount = total - 2;
  } else {
    // /31 point-to-point and /32 single host: every address is usable.
    usableLow = network;
    usableHigh = broadcast;
    usableCount = total;
  }

  const output = [
    `IP: ${formatIpv4(ip)}`,
    `Prefix: /${prefix}`,
    `Netmask: ${formatIpv4(mask)}`,
    `Wildcard: ${formatIpv4(wildcard)}`,
    `Network: ${formatIpv4(network)}`,
    `Broadcast: ${formatIpv4(broadcast)}`,
    `Total addresses: ${total}`,
    `Usable hosts: ${formatIpv4(usableLow)} - ${formatIpv4(usableHigh)} (${usableCount})`,
  ].join('\n');
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'ip-subnet-calculator',
  name: 'IP/Subnet Calculator',
  category: 'Calculators',
  description: 'Calculate network, broadcast, netmask, and usable host range for an IPv4 CIDR.',
  keywords: ['ip', 'subnet', 'cidr', 'network', 'netmask'],
  sample: '192.168.1.10/24',
  outputExtension: '.txt',
  options: [],
  transform: (input: string) => calculateSubnet(input),
};

export default tool;
