# Numera numerical methods and verification

Numera is a browser-based numerical computing tool. The numerical engine is separate from the React interface so the algorithms can be tested independently from the user interface.

## Ordinary differential equation initial-value problems

The supported scalar problem is

\[
 y'(x)=f(x,y),\qquad y(x_0)=y_0.
\]

The requested signed step is used. The final step is shortened when necessary so the requested endpoint is reached exactly.

### Forward Euler — global order 1

\[
 y_{n+1}=y_n+h f(x_n,y_n).
\]

### Modified Euler / Heun (explicit trapezoidal) — global order 2

\[
 y^*_{n+1}=y_n+h f(x_n,y_n),\qquad
 y_{n+1}=y_n+\frac h2\left[f(x_n,y_n)+f(x_{n+1},y^*_{n+1})\right].
\]

### Explicit midpoint Runge–Kutta (RK2) — global order 2

\[
 k_1=h f(x_n,y_n),\qquad
 k_2=h f\left(x_n+\frac h2,y_n+\frac{k_1}2\right),\qquad
 y_{n+1}=y_n+k_2.
\]

### Classical Runge–Kutta (RK4) — global order 4

\[
\begin{aligned}
 k_1&=h f(x_n,y_n),\\
 k_2&=h f(x_n+h/2,y_n+k_1/2),\\
 k_3&=h f(x_n+h/2,y_n+k_2/2),\\
 k_4&=h f(x_n+h,y_n+k_3),\\
 y_{n+1}&=y_n+(k_1+2k_2+2k_3+k_4)/6.
\end{aligned}
\]

### Taylor method — selectable order 2 through 8

Total derivatives along the solution are generated with

\[
 Dg=\frac{\partial g}{\partial x}+f\frac{\partial g}{\partial y},
 \qquad y^{(1)}=f,\quad y^{(r+1)}=D(y^{(r)}).
\]

The update is

\[
 y_{n+1}=y_n+\sum_{r=1}^{p}\frac{h^r}{r!}y^{(r)}(x_n,y_n).
\]

Taylor mode requires a sufficiently smooth right-hand side. The symbolic derivatives must exist and remain evaluable at each step. Discontinuities, non-differentiable points, singular derivatives, and rapid growth can make Taylor approximations invalid or inaccurate. In such cases, use a smaller step or another method.

## Elliptic PDE on a rectangular domain

The supported PDE is the Poisson/Laplace family with Dirichlet values on all four sides:

\[
 u_{xx}+u_{yy}=f(x,y).
\]

The grid uses uniform spacing separately in each coordinate direction. With \(\Delta x\) and \(\Delta y\), the five-point central-difference equation at an interior node is

\[
 \frac{u_E-2u_C+u_W}{\Delta x^2}
 +\frac{u_N-2u_C+u_S}{\Delta y^2}=f_{ij}.
\]

The resulting linear system is solved by lexicographic Gauss–Seidel iteration. Boundary nodes remain fixed. The solver reports the maximum absolute discrete PDE residual over all interior nodes and declares convergence only when this residual is at or below the requested tolerance. It also reports the maximum update between successive sweeps and the iteration count.

This PDE solver supports Dirichlet boundary values only. It does not currently support variable-coefficient elliptic operators, mixed derivatives, Neumann or Robin boundary conditions, irregular domains, or adaptive meshes. Convergence of the discrete linear system does not automatically bound the error relative to the continuous solution; mesh refinement and residual inspection remain important.

## Verification strategy

The regression tests are based on mathematical properties and manufactured solutions rather than reproducing one set of lecture answers:

1. Exact recurrences for all explicit ODE methods on \(y'=y\).
2. Step-halving experiments that check expected global orders: 1 for Euler, 2 for Heun and midpoint, and 4 for classical RK4 and Taylor order 4.
3. A non-autonomous Taylor case \(y'=x+y\), which checks the total-derivative chain rule.
4. Backward integration, exact endpoint landing, and non-divisible final steps.
5. Manufactured PDE solutions \(u=x^2+y^2\) and \(u=x^2-y^2\), for which the five-point stencil is exact up to floating-point error.
6. A smooth sine-product Poisson solution, checked for error reduction under grid refinement.
7. Explicit tests for residual-based convergence, iteration-limit reporting, and incompatible corner boundary data.

Passing tests is necessary but does not prove every user-supplied problem is well-conditioned or every approximation is accurate. Check step-size sensitivity, mesh refinement, residuals, and each method's mathematical assumptions.

## References

- Kendall E. Atkinson, Weimin Han, and David E. Stewart, *Numerical Solution of Ordinary Differential Equations*, Wiley. [University of Iowa-hosted text](https://homepage.math.uiowa.edu/~atkinson/papers/NAODE_Book.pdf).
- Uri M. Ascher, *Numerical ODEs*, University of British Columbia course notes. [Euler methods, local/global error, convergence and stability](https://www.cs.ubc.ca/~ascher/520/chapt02.pdf).
- Xiangmin Jiao, *Foundations of Numerical Methods*, Stony Brook University, Lecture 18. [Poisson boundary-value problems and finite-difference stencils](https://www.ams.sunysb.edu/~jiao/teaching/ams527/lectures/18_FDM.pdf).
- Math.js documentation: [expression parsing](https://mathjs.org/docs/expressions/parsing.html) and [security considerations](https://mathjs.org/docs/expressions/security.html).
