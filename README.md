# Numera

**Solve Smarter. Understand Every Step.**

Numera is a browser-based numerical methods workspace built around the methods in Math 5 Lectures 8–10. It is designed for GitHub Pages: the numerical engine runs in the visitor's browser, so no server, account, or software installation is required.

## Included methods

### Ordinary differential equations
- Euler method
- Modified Euler method (predictor-corrector)
- Taylor-series method (orders 2–8; the supplied lecture example uses order 4)
- Runge–Kutta method, order 2 (midpoint form shown in Lecture 9)
- Runge–Kutta method, order 4

### Elliptic partial differential equations
- Finite difference method for `∇²u = f(x, y)` on a rectangular grid
- Four functional boundary conditions
- Five-point stencil with support for equal or unequal grid spacing
- Gauss–Seidel iteration with a configurable convergence tolerance

## Features
- Step-by-step ODE calculations, iteration tables and a numerical solution plot
- 2D PDE grid visualization, interior-node table, convergence diagnostics and CSV export
- Light and dark themes
- Local calculation history (stored in the current browser only)
- Responsive interface and print-to-PDF support

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm install
npm run dev
```

Run regression tests and create a production build:

```bash
npm test
npm run build
npm run preview
```

## Deploy to GitHub Pages

The Vite base path is configured as `/Numera/`. The workflow in `.github/workflows/deploy.yml` runs the numerical regression tests, builds the static site, and deploys `dist` to GitHub Pages whenever `main` is updated.

In the repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**. After the first successful workflow, the site is available at:

`https://abdelrhman-elmsawy.github.io/Numera/`

## Numerical regression examples

The test suite checks the lecture examples:
- Lecture 8 Euler: `y' = x² + y`, `y(0) = 1`, `h = 0.02`, ending at `x = 0.1`.
- Lecture 8 Modified Euler: `y' = sqrt(x² + 4y²)`, `y(2.2) = 1.5`, `h = 0.2`.
- Lecture 8 Taylor order 4: `y' = sin(y) + x`, `y(0) = 0`, `h = 0.2`. The displayed Taylor terms on Lecture 8 page 9 sum to `0.0214`; the slide's printed final value (`0.021466667`) does not match that arithmetic.
- Lecture 9 RK2: `y' = x² + y²`, `y(0) = 0`, `h = 0.2`.
- Lecture 9 RK4: `y' = 3x + y²`, `y(0) = 1`, `h = 0.1`.
- Lecture 10 finite difference boundary-value example with two interior nodes in each direction.

## Scope and privacy

All calculations are performed client-side. The history is kept in browser `localStorage`; clearing site data or using another browser/device will not carry it over. There is no user account, hosted database, or server-side API in this GitHub Pages edition.

Expressions are parsed with Math.js and restricted to arithmetic, the supported mathematical functions, and the variables `x`, `y`, `pi`, and `e`. Never enter private or sensitive information into a public demo.

## License

No license has been assigned. All rights are reserved unless the repository owner adds a license file.
