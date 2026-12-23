import type { ToolModule, ToolOptions, TransformResult } from './types';

const fromCode = (code: number): string => String.fromCodePoint(code);

function shiftRange(
  text: string,
  upperBase: number,
  lowerBase: number,
  digitBase?: number,
  exceptions: Record<string, number> = {},
): string {
  let out = '';
  for (const ch of text) {
    if (exceptions[ch] !== undefined) {
      out += fromCode(exceptions[ch]);
      continue;
    }
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 65 && code <= 90) out += fromCode(upperBase + code - 65);
    else if (code >= 97 && code <= 122) out += fromCode(lowerBase + code - 97);
    else if (digitBase !== undefined && code >= 48 && code <= 57) {
      out += fromCode(digitBase + code - 48);
    } else {
      out += ch;
    }
  }
  return out;
}

const SCRIPT_EXCEPTIONS: Record<string, number> = {
  B: 0x212c, E: 0x2130, F: 0x2131, H: 0x210b, I: 0x2110, L: 0x2112,
  M: 0x2133, R: 0x211b, e: 0x212f, g: 0x210a, o: 0x2134,
};

const SMALL_CAPS: Record<string, string> = {
  A: '\u1d00', B: '\u0299', C: '\u1d04', D: '\u1d05', E: '\u1d07',
  F: '\u029f', G: '\u0262', H: '\u029c', I: '\u026a', J: '\u1d0a',
  K: '\u1d0b', L: '\u029f', M: '\u1d0d', N: '\u1d0e', O: '\u1d0f',
  P: '\u1d18', Q: '\u01a6', R: '\u0280', S: '\ua731', T: '\u1d1b',
  U: '\u1d1c', V: '\u1d20', W: '\u1d21', X: '\u02a0', Y: '\u028f', Z: '\u1d22',
};
// Correct F small cap (the table above reuses an entry for F/L).
SMALL_CAPS.F = '\u1da0';

const UPSIDE_DOWN: Record<string, string> = {
  a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ',
  i: 'ᴉ', j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ', n: 'u', o: 'o', p: 'd',
  q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x',
  y: 'ʎ', z: 'z',
  A: '∀', B: '𐐒', C: 'Ɔ', D: 'ᗡ', E: 'Ǝ', F: 'Ⅎ', G: '⅁', H: 'H',
  I: 'I', J: 'ſ', K: 'ʞ', L: '˥', M: 'W', N: 'N', O: 'O', P: 'Ԁ',
  Q: 'O', R: 'ᴚ', S: 'S', T: '⊥', U: '∩', V: 'Λ', W: 'M', X: 'X',
  Y: '⅄', Z: 'Z',
  '0': '0', '1': 'Ɩ', '2': 'ᄅ', '3': 'Ɛ', '4': 'ㄣ', '5': 'ϛ',
  '6': '9', '7': 'ㄥ', '8': '8', '9': '6',
  '.': '˙', ',': "'", '?': '¿', '!': '¡', '(': ')', ')': '(',
  '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<',
  '&': '⅋', '_': '‾', "'": ',', '"': '„',
};

export function convertFancy(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const style = String(options.style ?? 'bold');
  let output: string;
  switch (style) {
    case 'bold':
      output = shiftRange(input, 0x1d400, 0x1d41a, 0x1d7ce);
      break;
    case 'italic':
      output = shiftRange(input, 0x1d434, 0x1d44e, undefined, { h: 0x210e });
      break;
    case 'script':
      output = shiftRange(input, 0x1d49c, 0x1d4b6, undefined, SCRIPT_EXCEPTIONS);
      break;
    case 'bubble':
      output = [...input]
        .map((ch) => {
          const code = ch.codePointAt(0) ?? 0;
          if (code >= 65 && code <= 90) return fromCode(0x24b6 + code - 65);
          if (code >= 97 && code <= 122) return fromCode(0x24d0 + code - 97);
          if (ch === '0') return '\u24ea';
          if (code >= 49 && code <= 57) return fromCode(0x2460 + code - 49);
          return ch;
        })
        .join('');
      break;
    case 'smallcaps':
      output = [...input]
        .map((ch) => SMALL_CAPS[ch.toUpperCase()] ?? ch)
        .join('');
      break;
    case 'upside-down':
      output = [...input]
        .reverse()
        .map((ch) => UPSIDE_DOWN[ch] ?? ch)
        .join('');
      break;
    case 'strikethrough':
      output = [...input]
        .map((ch) => (ch === ' ' || ch === '\n' ? ch : `${ch}\u0336`))
        .join('');
      break;
    case 'plain':
      output = input.normalize('NFKC');
      break;
    default:
      return { status: 'error', error: { message: `Unknown style "${style}"` } };
  }
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'fancy-text',
  name: 'Fancy Text',
  category: 'Text',
  description: 'Bold, script, bubble, upside-down and other Unicode text styles.',
  keywords: ['fancy', 'unicode', 'bold', 'script', 'bubble', 'strikethrough'],
  sample: 'Hello World',
  outputExtension: '.txt',
  options: [
    {
      key: 'style',
      label: 'Style',
      kind: 'select',
      choices: [
        { value: 'bold', label: 'Bold' },
        { value: 'italic', label: 'Italic' },
        { value: 'script', label: 'Script' },
        { value: 'bubble', label: 'Bubble (circled)' },
        { value: 'smallcaps', label: 'Small caps' },
        { value: 'upside-down', label: 'Upside down' },
        { value: 'strikethrough', label: 'Strikethrough' },
        { value: 'plain', label: 'Normalize to plain' },
      ],
      default: 'bold',
    },
  ],
  transform: convertFancy,
};

export default tool;
