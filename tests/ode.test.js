import test from 'node:test';
import assert from 'node:assert/strict';
import { solveODE } from '../src/math/ode.js';
import { solveEllipticPDE } from '../src/math/pde.js';

const closeTo = (actual, expected, tolerance = 1e-9) => {
  assert.ok(Number.isFinite(actual), `expected a finite result, received ${actual}`);
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);
};

function solveExponential(method, h, order = 4) {
  return solveODE({ expression: 'y', method, x0: 0, y0: 1, xEnd: 1, h, order }).result;
}

function maxInteriorError(result, exact) {
  return Math.max(...result.interior.map(({ x, y, value }) => Math.abs(value - exact(x, y))));
}

test('Forward Euler matches its exact recurrence for y\' = y', () => {
  const result = solveODE({ expression: 'y', method: 'euler', x0: 0, y0: 1, xEnd: 1, h: 0.2 });
  closeTo(result.result, 1.2 ** 5, 1e-12);
  assert.equal(result.stepCount, 5);
});

test('Modified Euler is the second-order explicit trapezoidal predictor-corrector', () => {
  const result = solveODE({ expression: 'y', method: 'modifiedEuler', x0: 0, y0: 1, xEnd: 1, h: 0.2 });
  closeTo(result.result, (1 + 0.2 + 0.2 ** 2 / 2) ** 5, 1e-12);
  assert.match(result.methodLabel, /Heun/);
});

test('RK2 midpoint matches the midpoint stability polynomial for y\' = y', () => {
  const result = solveODE({ expression: 'y', method: 'rk2', x0: 0, y0: 1, xEnd: 1, h: 0.2 });
  closeTo(result.result, (1 + 0.2 + 0.2 ** 2 / 2) ** 5, 1e-12);
});

test('Classical RK4 matches its fourth-degree stability polynomial for y\' = y', () => {
  const h = 0.2;
  const result = solveODE({ expression: 'y', method: 'rk4', x0: 0, y0: 1, xEnd: 1, h });
  closeTo(result.result, (1 + h + h ** 2 / 2 + h ** 3 / 6 + h ** 4 / 24) ** 5, 1e-12);
});

test('Taylor order 4 matches the fourth-degree exponential series', () => {
  const h = 0.2;
  const result = solveODE({ expression: 'y', method: 'taylor', x0: 0, y0: 1, xEnd: 1, h, order: 4 });
  closeTo(result.result, (1 + h + h ** 2 / 2 + h ** 3 / 6 + h ** 4 / 24) ** 5, 1e-12);
});

test('Taylor total derivatives include both explicit x-dependence and y-dependence', () => {
  const result = solveODE({ expression: 'x+y', method: 'taylor', x0: 0, y0: 1, xEnd: 0.1, h: 0.1, order: 4 });
  closeTo(result.result, 1.1103418361512953, 2e-7);
});

test('Observed global error decreases at the expected order when the step is halved', () => {
  const exact = Math.E;
  const cases = [
    { method: 'euler', order: 1, minimumRatio: 1.5, maximumRatio: 2.3 },
    { method: 'modifiedEuler', order: 2, minimumRatio: 3.0, maximumRatio: 4.5 },
    { method: 'rk2', order: 2, minimumRatio: 3.0, maximumRatio: 4.5 },
    { method: 'rk4', order: 4, minimumRatio: 12, maximumRatio: 18 },
    { method: 'taylor', order: 2, minimumRatio: 3.0, maximumRatio: 4.5 },
    { method: 'taylor', order: 4, minimumRatio: 12, maximumRatio: 18 },
  ];

  for (const item of cases) {
    const coarse = Math.abs(exact - solveExponential(item.method, 0.2, item.order));
    const fine = Math.abs(exact - solveExponential(item.method, 0.1, item.order));
    const ratio = coarse / fine;
    assert.ok(fine < coarse, `${item.method} error did not decrease`);
    assert.ok(ratio >= item.minimumRatio && ratio <= item.maximumRatio,
      `${item.method} order ${item.order} error ratio ${ratio} is outside the expected range`);
  }
});

test('Backward integration and a shortened final step reach the exact requested endpoint', () => {
  const backward = solveODE({ expression: 'y', method: 'rk4', x0: 1, y0: Math.E, xEnd: 0, h: -0.1 });
  closeTo(backward.result, 1, 1.1e-6);

  const shortened = solveODE({ expression: '1', method: 'euler', x0: 0, y0: 0, xEnd: 1, h: 0.3 });
  assert.equal(shortened.points.at(-1).x, 1);
  assert.equal(shortened.stepCount, 4);
  closeTo(shortened.result, 1, 1e-14);
});

test('ODE input validation rejects invalid direction, zero step and invalid Taylor order', () => {
  assert.throws(() => solveODE({ expression: 'y', method: 'euler', x0: 0, y0: 1, xEnd: 1, h: 0 }), /cannot be zero/);
  assert.throws(() => solveODE({ expression: 'y', method: 'euler', x0: 0, y0: 1, xEnd: 1, h: -0.1 }), /must point/);
  assert.throws(() => solveODE({ expression: 'y', method: 'taylor', x0: 0, y0: 1, xEnd: 1, h: 0.1, order: 9 }), /integer from 2 through 8/);
  assert.throws(() => solveODE({ expression: 'z+1', method: 'euler', x0: 0, y0: 0, xEnd: 1, h: 0.1 }), /Unknown symbol/);
  assert.throws(() => solveODE({ expression: 'x=2', method: 'euler', x0: 0, y0: 0, xEnd: 1, h: 0.1 }));
  assert.throws(() => solveODE({ expression: 'parse(\"2+3\")', method: 'euler', x0: 0, y0: 0, xEnd: 1, h: 0.1 }), /not supported/);
  assert.throws(() => solveODE({ expression: 'sqrt(-1)', method: 'euler', x0: 0, y0: 0, xEnd: 1, h: 0.1 }), /finite real number/);
});

test('Five-point finite differences reproduce a quadratic Poisson solution on a non-square grid', () => {
  const result = solveEllipticPDE({
    source: '4',
    left: 'y^2',
    right: '1+y^2',
    bottom: 'x^2',
    top: 'x^2+1',
    xMin: 0, xMax: 1, yMin: 0, yMax: 1,
    columns: 3, rows: 2, tolerance: 1e-10,
  });

  assert.equal(result.converged, true);
  assert.ok(result.residual <= 1e-10);
  for (const node of result.interior) closeTo(node.value, node.x ** 2 + node.y ** 2, 1e-9);
});

test('Five-point finite differences reproduce a harmonic quadratic solution', () => {
  const result = solveEllipticPDE({
    source: '0',
    left: '-y^2',
    right: '1-y^2',
    bottom: 'x^2',
    top: 'x^2-1',
    xMin: 0, xMax: 1, yMin: 0, yMax: 1,
    columns: 4, rows: 3, tolerance: 1e-10,
  });

  assert.equal(result.converged, true);
  for (const node of result.interior) closeTo(node.value, node.x ** 2 - node.y ** 2, 1e-9);
});

test('Poisson solution error decreases under grid refinement', () => {
  const makeProblem = (nodes) => solveEllipticPDE({
    source: '-2*pi^2*sin(pi*x)*sin(pi*y)',
    left: '0', right: '0', bottom: '0', top: '0',
    xMin: 0, xMax: 1, yMin: 0, yMax: 1,
    columns: nodes, rows: nodes, tolerance: 1e-9,
  });
  const exact = (x, y) => Math.sin(Math.PI * x) * Math.sin(Math.PI * y);
  const coarse = makeProblem(8);
  const fine = makeProblem(16);
  const coarseError = maxInteriorError(coarse, exact);
  const fineError = maxInteriorError(fine, exact);

  assert.equal(coarse.converged, true);
  assert.equal(fine.converged, true);
  assert.ok(fineError < coarseError, `grid refinement did not reduce error (${coarseError} -> ${fineError})`);
  assert.ok(coarseError / fineError > 3.2, 'five-point scheme should show approximately second-order spatial convergence');
});

test('PDE convergence uses the discrete residual and reports iteration-limit failure', () => {
  const result = solveEllipticPDE({
    source: '1', left: '0', right: '0', bottom: '0', top: '0',
    xMin: 0, xMax: 1, yMin: 0, yMax: 1,
    columns: 4, rows: 4, tolerance: 1e-14, maxIterations: 1,
  });
  assert.equal(result.converged, false);
  assert.ok(result.residual > 1e-14);
  assert.equal(result.iterations, 1);
});

test('PDE input validation rejects inconsistent corner data and invalid grid sizes', () => {
  const base = {
    source: '0', left: '0', right: '0', bottom: '0', top: '0',
    xMin: 0, xMax: 1, yMin: 0, yMax: 1, columns: 2, rows: 2,
  };
  assert.throws(() => solveEllipticPDE({ ...base, bottom: '1' }), /disagree at the bottom-left corner/);
  assert.throws(() => solveEllipticPDE({ ...base, columns: 0 }), /integer between 1 and/);
  assert.throws(() => solveEllipticPDE({ ...base, tolerance: 0 }), /greater than zero/);
});
