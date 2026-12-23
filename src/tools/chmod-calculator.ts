import type { ToolModule, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

// Mode bits: [setuid setgid sticky][user rwx][group rwx][other rwx] as a
// 12-bit number (special bits at 0o4000/0o2000/0o1000).
const CLASS_SHIFT: Record<string, number> = { u: 6, g: 3, o: 0 };
const PERM_BIT: Record<string, number> = { r: 4, w: 2, x: 1 };

function parseOctal(text: string): number | null {
  if (!/^[0-7]{3,4}$/.test(text)) return null;
  return parseInt(text, 8);
}

function parseLong(text: string): number | null {
  let body = text;
  if (body.length === 10 && body[0] === '-') body = body.slice(1);
  if (!/^[-rwxTsS]{9}$/.test(body)) return null;
  let mode = 0;
  for (let c = 0; c < 3; c += 1) {
    const base = c * 3;
    if (body[base] === 'r') mode |= 4 << (6 - c * 3);
    if (body[base + 1] === 'w') mode |= 2 << (6 - c * 3);
    const exec = body[base + 2];
    if (exec === 'x' || exec === 's' || exec === 'S' || exec === 't' || exec === 'T') {
      if (exec !== 'S' && exec !== 'T') mode |= 1 << (6 - c * 3);
    }
  }
  const ux = body[2];
  const gx = body[5];
  const ox = body[8];
  if (ux === 's' || ux === 'S') mode |= 0o4000;
  if (gx === 's' || gx === 'S') mode |= 0o2000;
  if (ox === 't' || ox === 'T') mode |= 0o1000;
  return mode;
}

function parseSymbolic(text: string): number | { error: string } {
  let mode = 0;
  for (const clause of text.split(',')) {
    const match = /^([ugoa]*)([+\-=])([rwxst]*)$/.exec(clause);
    if (!match) {
      return { error: `Invalid symbolic clause "${clause}"; expected like u+rwx,go=rx (perms rwxst)` };
    }
    const [, whoRaw, op, perms] = match;
    const who = whoRaw === '' || whoRaw.includes('a') ? ['u', 'g', 'o'] : [...whoRaw];
    for (const cls of who) {
      const shift = CLASS_SHIFT[cls];
      let bits = 0;
      for (const p of perms) {
        if (p === 's') {
          if (cls === 'o') return { error: 's is not valid for others (o) in chmod clauses' };
          const bit = cls === 'u' ? 0o4000 : 0o2000;
          if (op === '-') mode &= ~bit;
          else mode |= bit;
        } else if (p === 't') {
          if (cls !== 'o') return { error: 't is only valid for others (o) in chmod clauses' };
          if (op === '-') mode &= ~0o1000;
          else mode |= 0o1000;
        } else {
          bits |= PERM_BIT[p] << shift;
        }
      }
      if (op === '=') {
        mode = (mode & ~(0b111 << shift)) | bits;
      } else if (op === '+') {
        mode |= bits;
      } else {
        mode &= ~bits;
      }
    }
  }
  return mode;
}

function renderLong(mode: number): string {
  const triple = (shift: number, special: number, specialChar: string): string => {
    const bits = (mode >> shift) & 0b111;
    let out = '';
    out += bits & 4 ? 'r' : '-';
    out += bits & 2 ? 'w' : '-';
    const hasSpecial = (mode & special) !== 0;
    const hasExec = (bits & 1) !== 0;
    out += hasSpecial ? (hasExec ? specialChar : specialChar.toUpperCase()) : hasExec ? 'x' : '-';
    return out;
  };
  return (
    triple(6, 0o4000, 's') +
    triple(3, 0o2000, 's') +
    triple(0, 0o1000, 't')
  );
}

function renderSymbolic(mode: number): string {
  const cls = (shift: number, special: number, ch: string): string => {
    const bits = (mode >> shift) & 0b111;
    let perms = '';
    if (bits & 4) perms += 'r';
    if (bits & 2) perms += 'w';
    if (bits & 1) perms += 'x';
    if ((mode & special) !== 0) perms += ch;
    return perms;
  };
  return `u=${cls(6, 0o4000, 's')},g=${cls(3, 0o2000, 's')},o=${cls(0, 0o1000, 't')}`;
}

export function convertChmod(input: string): TransformResult {
  const text = input.trim();
  if (text === '') return fail('Input is empty');

  let mode: number | { error: string };
  if (/^[0-7]{3,4}$/.test(text)) {
    mode = parseOctal(text) as number;
  } else if (/^[-rwxTsS]{9,10}$/.test(text)) {
    const parsed = parseLong(text);
    mode = parsed ?? { error: `Invalid permission string "${text}"` };
  } else if (/^[ugoa+\-=,rwxst]+$/.test(text)) {
    mode = parseSymbolic(text);
  } else {
    return fail(
      'Unrecognized format. Enter octal (755), long form (rwxr-xr-x), or symbolic (u+rwx,go=rx).',
    );
  }
  if (typeof mode !== 'number') return fail(mode.error);

  const specials: string[] = [];
  if (mode & 0o4000) specials.push('setuid');
  if (mode & 0o2000) specials.push('setgid');
  if (mode & 0o1000) specials.push('sticky');
  const lines = [
    `Octal: 0${mode.toString(8).padStart(3, '0')}`,
    `Long: ${renderLong(mode)}`,
    `Symbolic: ${renderSymbolic(mode)}`,
  ];
  if (specials.length > 0) lines.push(`Special bits: ${specials.join(', ')}`);
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'chmod-calculator',
  name: 'Chmod Calculator',
  category: 'Calculators',
  description: 'Convert Unix permissions between octal, rwx, and symbolic forms.',
  keywords: ['chmod', 'permissions', 'unix', 'linux', 'rwx', 'file permissions'],
  sample: '755',
  outputExtension: '.txt',
  options: [],
  transform: (input: string) => convertChmod(input),
};

export default tool;
