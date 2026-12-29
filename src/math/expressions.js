import {
  absDependencies,
  acosDependencies,
  acoshDependencies,
  addDependencies,
  andDependencies,
  asinDependencies,
  asinhDependencies,
  atan2Dependencies,
  atanDependencies,
  atanhDependencies,
  ceilDependencies,
  cosDependencies,
  coshDependencies,
  cotDependencies,
  cothDependencies,
  create,
  cscDependencies,
  cschDependencies,
  derivativeDependencies,
  divideDependencies,
  eDependencies,
  equalDependencies,
  expDependencies,
  floorDependencies,
  largerDependencies,
  largerEqDependencies,
  log10Dependencies,
  logDependencies,
  maxDependencies,
  minDependencies,
  modDependencies,
  multiplyDependencies,
  notDependencies,
  orDependencies,
  parseDependencies,
  piDependencies,
  powDependencies,
  roundDependencies,
  secDependencies,
  sechDependencies,
  signDependencies,
  simplifyDependencies,
  sinDependencies,
  sinhDependencies,
  smallerDependencies,
  smallerEqDependencies,
  sqrtDependencies,
  subtractDependencies,
  tanDependencies,
  tanhDependencies,
  unaryMinusDependencies,
  unaryPlusDependencies,
  unequalDependencies,
} from 'mathjs';

const EVAL_DEPENDENCIES = {
  absDependencies,
  acosDependencies,
  acoshDependencies,
  addDependencies,
  andDependencies,
  asinDependencies,
  asinhDependencies,
  atan2Dependencies,
  atanDependencies,
  atanhDependencies,
  ceilDependencies,
  cosDependencies,
  coshDependencies,
  cotDependencies,
  cothDependencies,
  cscDependencies,
  cschDependencies,
  divideDependencies,
  eDependencies,
  equalDependencies,
  expDependencies,
  floorDependencies,
  largerDependencies,
  largerEqDependencies,
  log10Dependencies,
  logDependencies,
  maxDependencies,
  minDependencies,
  modDependencies,
  multiplyDependencies,
  notDependencies,
  orDependencies,
  parseDependencies,
  piDependencies,
  powDependencies,
  roundDependencies,
  secDependencies,
  sechDependencies,
  signDependencies,
  sinDependencies,
  sinhDependencies,
  smallerDependencies,
  smallerEqDependencies,
  sqrtDependencies,
  subtractDependencies,
  tanDependencies,
  tanhDependencies,
  unaryMinusDependencies,
  unaryPlusDependencies,
  unequalDependencies,
};

// Isolated, minimal Math.js evaluation runtime: excludes evaluate, createUnit,
// matrix/range allocators, and disables runtime import/parse overrides.
const evalMath = create(EVAL_DEPENDENCIES);
const evalParse = evalMath.parse;
evalMath.import(
  {
    import() { throw new Error('Function import is disabled.'); },
    parse() { throw new Error('Function parse is disabled.'); },
  },
  { override: true },
);

const symbolicMath = create({
  ...EVAL_DEPENDENCIES,
  derivativeDependencies,
  simplifyDependencies,
});

const ALLOWED_FUNCTIONS = new Set([
  'abs', 'acos', 'acosh', 'asin', 'asinh', 'atan', 'atan2', 'atanh',
  'ceil', 'cos', 'cosh', 'exp', 'floor', 'log', 'log10', 'max', 'min',
  'round', 'sign', 'sin', 'sinh', 'sqrt', 'tan', 'tanh',
]);
const DERIVATIVE_FUNCTIONS = new Set([
  ...ALLOWED_FUNCTIONS,
  'sec', 'csc', 'cot', 'sech', 'csch', 'coth',
]);
const NON_SMOOTH_FUNCTIONS = new Set([
  'abs', 'atan2', 'ceil', 'floor', 'max', 'min', 'round', 'sign',
]);
const ALLOWED_SYMBOLS = new Set(['x', 'y', 'pi', 'e']);
const ALLOWED_OPERATORS = new Set([
  '+', '-', '*', '/', '^', '%',
  '==', '!=', '<', '>', '<=', '>=',
  'and', 'or', 'not',
]);
const NON_SMOOTH_OPERATORS = new Set([
  '%', '==', '!=', '<', '>', '<=', '>=', 'and', 'or', 'not',
]);

const MAX_SOURCE_LENGTH = 180;
const MAX_INPUT_NODES = 100;
const MAX_TAYLOR_INPUT_NODES = 40;
const MAX_DERIVATIVE_NODES = 2000;
const MAX_SIMPLIFY_NODES = 800;
const MAX_DERIVATIVE_TEXT_LENGTH = 20000;

const COMPILED_CACHE = new WeakMap();

function countNodes(node, maximum, description) {
  let count = 0;
  node.traverse(() => {
    count += 1;
    if (count > maximum) throw new Error(`${description} exceeds the supported complexity limit.`);
  });
  return count;
}

function validateAst(rootNode, { maxNodes, allowedFunctions }) {
  let count = 0;
  function inspect(current) {
    count += 1;
    if (count > maxNodes) throw new Error('Expression is too complex.');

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
      if (!ALLOWED_OPERATORS.has(current.op)) {
        throw new Error(`Operator “${current.op}” is not supported.`);
      }
      current.args.forEach(inspect);
      return;
    }
    if (current.isFunctionNode) {
      if (!current.fn?.isSymbolNode) {
        throw new Error('Method calls and dynamic function references are not supported.');
      }
      const name = current.fn.name;
      if (!allowedFunctions.has(name)) {
        throw new Error(`Function “${name || 'unknown'}” is not supported.`);
      }
      current.args.forEach(inspect);
      return;
    }
    throw new Error('This expression contains an unsupported construct. Use arithmetic and supported math functions only.');
  }

  inspect(rootNode);
}

function assertSmoothForTaylor(node) {
  let count = 0;
  node.traverse((current) => {
    count += 1;
    if (count > MAX_TAYLOR_INPUT_NODES) {
      throw new Error('Expression is too complex for symbolic Taylor expansion. Use a simpler expression or RK4.');
    }
    if (current.isConditionalNode) {
      throw new Error('Taylor-series mode requires a smooth expression without piecewise conditionals. Use RK4 or another method instead.');
    }
    if (current.isOperatorNode && NON_SMOOTH_OPERATORS.has(current.op)) {
      throw new Error(`Taylor-series mode does not support operator “${current.op}”. Use a smooth expression or RK4 instead.`);
    }
    if (current.isFunctionNode && current.fn?.isSymbolNode && NON_SMOOTH_FUNCTIONS.has(current.fn.name)) {
      throw new Error(`Taylor-series mode does not support non-smooth function “${current.fn.name}”. Use RK4 or another method instead.`);
    }
  });
}

export function compileExpression(source) {
  if (typeof source !== 'string' || !source.trim()) throw new Error('Enter a mathematical expression first.');
  if (source.length > MAX_SOURCE_LENGTH) throw new Error(`Expression is too long (maximum ${MAX_SOURCE_LENGTH} characters).`);

  let node;
  try {
    node = evalParse(source);
  } catch (error) {
    throw new Error(`Could not parse expression: ${error.message}`);
  }

  validateAst(node, { maxNodes: MAX_INPUT_NODES, allowedFunctions: ALLOWED_FUNCTIONS });
  COMPILED_CACHE.set(node, node.compile());
  return node;
}

export function evaluateExpression(nodeOrSource, scope) {
  const node = typeof nodeOrSource === 'string' ? compileExpression(nodeOrSource) : nodeOrSource;
  let compiled = COMPILED_CACHE.get(node);
  if (!compiled) {
    compiled = node.compile();
    COMPILED_CACHE.set(node, compiled);
  }
  const value = compiled.evaluate(scope);
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('The expression did not produce a finite real number. Check for division by zero, complex values, or an invalid function domain.');
  }
  return value;
}

/** Build y', y'', ... using the total-derivative operator D = ∂x + f ∂y. */
export function buildTotalDerivatives(expressionNode, order) {
  assertSmoothForTaylor(expressionNode);
  const derivatives = [expressionNode];
  const symbolicBase = symbolicMath.parse(expressionNode.toString());
  const symbolicChain = [symbolicBase];

  for (let derivativeOrder = 2; derivativeOrder <= order; derivativeOrder += 1) {
    try {
      const previous = symbolicChain[symbolicChain.length - 1];
      const dx = symbolicMath.derivative(previous, 'x');
      const dy = symbolicMath.derivative(previous, 'y');
      countNodes(dx, MAX_DERIVATIVE_NODES, 'Taylor derivative');
      countNodes(dy, MAX_DERIVATIVE_NODES, 'Taylor derivative');

      const source = `${dx.toString()} + (${dy.toString()}) * (${symbolicBase.toString()})`;
      if (source.length > MAX_DERIVATIVE_TEXT_LENGTH) {
        throw new Error('Taylor derivative expression is too long. Use a simpler right-hand side or a lower Taylor order.');
      }
      const combined = symbolicMath.parse(source);
      const combinedCount = countNodes(combined, MAX_DERIVATIVE_NODES, 'Taylor derivative');
      const total = combinedCount <= MAX_SIMPLIFY_NODES ? symbolicMath.simplify(combined) : combined;
      countNodes(total, MAX_DERIVATIVE_NODES, 'Taylor derivative');

      const evalNode = evalParse(total.toString());
      validateAst(evalNode, { maxNodes: MAX_DERIVATIVE_NODES, allowedFunctions: DERIVATIVE_FUNCTIONS });
      COMPILED_CACHE.set(evalNode, evalNode.compile());

      symbolicChain.push(total);
      derivatives.push(evalNode);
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
