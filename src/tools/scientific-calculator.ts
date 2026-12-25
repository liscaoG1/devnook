import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

class CalcError extends Error {}

interface Token {
  kind: 'number' | 'ident' | 'op';
  text: string;
  value: number;
  pos: number; // 1-based index into the input
}

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: 2 * Math.PI,
};

const FUNCTIONS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
};

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    const pos = i + 1;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // Number: digits with optional fraction, or .digits; optional exponent.
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] ?? ''))) {
      let j = i;
      while (/[0-9]/.test(input[j] ?? '')) j++;
      if (input[j] === '.') {
        j++;
        while (/[0-9]/.test(input[j] ?? '')) j++;
      }
      // Scientific notation only when followed by digits (optional sign).
      if (input[j] === 'e' || input[j] === 'E') {
        let k = j + 1;
        if (input[k] === '+' || input[k] === '-') k++;
        if (/[0-9]/.test(input[k] ?? '')) {
          j = k;
          while (/[0-9]/.test(input[j] ?? '')) j++;
        }
      }
      const text = input.slice(i, j);
      tokens.push({ kind: 'number', text, value: Number(text), pos });
      i = j;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      let j = i;
      while (/[A-Za-z]/.test(input[j] ?? '')) j++;
      const text = input.slice(i, j);
      tokens.push({ kind: 'ident', text, value: NaN, pos });
      i = j;
      continue;
    }
    if ('+-*/%^()'.includes(ch)) {
      tokens.push({ kind: 'op', text: ch, value: NaN, pos });
      i++;
      continue;
    }
    throw new CalcError(`Unexpected character "${ch}" at position ${pos}`);
  }
  return tokens;
}

/**
 * Recursive-descent parser.
 * Grammar (loosest to tightest binding):
 *   expression := term (('+' | '-') term)*
 *   term       := unary (('*' | '/' | '%') unary)*
 *   unary      := ('-' | '+') unary | power
 *   power      := primary ('^' unary)?      // right-associative
 *   primary    := number | constant | fn '(' expression ')' | '(' expression ')'
 * Unary minus therefore binds less tightly than '^': -2^2 === -(2^2) === -4.
 */
const MAX_DEPTH = 256;

class Parser {
  private idx = 0;
  private depth = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly endPos: number,
  ) {}

  private withDepth<T>(fn: () => T): T {
    this.depth += 1;
    if (this.depth > MAX_DEPTH) {
      throw new CalcError('Expression nesting is too deep');
    }
    try {
      return fn();
    } finally {
      this.depth -= 1;
    }
  }

  private peek(): Token | undefined {
    return this.tokens[this.idx];
  }

  private next(): Token | undefined {
    return this.tokens[this.idx++];
  }

  private atOp(...ops: string[]): boolean {
    const t = this.peek();
    return t !== undefined && t.kind === 'op' && ops.includes(t.text);
  }

  parseExpression(): number {
    return this.withDepth(() => {
      let left = this.parseTerm();
      while (this.atOp('+', '-')) {
        const op = this.next()!;
        const right = this.parseTerm();
        left = op.text === '+' ? left + right : left - right;
      }
      return left;
    });
  }

  private parseTerm(): number {
    let left = this.parseUnary();
    while (this.atOp('*', '/', '%')) {
      const op = this.next()!;
      const right = this.parseUnary();
      if (op.text === '*') {
        left = left * right;
      } else if (op.text === '/') {
        if (right === 0) throw new CalcError(`Division by zero at position ${op.pos}`);
        left = left / right;
      } else {
        if (right === 0) throw new CalcError(`Modulo by zero at position ${op.pos}`);
        left = left % right;
      }
    }
    return left;
  }

  private parseUnary(): number {
    if (this.atOp('-')) {
      this.next();
      return this.withDepth(() => -this.parseUnary());
    }
    if (this.atOp('+')) {
      this.next();
      return this.withDepth(() => this.parseUnary());
    }
    return this.parsePower();
  }

  private parsePower(): number {
    const base = this.parsePrimary();
    if (this.atOp('^')) {
      const op = this.next()!;
      // parseUnary gives right-associativity and signed exponents (2^-2).
      const exponent = this.withDepth(() => this.parseUnary());
      const result = Math.pow(base, exponent);
      if (Number.isNaN(result)) {
        throw new CalcError(`Invalid power operation at position ${op.pos}`);
      }
      if (!Number.isFinite(result)) {
        throw new CalcError(`Power operation is not finite at position ${op.pos}`);
      }
      return result;
    }
    return base;
  }

  private parsePrimary(): number {
    const token = this.peek();
    if (token === undefined) {
      throw new CalcError(`Unexpected end of input at position ${this.endPos}`);
    }
    if (token.kind === 'number') {
      this.next();
      return token.value;
    }
    if (token.kind === 'op' && token.text === '(') {
      this.next();
      const value = this.parseExpression();
      this.expectClosing();
      return value;
    }
    if (token.kind === 'ident') {
      const name = token.text.toLowerCase();
      if (Object.hasOwn(CONSTANTS, name)) {
        this.next();
        return CONSTANTS[name];
      }
      if (Object.hasOwn(FUNCTIONS, name)) {
        const fn = FUNCTIONS[name];
        this.next();
        if (!this.atOp('(')) {
          const at = this.peek();
          throw new CalcError(
            `Expected "(" after function "${token.text}" at position ${at?.pos ?? this.endPos}`,
          );
        }
        this.next();
        const arg = this.parseExpression();
        this.expectClosing();
        const result = fn(arg);
        if (!Number.isFinite(result)) {
          throw new CalcError(
            `Domain error: ${name}(${arg}) is not finite at position ${token.pos}`,
          );
        }
        return result;
      }
      throw new CalcError(`Unknown identifier "${token.text}" at position ${token.pos}`);
    }
    throw new CalcError(`Unexpected "${token.text}" at position ${token.pos}`);
  }

  private expectClosing(): void {
    if (!this.atOp(')')) {
      const at = this.peek();
      throw new CalcError(`Expected ")" at position ${at?.pos ?? this.endPos}`);
    }
    this.next();
  }

  remaining(): Token | undefined {
    return this.peek();
  }
}

/** Trim to 10 decimal places. */
function formatResult(n: number): string {
  let s = n.toFixed(10);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s === '-0' ? '0' : s;
}

export function evaluateScientific(
  input: string,
  _options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  try {
    const tokens = tokenize(input);
    const parser = new Parser(tokens, input.length + 1);
    const result = parser.parseExpression();
    const extra = parser.remaining();
    if (extra !== undefined) {
      return fail(`Unexpected "${extra.text}" at position ${extra.pos}`);
    }
    if (!Number.isFinite(result)) return fail('Result is not finite');
    return { status: 'ok', output: formatResult(result) };
  } catch (err) {
    if (err instanceof CalcError) return fail(err.message);
    throw err;
  }
}

const tool: ToolModule = {
  id: 'scientific-calculator',
  name: 'Scientific Calculator',
  category: 'Calculators',
  description:
    'Evaluate a math expression: + - * / % ^ (right-associative), parentheses, unary minus (binds looser than ^, so -2^2 = -4), functions sin cos tan asin acos atan sqrt abs ln log exp, and constants pi, e, tau. No implicit multiplication.',
  keywords: ['scientific', 'calculator', 'expression', 'sin', 'cos', 'sqrt', 'log', 'power'],
  sample: '2^3^2 + sqrt(16)',
  outputExtension: '.txt',
  options: [],
  transform: evaluateScientific,
};

export default tool;
