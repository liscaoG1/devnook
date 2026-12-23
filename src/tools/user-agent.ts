import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export type DeviceKind = 'mobile' | 'tablet' | 'desktop' | 'bot';

export interface ParsedUserAgent {
  browser: string;
  browserVersion: string;
  os: string;
  device: DeviceKind;
  bot: boolean;
}

const BOT_PATTERN =
  /(bot|crawler|spider|slurp|headless|curl|wget|python-requests|python-urllib|okhttp|axios|go-http-client|phantomjs|pingdom|bingpreview)/i;

const WINDOWS_NT: Record<string, string> = {
  '10.0': 'Windows 10',
  '6.3': 'Windows 8.1',
  '6.2': 'Windows 8',
  '6.1': 'Windows 7',
  '6.0': 'Windows Vista',
  '5.1': 'Windows XP',
};

function detectBrowser(
  ua: string,
): { browser: string; browserVersion: string } {
  const edge = ua.match(/Edg(?:e|A|iOS)?\/([\d.]+)/);
  if (edge) return { browser: 'Edge', browserVersion: edge[1] };

  const opera =
    ua.match(/\bOPR\/([\d.]+)/) ??
    ua.match(/\bOpera\/([\d.]+)/) ??
    ua.match(/\bOPiOS\/([\d.]+)/);
  if (opera) return { browser: 'Opera', browserVersion: opera[1] };

  const chromium = ua.match(/\bChromium\/([\d.]+)/);
  if (chromium) return { browser: 'Chromium', browserVersion: chromium[1] };

  const chrome = ua.match(/\b(?:Chrome|CriOS)\/([\d.]+)/);
  if (chrome) return { browser: 'Chrome', browserVersion: chrome[1] };

  const firefox = ua.match(/\b(?:Firefox|FxiOS)\/([\d.]+)/);
  if (firefox) return { browser: 'Firefox', browserVersion: firefox[1] };

  if (/\bSafari\//.test(ua)) {
    const version = ua.match(/\bVersion\/([\d.]+)/);
    const safari = ua.match(/\bSafari\/([\d.]+)/);
    return {
      browser: 'Safari',
      browserVersion: version?.[1] ?? safari?.[1] ?? '',
    };
  }

  return { browser: 'Unknown', browserVersion: '' };
}

function detectOs(ua: string): string {
  const windows = ua.match(/Windows NT ([\d.]+)/);
  if (windows) return WINDOWS_NT[windows[1]] ?? `Windows NT ${windows[1]}`;

  // iOS before macOS (iPhone UAs also contain "like Mac OS X"),
  // Android before Linux (Android UAs also contain "Linux").
  if (/iPhone|iPad|iPod/.test(ua)) {
    const ios = ua.match(/OS ([\d_]+)/);
    return ios ? `iOS ${ios[1].replace(/_/g, '.')}` : 'iOS';
  }

  const android = ua.match(/Android ([\d.]+)/);
  if (android) return `Android ${android[1]}`;
  if (/Android/.test(ua)) return 'Android';

  if (/CrOS/.test(ua)) return 'ChromeOS';

  const mac = ua.match(/Mac OS X ([\d_]+)/);
  if (mac) return `macOS ${mac[1].replace(/_/g, '.')}`;
  if (/Macintosh/.test(ua)) return 'macOS';

  if (/Linux/.test(ua)) return 'Linux';
  return 'Unknown';
}

function detectDevice(ua: string, bot: boolean): DeviceKind {
  if (bot) return 'bot';

  const lower = ua.toLowerCase();
  const isAndroid = lower.includes('android');
  const hasMobileToken = lower.includes('mobile');
  if (
    lower.includes('tablet') ||
    lower.includes('ipad') ||
    (isAndroid && !hasMobileToken)
  ) {
    return 'tablet';
  }
  if (
    hasMobileToken ||
    lower.includes('iphone') ||
    lower.includes('ipod') ||
    lower.includes('windows phone') ||
    lower.includes('blackberry') ||
    lower.includes('webos') ||
    lower.includes('opera mini')
  ) {
    return 'mobile';
  }
  return 'desktop';
}

export function parseUserAgent(input: string): ParsedUserAgent {
  const ua = input.trim();
  const bot = BOT_PATTERN.test(ua);
  const { browser, browserVersion } = detectBrowser(ua);
  return {
    browser,
    browserVersion,
    os: detectOs(ua),
    device: detectDevice(ua, bot),
    bot,
  };
}

export function inspectUserAgent(
  input: string,
  _options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const parsed = parseUserAgent(input);
  const browser =
    parsed.browserVersion !== ''
      ? `${parsed.browser} ${parsed.browserVersion}`
      : parsed.browser;
  const output = [
    `Browser: ${browser}`,
    `OS: ${parsed.os}`,
    `Device: ${parsed.device}`,
    `Bot: ${parsed.bot}`,
  ].join('\n');
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'user-agent',
  name: 'User-Agent Inspector',
  category: 'Encode & inspect',
  description:
    'Parse a User-Agent string for browser, operating system, device kind and bot signals.',
  keywords: ['user agent', 'ua', 'browser', 'os', 'bot', 'parse'],
  sample:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  outputExtension: '.txt',
  options: [],
  transform: inspectUserAgent,
};

export default tool;
