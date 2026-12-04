/**
 * Safe recursive-descent arithmetic parser without eval() or Function().
 */
export function safeEvaluateMath(rawExpr: string): number | null {
  const expr = String(rawExpr || '').replace(/,/g, '.').trim();
  if (!expr || expr.length > 200) return null;
  if (!/^[\d\s.+\-*/()]+$/.test(expr)) return null;

  let pos = 0;
  const skipWs = () => {
    while (pos < expr.length && /\s/.test(expr[pos])) pos++;
  };

  const parseExpression = (depth: number): number | null => {
    if (depth > 32) return null;
    let left = parseTerm(depth + 1);
    if (left === null) return null;
    while (true) {
      skipWs();
      const ch = expr[pos];
      if (ch === '+' || ch === '-') {
        pos++;
        const right = parseTerm(depth + 1);
        if (right === null) return null;
        left = ch === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return Number.isFinite(left) ? left : null;
  };

  const parseTerm = (depth: number): number | null => {
    if (depth > 32) return null;
    let left = parseFactor(depth + 1);
    if (left === null) return null;
    while (true) {
      skipWs();
      const ch = expr[pos];
      if (ch === '*' || ch === '/') {
        pos++;
        const right = parseFactor(depth + 1);
        if (right === null) return null;
        if (ch === '/' && right === 0) return null;
        left = ch === '*' ? left * right : left / right;
      } else {
        break;
      }
    }
    return Number.isFinite(left) ? left : null;
  };

  const parseFactor = (depth: number): number | null => {
    if (depth > 32) return null;
    skipWs();
    const ch = expr[pos];
    if (ch === '+' || ch === '-') {
      pos++;
      const inner = parseFactor(depth + 1);
      if (inner === null) return null;
      return ch === '-' ? -inner : inner;
    }
    if (ch === '(') {
      pos++;
      const inner = parseExpression(depth + 1);
      skipWs();
      if (inner === null || expr[pos] !== ')') return null;
      pos++;
      return inner;
    }
    const start = pos;
    let dotCount = 0;
    while (pos < expr.length && (/\d/.test(expr[pos]) || expr[pos] === '.')) {
      if (expr[pos] === '.') dotCount++;
      pos++;
    }
    if (pos === start || dotCount > 1) return null;
    const num = Number(expr.slice(start, pos));
    return Number.isFinite(num) ? num : null;
  };

  const result = parseExpression(0);
  skipWs();
  if (result === null || pos !== expr.length || !Number.isFinite(result)) return null;
  return result;
}
