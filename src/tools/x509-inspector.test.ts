import { describe, expect, test } from 'vitest';
import { inspectX509 } from './x509-inspector';

function encodeLength(len: number): Uint8Array {
  if (len < 0x80) return Uint8Array.of(len);
  const bytes: number[] = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>>= 8;
  }
  return Uint8Array.of(0x80 | bytes.length, ...bytes);
}

function derTlv(tag: number, content: Uint8Array): Uint8Array {
  const len = encodeLength(content.length);
  const out = new Uint8Array(1 + len.length + content.length);
  out[0] = tag;
  out.set(len, 1);
  out.set(content, 1 + len.length);
  return out;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function derSeq(...items: Uint8Array[]): Uint8Array {
  return derTlv(0x30, concatBytes(...items));
}

function derSet(...items: Uint8Array[]): Uint8Array {
  return derTlv(0x31, concatBytes(...items));
}

function derUtf8(text: string): Uint8Array {
  return derTlv(0x0c, new TextEncoder().encode(text));
}

function derAscii(tag: number, text: string): Uint8Array {
  return derTlv(tag, new TextEncoder().encode(text));
}

function derOid(bytes: number[]): Uint8Array {
  return derTlv(0x06, Uint8Array.from(bytes));
}

function buildSyntheticCertPem(): string {
  const oidCn = derOid([0x55, 0x04, 0x03]);
  const oidEcdsaSha256 = derOid([0x2a, 0x86, 0x48, 0xce, 0x3d, 0x04, 0x03, 0x02]);
  const oidEcPub = derOid([0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01]);
  const oidP256 = derOid([0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07]);
  const oidSan = derOid([0x55, 0x1d, 0x11]);

  const version = derTlv(0xa0, derTlv(0x02, Uint8Array.of(2))); // v3
  const serial = derTlv(0x02, Uint8Array.of(0x12, 0x34));
  const sigAlg = derSeq(oidEcdsaSha256);
  const issuer = derSeq(derSet(derSeq(oidCn, derUtf8('DevNook Root CA'))));
  const validity = derSeq(
    derAscii(0x17, '250101000000Z'),
    derAscii(0x17, '350101000000Z'),
  );
  const subject = derSeq(derSet(derSeq(oidCn, derUtf8('api.example.dev'))));
  const spki = derSeq(derSeq(oidEcPub, oidP256), derTlv(0x03, new Uint8Array(66)));
  const sanValue = derSeq(
    derAscii(0x82, 'api.example.dev'),
    derTlv(0x87, Uint8Array.of(127, 0, 0, 1)),
  );
  const extensions = derTlv(
    0xa3,
    derSeq(derSeq(oidSan, derTlv(0x04, sanValue))),
  );
  const tbs = derSeq(version, serial, sigAlg, issuer, validity, subject, spki, extensions);
  const certDer = derSeq(tbs, sigAlg, derTlv(0x03, Uint8Array.of(0, 1, 2, 3)));

  const b64 = btoa(String.fromCharCode(...certDer))
    .match(/.{1,64}/g)
    ?.join('\n');
  return `-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----`;
}

describe('inspectX509', () => {
  test('decodes X.509 v3 PEM certificate subject, issuer, SANs, validity, and fingerprint', async () => {
    const pem = buildSyntheticCertPem();
    const res = await inspectX509(pem, { nowSeconds: Date.UTC(2026, 0, 1) / 1000 });
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;

    const parsed = JSON.parse(res.output);
    expect(parsed.type).toBe('X.509 Certificate');
    expect(parsed.version).toBe('v3');
    expect(parsed.serialNumber).toBe('12:34');
    expect(parsed.issuer).toBe('CN=DevNook Root CA');
    expect(parsed.subject).toBe('CN=api.example.dev');
    expect(parsed.signatureAlgorithm).toBe('ecdsa-with-SHA256');
    expect(parsed.publicKeyAlgorithm).toBe('id-ecPublicKey (P-256 (prime256v1))');
    expect(parsed.validity.status).toContain('Valid');
    expect(parsed.extensions.subjectAltName).toEqual([
      'DNS:api.example.dev',
      'IP:127.0.0.1',
    ]);
    expect(parsed.sha256Fingerprint).toMatch(/^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/);
  });

  test('flags expired certificates', async () => {
    const pem = buildSyntheticCertPem();
    const res = await inspectX509(pem, { nowSeconds: Date.UTC(2040, 0, 1) / 1000 });
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    expect(JSON.parse(res.output).validity.status).toContain('EXPIRED');
  });

  test('rejects unsupported PEM types cleanly', async () => {
    const res = await inspectX509(
      '-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----',
      {},
    );
    expect(res.status).toBe('error');
  });
});
