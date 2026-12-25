import type { ToolModule, ToolOptions, TransformResult } from './types';

interface Asn1Node {
  tagClass: number;
  constructed: boolean;
  tagNumber: number;
  headerLength: number;
  contentStart: number;
  contentEnd: number;
  children: Asn1Node[];
}

const OIDS: Record<string, string> = {
  '2.5.4.3': 'CN',
  '2.5.4.6': 'C',
  '2.5.4.7': 'L',
  '2.5.4.8': 'ST',
  '2.5.4.10': 'O',
  '2.5.4.11': 'OU',
  '1.2.840.113549.1.9.1': 'emailAddress',
  '1.2.840.113549.1.1.1': 'rsaEncryption',
  '1.2.840.113549.1.1.5': 'sha1WithRSAEncryption',
  '1.2.840.113549.1.1.10': 'RSASSA-PSS',
  '1.2.840.113549.1.1.11': 'sha256WithRSAEncryption',
  '1.2.840.113549.1.1.12': 'sha384WithRSAEncryption',
  '1.2.840.113549.1.1.13': 'sha512WithRSAEncryption',
  '1.2.840.10045.2.1': 'id-ecPublicKey',
  '1.2.840.10045.3.1.7': 'P-256 (prime256v1)',
  '1.3.132.0.34': 'P-384 (secp384r1)',
  '1.3.132.0.35': 'P-521 (secp521r1)',
  '1.2.840.10045.4.3.2': 'ecdsa-with-SHA256',
  '1.2.840.10045.4.3.3': 'ecdsa-with-SHA384',
  '1.2.840.10045.4.3.4': 'ecdsa-with-SHA512',
  '1.3.101.112': 'Ed25519',
  '1.3.101.113': 'Ed448',
  '2.5.29.14': 'subjectKeyIdentifier',
  '2.5.29.15': 'keyUsage',
  '2.5.29.17': 'subjectAltName',
  '2.5.29.19': 'basicConstraints',
  '2.5.29.35': 'authorityKeyIdentifier',
  '2.5.29.37': 'extKeyUsage',
  '1.3.6.1.5.5.7.3.1': 'serverAuth',
  '1.3.6.1.5.5.7.3.2': 'clientAuth',
  '1.3.6.1.5.5.7.3.3': 'codeSigning',
  '1.3.6.1.5.5.7.3.4': 'emailProtection',
  '1.2.840.113549.1.9.14': 'extensionRequest',
};

const KEY_USAGE_BITS = [
  'digitalSignature',
  'nonRepudiation',
  'keyEncipherment',
  'dataEncipherment',
  'keyAgreement',
  'keyCertSign',
  'cRLSign',
  'encipherOnly',
  'decipherOnly',
];

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function toHex(bytes: Uint8Array, sep = ''): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(sep);
}

function decodeInputBytes(input: string): { kind: 'cert' | 'csr' | 'der'; bytes: Uint8Array } {
  const trimmed = input.trim();
  if (trimmed === '') throw new Error('Input is empty.');

  const pemMatch = trimmed.match(
    /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/,
  );
  if (pemMatch) {
    const label = pemMatch[1];
    if (
      label !== 'CERTIFICATE' &&
      label !== 'CERTIFICATE REQUEST' &&
      label !== 'NEW CERTIFICATE REQUEST'
    ) {
      throw new Error(
        `Unsupported PEM block "${label}" — expected CERTIFICATE or CERTIFICATE REQUEST.`,
      );
    }
    const b64 = pemMatch[2].replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64) || b64.length === 0) {
      throw new Error('Invalid base64 data inside PEM block.');
    }
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return { kind: label === 'CERTIFICATE' ? 'cert' : 'csr', bytes };
  }

  const hexClean = trimmed.replace(/[\s:]/g, '');
  if (/^[0-9a-fA-F]+$/.test(hexClean) && hexClean.length >= 4 && hexClean.length % 2 === 0) {
    const bytes = new Uint8Array(hexClean.length / 2);
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Number.parseInt(hexClean.slice(i * 2, i * 2 + 2), 16);
    }
    return { kind: 'der', bytes };
  }

  const b64Clean = trimmed.replace(/\s+/g, '');
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(b64Clean)) {
    const bin = atob(b64Clean);
    return { kind: 'der', bytes: Uint8Array.from(bin, (c) => c.charCodeAt(0)) };
  }

  throw new Error('Could not recognize input as PEM, base64 DER, or hex DER.');
}

function parseAsn1(bytes: Uint8Array, offset = 0, limit = bytes.length): Asn1Node {
  if (offset >= limit) throw new Error('Unexpected end of ASN.1 data.');
  const first = bytes[offset];
  const tagClass = (first >> 6) & 0x03;
  const constructed = (first & 0x20) !== 0;
  let tagNumber = first & 0x1f;
  let cursor = offset + 1;

  if (tagNumber === 0x1f) {
    tagNumber = 0;
    let count = 0;
    while (cursor < limit) {
      const b = bytes[cursor];
      cursor += 1;
      tagNumber = (tagNumber << 7) | (b & 0x7f);
      count += 1;
      if (count > 5) throw new Error('ASN.1 tag number too large.');
      if ((b & 0x80) === 0) break;
    }
  }

  if (cursor >= limit) throw new Error('Truncated ASN.1 length.');
  const lenByte = bytes[cursor];
  cursor += 1;
  let length = 0;
  if ((lenByte & 0x80) === 0) {
    length = lenByte;
  } else {
    const numOctets = lenByte & 0x7f;
    if (numOctets === 0) throw new Error('Indefinite-length BER encoding is not supported.');
    if (numOctets > 4 || cursor + numOctets > limit) {
      throw new Error('Invalid ASN.1 length octets.');
    }
    for (let i = 0; i < numOctets; i += 1) {
      length = (length << 8) | bytes[cursor + i];
    }
    cursor += numOctets;
  }

  const contentStart = cursor;
  const contentEnd = cursor + length;
  if (contentEnd > limit) throw new Error('ASN.1 element extends past buffer end.');

  const children: Asn1Node[] = [];
  if (constructed) {
    let childCursor = contentStart;
    while (childCursor < contentEnd) {
      const child = parseAsn1(bytes, childCursor, contentEnd);
      children.push(child);
      childCursor = child.contentEnd;
    }
  }

  return {
    tagClass,
    constructed,
    tagNumber,
    headerLength: contentStart - offset,
    contentStart,
    contentEnd,
    children,
  };
}

function nodeSlice(bytes: Uint8Array, node: Asn1Node): Uint8Array {
  return bytes.subarray(node.contentStart, node.contentEnd);
}

function decodeOid(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const first = bytes[0];
  const parts = [String(Math.floor(first / 40)), String(first % 40)];
  let value = 0;
  for (let i = 1; i < bytes.length; i += 1) {
    value = value * 128 + (bytes[i] & 0x7f);
    if ((bytes[i] & 0x80) === 0) {
      parts.push(String(value));
      value = 0;
    }
  }
  return parts.join('.');
}

function oidLabel(oid: string): string {
  return OIDS[oid] ?? oid;
}

function decodeStringNode(bytes: Uint8Array, node: Asn1Node): string {
  const slice = nodeSlice(bytes, node);
  if (node.tagNumber === 30) {
    // BMPString (UTF-16BE)
    let out = '';
    for (let i = 0; i + 1 < slice.length; i += 2) {
      out += String.fromCharCode((slice[i] << 8) | slice[i + 1]);
    }
    return out;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(slice);
}

function decodeName(bytes: Uint8Array, node: Asn1Node): string {
  const parts: string[] = [];
  for (const rdn of node.children) {
    for (const atv of rdn.children) {
      if (atv.children.length < 2) continue;
      const oid = decodeOid(nodeSlice(bytes, atv.children[0]));
      const val = decodeStringNode(bytes, atv.children[1]);
      parts.push(`${oidLabel(oid)}=${val}`);
    }
  }
  return parts.join(', ');
}

function decodeTime(bytes: Uint8Array, node: Asn1Node): Date | null {
  const raw = new TextDecoder('ascii').decode(nodeSlice(bytes, node)).trim();
  if (node.tagNumber === 23) {
    // UTCTime: YYMMDDHHMMSSZ
    const m = raw.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/);
    if (!m) return null;
    const yy = Number(m[1]);
    const year = yy >= 50 ? 1900 + yy : 2000 + yy;
    return new Date(
      Date.UTC(year, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? '0')),
    );
  }
  if (node.tagNumber === 24) {
    // GeneralizedTime: YYYYMMDDHHMMSSZ
    const m = raw.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/);
    if (!m) return null;
    return new Date(
      Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? '0')),
    );
  }
  return null;
}

function decodeAlgorithm(bytes: Uint8Array, node: Asn1Node): string {
  const oidNode = node.children[0];
  if (!oidNode) return 'Unknown';
  const oid = decodeOid(nodeSlice(bytes, oidNode));
  const param = node.children[1];
  if (param && param.tagClass === 0 && param.tagNumber === 6) {
    return `${oidLabel(oid)} (${oidLabel(decodeOid(nodeSlice(bytes, param)))})`;
  }
  return oidLabel(oid);
}

function decodeSanExtension(extBytes: Uint8Array): string[] {
  const seq = parseAsn1(extBytes);
  const items: string[] = [];
  for (const gn of seq.children) {
    if (gn.tagClass !== 2) continue;
    const val = nodeSlice(extBytes, gn);
    if (gn.tagNumber === 1) {
      items.push(`email:${new TextDecoder().decode(val)}`);
    } else if (gn.tagNumber === 2) {
      items.push(`DNS:${new TextDecoder().decode(val)}`);
    } else if (gn.tagNumber === 6) {
      items.push(`URI:${new TextDecoder().decode(val)}`);
    } else if (gn.tagNumber === 7) {
      if (val.length === 4) {
        items.push(`IP:${Array.from(val).join('.')}`);
      } else if (val.length === 16) {
        const groups: string[] = [];
        for (let i = 0; i < 16; i += 2) {
          groups.push(((val[i] << 8) | val[i + 1]).toString(16));
        }
        items.push(`IP:${groups.join(':')}`);
      } else {
        items.push(`IP:${toHex(val, ':')}`);
      }
    }
  }
  return items;
}

function decodeKeyUsage(extBytes: Uint8Array): string[] {
  const bs = parseAsn1(extBytes);
  const slice = nodeSlice(extBytes, bs);
  if (slice.length < 2) return [];
  const unused = slice[0];
  const totalBits = (slice.length - 1) * 8 - unused;
  const usages: string[] = [];
  for (let bit = 0; bit < Math.min(totalBits, KEY_USAGE_BITS.length); bit += 1) {
    const byteIdx = 1 + Math.floor(bit / 8);
    const bitMask = 0x80 >> (bit % 8);
    if ((slice[byteIdx] & bitMask) !== 0) usages.push(KEY_USAGE_BITS[bit]);
  }
  return usages;
}

function decodeExtensions(
  bytes: Uint8Array,
  extSeq: Asn1Node,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const ext of extSeq.children) {
    if (ext.children.length < 2) continue;
    const oid = decodeOid(nodeSlice(bytes, ext.children[0]));
    const name = oidLabel(oid);
    const octetNode = ext.children[ext.children.length - 1];
    const extBytes = nodeSlice(bytes, octetNode);
    try {
      if (oid === '2.5.29.17') {
        out[name] = decodeSanExtension(extBytes);
      } else if (oid === '2.5.29.15') {
        out[name] = decodeKeyUsage(extBytes);
      } else if (oid === '2.5.29.19') {
        const bc = parseAsn1(extBytes);
        const first = bc.children[0];
        const isCa =
          first && first.tagNumber === 1 ? nodeSlice(extBytes, first)[0] !== 0 : false;
        out[name] = { ca: isCa };
      } else if (oid === '2.5.29.37') {
        const eku = parseAsn1(extBytes);
        out[name] = eku.children.map((c) => oidLabel(decodeOid(nodeSlice(extBytes, c))));
      } else if (oid === '2.5.29.14') {
        const ski = parseAsn1(extBytes);
        out[name] = toHex(nodeSlice(extBytes, ski), ':').toUpperCase();
      } else {
        out[name] = `${extBytes.length} bytes`;
      }
    } catch {
      out[name] = `${extBytes.length} bytes`;
    }
  }
  return out;
}

async function sha256Fingerprint(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) return 'Unavailable';
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return toHex(new Uint8Array(digest), ':').toUpperCase();
}

export async function inspectX509(
  input: string,
  options: ToolOptions,
): Promise<TransformResult> {
  let decoded: { kind: 'cert' | 'csr' | 'der'; bytes: Uint8Array };
  try {
    decoded = decodeInputBytes(input);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Could not decode input.');
  }

  let root: Asn1Node;
  try {
    root = parseAsn1(decoded.bytes);
  } catch (err) {
    return fail(
      err instanceof Error ? `Invalid ASN.1 DER structure: ${err.message}` : 'Invalid DER.',
    );
  }

  const fingerprint = await sha256Fingerprint(decoded.bytes);

  if (root.children.length < 3) {
    return fail('Expected a 3-part X.509 Certificate or PKCS#10 CSR SEQUENCE.');
  }

  const tbs = root.children[0];
  const sigAlg = decodeAlgorithm(decoded.bytes, root.children[1]);

  // Detect Certificate vs CSR: Certificate tbs starts with [0] version or integer serial;
  // CSR CertificationRequestInfo starts with INTEGER version (0), Name subject, SPKI.
  const firstChild = tbs.children[0];
  const looksLikeCsr =
    decoded.kind === 'csr' ||
    (decoded.kind === 'der' &&
      firstChild &&
      firstChild.tagClass === 0 &&
      firstChild.tagNumber === 2 &&
      tbs.children.length >= 3 &&
      tbs.children[1]?.tagNumber === 16 &&
      tbs.children[2]?.tagNumber === 16);

  if (looksLikeCsr) {
    const subject = tbs.children[1] ? decodeName(decoded.bytes, tbs.children[1]) : '';
    const spki = tbs.children[2];
    const pubKeyAlg = spki?.children[0]
      ? decodeAlgorithm(decoded.bytes, spki.children[0])
      : 'Unknown';
    let extensions: Record<string, unknown> = {};
    const attrs = tbs.children[3];
    if (attrs && attrs.tagClass === 2 && attrs.tagNumber === 0) {
      for (const attr of attrs.children) {
        const oid = attr.children[0] ? decodeOid(nodeSlice(decoded.bytes, attr.children[0])) : '';
        if (oid === '1.2.840.113549.1.9.14' && attr.children[1]?.children[0]) {
          extensions = decodeExtensions(decoded.bytes, attr.children[1].children[0]);
        }
      }
    }
    return {
      status: 'ok',
      output: JSON.stringify(
        {
          type: 'PKCS#10 Certificate Signing Request (CSR)',
          subject,
          publicKeyAlgorithm: pubKeyAlg,
          signatureAlgorithm: sigAlg,
          extensions,
          sha256Fingerprint: fingerprint,
        },
        null,
        2,
      ),
    };
  }

  let idx = 0;
  let version = 1;
  if (tbs.children[0]?.tagClass === 2 && tbs.children[0]?.tagNumber === 0) {
    const verNode = tbs.children[0].children[0];
    if (verNode) version = (nodeSlice(decoded.bytes, verNode)[0] ?? 0) + 1;
    idx = 1;
  }

  const serialNode = tbs.children[idx];
  const tbsSigNode = tbs.children[idx + 1];
  const issuerNode = tbs.children[idx + 2];
  const validityNode = tbs.children[idx + 3];
  const subjectNode = tbs.children[idx + 4];
  const spkiNode = tbs.children[idx + 5];

  if (!serialNode || !issuerNode || !validityNode || !subjectNode || !spkiNode) {
    return fail('Incomplete X.509 TBSCertificate fields.');
  }

  const notBefore = validityNode.children[0]
    ? decodeTime(decoded.bytes, validityNode.children[0])
    : null;
  const notAfter = validityNode.children[1]
    ? decodeTime(decoded.bytes, validityNode.children[1])
    : null;

  const nowMs =
    typeof options.nowSeconds === 'number' && Number.isFinite(options.nowSeconds)
      ? options.nowSeconds * 1000
      : Date.now();

  let status = 'Unknown validity';
  if (notBefore && notAfter) {
    if (nowMs < notBefore.getTime()) {
      status = 'Not yet valid';
    } else if (nowMs > notAfter.getTime()) {
      const days = Math.floor((nowMs - notAfter.getTime()) / 86_400_000);
      status = `EXPIRED (${days}d ago)`;
    } else {
      const days = Math.floor((notAfter.getTime() - nowMs) / 86_400_000);
      status = `Valid (${days}d remaining)`;
    }
  }

  let extensions: Record<string, unknown> = {};
  for (let i = idx + 6; i < tbs.children.length; i += 1) {
    const child = tbs.children[i];
    if (child.tagClass === 2 && child.tagNumber === 3 && child.children[0]) {
      extensions = decodeExtensions(decoded.bytes, child.children[0]);
    }
  }

  return {
    status: 'ok',
    output: JSON.stringify(
      {
        type: 'X.509 Certificate',
        version: `v${version}`,
        serialNumber: toHex(nodeSlice(decoded.bytes, serialNode), ':').toUpperCase(),
        signatureAlgorithm: tbsSigNode
          ? decodeAlgorithm(decoded.bytes, tbsSigNode)
          : sigAlg,
        issuer: decodeName(decoded.bytes, issuerNode),
        subject: decodeName(decoded.bytes, subjectNode),
        validity: {
          status,
          notBefore: notBefore?.toISOString() ?? null,
          notAfter: notAfter?.toISOString() ?? null,
        },
        publicKeyAlgorithm: spkiNode.children[0]
          ? decodeAlgorithm(decoded.bytes, spkiNode.children[0])
          : 'Unknown',
        extensions,
        sha256Fingerprint: fingerprint,
      },
      null,
      2,
    ),
  };
}

const SAMPLE_CERT = [
  '-----BEGIN CERTIFICATE-----',
  'MIIBdzCCAR2gAwIBAgIRALv8x0n7m2kQAAAAABIwCgYIKoZIzj0EAwIwEDEOMAwG',
  'A1UEAwwFRGV2Q0EwHhcNMjUwMTAxMDAwMDAwWhcNMzUwMTAxMDAwMDAwWjAXMRUw',
  'EwYDVQQDDAxsb2NhbGhvc3QuZGV2MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  'AAAAAAAAAAAAAAAAAAAAA6M8MDowHQYDVR0RAQH/BBMwEYIPbG9jYWxob3N0LmRl',
  'dn0wDAYDVR0TAQH/BAIwADALBgNVHQ8EBAMCA6gwCgYIKoZIzj0EAwIDSAAwRQIh',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAiEA////////////////',
  '//////////////////////////////8=',
  '-----END CERTIFICATE-----',
].join('\n');

const tool: ToolModule = {
  id: 'x509-inspector',
  name: 'X.509 / SSL Cert Inspector',
  category: 'Encode & inspect',
  description:
    'Decode PEM/DER X.509 certificates and CSRs locally: subject, issuer, SANs, validity, and SHA-256 fingerprint.',
  keywords: ['x509', 'ssl', 'tls', 'certificate', 'pem', 'csr', 'asn1', 'san', 'fingerprint'],
  sample: SAMPLE_CERT,
  outputExtension: '.json',
  options: [],
  transform: inspectX509,
};

export default tool;
