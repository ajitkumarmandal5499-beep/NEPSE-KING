import type { RuleAstNode, ScannerCondition, ScannerGroup } from '../types/scanner';
import type { SecurityIndicatorContext } from './scannerIndicators';

type TokenType =
  | 'number'
  | 'ident'
  | 'op'
  | 'lparen'
  | 'rparen'
  | 'lbracket'
  | 'rbracket'
  | 'comma'
  | 'eof';

interface Token {
  type: TokenType;
  value: string;
}

const MULTI_WORD_OPS: Array<{ words: string[]; op: string }> = [
  { words: ['crosses', 'above'], op: 'CROSSES_ABOVE' },
  { words: ['crosses', 'below'], op: 'CROSSES_BELOW' },
  { words: ['cross', 'above'], op: 'CROSSES_ABOVE' },
  { words: ['cross', 'below'], op: 'CROSSES_BELOW' },
];

export function tokenizeExpression(source: string): Token[] {
  const rawTokens: Token[] = [];
  let i = 0;
  const s = source;

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(') {
      rawTokens.push({ type: 'lparen', value: '(' });
      i++;
      continue;
    }
    if (ch === ')') {
      rawTokens.push({ type: 'rparen', value: ')' });
      i++;
      continue;
    }
    if (ch === '[') {
      rawTokens.push({ type: 'lbracket', value: '[' });
      i++;
      continue;
    }
    if (ch === ']') {
      rawTokens.push({ type: 'rbracket', value: ']' });
      i++;
      continue;
    }
    if (ch === ',') {
      rawTokens.push({ type: 'comma', value: ',' });
      i++;
      continue;
    }

    const two = s.slice(i, i + 2);
    if (two === '>=' || two === '<=' || two === '==' || two === '!=' || two === '&&' || two === '||') {
      const normalized = two === '&&' ? 'AND' : two === '||' ? 'OR' : two;
      rawTokens.push({ type: 'op', value: normalized });
      i += 2;
      continue;
    }
    if (ch === '>' || ch === '<' || ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      rawTokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '=') {
      rawTokens.push({ type: 'op', value: '==' });
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < s.length && /[0-9.]/.test(s[i])) {
        num += s[i++];
      }
      if (Number.isNaN(Number(num))) throw new Error(`Invalid number literal: ${num}`);
      rawTokens.push({ type: 'number', value: num });
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      let id = '';
      while (i < s.length && /[A-Za-z0-9_]/.test(s[i])) {
        id += s[i++];
      }
      rawTokens.push({ type: 'ident', value: id });
      continue;
    }

    throw new Error(`Unexpected character "${ch}" at position ${i + 1}`);
  }

  // Merge multi-word operators like "crosses above"
  const tokens: Token[] = [];
  for (let t = 0; t < rawTokens.length; t++) {
    const cur = rawTokens[t];
    const next = rawTokens[t + 1];
    if (cur.type === 'ident' && next?.type === 'ident') {
      const hit = MULTI_WORD_OPS.find(
        (m) => m.words[0] === cur.value.toLowerCase() && m.words[1] === next.value.toLowerCase(),
      );
      if (hit) {
        tokens.push({ type: 'op', value: hit.op });
        t++;
        continue;
      }
    }
    if (cur.type === 'ident' && (cur.value.toUpperCase() === 'AND' || cur.value.toUpperCase() === 'OR' || cur.value.toUpperCase() === 'NOT')) {
      tokens.push({ type: 'op', value: cur.value.toUpperCase() });
      continue;
    }
    tokens.push(cur);
  }

  tokens.push({ type: 'eof', value: '' });
  return tokens;
}

type ExprNode = RuleAstNode;

const ALLOWED_FUNCTIONS = new Set([
  'SMA', 'EMA', 'WMA', 'VWMA', 'HMA', 'RSI', 'STOCH_K', 'STOCH_D', 'STOCH_RSI_K', 'STOCH_RSI_D',
  'CCI', 'WILLR', 'ROC', 'MOM', 'MOMENTUM', 'TRIX', 'ADX', 'DI_PLUS', 'DI_MINUS',
  'AROON_UP', 'AROON_DOWN', 'SUPERTREND', 'SUPERTREND_DIR', 'ICHIMOKU_TENKAN', 'ICHIMOKU_KIJUN',
  'ICHIMOKU_SENKOU_B', 'BB_UPPER', 'BB_MIDDLE', 'BB_LOWER', 'BB_WIDTH', 'ATR', 'KC_UPPER',
  'KC_LOWER', 'DC_UPPER', 'DC_LOWER', 'STDDEV', 'HV', 'VOL_SMA', 'VOL_EMA', 'RVOL', 'VWAP',
  'CMF', 'MFI', 'FORCE',
]);

class SafeParser {
  private pos = 0;
  private readonly tokens: Token[];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.pos] ?? { type: 'eof', value: '' };
  }

  private next(): Token {
    return this.tokens[this.pos++] ?? { type: 'eof', value: '' };
  }

  parse(): ExprNode {
    const node = this.parseOr();
    if (this.peek().type !== 'eof') {
      throw new Error(`Unexpected token "${this.peek().value}"`);
    }
    return node;
  }

  private parseOr(): ExprNode {
    let left = this.parseAnd();
    while (this.peek().type === 'op' && this.peek().value === 'OR') {
      this.next();
      const right = this.parseAnd();
      left = { kind: 'bin', op: 'OR', left, right };
    }
    return left;
  }

  private parseAnd(): ExprNode {
    let left = this.parseNot();
    while (this.peek().type === 'op' && this.peek().value === 'AND') {
      this.next();
      const right = this.parseNot();
      left = { kind: 'bin', op: 'AND', left, right };
    }
    return left;
  }

  private parseNot(): ExprNode {
    if (this.peek().type === 'op' && this.peek().value === 'NOT') {
      this.next();
      return { kind: 'unary', op: 'NOT', expr: this.parseNot() };
    }
    return this.parseCompare();
  }

  private parseCompare(): ExprNode {
    let left = this.parseAdd();
    const cmpOps = new Set(['>', '<', '>=', '<=', '==', '!=', 'CROSSES_ABOVE', 'CROSSES_BELOW']);
    while (this.peek().type === 'op' && cmpOps.has(this.peek().value)) {
      const op = this.next().value;
      const right = this.parseAdd();
      left = { kind: 'bin', op, left, right };
    }
    return left;
  }

  private parseAdd(): ExprNode {
    let left = this.parseMul();
    while (this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.next().value;
      const right = this.parseMul();
      left = { kind: 'bin', op, left, right };
    }
    return left;
  }

  private parseMul(): ExprNode {
    let left = this.parseUnary();
    while (this.peek().type === 'op' && (this.peek().value === '*' || this.peek().value === '/')) {
      const op = this.next().value;
      const right = this.parseUnary();
      left = { kind: 'bin', op, left, right };
    }
    return left;
  }

  private parseUnary(): ExprNode {
    if (this.peek().type === 'op' && this.peek().value === '-') {
      this.next();
      return { kind: 'unary', op: '-', expr: this.parseUnary() };
    }
    return this.parsePrimary();
  }

  private parseOffset(): number {
    if (this.peek().type !== 'lbracket') return 0;
    this.next();
    const numTok = this.next();
    if (numTok.type !== 'number') throw new Error('Expected integer bar offset inside brackets.');
    const close = this.next();
    if (close.type !== 'rbracket') throw new Error('Expected closing "]".');
    const offset = Math.floor(Number(numTok.value));
    if (offset < 0 || offset > 100) throw new Error('Offset must be between 0 and 100.');
    return offset;
  }

  private parsePrimary(): ExprNode {
    const tok = this.peek();
    if (tok.type === 'number') {
      this.next();
      return { kind: 'num', value: Number(tok.value) };
    }
    if (tok.type === 'lparen') {
      this.next();
      const expr = this.parseOr();
      if (this.next().type !== 'rparen') throw new Error('Missing closing parenthesis ")".');
      return expr;
    }
    if (tok.type === 'ident') {
      this.next();
      const name = tok.value.toUpperCase();
      if (this.peek().type === 'lparen') {
        if (!ALLOWED_FUNCTIONS.has(name)) {
          throw new Error(`Unsupported indicator function: ${name}`);
        }
        this.next();
        const args: ExprNode[] = [];
        let argIdent: string | undefined;
        if (this.peek().type !== 'rparen') {
          if (this.peek().type === 'ident' && name === 'SMA' && this.tokens[this.pos + 1]?.type === 'comma') {
            argIdent = this.next().value.toUpperCase();
            this.next(); // comma
          } else if (this.peek().type === 'ident' && name === 'EMA' && this.tokens[this.pos + 1]?.type === 'comma') {
            argIdent = this.next().value.toUpperCase();
            this.next(); // comma
          }
          args.push(this.parseAdd());
          while (this.peek().type === 'comma') {
            this.next();
            args.push(this.parseAdd());
          }
        }
        if (this.next().type !== 'rparen') throw new Error(`Missing ")" after ${name}(...).`);
        const offset = this.parseOffset();
        return { kind: 'call', name, args, argIdent, offset };
      }
      const offset = this.parseOffset();
      return { kind: 'var', name, offset };
    }
    throw new Error(`Unexpected token "${tok.value || 'end of expression'}"`);
  }
}

export function evaluateRuleAst(
  node: RuleAstNode,
  ctx: SecurityIndicatorContext,
  barIndex: number,
): number | null {
  switch (node.kind) {
    case 'bool':
      return node.value ? 1 : 0;
    case 'num':
      return node.value;
    case 'unary': {
      const v = evaluateRuleAst(node.expr, ctx, barIndex);
      if (node.op === 'NOT') return v === null || v === 0 ? 1 : 0;
      return v === null ? null : -v;
    }
    case 'between': {
      const v = evaluateRuleAst(node.expr, ctx, barIndex);
      if (v === null) return 0;
      const lo = Math.min(node.low, node.high);
      const hi = Math.max(node.low, node.high);
      return v >= lo && v <= hi ? 1 : 0;
    }
    case 'trend': {
      if (barIndex < 1) return 0;
      const now = evaluateRuleAst(node.expr, ctx, barIndex);
      const prev = evaluateRuleAst(node.expr, ctx, barIndex - 1);
      if (now === null || prev === null) return 0;
      return node.op === 'RISING' ? (now > prev ? 1 : 0) : now < prev ? 1 : 0;
    }
    case 'var':
      return ctx.getValueAt(node.name, undefined, barIndex - node.offset);
    case 'call': {
      if (!ALLOWED_FUNCTIONS.has(node.name)) {
        throw new Error(`Unsupported indicator function: ${node.name}`);
      }
      const periodVal = node.args[0] ? evaluateRuleAst(node.args[0], ctx, barIndex) : undefined;
      const period = periodVal !== null && periodVal !== undefined ? Math.max(1, Math.floor(periodVal)) : undefined;
      if (node.argIdent === 'VOLUME' && node.name === 'SMA') {
        return ctx.getValueAt('VOL_SMA', period, barIndex - node.offset);
      }
      if (node.argIdent === 'VOLUME' && node.name === 'EMA') {
        return ctx.getValueAt('VOL_EMA', period, barIndex - node.offset);
      }
      return ctx.getValueAt(node.name, period, barIndex - node.offset);
    }
    case 'bin': {
      if (node.op === 'AND') {
        const l = evaluateRuleAst(node.left, ctx, barIndex);
        const r = evaluateRuleAst(node.right, ctx, barIndex);
        return l !== null && r !== null && l !== 0 && r !== 0 ? 1 : 0;
      }
      if (node.op === 'OR') {
        const l = evaluateRuleAst(node.left, ctx, barIndex);
        const r = evaluateRuleAst(node.right, ctx, barIndex);
        return (l !== null && l !== 0) || (r !== null && r !== 0) ? 1 : 0;
      }
      if (node.op === 'CROSSES_ABOVE' || node.op === 'CROSSES_BELOW') {
        if (barIndex < 1) return 0;
        const lNow = evaluateRuleAst(node.left, ctx, barIndex);
        const rNow = evaluateRuleAst(node.right, ctx, barIndex);
        const lPrev = evaluateRuleAst(node.left, ctx, barIndex - 1);
        const rPrev = evaluateRuleAst(node.right, ctx, barIndex - 1);
        if (lNow === null || rNow === null || lPrev === null || rPrev === null) return 0;
        return node.op === 'CROSSES_ABOVE'
          ? lPrev <= rPrev && lNow > rNow
            ? 1
            : 0
          : lPrev >= rPrev && lNow < rNow
            ? 1
            : 0;
      }
      const l = evaluateRuleAst(node.left, ctx, barIndex);
      const r = evaluateRuleAst(node.right, ctx, barIndex);
      if (l === null || r === null) return null;
      switch (node.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          return r === 0 ? null : l / r;
        case '>':
          return l > r ? 1 : 0;
        case '<':
          return l < r ? 1 : 0;
        case '>=':
          return l >= r ? 1 : 0;
        case '<=':
          return l <= r ? 1 : 0;
        case '==':
          return Math.abs(l - r) < 1e-6 ? 1 : 0;
        case '!=':
          return Math.abs(l - r) >= 1e-6 ? 1 : 0;
        default:
          return null;
      }
    }
  }
}

export function conditionToRuleAst(c: ScannerCondition): RuleAstNode {
  const offset = Math.max(0, Math.min(100, Math.floor(c.offset || 0)));
  const lhsId = c.indicator.toUpperCase();
  const lhs: RuleAstNode =
    c.period > 0 && ALLOWED_FUNCTIONS.has(lhsId)
      ? { kind: 'call', name: lhsId, args: [{ kind: 'num', value: c.period }], offset }
      : { kind: 'var', name: lhsId, offset };

  if (c.operator === 'rising' || c.operator === 'increasing') {
    return { kind: 'trend', op: 'RISING', expr: lhs };
  }
  if (c.operator === 'falling' || c.operator === 'decreasing') {
    return { kind: 'trend', op: 'FALLING', expr: lhs };
  }
  if (c.operator === 'between') {
    return { kind: 'between', expr: lhs, low: c.value, high: c.valueHigh ?? c.value };
  }

  let rhs: RuleAstNode;
  if (c.compareMode === 'indicator') {
    const rhsId = (c.compareIndicator || 'EMA').toUpperCase();
    const baseRhs: RuleAstNode =
      c.comparePeriod && c.comparePeriod > 0 && ALLOWED_FUNCTIONS.has(rhsId)
        ? { kind: 'call', name: rhsId, args: [{ kind: 'num', value: c.comparePeriod }], offset }
        : { kind: 'var', name: rhsId, offset };
    rhs =
      c.compareMultiplier && c.compareMultiplier !== 1
        ? { kind: 'bin', op: '*', left: baseRhs, right: { kind: 'num', value: c.compareMultiplier } }
        : baseRhs;
  } else {
    rhs = { kind: 'num', value: c.value };
  }

  const opMap: Record<string, string> = {
    gt: '>',
    lt: '<',
    gte: '>=',
    lte: '<=',
    eq: '==',
    neq: '!=',
    crosses_above: 'CROSSES_ABOVE',
    crosses_below: 'CROSSES_BELOW',
  };
  return { kind: 'bin', op: opMap[c.operator] || '>', left: lhs, right: rhs };
}

/**
 * Compiles a visual ScannerGroup (with nested AND / OR / NOT groups) into the exact
 * same validated RuleAstNode format produced by compileSafeExpression().
 */
export function compileGroupToRuleAst(group: ScannerGroup, depth = 0): RuleAstNode {
  if (depth > 12) throw new Error('Maximum nested group depth (12) exceeded.');
  if (!group.enabled) return { kind: 'bool', value: true };
  const active = group.children.filter((ch) => ch.enabled);
  if (active.length === 0) return { kind: 'bool', value: true };

  const childNodes = active.map((ch) =>
    ch.kind === 'condition' ? conditionToRuleAst(ch) : compileGroupToRuleAst(ch, depth + 1),
  );
  const joinOp = group.logic === 'OR' ? 'OR' : 'AND';
  const combined = childNodes.reduce((acc, node) => ({ kind: 'bin', op: joinOp, left: acc, right: node }));
  return group.logic === 'NOT' ? { kind: 'unary', op: 'NOT', expr: combined } : combined;
}

export interface CompiledExpression {
  source: string;
  ast: RuleAstNode;
  evaluate: (ctx: SecurityIndicatorContext, barIndex: number) => { passed: boolean; value: number | null };
}

export function compileSafeExpression(source: string): CompiledExpression {
  const trimmed = source.trim();
  if (!trimmed) throw new Error('Expression cannot be empty.');
  const tokens = tokenizeExpression(trimmed);
  const ast = new SafeParser(tokens).parse();
  return {
    source: trimmed,
    ast,
    evaluate: (ctx, barIndex) => {
      const value = evaluateRuleAst(ast, ctx, barIndex);
      return { passed: value !== null && value !== 0, value };
    },
  };
}
