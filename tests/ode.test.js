import test from 'node:test';
import assert from 'node:assert/strict';
import { solveODE } from '../src/math/ode.js';
import { solveEllipticPDE } from '../src/math/pde.js';

const closeTo = (actual, expected, tolerance = 5e-6) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

test('Euler reproduces Lecture 8 values for y\' = x² + y', () => {
  const result = solveODE({ expression: 'x^2+y', method: 'euler', x0: 0, y0: 1, xEnd: .1, h: .02 });
  assert.equal(result.stepCount, 5);
  closeTo(result.result, 1.104324026, 1e-8);
});

test('Modified Euler reproduces Lecture 8 two-step example', () => {
  const result = solveODE({ expression: 'sqrt(x^2+4*y^2)', method: 'modifiedEuler', x0: 2.2, y0: 1.5, xEnd: 2.6, h: .2 });
  closeTo(result.points[1].y, 2.38097058, 2e-7);
  closeTo(result.result, 3.651114162, 2e-7);
});

test('Midpoint Runge–Kutta order 2 reproduces Lecture 9 first step', () => {
  const result = solveODE({ expression: 'x^2+y^2', method: 'rk2', x0: 0, y0: 0, xEnd: 1, h: .2 });
  closeTo(result.points[1].y, .002, 1e-12);
});

test('Runge–Kutta order 4 reproduces Lecture 9 result', () => {
  const result = solveODE({ expression: '3*x+y^2', method: 'rk4', x0: 0, y0: 1, xEnd: .1, h: .1 });
  closeTo(result.result, 1.127259, 1e-6);
});

test('Taylor order 4 reproduces Lecture 8 result', () => {
  const result = solveODE({ expression: 'sin(y)+x', method: 'taylor', x0: 0, y0: 0, xEnd: .2, h: .2, order: 4 });
  // The slide's displayed Taylor terms (0 + h²/2! + h³/3! + h⁴/4!) sum to 0.0214.
  closeTo(result.result, .0214, 1e-8);
});

test('Expression parser rejects assignments and unknown variables', () => {
  assert.throws(() => solveODE({ expression: 'z+1', method: 'euler', x0: 0, y0: 0, xEnd: 1, h: .1 }), /Unknown symbol/);
  assert.throws(() => solveODE({ expression: 'x=2', method: 'euler', x0: 0, y0: 0, xEnd: 1, h: .1 }));
});

test('Finite difference solver reproduces Lecture 10 interior values', () => {
  const result = solveEllipticPDE({
    source: '0', left: '50*(3-y)', right: '50*(3-y)',
    bottom: 'x<=1.5 ? 50*(x+3) : 50*(6-x)', top: '0',
    xMin: 0, xMax: 3, yMin: 0, yMax: 3, columns: 2, rows: 2, tolerance: 1e-11,
  });
  closeTo(result.grid[1][1], 118.75, 1e-8);
  closeTo(result.grid[1][2], 118.75, 1e-8);
  closeTo(result.grid[2][1], 56.25, 1e-8);
  closeTo(result.grid[2][2], 56.25, 1e-8);
  assert.equal(result.converged, true);
});
