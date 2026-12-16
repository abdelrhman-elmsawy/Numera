import { buildTotalDerivatives, compileExpression, evaluateExpression, formatNumber } from './expressions.js';

const METHOD_LABELS = {
  euler: 'Euler method',
  modifiedEuler: 'Modified Euler (Heun / explicit trapezoidal) method',
  rk2: 'Runge–Kutta · Order 2',
  rk4: 'Runge–Kutta · Order 4',
  taylor: 'Taylor-series method',
};

function finiteInput(value, label) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${label} must be a finite number.`);
  return number;
}

export function solveODE({ expression, method, x0, y0, xEnd, h, order = 4 }) {
  if (!METHOD_LABELS[method]) throw new Error('Choose a supported numerical method.');
  const startX = finiteInput(x0, 'Initial x');
  let y = finiteInput(y0, 'Initial y');
  const endX = finiteInput(xEnd, 'Target x');
  const requestedStep = finiteInput(h, 'Step size');
  if (requestedStep === 0) throw new Error('Step size cannot be zero.');
  if (startX === endX) return { methodLabel: METHOD_LABELS[method], points: [{ n: 0, x: startX, y }], steps: [], result: y, stepCount: 0 };
  const direction = Math.sign(endX - startX);
  if (Math.sign(requestedStep) !== direction) throw new Error('Step size must point from the initial x toward the target x.');
  if (Math.abs(requestedStep) > Math.abs(endX - startX) * 2) throw new Error('Step size is too large for the requested interval.');
  const taylorOrder = Math.max(2, Math.min(8, Math.trunc(Number(order) || 4)));
  const fNode = compileExpression(expression);
  const totalDerivatives = method === 'taylor' ? buildTotalDerivatives(fNode, taylorOrder) : null;
  const f = (x, value) => evaluateExpression(fNode, { x, y: value });
  const points = [{ n: 0, x: startX, y }];
  const steps = [];
  let x = startX;
  const epsilon = 1e-12;

  while (direction * (endX - x) > epsilon) {
    if (steps.length >= 5000) throw new Error('Calculation exceeded 5,000 steps. Increase the step size.');
    const step = direction * Math.min(Math.abs(requestedStep), Math.abs(endX - x));
    const nextX = x + step;
    const f0 = f(x, y);
    let nextY;
    let details = [];

    if (method === 'euler') {
      nextY = y + step * f0;
      details = [
        `f${steps.length} = f(${formatNumber(x)}, ${formatNumber(y)}) = ${formatNumber(f0)}`,
        `y${steps.length + 1} = y${steps.length} + h f${steps.length} = ${formatNumber(y)} + (${formatNumber(step)})(${formatNumber(f0)}) = ${formatNumber(nextY)}`,
      ];
    } else if (method === 'modifiedEuler') {
      const predicted = y + step * f0;
      const predictedSlope = f(nextX, predicted);
      nextY = y + (step / 2) * (f0 + predictedSlope);
      details = [
        `f${steps.length} = f(${formatNumber(x)}, ${formatNumber(y)}) = ${formatNumber(f0)}`,
        `Predictor: y* = y${steps.length} + h f${steps.length} = ${formatNumber(predicted)}`,
        `f* = f(${formatNumber(nextX)}, ${formatNumber(predicted)}) = ${formatNumber(predictedSlope)}`,
        `Corrector: y${steps.length + 1} = y${steps.length} + h/2 (f${steps.length} + f*) = ${formatNumber(nextY)}`,
      ];
    } else if (method === 'rk2') {
      const k1 = step * f0;
      const midpointX = x + step / 2;
      const midpointY = y + k1 / 2;
      const midpointSlope = f(midpointX, midpointY);
      nextY = y + step * midpointSlope;
      details = [
        `k = h f(x${steps.length}, y${steps.length}) = ${formatNumber(step)} × ${formatNumber(f0)} = ${formatNumber(k1)}`,
        `Midpoint: (${formatNumber(midpointX)}, ${formatNumber(midpointY)})`,
        `y${steps.length + 1} = y${steps.length} + h f(x${steps.length} + h/2, y${steps.length} + k/2) = ${formatNumber(nextY)}`,
      ];
    } else if (method === 'rk4') {
      const k1 = step * f(x, y);
      const k2 = step * f(x + step / 2, y + k1 / 2);
      const k3 = step * f(x + step / 2, y + k2 / 2);
      const k4 = step * f(x + step, y + k3);
      nextY = y + (k1 + 2 * k2 + 2 * k3 + k4) / 6;
      details = [
        `k₁ = h f(x${steps.length}, y${steps.length}) = ${formatNumber(k1)}`,
        `k₂ = h f(x${steps.length} + h/2, y${steps.length} + k₁/2) = ${formatNumber(k2)}`,
        `k₃ = h f(x${steps.length} + h/2, y${steps.length} + k₂/2) = ${formatNumber(k3)}`,
        `k₄ = h f(x${steps.length} + h, y${steps.length} + k₃) = ${formatNumber(k4)}`,
        `y${steps.length + 1} = y${steps.length} + (k₁ + 2k₂ + 2k₃ + k₄)/6 = ${formatNumber(nextY)}`,
      ];
    } else {
      let sum = y;
      let factorial = 1;
      let power = 1;
      const terms = [`y(${formatNumber(x)}) = ${formatNumber(y)}`];
      const derivativeValues = [];
      for (let derivativeIndex = 0; derivativeIndex < taylorOrder; derivativeIndex += 1) {
        const derivativeValue = evaluateExpression(totalDerivatives[derivativeIndex], { x, y });
        derivativeValues.push(derivativeValue);
        power *= step;
        factorial *= derivativeIndex + 1;
        const term = derivativeValue * power / factorial;
        sum += term;
        terms.push(`y${'′'.repeat(derivativeIndex + 1)}(${formatNumber(x)}) = ${formatNumber(derivativeValue)}; term = ${formatNumber(term)}`);
      }
      nextY = sum;
      details = [`Taylor expansion through order ${taylorOrder}.`, ...terms, `y(${formatNumber(nextX)}) = ${formatNumber(nextY)}`];
    }

    if (!Number.isFinite(nextY)) throw new Error(`The solution became non-finite near x = ${formatNumber(x)}. Try a smaller step size.`);
    steps.push({ n: steps.length + 1, x0: x, y0: y, x: nextX, y: nextY, h: step, slope: f0, details });
    x = nextX;
    y = nextY;
    points.push({ n: points.length, x, y });
  }

  return { methodLabel: METHOD_LABELS[method], points, steps, result: y, stepCount: steps.length, order: method === 'taylor' ? taylorOrder : undefined };
}
