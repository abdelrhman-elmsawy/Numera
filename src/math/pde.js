import { compileExpression, evaluateExpression } from './expressions.js';

const MAX_INTERIOR_NODES_PER_AXIS = 20;
const MAX_ITERATIONS = 100000;

function finiteNumber(value, label) {
  if (value === null || value === undefined || String(value).trim() === '') {
    throw new Error(`${label} is required.`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`${label} must be a finite number.`);
  return parsed;
}

function positiveInteger(value, label, maximum) {
  if (value === null || value === undefined || String(value).trim() === '') {
    throw new Error(`${label} is required.`);
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new Error(`${label} must be an integer between 1 and ${maximum}.`);
  }
  return parsed;
}

function maximumResidual(grid, source, invDx2, invDy2, columns, rows) {
  let residual = 0;
  for (let j = 1; j <= rows; j += 1) {
    for (let i = 1; i <= columns; i += 1) {
      const center = grid[j][i];
      const laplacian = (grid[j][i + 1] - 2 * center + grid[j][i - 1]) * invDx2
        + (grid[j + 1][i] - 2 * center + grid[j - 1][i]) * invDy2;
      residual = Math.max(residual, Math.abs(laplacian - source[j][i]));
    }
  }
  return residual;
}

function assertConsistentCorners(leftNode, rightNode, bottomNode, topNode, xa, xb, ya, yb) {
  const corners = [
    ['bottom-left', evaluateExpression(leftNode, { x: xa, y: ya }), evaluateExpression(bottomNode, { x: xa, y: ya })],
    ['bottom-right', evaluateExpression(rightNode, { x: xb, y: ya }), evaluateExpression(bottomNode, { x: xb, y: ya })],
    ['top-left', evaluateExpression(leftNode, { x: xa, y: yb }), evaluateExpression(topNode, { x: xa, y: yb })],
    ['top-right', evaluateExpression(rightNode, { x: xb, y: yb }), evaluateExpression(topNode, { x: xb, y: yb })],
  ];

  for (const [name, verticalValue, horizontalValue] of corners) {
    const scale = Math.max(1, Math.abs(verticalValue), Math.abs(horizontalValue));
    if (Math.abs(verticalValue - horizontalValue) > 1e-10 * scale) {
      throw new Error(`The boundary conditions disagree at the ${name} corner. Make the two edge values consistent.`);
    }
  }
}

/**
 * Solve Δu = f(x,y) on a rectangle with Dirichlet data on all four edges.
 * The discretization is the standard five-point central-difference stencil.
 * The linear system is solved by lexicographic Gauss-Seidel iteration; convergence
 * is declared only when the maximum discrete PDE residual meets the tolerance.
 */
export function solveEllipticPDE({
  source,
  left,
  right,
  bottom,
  top,
  xMin,
  xMax,
  yMin,
  yMax,
  columns,
  rows,
  tolerance = 1e-9,
  maxIterations = 20000,
}) {
  const xa = finiteNumber(xMin, 'x minimum');
  const xb = finiteNumber(xMax, 'x maximum');
  const ya = finiteNumber(yMin, 'y minimum');
  const yb = finiteNumber(yMax, 'y maximum');
  if (xb <= xa || yb <= ya) throw new Error('Each domain maximum must be greater than its minimum.');

  const cols = positiveInteger(columns, 'Interior columns', MAX_INTERIOR_NODES_PER_AXIS);
  const rowCount = positiveInteger(rows, 'Interior rows', MAX_INTERIOR_NODES_PER_AXIS);
  const tol = finiteNumber(tolerance, 'Residual tolerance');
  if (tol <= 0) throw new Error('Residual tolerance must be greater than zero.');
  const iterationLimit = positiveInteger(maxIterations, 'Maximum iterations', MAX_ITERATIONS);

  const sourceNode = compileExpression(source?.trim() || '0');
  const leftNode = compileExpression(left);
  const rightNode = compileExpression(right);
  const bottomNode = compileExpression(bottom);
  const topNode = compileExpression(top);
  assertConsistentCorners(leftNode, rightNode, bottomNode, topNode, xa, xb, ya, yb);

  const dx = (xb - xa) / (cols + 1);
  const dy = (yb - ya) / (rowCount + 1);
  const invDx2 = 1 / (dx * dx);
  const invDy2 = 1 / (dy * dy);
  const denominator = 2 * invDx2 + 2 * invDy2;

  const xValues = Array.from({ length: cols + 2 }, (_, i) => i === cols + 1 ? xb : xa + i * dx);
  const yValues = Array.from({ length: rowCount + 2 }, (_, j) => j === rowCount + 1 ? yb : ya + j * dy);
  const grid = Array.from({ length: rowCount + 2 }, () => Array(cols + 2).fill(0));

  // Set all four Dirichlet edges. Corner consistency was checked above.
  for (let j = 1; j <= rowCount; j += 1) {
    grid[j][0] = evaluateExpression(leftNode, { x: xa, y: yValues[j] });
    grid[j][cols + 1] = evaluateExpression(rightNode, { x: xb, y: yValues[j] });
  }
  for (let i = 0; i <= cols + 1; i += 1) {
    grid[0][i] = evaluateExpression(bottomNode, { x: xValues[i], y: ya });
    grid[rowCount + 1][i] = evaluateExpression(topNode, { x: xValues[i], y: yb });
  }
  grid[0][0] = evaluateExpression(leftNode, { x: xa, y: ya });
  grid[0][cols + 1] = evaluateExpression(rightNode, { x: xb, y: ya });
  grid[rowCount + 1][0] = evaluateExpression(leftNode, { x: xa, y: yb });
  grid[rowCount + 1][cols + 1] = evaluateExpression(rightNode, { x: xb, y: yb });

  // Only interior nodes use the PDE source term f(x, y); boundary nodes are fixed by Dirichlet data.
  const sourceValues = Array.from({ length: rowCount + 2 }, () => Array(cols + 2).fill(0));
  for (let j = 1; j <= rowCount; j += 1) {
    for (let i = 1; i <= cols; i += 1) {
      sourceValues[j][i] = evaluateExpression(sourceNode, { x: xValues[i], y: yValues[j] });
    }
  }

  let iterations = 0;
  let maxChange = Infinity;
  let residual = maximumResidual(grid, sourceValues, invDx2, invDy2, cols, rowCount);

  while (iterations < iterationLimit && residual > tol) {
    maxChange = 0;
    for (let j = 1; j <= rowCount; j += 1) {
      for (let i = 1; i <= cols; i += 1) {
        const oldValue = grid[j][i];
        const newValue = (
          (grid[j][i - 1] + grid[j][i + 1]) * invDx2
          + (grid[j - 1][i] + grid[j + 1][i]) * invDy2
          - sourceValues[j][i]
        ) / denominator;
        if (!Number.isFinite(newValue)) {
          throw new Error(`The iteration produced a non-finite value at interior node (${i}, ${j}). Check the boundary data and source term.`);
        }
        grid[j][i] = newValue;
        maxChange = Math.max(maxChange, Math.abs(newValue - oldValue));
      }
    }
    iterations += 1;
    residual = maximumResidual(grid, sourceValues, invDx2, invDy2, cols, rowCount);
  }

  const interior = [];
  for (let j = 1; j <= rowCount; j += 1) {
    for (let i = 1; i <= cols; i += 1) {
      interior.push({ i, j, x: xValues[i], y: yValues[j], value: grid[j][i] });
    }
  }

  return {
    grid,
    xValues,
    yValues,
    interior,
    iterations,
    maxChange: iterations === 0 ? 0 : maxChange,
    residual,
    converged: residual <= tol,
    dx,
    dy,
    tolerance: tol,
    maxIterations: iterationLimit,
    formula: Math.abs(dx - dy) <= 1e-12 * Math.max(dx, dy)
      ? 'uE + uW + uN + uS − 4uC = h² f(x,y)'
      : '(uE − 2uC + uW)/Δx² + (uN − 2uC + uS)/Δy² = f(x,y)',
    convergenceCriterion: 'Maximum absolute discrete PDE residual over all interior nodes',
  };
}
