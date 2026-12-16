import { compileExpression, evaluateExpression, formatNumber } from './expressions.js';

function num(value, label) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`${label} must be a finite number.`);
  return parsed;
}

export function solveEllipticPDE({ source, left, right, bottom, top, xMin, xMax, yMin, yMax, columns, rows, tolerance = 1e-9, maxIterations = 20000 }) {
  const xa = num(xMin, 'x minimum');
  const xb = num(xMax, 'x maximum');
  const ya = num(yMin, 'y minimum');
  const yb = num(yMax, 'y maximum');
  const cols = Math.max(1, Math.min(20, Math.trunc(num(columns, 'Interior columns'))));
  const rowCount = Math.max(1, Math.min(20, Math.trunc(num(rows, 'Interior rows'))));
  if (xb <= xa || yb <= ya) throw new Error('Each domain maximum must be greater than its minimum.');
  const fNode = compileExpression(source || '0');
  const leftNode = compileExpression(left);
  const rightNode = compileExpression(right);
  const bottomNode = compileExpression(bottom);
  const topNode = compileExpression(top);
  const dx = (xb - xa) / (cols + 1);
  const dy = (yb - ya) / (rowCount + 1);
  const grid = Array.from({ length: rowCount + 2 }, () => Array(cols + 2).fill(0));
  const xValues = Array.from({ length: cols + 2 }, (_, i) => xa + i * dx);
  const yValues = Array.from({ length: rowCount + 2 }, (_, j) => ya + j * dy);
  for (let j = 0; j <= rowCount + 1; j += 1) {
    grid[j][0] = evaluateExpression(leftNode, { x: xa, y: yValues[j] });
    grid[j][cols + 1] = evaluateExpression(rightNode, { x: xb, y: yValues[j] });
  }
  for (let i = 0; i <= cols + 1; i += 1) {
    grid[0][i] = evaluateExpression(bottomNode, { x: xValues[i], y: ya });
    grid[rowCount + 1][i] = evaluateExpression(topNode, { x: xValues[i], y: yb });
  }

  const invDx2 = 1 / (dx * dx);
  const invDy2 = 1 / (dy * dy);
  const denominator = 2 * invDx2 + 2 * invDy2;
  const fValues = Array.from({ length: rowCount + 2 }, (_, j) =>
    Array.from({ length: cols + 2 }, (_, i) => evaluateExpression(fNode, { x: xValues[i], y: yValues[j] })),
  );
  const tol = Math.max(1e-12, Math.min(1e-3, num(tolerance, 'Tolerance')));
  const limit = Math.max(1, Math.min(100000, Math.trunc(num(maxIterations, 'Maximum iterations'))));
  let iterations = 0;
  let maxChange = Infinity;
  while (iterations < limit && maxChange > tol) {
    maxChange = 0;
    for (let j = 1; j <= rowCount; j += 1) {
      for (let i = 1; i <= cols; i += 1) {
        const oldValue = grid[j][i];
        const newValue = ((grid[j][i - 1] + grid[j][i + 1]) * invDx2
          + (grid[j - 1][i] + grid[j + 1][i]) * invDy2
          - fValues[j][i]) / denominator;
        grid[j][i] = newValue;
        maxChange = Math.max(maxChange, Math.abs(newValue - oldValue));
      }
    }
    iterations += 1;
  }

  let residual = 0;
  const interior = [];
  for (let j = 1; j <= rowCount; j += 1) {
    for (let i = 1; i <= cols; i += 1) {
      const u = grid[j][i];
      const laplacian = (grid[j][i + 1] - 2 * u + grid[j][i - 1]) * invDx2
        + (grid[j + 1][i] - 2 * u + grid[j - 1][i]) * invDy2;
      residual = Math.max(residual, Math.abs(laplacian - fValues[j][i]));
      interior.push({ i, j, x: xValues[i], y: yValues[j], value: u });
    }
  }
  return {
    grid, xValues, yValues, interior, iterations, maxChange, residual,
    converged: maxChange <= tol, dx, dy,
    formula: Math.abs(dx - dy) < 1e-12
      ? 'u(i+1,j) + u(i−1,j) + u(i,j+1) + u(i,j−1) − 4u(i,j) = h² f(i,j)'
      : '(uE − 2uC + uW)/Δx² + (uN − 2uC + uS)/Δy² = f(x,y)',
  };
}
