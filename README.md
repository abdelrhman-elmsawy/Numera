# Numera

**Solve Smarter. Understand Every Step.**

Numera is a browser-based numerical computing workspace for ordinary differential equation initial-value problems and rectangular elliptic Poisson/Laplace boundary-value problems. It is designed for GitHub Pages: calculations run in the visitor's browser, so no server, account, or installation is required.

## Numerical methods

### ODE initial-value problems
- Forward Euler (global order 1)
- Modified Euler / Heun explicit trapezoidal predictor-corrector (global order 2)
- Explicit midpoint Runge–Kutta (RK2, global order 2)
- Classical Runge–Kutta (RK4, global order 4)
- Taylor-series method (selectable integer order 2–8)

### Elliptic PDE boundary-value problems
- Five-point finite-difference stencil for `u_xx + u_yy = f(x,y)`
- Rectangular domains with independent uniform `Δx` and `Δy`
- Dirichlet boundary expressions on all four edges
- Gauss–Seidel iteration with a maximum discrete-residual stopping criterion

See [NUMERICAL_METHODS.md](./NUMERICAL_METHODS.md) for the formulas, assumptions, limitations, verification strategy, and references.

## Features
- Step-by-step ODE calculations, iteration tables and solution plots
- 2D PDE grid visualization, interior-node values and residual diagnostics
- CSV export and browser print-to-PDF
- Light and dark themes
- Responsive interface
- Calculation history stored locally in the current browser

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm install
npm run dev
```

Run numerical regression tests and build the production site:

```bash
npm test
npm run build
npm run preview
```

## Deploy to GitHub Pages

Vite is configured with the project base path `/Numera/`. The workflow in `.github/workflows/deploy.yml` runs regression tests, builds the static site, and deploys `dist` to GitHub Pages whenever `main` is updated.

In the repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**. The published URL is:

`https://abdelrhman-elmsawy.github.io/Numera/`

## Expression input

Expressions are parsed with Math.js and restricted by an expression-tree allowlist to arithmetic, supported mathematical functions, and the variables `x`, `y`, `pi`, and `e`. Expressions are limited in length and syntax complexity. Taylor mode also relies on symbolic differentiation and therefore requires a sufficiently smooth right-hand side.

## Data and privacy

All calculations run locally in the browser. Calculation history and theme preference are saved in that browser's `localStorage`; they do not sync across browsers or devices. There is no account system, remote database, or server-side API in this GitHub Pages edition.

## Scope and limitations

The elliptic PDE solver currently supports the Poisson/Laplace equation on a rectangle with Dirichlet values on its four edges. It does not currently support general variable-coefficient elliptic operators, mixed derivatives, Neumann or Robin boundary conditions, irregular domains, or adaptive meshes.

A small discrete residual confirms that the grid equations have been solved to the requested tolerance; it is not, by itself, a guaranteed error bound for the continuous PDE solution. Mesh refinement and comparison with known or manufactured solutions remain important.

## License

This project is licensed under the [MIT License](./LICENSE).
