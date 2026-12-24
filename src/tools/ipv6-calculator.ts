import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseIpv4 } from './ip-subnet-calculator';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function parseIpv6(text: string): bigint | null {
  let input = text.trim();
  if (input === '') return null;

  // Embedded IPv4 tail → two groups.
  if (input.includes('.')) {
    const lastColon = input.lastIndexOf(':');
    if (lastColon === -1) return null;
    const v4 = parseIpv4(input.slice(lastColon + 1));
    if (v4 === null) return null;
    const hi = ((v4 >>> 16) & 0xffff).toString(16);
    const lo = (v4 & 0xffff).toString(16);
    input = `${input.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = input.split('::');
  if (halves.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (side === '') return [];
    const parts = side.split(':');
    const values: number[] = [];
    for (const part of parts) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(part)) return null;
      values.push(parseInt(part, 16));
    }
    return values;
  };

  let groups: number[];
  if (halves.length === 2) {
    const left = parseSide(halves[0]);
    const right = parseSide(halves[1]);
    if (left === null || right === null) return null;
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...Array.from({ length: missing }, () => 0), ...right];
  } else {
    const parsed = parseSide(input);
    if (parsed === null || parsed.length !== 8) return null;
    groups = parsed;
  }

  let value = 0n;
  for (const group of groups) {
    value = (value << 16n) | BigInt(group);
  }
  return value;
}

function groupsOf(value: bigint): number[] {
  const groups: number[] = [];
  for (let i = 7; i >= 0; i -= 1) {
    groups.push(Number((value >> BigInt(i * 16)) & 0xffffn));
  }
  return groups;
}

function formatExpanded(value: bigint): string {
  return groupsOf(value)
    .map((g) => g.toString(16).padStart(4, '0'))
    .join(':');
}

function formatCompressed(groups: number[]): string {
  let bestStart = -1;
  let bestLen = 0;
  let runStart = -1;
  let runLen = 0;
  const flush = (endExclusive: number): void => {
    if (runLen > bestLen) {
      bestLen = runLen;
      bestStart = runStart;
    }
    void endExclusive;
  };
  for (let i = 0; i <= groups.length; i += 1) {
    if (i < groups.length && groups[i] === 0) {
      if (runStart === -1) runStart = i;
      runLen += 1;
    } else {
      flush(i);
      runStart = -1;
      runLen = 0;
    }
  }
  if (bestLen < 2) {
    return groups.map((g) => g.toString(16)).join(':');
  }
  const left = groups.slice(0, bestStart).map((g) => g.toString(16)).join(':');
  const right = groups.slice(bestStart + bestLen).map((g) => g.toString(16)).join(':');
  if (left === '' && right === '') return '::';
  return `${left}::${right}`;
}

function typeOf(groups: number[]): string {
  const isZero = (i: number): boolean => groups[i] === 0;
  if (groups.every((g) => g === 0)) return 'Unspecified';
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return 'Loopback';
  if ((groups[0] & 0xffc0) === 0xfe80) return 'Link-local';
  if ((groups[0] & 0xfe00) === 0xfc00) return 'Unique-local';
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) return 'Documentation';
  if ((groups[0] & 0xff00) === 0xff00) return 'Multicast';
  if ((groups[0] & 0xe000) === 0x2000) return 'Global unicast';
  void isZero;
  return 'Other';
}

export function calculateIpv6(input: string, _options: ToolOptions = {}): TransformResult {
  const text = input.trim();
  if (text === '') return fail('Input is empty');
  const parts = text.split('/');
  if (parts.length > 2) {
    return fail('Expected IPv6 address or CIDR like 2001:db8::/64');
  }
  const [addrText, prefixText] = parts;
  const value = parseIpv6(addrText);
  if (value === null) return fail(`Invalid IPv6 address "${addrText}"`);

  let prefix: number | undefined;
  if (prefixText !== undefined) {
    if (!/^\d+$/.test(prefixText) || Number(prefixText) > 128) {
      return fail(`Invalid prefix "${prefixText}"; expected 0-128`);
    }
    prefix = Number(prefixText);
  }

  const groups = groupsOf(value);
  const lines = [
    `Compressed: ${formatCompressed(groups)}`,
    `Expanded: ${formatExpanded(value)}`,
    `Type: ${typeOf(groups)}`,
  ];
  if (prefix !== undefined) {
    const hostBits = 128 - prefix;
    const mask = hostBits === 128 ? 0n : ((1n << BigInt(prefix)) - 1n) << BigInt(hostBits);
    const network = value & mask;
    lines.push(`Prefix: /${prefix}`);
    lines.push(`Network: ${formatCompressed(groupsOf(network))}`);
    lines.push(`Addresses: ${(1n << BigInt(hostBits)).toString()}`);
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'ipv6-calculator',
  name: 'IPv6 Calculator',
  category: 'Calculators',
  description: 'Expand, compress, and classify IPv6 addresses and prefixes.',
  keywords: ['ipv6', 'address', 'cidr', 'expand', 'compress'],
  sample: '2001:db8:1:2::/64',
  outputExtension: '.txt',
  options: [],
  transform: calculateIpv6,
};

export default tool;
