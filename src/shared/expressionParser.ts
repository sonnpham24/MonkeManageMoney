export type ExpressionResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenize(input: string): Token[] | null {
  const cleaned = input.replace(/\s+/g, '');
  if (!cleaned) return null;

  const tokens: Token[] = [];
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < cleaned.length && ((cleaned[i] >= '0' && cleaned[i] <= '9') || cleaned[i] === '.')) {
        if (cleaned[i] === '.') dotCount++;
        if (dotCount > 1) return null;
        numStr += cleaned[i];
        i++;
      }
      if (numStr === '.') return null;
      const value = Number(numStr);
      if (!Number.isFinite(value)) return null;
      tokens.push({ type: 'num', value });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    return null;
  }

  return tokens;
}

/**
 * Safe recursive-descent arithmetic evaluator (+, -, *, /, parentheses).
 * Never executes arbitrary JS code.
 */
export function evaluateMoneyExpression(raw: string): ExpressionResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'EMPTY' };
  }

  const tokens = tokenize(trimmed);
  if (!tokens || tokens.length === 0) {
    return { ok: false, error: 'INVALID_SYNTAX' };
  }

  let pos = 0;

  function peek(): Token | undefined {
    return tokens![pos];
  }

  function consume(): Token {
    return tokens![pos++];
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (true) {
      const t = peek();
      if (t && t.type === 'op' && (t.value === '+' || t.value === '-')) {
        consume();
        const right = parseTerm();
        left = t.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseFactor();
    while (true) {
      const t = peek();
      if (t && t.type === 'op' && (t.value === '*' || t.value === '/')) {
        consume();
        const right = parseFactor();
        if (t.value === '/') {
          if (right === 0) throw new Error('DIV_ZERO');
          left = left / right;
        } else {
          left = left * right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  function parseFactor(): number {
    const prev = pos > 0 ? tokens![pos - 1] : undefined;
    const t = peek();
    if (!t) throw new Error('UNEXPECTED_END');

    if (t.type === 'op' && (t.value === '+' || t.value === '-')) {
      // Allow unary sign only at start or immediately after '(' to catch double-operator typos like '50++2'
      if (prev && prev.type !== 'lparen') {
        throw new Error('INVALID_TOKEN');
      }
      consume();
      const val = parseFactor();
      return t.value === '-' ? -val : val;
    }

    if (t.type === 'num') {
      consume();
      return t.value;
    }

    if (t.type === 'lparen') {
      consume();
      const val = parseExpression();
      const close = peek();
      if (!close || close.type !== 'rparen') {
        throw new Error('MISSING_PAREN');
      }
      consume();
      return val;
    }

    throw new Error('INVALID_TOKEN');
  }

  try {
    const result = parseExpression();
    if (pos !== tokens.length || !Number.isFinite(result)) {
      return { ok: false, error: 'INVALID_SYNTAX' };
    }
    const rounded = Math.round(result * 100) / 100;
    return { ok: true, value: rounded };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'INVALID_SYNTAX';
    return { ok: false, error: message };
  }
}

export function addThousandDots(intDigits: string): string {
  if (!intDigits) return '';
  return intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatNumberWithDots(num: number, allowDecimals = false): string {
  if (!Number.isFinite(num)) return '';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (!allowDecimals) {
    return sign + addThousandDots(String(Math.round(abs)));
  }
  const [intPart, decPart] = String(Math.round(abs * 100) / 100).split('.');
  const formattedInt = addThousandDots(intPart);
  return decPart ? `${sign}${formattedInt},${decPart}` : `${sign}${formattedInt}`;
}

export function formatMoneyExpressionInput(raw: string, allowDecimals = false): string {
  const withoutDots = raw.replace(/\./g, '');
  if (!allowDecimals) {
    return withoutDots.replace(/\d+/g, (digits) => addThousandDots(digits));
  }
  return withoutDots.replace(/\d+(?:,\d*)?/g, (segment) => {
    const commaIdx = segment.indexOf(',');
    if (commaIdx === -1) {
      return addThousandDots(segment);
    }
    const intPart = segment.slice(0, commaIdx);
    const decPart = segment.slice(commaIdx + 1);
    return `${addThousandDots(intPart)},${decPart}`;
  });
}

export function normalizeFormattedExpression(formatted: string, allowDecimals = false): string {
  const noDots = formatted.replace(/\./g, '');
  return allowDecimals ? noDots.replace(/,/g, '.') : noDots;
}

