import { all, create, derivative, parse } from 'mathjs';

const math = create(all);
const ALLOWED_FUNCTIONS = new Set([
  'abs', 'acos', 'acosh', 'asin', 'asinh', 'atan', 'atan2', 'atanh',
  'ceil', 'cos', 'cosh', 'exp', 'floor', 'log', 'log10', 'max', 'min',
  'round', 'sign', 'sin', 'sinh', 'sqrt', 'tan', 'tanh',
]);
const ALLOWED_SYMBOLS = new Set(['x', 'y', 'pi', 'e']);
const ALLOWED_OPERATORS = new Set(['+', '-', '*', '/', '^', '%', '==', '!=', '<', '>', '<=', '>=', 'and', 'or']);
const MAX_SOURCE_LENGTH = 180;
const MAX_INPUT_NODES = 100;
const MAX_DERIVATIVE_NODES = 3000;
const MAX_DERIVATIVE_TEXT_LENGTH = 30000;

function countNodes(node, maximum, description) {
  let count = 0;
  node.traverse(() => {
    count += 1;
    if (count > maximum) throw new Error(`${description} exceeds the supported complexity limit.`);
  });
  return count;
}

export function compileExpression(source) {
  if (typeof source !== 'string' || !source.trim()) throw new Error('Enter a mathematical expression first.');
  if (source.length > MAX_SOURCE_LENGTH) throw new Error(`Expression is too long (maximum ${MAX_SOURCE_LENGTH} characters).`);

  let node;
  try {
    node = parse(source);
  } catch (error) {
    throw new Error(`Could not parse expression: ${error.message}`);
  }

  let count = 0;
  function inspect(current) {
    count += 1;
    if (count > MAX_INPUT_NODES) throw new Error('Expression is too complex.');

    if (current.isConstantNode) {
      if (typeof current.value !== 'number' || !Number.isFinite(current.value)) {
        throw new Error('Only finite real numeric constants are supported.');
      }
      return;
    }
    if (current.isParenthesisNode) {
      inspect(current.content);
      return;
    }
    if (current.isSymbolNode) {
      if (!ALLOWED_SYMBOLS.has(current.name)) {
        throw new Error(`Unknown symbol “${current.name}”. Use x, y, pi or e.`);
      }
      return;
    }
    if (current.isConditionalNode) {
      inspect(current.condition);
      inspect(current.trueExpr);
      inspect(current.falseExpr);
      return;
    }
    if (current.isOperatorNode) {
      if (!ALLOWED_OPERATORS.has(current.op)) throw new Error("Operator “${current.op}” is not supported.");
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
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('The expression did not produce a finite real number. Check for division by zero, complex values, or an invalid function domain.');
  }
  return value;
}

/** Build y', y'', ... using the total-derivative operator D = ∂x + f ∂y. */
export function buildTotalDerivatives(expressionNode, order) {
  const derivatives = [expressionNode];

  for (let derivativeOrder = 2; derivativeOrder <= order; derivativeOrder += 1) {
    try {
      const previous = derivatives[derivatives.length - 1];
      const dx = derivative(previous, 'x');
      const dy = derivative(previous, 'y');
      countNodes(dx, MAX_DERIVATIVE_NODES, 'Taylor derivative');
      countNodes(dy, MAX_DERIVATIVE_NODES, 'Taylor derivative');

      const source = `${dx.toString()} + (${dy.toString()}) * (${expressionNode.toString()})`;
      if (source.length > MAX_DERIVATIVE_TEXT_LENGTH) {
        throw new Error('Taylor derivative expression is too long. Use a simpler right-hand side or a lower Taylor order.');
      }
      const combined = parse(source);
      countNodes(combined, MAX_DERIVATIVE_NODES, 'Taylor derivative');
      const total = math.simplify(combined);
      countNodes(total, MAX_DERIVATIVE_NODES, 'Taylor derivative');
      derivatives.push(total);
    } catch (error) {
      throw new Error(`Could not construct Taylor derivative of order ${derivativeOrder}: ${error.message}`);
    }
  }

  return derivatives;
}

export function formatNumber(value, digits = 8) {
  if (!Number.isFinite(value)) return '—';
  if (Object.is(value, -0)) value = 0;
  return Number(value.toPrecision(digits)).toString();
}
