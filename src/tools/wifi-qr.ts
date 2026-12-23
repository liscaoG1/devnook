import type { ToolModule, ToolOptions, TransformResult } from './types';
import { renderQrText } from './qr-generator';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

type WifiSecurity = 'WPA' | 'WEP' | 'nopass';

function normalizeSecurity(raw: unknown): WifiSecurity | null {
  const text = String(raw ?? 'WPA').trim();
  if (text.toLowerCase() === 'nopass') return 'nopass';
  const upper = text.toUpperCase();
  if (upper === 'WPA' || upper === 'WEP') return upper;
  return null;
}

/** Escapes the WIFI payload special characters with a backslash. */
function escapeWifiValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/"/g, '\\"');
}

/**
 * Builds the `WIFI:` payload. The password field is omitted for `nopass`
 * networks; the hidden field is only present when the network is hidden.
 */
export function buildWifiPayload(
  ssid: string,
  password = '',
  security: string = 'WPA',
  hidden = false,
): string {
  const sec = normalizeSecurity(security) ?? 'WPA';
  const parts = [`WIFI:T:${sec}`, `S:${escapeWifiValue(ssid)}`];
  if (sec !== 'nopass') parts.push(`P:${escapeWifiValue(password)}`);
  if (hidden) parts.push('H:true');
  return `${parts.join(';')};;`;
}

export function generateWifiQr(input: string, options: ToolOptions): TransformResult {
  const ssid = input.trim();
  if (ssid === '') {
    return fail('Input is empty');
  }
  const security = normalizeSecurity(options.security ?? 'WPA');
  if (security === null) {
    return fail(`Unknown Wi-Fi security type "${String(options.security)}"`);
  }
  const password = String(options.password ?? '');
  const hidden = options.hidden === true || options.hidden === 'true';
  const payload = buildWifiPayload(ssid, password, security, hidden);
  try {
    return { status: 'ok', output: renderQrText(payload) };
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Could not generate QR code');
  }
}

const tool: ToolModule = {
  id: 'wifi-qr',
  name: 'Wi-Fi QR Code',
  category: 'Design',
  description:
    'Generate a QR code that joins a Wi-Fi network (WPA/WEP/open) when scanned.',
  keywords: ['wifi', 'wi-fi', 'qr', 'ssid', 'wireless', 'password'],
  sample: 'HomeWiFi',
  outputExtension: '.txt',
  options: [
    {
      key: 'security',
      label: 'Security',
      kind: 'select',
      choices: [
        { value: 'WPA', label: 'WPA' },
        { value: 'WEP', label: 'WEP' },
        { value: 'nopass', label: 'No password (nopass)' },
      ],
      default: 'WPA',
    },
    { key: 'password', label: 'Password', kind: 'text', default: '' },
    { key: 'hidden', label: 'Hidden network', kind: 'checkbox', default: false },
  ],
  transform: generateWifiQr,
};

export default tool;
