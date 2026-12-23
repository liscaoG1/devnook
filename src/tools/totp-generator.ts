import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const B32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodeBase32Secret(text: string): Uint8Array | null {
  const cleaned = text.replace(/[\s-]+/g, '').replace(/=+$/, '').toUpperCase();
  if (cleaned === '' || !/^[A-Z2-7]+$/.test(cleaned)) return null;
  const bytes: number[] = [];
  let buffer = 0;
  let bitsLeft = 0;
  for (const ch of cleaned) {
    buffer = (buffer << 5) | B32_ALPHABET.indexOf(ch);
    bitsLeft += 5;
    if (bitsLeft >= 8) {
      bitsLeft -= 8;
      bytes.push((buffer >>> bitsLeft) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

async function hotp(
  keyBytes: Uint8Array,
  counter: number,
  digits: number,
  algorithm: string,
): Promise<string> {
  const counterBytes = new Uint8Array(8);
  new DataView(counterBytes.buffer).setBigUint64(0, BigInt(counter));
  const hashName =
    algorithm === 'SHA256' ? 'SHA-256' : algorithm === 'SHA512' ? 'SHA-512' : 'SHA-1';
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes as BufferSource,
    { name: 'HMAC', hash: hashName },
    false,
    ['sign'],
  );
  const mac = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, counterBytes as BufferSource),
  );
  const offset = mac[mac.length - 1] & 0x0f;
  const binary =
    (((mac[offset] & 0x7f) << 24) |
      (mac[offset + 1] << 16) |
      (mac[offset + 2] << 8) |
      mac[offset + 3]) >>>
    0;
  const code = binary % 10 ** digits;
  return String(code).padStart(digits, '0');
}

export async function generateTotp(
  input: string,
  options: ToolOptions,
): Promise<TransformResult> {
  const text = input.trim();
  if (text === '') return fail('Input is empty');

  let secret = text;
  let digits = Number(options.digits ?? 6);
  let algorithm = String(options.algorithm ?? 'SHA1');
  let step = Number(options.step ?? 30);
  if (text.startsWith('otpauth://')) {
    try {
      const url = new URL(text);
      secret = url.searchParams.get('secret') ?? '';
      const d = url.searchParams.get('digits');
      if (d !== null && !String(options.digits ?? '').trim()) digits = Number(d);
      const a = url.searchParams.get('algorithm');
      if (a !== null && !String(options.algorithm ?? '').trim()) algorithm = a.toUpperCase().replace('-', '');
      const p = url.searchParams.get('period');
      if (p !== null && !String(options.step ?? '').trim()) step = Number(p);
      if (secret === '') return fail('otpauth URL has no secret parameter');
    } catch {
      return fail('Input looks like an otpauth URL but does not parse');
    }
  }
  if (![6, 7, 8].includes(digits)) digits = 6;
  if (!Number.isFinite(step) || step < 1) step = 30;
  step = Math.floor(step);

  const keyBytes = decodeBase32Secret(secret);
  if (keyBytes === null) {
    return fail('Secret is not valid Base32 (A-Z, 2-7)');
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const counter = Math.floor(nowSeconds / step);
  try {
    const code = await hotp(keyBytes, counter, digits, algorithm);
    const remaining = step - (nowSeconds % step);
    return {
      status: 'ok',
      output: [
        code,
        `Counter: ${counter}`,
        `Valid for: ${remaining}s`,
        `Algorithm: ${algorithm}, digits: ${digits}, step: ${step}s`,
      ].join('\n'),
    };
  } catch {
    return fail('TOTP generation failed (WebCrypto unavailable)');
  }
}

const tool: ToolModule = {
  id: 'totp-generator',
  name: 'TOTP Generator',
  category: 'Encode & inspect',
  description: 'Generate live authenticator (TOTP) codes from a Base32 secret.',
  keywords: ['totp', '2fa', 'otp', 'authenticator', 'mfa'],
  sample: 'JBSWY3DPEHPK3PXP',
  outputExtension: '.txt',
  options: [
    {
      key: 'digits',
      label: 'Digits',
      kind: 'select',
      choices: [
        { value: '6', label: '6' },
        { value: '7', label: '7' },
        { value: '8', label: '8' },
      ],
      default: '6',
    },
    {
      key: 'algorithm',
      label: 'Algorithm',
      kind: 'select',
      choices: [
        { value: 'SHA1', label: 'SHA-1' },
        { value: 'SHA256', label: 'SHA-256' },
        { value: 'SHA512', label: 'SHA-512' },
      ],
      default: 'SHA1',
    },
    { key: 'step', label: 'Step (seconds)', kind: 'number', default: 30 },
  ],
  transform: generateTotp,
};

export default tool;
