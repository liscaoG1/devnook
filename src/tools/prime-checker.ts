import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return result;
}

const SMALL_PRIMES: bigint[] = [
  2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n,
];

/** Deterministic Miller–Rabin for n < 2^64. */
export function isPrimeBig(n: bigint): boolean {
  if (n < 2n) return false;
  for (const p of SMALL_PRIMES) {
    if (n === p) return true;
    if (n % p === 0n) return false;
  }
  let d = n - 1n;
  let r = 0n;
  while ((d & 1n) === 0n) {
    d >>= 1n;
    r += 1n;
  }
  for (const a of [2n, 3n, 5n, 7n, 11n, 13n, 17n]) {
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    let composite = true;
    for (let i = 1n; i < r; i += 1n) {
      x = (x * x) % n;
      if (x === n - 1n) {
        composite = false;
        break;
      }
    }
    if (composite) return false;
  }
  return true;
}

function pollardRho(n: bigint): bigint {
  if (n % 2n === 0n) return 2n;
  if (n % 3n === 0n) return 3n;
  let c = 1n;
  while (true) {
    let x = 2n;
    let y = 2n;
    let d = 1n;
    const f = (v: bigint): bigint => (v * v + c) % n;
    let guard = 0;
    while (d === 1n && guard < 1_000_000) {
      x = f(x);
      y = f(f(y));
      const diff = x > y ? x - y : y - x;
      d = gcdBig(diff, n);
      guard += 1;
    }
    if (d !== n && d !== 1n) return d;
    c += 1n;
    if (c > 100n) return n;
  }
}

function gcdBig(a: bigint, b: bigint): bigint {
  let x = a;
  let y = b;
  while (y !== 0n) {
    [x, y] = [y, x % y];
  }
  return x;
}

function factorize(n: bigint, out: bigint[]): void {
  if (n === 1n) return;
  if (isPrimeBig(n)) {
    out.push(n);
    return;
  }
  const d = pollardRho(n);
  if (d === n) {
    out.push(n);
    return;
  }
  factorize(d, out);
  factorize(n / d, out);
}

export function checkPrime(input: string, _options: ToolOptions = {}): TransformResult {
  const text = input.trim();
  if (text === '') return fail('Input is empty');
  if (!/^\d+$/.test(text)) return fail(`"${text}" is not a non-negative integer`);
  if (text.length > 19) {
    return fail('Number is too large (max 19 digits)');
  }
  const n = BigInt(text);
  if (n < 2n) {
    return { status: 'ok', output: `${n} is neither prime nor composite.` };
  }

  const lines: string[] = [];
  if (isPrimeBig(n)) {
    lines.push(`${n} is prime.`);
  } else {
    const factors: bigint[] = [];
    factorize(n, factors);
    factors.sort((a, b) => (a < b ? -1 : 1));
    const counts = new Map<bigint, number>();
    for (const f of factors) counts.set(f, (counts.get(f) ?? 0) + 1);
    const rendered = [...counts.entries()]
      .map(([p, e]) => (e > 1 ? `${p}^${e}` : `${p}`))
      .join(' × ');
    lines.push(`${n} is not prime.`);
    lines.push(`Factors: ${rendered}`);
  }

  let prev = n - 1n;
  while (prev >= 2n && !isPrimeBig(prev)) prev -= 1n;
  lines.push(prev >= 2n ? `Previous prime: ${prev}` : 'Previous prime: none');
  let next = n + 1n;
  while (!isPrimeBig(next)) next += 1n;
  lines.push(`Next prime: ${next}`);

  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'prime-checker',
  name: 'Prime Checker',
  category: 'Calculators',
  description: 'Check primality, factorize, and find neighboring primes.',
  keywords: ['prime', 'factorization', 'checker', 'math'],
  sample: '29',
  outputExtension: '.txt',
  options: [],
  transform: checkPrime,
};

export default tool;
