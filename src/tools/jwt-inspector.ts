import type { ToolModule, ToolOptions, TransformResult } from './types';

function base64UrlToBytes(segment: string): Uint8Array {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*$/.test(normalized)) {
    throw new Error('Invalid base64url characters');
  }
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function segmentToJson(segment: string): Record<string, unknown> {
  const bytes = base64UrlToBytes(segment);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Segment is not a JSON object');
  }
  return parsed as Record<string, unknown>;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a[i] ^ b[i];
  return difference === 0;
}

const HMAC_HASHES: Record<string, string> = {
  HS256: 'SHA-256',
  HS384: 'SHA-384',
  HS512: 'SHA-512',
};

const ASYMMETRIC_HASHES: Record<string, { family: 'RS' | 'PS' | 'ES'; hash: string; saltLength?: number; ecdsaCurve?: string; ecdsaSigBytes?: number }> = {
  RS256: { family: 'RS', hash: 'SHA-256' },
  RS384: { family: 'RS', hash: 'SHA-384' },
  RS512: { family: 'RS', hash: 'SHA-512' },
  PS256: { family: 'PS', hash: 'SHA-256', saltLength: 32 },
  PS384: { family: 'PS', hash: 'SHA-384', saltLength: 48 },
  PS512: { family: 'PS', hash: 'SHA-512', saltLength: 64 },
  ES256: { family: 'ES', hash: 'SHA-256', ecdsaCurve: 'P-256', ecdsaSigBytes: 64 },
  ES384: { family: 'ES', hash: 'SHA-384', ecdsaCurve: 'P-384', ecdsaSigBytes: 96 },
  ES512: { family: 'ES', hash: 'SHA-512', ecdsaCurve: 'P-521', ecdsaSigBytes: 132 },
};

function pemToBytes(pem: string): Uint8Array {
  const match = pem.match(
    /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/,
  );
  if (!match) {
    throw new Error('Invalid PEM block');
  }
  if (match[1] !== 'PUBLIC KEY') {
    throw new Error(
      `Unsupported PEM type "${match[1]}" — provide an SPKI "PUBLIC KEY" block or a JWK.`,
    );
  }
  const base64 = match[2].replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64) || base64.length === 0) {
    throw new Error('Invalid base64 data inside PEM block');
  }
  const binary = atob(base64);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

function looksLikePublicKey(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.startsWith('-----BEGIN ') || trimmed.startsWith('{');
}

async function verifyHsSignature(
  header: Record<string, unknown>,
  signingInput: string,
  signatureSegment: string,
  secret: string,
): Promise<string> {
  const alg = String(header.alg ?? '');
  const hash = HMAC_HASHES[alg];
  if (!hash) return `Signature: not verified (unsupported ${alg || 'empty alg'})`;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(signingInput),
    ),
  );
  let provided: Uint8Array;
  try {
    provided = base64UrlToBytes(signatureSegment);
  } catch {
    return 'Signature: INVALID';
  }
  return equalBytes(signature, provided)
    ? 'Signature: VALID'
    : 'Signature: INVALID';
}

async function verifyAsymmetricSignature(
  alg: string,
  signingInput: string,
  signatureSegment: string,
  keyText: string,
): Promise<string> {
  const spec = ASYMMETRIC_HASHES[alg];
  if (!spec) {
    return `Signature: not verified (unsupported ${alg || 'empty alg'})`;
  }

  let provided: Uint8Array;
  try {
    provided = base64UrlToBytes(signatureSegment);
  } catch {
    return 'Signature: INVALID';
  }

  if (spec.family === 'ES' && provided.length !== spec.ecdsaSigBytes) {
    return 'Signature: INVALID';
  }

  const trimmed = keyText.trim();
  if (!looksLikePublicKey(trimmed)) {
    return `Signature: not verified (${alg} requires a PEM SPKI or JWK public key)`;
  }

  let importAlgorithm: RsaHashedImportParams | EcKeyImportParams;
  if (spec.family === 'RS') {
    importAlgorithm = { name: 'RSASSA-PKCS1-v1_5', hash: spec.hash };
  } else if (spec.family === 'PS') {
    importAlgorithm = { name: 'RSA-PSS', hash: spec.hash };
  } else {
    importAlgorithm = { name: 'ECDSA', namedCurve: spec.ecdsaCurve! };
  }

  let cryptoKey: CryptoKey;
  try {
    if (trimmed.startsWith('{')) {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return 'Signature: error (JWK must be a JSON object)';
      }
      cryptoKey = await crypto.subtle.importKey(
        'jwk',
        parsed as JsonWebKey,
        importAlgorithm,
        false,
        ['verify'],
      );
    } else {
      const der = pemToBytes(trimmed);
      cryptoKey = await crypto.subtle.importKey(
        'spki',
        toArrayBuffer(der),
        importAlgorithm,
        false,
        ['verify'],
      );
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'could not import public key';
    return `Signature: error (${message})`;
  }

  let verifyAlgorithm: AlgorithmIdentifier | RsaPssParams | EcdsaParams;
  if (spec.family === 'RS') {
    verifyAlgorithm = { name: 'RSASSA-PKCS1-v1_5' };
  } else if (spec.family === 'PS') {
    verifyAlgorithm = { name: 'RSA-PSS', saltLength: spec.saltLength! };
  } else {
    verifyAlgorithm = { name: 'ECDSA', hash: spec.hash };
  }

  try {
    const valid = await crypto.subtle.verify(
      verifyAlgorithm,
      cryptoKey,
      toArrayBuffer(provided),
      new TextEncoder().encode(signingInput),
    );
    return valid
      ? `Signature: VALID (${alg})`
      : `Signature: INVALID (${alg})`;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'verification failed';
    return `Signature: error (${message})`;
  }
}

export async function inspectJwt(
  input: string,
  options: ToolOptions,
): Promise<TransformResult> {
  const token = input.trim();
  if (token === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const segments = token.split('.');
  if (segments.length !== 3) {
    return {
      status: 'error',
      error: {
        message: `Expected 3 dot-separated segments, found ${segments.length}`,
      },
    };
  }
  const [headerSegment, payloadSegment, signatureSegment] = segments;

  let header: Record<string, unknown>;
  let claims: Record<string, unknown>;
  try {
    header = segmentToJson(headerSegment);
    claims = segmentToJson(payloadSegment);
  } catch (error) {
    return {
      status: 'error',
      error: {
        message:
          error instanceof Error
            ? `Could not decode token: ${error.message}`
            : 'Could not decode token',
      },
    };
  }

  const rawNow = options.nowSeconds;
  const nowSeconds =
    rawNow === undefined ||
    rawNow === null ||
    (typeof rawNow === 'string' && rawNow.trim() === '')
      ? Number.NaN
      : Number(rawNow);
  const now = Number.isFinite(nowSeconds)
    ? nowSeconds
    : Math.floor(Date.now() / 1000);
  const statusLines: string[] = [];

  if ('exp' in claims) {
    if (typeof claims.exp === 'number') {
      if (now >= claims.exp) {
        statusLines.push(`EXPIRED ${Math.floor(now - claims.exp)}s ago`);
      } else {
        statusLines.push(
          `Valid, expires in ${Math.floor(claims.exp - now)}s`,
        );
      }
    } else {
      statusLines.push('exp is not a number — treating as invalid');
    }
  } else {
    statusLines.push('No exp claim (no expiry information)');
  }

  if ('nbf' in claims) {
    if (typeof claims.nbf === 'number') {
      if (now < claims.nbf) {
        statusLines.push(`Not yet valid (starts in ${Math.ceil(claims.nbf - now)}s)`);
      }
    } else {
      statusLines.push('nbf is not a number — ignoring');
    }
  }

  const secret = String(options.secret ?? '');
  const alg = String(header.alg ?? '');
  if (secret !== '') {
    if (alg.startsWith('HS')) {
      statusLines.push(
        await verifyHsSignature(
          header,
          `${headerSegment}.${payloadSegment}`,
          signatureSegment,
          secret,
        ),
      );
    } else if (alg in ASYMMETRIC_HASHES) {
      statusLines.push(
        await verifyAsymmetricSignature(
          alg,
          `${headerSegment}.${payloadSegment}`,
          signatureSegment,
          secret,
        ),
      );
    } else {
      statusLines.push(`Signature: not verified (unsupported ${alg || 'empty alg'})`);
    }
  } else if (signatureSegment !== '') {
    statusLines.push('Signature: not checked (no secret or public key provided)');
  }

  const output = [
    'Header:',
    JSON.stringify(header, null, 2),
    '',
    'Claims:',
    JSON.stringify(claims, null, 2),
    '',
    'Status:',
    ...statusLines,
    'Warning: decoded is not automatically trusted.',
  ].join('\n');

  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'jwt-inspector',
  name: 'JWT Inspector',
  category: 'Encode & inspect',
  description:
    "Decode and inspect a JWT's header and claims. Decoded is not trusted.",
  keywords: ['jwt', 'token', 'decode', 'claims', 'json web token'],
  sample:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
  outputExtension: '.txt',
  options: [
    {
      key: 'secret',
      label: 'Secret (HS*) or PEM/JWK public key (RS/PS/ES*, stays local)',
      kind: 'text',
      default: '',
    },
    {
      key: 'nowSeconds',
      label: 'Now (Unix seconds, blank = current time)',
      kind: 'text',
      default: '',
    },
  ],
  transform: inspectJwt,
};

export default tool;
