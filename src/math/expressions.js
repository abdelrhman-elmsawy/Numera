import { all, create, derivative, parse } from 'mathjs';

const math = create(all);
const ALLOWED_FUNCTIONS = new Set([
  'abs', 'acos', 'acosh', 'asin', 'asinh', 'atan', 'atan2', 'atanh',
  'ceil', 'cos', 'cosh', 'exp', 'floor', 'log', 'log10', 'max', 'min',
  'round', 'sign', 'sin', 'sinh', 'sqrt', 'tan', 'tanh',
]);
const ALLOWED_SYMBOLS = new Set(['x', 'y', 'pi', 'e']);
const ALLOWED_OPERATORS = new Set(['+', '-', '*', '/', '^', '%', '==', '!=', '<', '>', '<=', '>=', 'and', 'or']);

export function compileExpression(source) {
  if (typeof source !== 'string' || !source.trim()) throw new Error('Enter a mathematical expression first.');
  if (source.length > 180) throw new Error('Expression is too long (maximum 180 characters).');
  let node;
  try { node = parse(source); } catch (error) { throw new Error(`Could not parse expression: ${error.message}`); }
  let count = 0;
  function inspect(current) {
    count += 1;
    if (count > 100) throw new Error('Expression is too complex.');
    if (current.isConstantNode || current.isParenthesisNode) {
      if (current.isParenthesisNode) inspect(current.content);
      return;
    }
    if (current.isSymbolNode) {
      if (!ALLOWED_SYMBOLS.has(current.name)) throw new Error(`Unknown symbol “${current.name}”. Use x, y, pi or e.`);
      return;
    }
    if (current.isConditionalNode) {
      inspect(current.condition);
      inspect(current.trueExpr);
      inspect(current.falseExpr);
      return;
    }
    if (current.isOperatorNode) {
      if (!ALLOWED_OPERATORS.has(current.op)) throw new Error(`Operator “${current.op}” is not supported.`);
      current.args.forEach(inspect);
      return;
    }
    if (current.isFunctionNode) {
      const name = current.fn?.name;
      if (!ALLOWED_FUNCTIONS.has(name)) throw new Error(`Function “${name || 'unknown'}” is not supported.`);
      current.args.forEach(inspect);
      return;
    }
    throw new Error('This expression contains an unsupported construct. Use arithmetic and supported math functions only.');
  }
  inspect(node);
  return node;
}

export function evaluateExpression(nodeOrSource, scope) {
  const node = typeof nodeOrSource === 'string' ? compileExpression(nodeOrSource) : nodeOrSource;
  const value = node.evaluate(scope);
  const number = typeof value === 'boolean' ? (value ? 1 : 0) : Number(value);
  if (!Number.isFinite(number)) throw new Error('The expression produced a non-finite value. Check for division by zero or an invalid domain.');
  return number;
}

export function buildTotalDerivatives(expressionNode, order) {
  const derivatives = [expressionNode];
  for (let index = 2; index <= order; index += 1) {
    const previous = derivatives[index - 2];
    const dx = derivative(previous, 'x');
    const dy = derivative(previous, 'y');
    const total = math.simplify(parse(`${dx.toString()} + (${dy.toString()}) * (${expressionNode.toString()})`));
    derivatives.push(total);
  }
  return derivatives;
}

export function formatNumber(value, digits = 8) {
  if (!Number.isFinite(value)) return '—';
  if (Object.is(value, -0)) value = 0;
  return Number(value.toPrecision(digits)).toString();
}
