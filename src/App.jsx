import React, { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { solveODE } from './math/ode.js';
import { solveEllipticPDE } from './math/pde.js';
import { formatNumber } from './math/expressions.js';

const METHOD_INFO = {
  euler: { title: 'Forward Euler', accuracy: 'Global order 1', description: 'A one-step explicit method that advances with the slope at the beginning of each interval.', formula: 'yₙ₊₁ = yₙ + h f(xₙ, yₙ)' },
  modifiedEuler: { title: 'Modified Euler · Heun', accuracy: 'Global order 2', description: 'An explicit trapezoidal predictor–corrector using the average of the initial and predicted endpoint slopes.', formula: 'y*ₙ₊₁ = yₙ + h fₙ  ·  yₙ₊₁ = yₙ + h/2 (fₙ + f*ₙ₊₁)' },
  rk2: { title: 'Runge–Kutta · Explicit midpoint', accuracy: 'Global order 2', description: 'Evaluates the slope at the midpoint of the step for a second-order approximation.', formula: 'k₁ = h f(xₙ,yₙ)  ·  k₂ = h f(xₙ+h/2,yₙ+k₁/2)  ·  yₙ₊₁ = yₙ+k₂' },
  rk4: { title: 'Runge–Kutta · Classical RK4', accuracy: 'Global order 4', description: 'Combines four slope estimates with weights 1, 2, 2 and 1.', formula: 'yₙ₊₁ = yₙ + (k₁ + 2k₂ + 2k₃ + k₄)/6' },
  taylor: { title: 'Taylor-series method', accuracy: 'Selectable order 2–8', description: 'Builds a local Taylor expansion from successive total derivatives along the solution.', formula: 'Dg = ∂g/∂x + f ∂g/∂y  ·  yₙ₊₁ = yₙ + Σ hʳ y⁽ʳ⁾ₙ/r!' },
};

const ODE_SAMPLES = {
  euler: { expression: 'y', x0: '0', y0: '1', xEnd: '1', h: '0.2', order: '4' },
  modifiedEuler: { expression: 'x + y', x0: '0', y0: '1', xEnd: '1', h: '0.2', order: '4' },
  rk2: { expression: 'y', x0: '0', y0: '1', xEnd: '1', h: '0.2', order: '4' },
  rk4: { expression: 'x + y', x0: '0', y0: '1', xEnd: '1', h: '0.1', order: '4' },
  taylor: { expression: 'x + y', x0: '0', y0: '1', xEnd: '0.1', h: '0.1', order: '4' },
};

const PDE_SAMPLE = {
  source: '4', left: 'y^2', right: '1+y^2',
  bottom: 'x^2', top: 'x^2+1',
  xMin: '0', xMax: '1', yMin: '0', yMax: '1', columns: '4', rows: '4', tolerance: '1e-9',
};

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: 'grid' },
  { id: 'ode', label: 'ODE solver', icon: 'function', tag: '5 methods' },
  { id: 'pde', label: 'Elliptic PDE', icon: 'chart', tag: 'Finite difference' },
  { id: 'history', label: 'History', icon: 'history' },
  { id: 'guide', label: 'Method guide', icon: 'book' },
];

const VALID_PAGES = new Set(NAV_ITEMS.map(item => item.id));
const ROW_PAGE_SIZE = 100;

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Private browsing or storage quota limits should not break the app. */
  }
}

function removeStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* Ignore storage access restrictions. */
  }
}

function readHistory() {
  try {
    const parsed = JSON.parse(readStorage('numera-history', '[]'));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(item => item && typeof item === 'object' && typeof item.id === 'string' && (item.kind === 'ODE' || item.kind === 'PDE'));
  } catch {
    return [];
  }
}

function writeHistory(items) {
  writeStorage('numera-history', JSON.stringify(items.slice(0, 30)));
}

function createRecordId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function resolvePageFromHash() {
  const hash = window.location.hash.replace(/^#/, '').trim();
  return VALID_PAGES.has(hash) ? hash : 'overview';
}

function inferMethodId(record) {
  if (record.methodId && Object.hasOwn(METHOD_INFO, record.methodId)) return record.methodId;
  const label = String(record.method || '').toLowerCase();
  if (label.includes('modified') || label.includes('heun')) return 'modifiedEuler';
  if (label.includes('midpoint') || label.includes('order 2')) return 'rk2';
  if (label.includes('taylor')) return 'taylor';
  if (label.includes('forward euler')) return 'euler';
  return 'rk4';
}

function downloadCSV(filename, rows) {
  const escape = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const csv = rows.map(row => row.map(escape).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const ICON_PATHS = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  function: <><path d="M4 7h16M4 12h16M4 17h16" /><path d="M8 4v16M16 4v16" /></>,
  chart: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 6-7" /></>,
  book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z" /><path d="M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20" /></>,
  history: <><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
  moon: <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5 8.5 8.5 0 1 0 20.5 14.5Z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  download: <><path d="M12 3v12m-5-5 5 5 5-5" /><path d="M5 18v3h14v-3" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  alert: <><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16.5h.01" /></>,
  trash: <><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" /></>,
  spark: <><path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z" /><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" /></>,
  github: <path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 19 4.77 5.07 5.07 0 0 0 18.91 1S17.73.65 15 2.48a13.38 13.38 0 0 0-7 0C5.27.65 4.09 1 4.09 1A5.07 5.07 0 0 0 4 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 8 18.13V22" />,
};

function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name] || ICON_PATHS.spark}
    </svg>
  );
}

function Field({ label, value, onChange, hint, type = 'text', wide = false, placeholder, inputMode, min, max, step }) {
  const fieldId = useId();
  const hintId = hint ? `${fieldId}-hint` : undefined;
  return (
    <div className={`field ${wide ? 'field-wide' : ''}`}>
      <label htmlFor={fieldId}>{label}</label>
      <input
        id={fieldId}
        type={type}
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        min={min}
        max={max}
        step={step}
        aria-describedby={hintId}
        spellCheck={false}
      />
      {hint && <small id={hintId}>{hint}</small>}
    </div>
  );
}

const ODEChart = memo(function ODEChart({ points }) {
  if (!points?.length) return null;
  const width = 760;
  const height = 250;
  const pad = { l: 60, r: 22, t: 18, b: 48 };

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  }
  if (minX === maxX) { minX -= 1; maxX += 1; }
  if (minY === maxY) { minY -= 1; maxY += 1; }
  const rangeX = maxX - minX || 1;
  const rangeY = maxY - minY || 1;

  const sx = x => pad.l + ((x - minX) / rangeX) * (width - pad.l - pad.r);
  const sy = y => height - pad.b - ((y - minY) / rangeY) * (height - pad.t - pad.b);

  const line = points
    .map((point, index) => `${index ? 'L' : 'M'} ${sx(point.x).toFixed(2)} ${sy(point.y).toFixed(2)}`)
    .join(' ');

  // Cap rendered SVG circle markers on large runs so 5,000-step plots stay fast.
  const markerStride = points.length > 80 ? Math.ceil(points.length / 60) : 1;
  const markerPoints = points.filter((_, index) => index === 0 || index === points.length - 1 || index % markerStride === 0);
  const xTicks = [0, 1, 2, 3, 4].map(i => minX + (i * rangeX) / 4);

  return (
    <div className="chart-wrap">
      <div className="chart-heading">
        <div>
          <span className="eyebrow">SOLUTION CURVE</span>
          <strong>Numerical approximation</strong>
        </div>
        <span className="chart-legend"><i /> Computed points</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Line chart of computed y values from x = ${formatNumber(minX, 4)} to x = ${formatNumber(maxX, 4)}`}>
        {[0, 1, 2, 3].map(i => {
          const y = pad.t + (i * (height - pad.t - pad.b)) / 3;
          return (
            <g key={i}>
              <line x1={pad.l} x2={width - pad.r} y1={y} y2={y} className="chart-grid" />
              <text x={pad.l - 10} y={y + 4} textAnchor="end" className="chart-label">
                {formatNumber(maxY - (i * rangeY) / 3, 4)}
              </text>
            </g>
          );
        })}
        <line x1={pad.l} x2={width - pad.r} y1={height - pad.b} y2={height - pad.b} className="chart-axis" />
        {xTicks.map((tick, index) => {
          const tx = sx(tick);
          return (
            <g key={index}>
              <line x1={tx} x2={tx} y1={height - pad.b} y2={height - pad.b + 5} className="chart-axis" />
              <text x={tx} y={height - pad.b + 19} textAnchor="middle" className="chart-label">
                {formatNumber(tick, 4)}
              </text>
            </g>
          );
        })}
        <path d={line} className="chart-line" />
        {markerPoints.map(point => (
          <circle key={point.n} cx={sx(point.x)} cy={sy(point.y)} r="4" className="chart-point">
            <title>{`x = ${formatNumber(point.x)}, y = ${formatNumber(point.y)}`}</title>
          </circle>
        ))}
        <text x={(pad.l + width - pad.r) / 2} y={height - 6} textAnchor="middle" className="chart-axis-title">x</text>
      </svg>
    </div>
  );
});

const PDEHeatmap = memo(function PDEHeatmap({ pdeResult }) {
  const { min, max } = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const row of pdeResult.grid) {
      for (const value of row) {
        if (value < lo) lo = value;
        if (value > hi) hi = value;
      }
    }
    return { min: lo, max: hi };
  }, [pdeResult.grid]);

  const totalCols = pdeResult.xValues.length;
  const totalRows = pdeResult.grid.length;
  const compact = totalCols > 10;

  return (
    <div className="grid-card">
      <div className="card-heading">
        <div>
          <span className="eyebrow">COMPUTED GRID</span>
          <h3>Boundary and interior values</h3>
        </div>
        <span className="muted-copy">{totalCols} × {totalRows} nodes</span>
      </div>
      <div className="heatmap-wrap">
        <div className="heatmap-y-label" aria-hidden="true">y</div>
        <div className="heatmap-scroll">
          <div className={`heatmap ${compact ? 'heatmap-compact' : ''}`} style={{ '--cols': totalCols }}>
            {pdeResult.grid.slice().reverse().map((row, rowIndex) => {
              const gridJ = totalRows - 1 - rowIndex;
              return row.map((value, colIndex) => {
                const isBoundary = rowIndex === 0 || rowIndex === totalRows - 1 || colIndex === 0 || colIndex === totalCols - 1;
                const ratio = max === min ? 0.5 : (value - min) / (max - min);
                // Keep lightness between 93% and 62% so dark ink (#10241b) exceeds 7:1 contrast across the full scale.
                const cellBg = `hsl(${(152 - ratio * 102).toFixed(1)} ${(40 + ratio * 22).toFixed(1)}% ${(93 - ratio * 31).toFixed(1)}%)`;
                const nodeTag = isBoundary ? (compact ? 'BC' : 'BOUNDARY') : `u(${gridJ},${colIndex})`;
                const coordLabel = `u(${formatNumber(pdeResult.xValues[colIndex])}, ${formatNumber(pdeResult.yValues[gridJ])}) = ${formatNumber(value, 10)}`;
                return (
                  <div
                    key={`${gridJ}-${colIndex}`}
                    className={`heat-cell ${isBoundary ? 'boundary-cell' : 'interior-cell'}`}
                    style={{ backgroundColor: cellBg }}
                    title={isBoundary ? `Boundary · ${coordLabel}` : `Interior u(${gridJ},${colIndex}) · ${coordLabel}`}
                  >
                    <strong>{formatNumber(value, compact ? 4 : 5)}</strong>
                    <small>{nodeTag}</small>
                  </div>
                );
              });
            })}
          </div>
        </div>
      </div>
      <div className="heatmap-x-label" aria-hidden="true">x</div>
      <div className="heatmap-legend">
        <span>Lower ({formatNumber(min, 4)})</span>
        <i />
        <span>Higher ({formatNumber(max, 4)})</span>
      </div>
    </div>
  );
});

export default function App() {
  const [page, setPage] = useState(resolvePageFromHash);
  const [theme, setTheme] = useState(() => {
    const saved = readStorage('numera-theme', 'light');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [method, setMethod] = useState('rk4');
  const [odeForm, setOdeForm] = useState(ODE_SAMPLES.rk4);
  const [odeDirty, setOdeDirty] = useState(false);
  const [odeResult, setOdeResult] = useState(null);
  const [odeError, setOdeError] = useState('');
  const [visibleOdeRows, setVisibleOdeRows] = useState(ROW_PAGE_SIZE);
  const [visibleOdeSteps, setVisibleOdeSteps] = useState(ROW_PAGE_SIZE);
  const [pdeForm, setPdeForm] = useState(PDE_SAMPLE);
  const [pdeResult, setPdeResult] = useState(null);
  const [pdeError, setPdeError] = useState('');
  const [history, setHistory] = useState(readHistory);
  const [clearedHistoryBackup, setClearedHistoryBackup] = useState(null);
  const [expandedStep, setExpandedStep] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');

  const odeMethodId = useId();
  const odeExprId = useId();
  const pdeSourceId = useId();
  const odeResultsRef = useRef(null);
  const pdeResultsRef = useRef(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', theme === 'dark' ? '#101d1b' : '#102b32');
    writeStorage('numera-theme', theme);
  }, [theme]);

  useEffect(() => {
    const syncFromHash = () => setPage(resolvePageFromHash());
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
    };
  }, []);

  function navigateTo(nextPage) {
    if (!VALID_PAGES.has(nextPage)) return;
    setPage(nextPage);
    const targetHash = `#${nextPage}`;
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
    }
  }

  const title = NAV_ITEMS.find(item => item.id === page)?.label || 'Overview';

  const setOdeValue = (key, value) => {
    setOdeDirty(true);
    setOdeForm(current => ({ ...current, [key]: value }));
  };

  const setPdeValue = (key, value) => {
    setPdeForm(current => ({ ...current, [key]: value }));
  };

  function changeMethod(nextMethod, { forceSample = false } = {}) {
    setMethod(nextMethod);
    if (forceSample || !odeDirty) {
      setOdeForm(ODE_SAMPLES[nextMethod]);
      setOdeDirty(false);
    }
    setOdeResult(null);
    setOdeError('');
  }

  function loadOdeExample() {
    setOdeForm(ODE_SAMPLES[method]);
    setOdeDirty(false);
    setOdeError('');
  }

  function scrollToResults(ref) {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    });
  }

  function runODE(event) {
    event.preventDefault();
    setOdeError('');
    setOdeResult(null);
    try {
      const solved = solveODE({ ...odeForm, method });
      setOdeResult(solved);
      setExpandedStep(0);
      setVisibleOdeRows(ROW_PAGE_SIZE);
      setVisibleOdeSteps(ROW_PAGE_SIZE);
      setStatusMessage(`ODE calculation complete: y(${formatNumber(solved.points.at(-1).x)}) ≈ ${formatNumber(solved.result, 6)} in ${solved.stepCount} steps.`);
      const record = {
        id: createRecordId(),
        kind: 'ODE',
        methodId: method,
        method: solved.methodLabel,
        expression: odeForm.expression,
        result: solved.result,
        createdAt: new Date().toISOString(),
        input: { ...odeForm },
      };
      setClearedHistoryBackup(null);
      setHistory(current => {
        const next = [record, ...current].slice(0, 30);
        writeHistory(next);
        return next;
      });
      scrollToResults(odeResultsRef);
    } catch (error) {
      setOdeError(error.message || 'The calculation could not be completed.');
    }
  }

  function runPDE(event) {
    event.preventDefault();
    setPdeError('');
    setPdeResult(null);
    try {
      const solved = solveEllipticPDE(pdeForm);
      setPdeResult(solved);
      setStatusMessage(`PDE grid solved in ${solved.iterations} iterations. Maximum residual ${formatNumber(solved.residual, 4)}.`);
      const record = {
        id: createRecordId(),
        kind: 'PDE',
        method: 'Finite Difference Method',
        expression: `∇²u = ${pdeForm.source || '0'}`,
        result: solved.interior[0]?.value ?? 0,
        createdAt: new Date().toISOString(),
        input: { ...pdeForm },
        iterations: solved.iterations,
      };
      setClearedHistoryBackup(null);
      setHistory(current => {
        const next = [record, ...current].slice(0, 30);
        writeHistory(next);
        return next;
      });
      scrollToResults(pdeResultsRef);
    } catch (error) {
      setPdeError(error.message || 'The calculation could not be completed.');
    }
  }

  function loadHistoryRecord(record) {
    if (record.kind === 'ODE' && record.input) {
      const resolvedMethod = inferMethodId(record);
      setMethod(resolvedMethod);
      setOdeForm({ ...ODE_SAMPLES[resolvedMethod], ...record.input });
      setOdeDirty(true);
      setOdeResult(null);
      setOdeError('');
      navigateTo('ode');
    } else if (record.kind === 'PDE' && record.input) {
      setPdeForm({ ...PDE_SAMPLE, ...record.input });
      setPdeResult(null);
      setPdeError('');
      navigateTo('pde');
    }
  }

  function removeHistoryRecord(id) {
    setHistory(current => {
      const next = current.filter(item => item.id !== id);
      writeHistory(next);
      return next;
    });
  }

  function clearHistory() {
    setClearedHistoryBackup(history);
    removeStorage('numera-history');
    setHistory([]);
    setStatusMessage('Calculation history cleared.');
  }

  function undoClearHistory() {
    if (!clearedHistoryBackup) return;
    writeHistory(clearedHistoryBackup);
    setHistory(clearedHistoryBackup);
    setClearedHistoryBackup(null);
    setStatusMessage('Calculation history restored.');
  }

  function toggleTheme() {
    setTheme(current => (current === 'light' ? 'dark' : 'light'));
  }

  const historyCount = history.length;

  return (
    <div className="app-shell" data-theme={theme}>
      <aside className="sidebar">
        <a
          className="brand"
          href="#overview"
          onClick={event => { event.preventDefault(); navigateTo('overview'); }}
          aria-label="Numera home"
        >
          <img className="brand-logo" src={`${import.meta.env.BASE_URL}numera-mark.svg`} alt="" aria-hidden="true" />
          <span className="brand-copy">
            <strong>numera</strong>
            <small>NUMERICAL WORKSPACE</small>
          </span>
        </a>
        <div className="workspace-chip">
          <span className="status-dot" />
          <span>NUMERICAL WORKSPACE</span>
        </div>
        <div className="side-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {NAV_ITEMS.map(item => (
            <button
              type="button"
              key={item.id}
              className={`nav-link ${page === item.id ? 'active' : ''}`}
              aria-current={page === item.id ? 'page' : undefined}
              onClick={() => navigateTo(item.id)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {item.tag && <small>{item.tag}</small>}
            </button>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <div className="sidebar-note">
          <div className="note-icon"><Icon name="spark" size={17} /></div>
          <strong>Learn the method.</strong>
          <p>Every result comes with the numerical steps behind it.</p>
          <button type="button" onClick={() => navigateTo('guide')}>
            Explore methods <Icon name="arrow" size={14} />
          </button>
        </div>
        <div className="sidebar-bottom">
          <span className="avatar" aria-hidden="true">N</span>
          <span>
            <strong>Numera</strong>
            <small>Numerical methods workspace</small>
          </span>
          <span className="online-pill">LIVE</span>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Numera</span>
            <b aria-hidden="true">/</b>
            <strong>{title}</strong>
          </div>
          <div className="top-actions">
            <span className="browser-badge"><i /> Runs in your browser</span>
            <button
              type="button"
              className="icon-button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            >
              <Icon name={theme === 'light' ? 'moon' : 'sun'} />
            </button>
            <a
              className="github-link"
              href="https://github.com/abdelrhman-elmsawy/Numera"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Numera on GitHub"
            >
              <Icon name="github" size={17} />
              <span>GitHub</span>
            </a>
          </div>
        </header>

        <div className="sr-only" role="status" aria-live="polite">{statusMessage}</div>

        {page === 'overview' && (
          <section className="page-content">
            <div className="welcome-row">
              <div>
                <div className="eyebrow"><span className="eyebrow-line" /> SCIENTIFIC COMPUTING</div>
                <h1>Make complex math<br /><em>feel manageable.</em></h1>
                <p className="hero-description">
                  A focused workspace for numerical solutions. Choose a method, enter your problem, and follow every calculation from start to finish.
                </p>
                <div className="hero-actions">
                  <button type="button" className="primary-button" onClick={() => navigateTo('ode')}>
                    Start a calculation <Icon name="arrow" size={17} />
                  </button>
                  <button type="button" className="text-button" onClick={() => navigateTo('guide')}>
                    Explore methods <Icon name="arrow" size={15} />
                  </button>
                </div>
              </div>
              <div className="hero-art" aria-hidden="true">
                <div className="art-orbit orbit-one" />
                <div className="art-orbit orbit-two" />
                <div className="formula-card formula-top">
                  <span>RK4 · ORDER 4</span>
                  <strong>yₙ₊₁ = yₙ + <i>1</i>/<i>6</i>(k₁ + 2k₂ + 2k₃ + k₄)</strong>
                </div>
                <div className="art-core">
                  <span>∑</span>
                  <small>NUMERICAL<br />METHODS</small>
                </div>
                <div className="formula-card formula-bottom">
                  <span>FINITE DIFFERENCE</span>
                  <strong>u<sub>E</sub> + u<sub>W</sub> + u<sub>N</sub> + u<sub>S</sub> − 4u<sub>C</sub></strong>
                </div>
                <div className="art-dot dot-a" />
                <div className="art-dot dot-b" />
              </div>
            </div>

            <div className="section-heading">
              <div>
                <span className="eyebrow">YOUR TOOLKIT</span>
                <h2>Choose a problem type</h2>
              </div>
              <span className="muted-copy">Local browser workspace</span>
            </div>

            <div className="tool-grid">
              <button type="button" className="tool-card" onClick={() => navigateTo('ode')}>
                <div className="tool-card-top">
                  <span className="tool-icon mint"><Icon name="function" size={21} /></span>
                  <span className="tool-arrow"><Icon name="arrow" /></span>
                </div>
                <span className="tool-kicker">ODE INITIAL-VALUE PROBLEMS</span>
                <h3>Ordinary Differential Equations</h3>
                <p>Approximate solutions to initial-value problems with five numerical methods.</p>
                <div className="tool-tags">
                  <span>Euler</span><span>Modified Euler</span><span>Runge–Kutta</span><span>Taylor</span>
                </div>
                <div className="card-footer">Open ODE solver <Icon name="arrow" size={15} /></div>
              </button>

              <button type="button" className="tool-card" onClick={() => navigateTo('pde')}>
                <div className="tool-card-top">
                  <span className="tool-icon blue"><Icon name="chart" size={21} /></span>
                  <span className="tool-arrow"><Icon name="arrow" /></span>
                </div>
                <span className="tool-kicker">ELLIPTIC PDE</span>
                <h3>Elliptic Partial Differential Equations</h3>
                <p>Solve boundary-value problems on a 2D grid using the finite difference method.</p>
                <div className="tool-tags">
                  <span>Grid generation</span><span>Boundary conditions</span><span>Poisson equation</span>
                </div>
                <div className="card-footer">Open PDE solver <Icon name="arrow" size={15} /></div>
              </button>
            </div>

            <div className="overview-bottom">
              <div className="recent-card">
                <div className="card-heading">
                  <div>
                    <span className="eyebrow">YOUR ACTIVITY</span>
                    <h3>Recent calculations</h3>
                  </div>
                  <button type="button" className="link-button" onClick={() => navigateTo('history')}>
                    View history <Icon name="arrow" size={14} />
                  </button>
                </div>
                {historyCount ? (
                  history.slice(0, 3).map(item => (
                    <HistoryRow key={item.id} item={item} onLoad={loadHistoryRecord} />
                  ))
                ) : (
                  <div className="empty-inline">
                    <span className="empty-icon"><Icon name="history" /></span>
                    <span>
                      <strong>No calculations yet</strong>
                      <small>Your completed calculations will appear here.</small>
                    </span>
                  </div>
                )}
              </div>

              <div className="principle-card">
                <div className="principle-symbol" aria-hidden="true">∂</div>
                <span className="eyebrow">THE NUMERA PRINCIPLE</span>
                <h3>Understand the process,<br />not just the answer.</h3>
                <p>Each solver is designed to make the underlying numerical method visible, one step at a time.</p>
                <button type="button" onClick={() => navigateTo('guide')}>
                  See how it works <Icon name="arrow" size={14} />
                </button>
              </div>
            </div>
          </section>
        )}

        {page === 'ode' && (
          <section className="page-content solver-page">
            <div className="page-intro">
              <div>
                <div className="eyebrow"><span className="eyebrow-line" /> ODE INITIAL-VALUE PROBLEMS</div>
                <h1>ODE <em>solver.</em></h1>
                <p>Find numerical approximations to an initial-value problem y′ = f(x, y).</p>
              </div>
              <div className="intro-mark" aria-hidden="true">
                <Icon name="function" size={28} />
                <span>ORDINARY<br />DIFFERENTIAL<br />EQUATIONS</span>
              </div>
            </div>

            <div className="solver-layout">
              <form className="solver-panel" onSubmit={runODE} noValidate>
                <div className="panel-title">
                  <span className="step-number">01</span>
                  <div>
                    <h2>Define your problem</h2>
                    <p>Enter the differential equation and initial conditions.</p>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor={odeMethodId}>NUMERICAL METHOD</label>
                  <select id={odeMethodId} value={method} onChange={event => changeMethod(event.target.value)}>
                    <optgroup label="Initial-value methods">
                      <option value="euler">Euler method</option>
                      <option value="modifiedEuler">Modified Euler method</option>
                      <option value="taylor">Taylor-series method</option>
                    </optgroup>
                    <optgroup label="Runge–Kutta methods">
                      <option value="rk2">Runge–Kutta · Order 2</option>
                      <option value="rk4">Runge–Kutta · Order 4</option>
                    </optgroup>
                  </select>
                </div>

                <div className="equation-input">
                  <div className="field">
                    <label htmlFor={odeExprId}>RIGHT-HAND SIDE · f(x, y)</label>
                    <div className="equation-input-box">
                      <span className="equation-prefix" aria-hidden="true">y′ =</span>
                      <input
                        id={odeExprId}
                        value={odeForm.expression}
                        onChange={event => setOdeValue('expression', event.target.value)}
                        placeholder="e.g. x^2 + y"
                        spellCheck={false}
                      />
                    </div>
                  </div>
                </div>

                <div className="syntax-hint">
                  Use <code>^</code> for powers, <code>*</code> for multiplication, and functions such as <code>sin</code>, <code>cos</code>, <code>sqrt</code>, <code>exp</code> and <code>log</code> (natural log).
                </div>

                <div className="field-group-label">INITIAL VALUE &amp; INTERVAL</div>
                <div className="fields-grid">
                  <Field label="Initial x₀" value={odeForm.x0} onChange={value => setOdeValue('x0', value)} inputMode="decimal" />
                  <Field label="Initial y₀" value={odeForm.y0} onChange={value => setOdeValue('y0', value)} inputMode="decimal" />
                  <Field label="Target x" value={odeForm.xEnd} onChange={value => setOdeValue('xEnd', value)} inputMode="decimal" />
                  <Field label="Step size h" value={odeForm.h} onChange={value => setOdeValue('h', value)} inputMode="decimal" hint="Last step is shortened when needed." />
                </div>

                {method === 'taylor' && (
                  <div className="fields-grid single-field">
                    <Field
                      label="Taylor expansion order (2–8)"
                      value={odeForm.order}
                      onChange={value => setOdeValue('order', value)}
                      hint="Choose an integer expansion order from 2 to 8."
                      type="number"
                      min="2"
                      max="8"
                      step="1"
                      inputMode="numeric"
                    />
                  </div>
                )}

                <div className="sample-row">
                  <span>TRY A VERIFIED EXAMPLE</span>
                  <button type="button" onClick={loadOdeExample}>Load example</button>
                </div>

                <button className="primary-button calculate-button" type="submit">
                  <Icon name="activity" size={18} /> Calculate solution <Icon name="arrow" size={16} />
                </button>

                {odeError && (
                  <div className="error-message" role="alert">
                    <Icon name="alert" size={17} />
                    <span>{odeError}</span>
                  </div>
                )}
              </form>

              <aside className="method-aside">
                <div className="method-card">
                  <span className="eyebrow">SELECTED METHOD</span>
                  <span className="method-index" aria-hidden="true">
                    {method === 'rk4' ? '04' : method === 'rk2' ? '02' : method === 'taylor' ? 'T' : method === 'modifiedEuler' ? 'M' : '01'}
                  </span>
                  <h3>{METHOD_INFO[method].title}</h3>
                  <p>{METHOD_INFO[method].description}</p>
                  <div className="formula-box">
                    <span>UPDATE FORMULA</span>
                    <strong>{METHOD_INFO[method].formula}</strong>
                  </div>
                  <span className="lecture-source"><Icon name="book" size={14} />{METHOD_INFO[method].accuracy}</span>
                </div>

                <div className="precision-note">
                  <span className="note-check"><Icon name="check" size={14} /></span>
                  <div>
                    <strong>Calculated in your browser</strong>
                    <p>No account, installation, or server-side calculation required. Your equation stays on this device.</p>
                  </div>
                </div>
              </aside>
            </div>

            {odeResult && (
              <section className="results-section" ref={odeResultsRef} aria-label="ODE calculation results">
                <div className="result-header">
                  <div>
                    <span className="eyebrow"><span className="eyebrow-line" /> CALCULATION COMPLETE</span>
                    <h2>Your numerical <em>solution.</em></h2>
                    <p>{odeResult.methodLabel} · {odeResult.stepCount} step{odeResult.stepCount === 1 ? '' : 's'} calculated</p>
                  </div>
                  <div className="result-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => downloadCSV('numera-ode-results.csv', [['n', 'x', 'y'], ...odeResult.points.map(point => [point.n, point.x, point.y])])}
                    >
                      <Icon name="download" size={16} /> Export CSV
                    </button>
                    <button type="button" className="secondary-button" onClick={() => window.print()}>
                      Print / PDF
                    </button>
                  </div>
                </div>

                <div className="answer-banner">
                  <div>
                    <span>APPROXIMATE VALUE AT x = {formatNumber(odeResult.points.at(-1).x)}</span>
                    <strong>{formatNumber(odeResult.result, 10)}</strong>
                  </div>
                  <span className="answer-badge"><Icon name="check" size={14} /> Computed successfully</span>
                </div>

                {method === 'taylor' && (
                  <div className="source-note">
                    <Icon name="book" size={16} />
                    <span>Taylor mode constructs total derivatives recursively with Dg = ∂g/∂x + f∂g/∂y. It assumes a sufficiently smooth right-hand side.</span>
                  </div>
                )}

                <ODEChart points={odeResult.points} />

                <div className="table-card">
                  <div className="card-heading">
                    <div>
                      <span className="eyebrow">ITERATION TABLE</span>
                      <h3>Computed values</h3>
                    </div>
                    <span className="muted-copy">
                      {visibleOdeRows < odeResult.points.length
                        ? `Showing ${visibleOdeRows} of ${odeResult.points.length} rows`
                        : `${odeResult.points.length} rows`}
                    </span>
                  </div>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr><th>Step n</th><th>xₙ</th><th>yₙ</th><th>Change Δy</th></tr>
                      </thead>
                      <tbody>
                        {odeResult.points.slice(0, visibleOdeRows).map((point, index) => (
                          <tr key={point.n}>
                            <td>{point.n}</td>
                            <td>{formatNumber(point.x, 9)}</td>
                            <td className={index === odeResult.points.length - 1 ? 'final-value' : ''}>{formatNumber(point.y, 10)}</td>
                            <td>{index === 0 ? '—' : formatNumber(point.y - odeResult.points[index - 1].y, 9)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {visibleOdeRows < odeResult.points.length && (
                    <div className="pagination-row">
                      <button type="button" className="secondary-button" onClick={() => setVisibleOdeRows(count => Math.min(count + ROW_PAGE_SIZE, odeResult.points.length))}>
                        Show {Math.min(ROW_PAGE_SIZE, odeResult.points.length - visibleOdeRows)} more rows
                      </button>
                      <button type="button" className="text-button" onClick={() => setVisibleOdeRows(odeResult.points.length)}>
                        Show all ({odeResult.points.length})
                      </button>
                    </div>
                  )}
                </div>

                {odeResult.steps.length > 0 && (
                  <div className="steps-card">
                    <div className="card-heading">
                      <div>
                        <span className="eyebrow">WORKED SOLUTION</span>
                        <h3>Step-by-step calculation</h3>
                      </div>
                      <span className="muted-copy">Select a step to inspect</span>
                    </div>
                    <div className="step-list">
                      {odeResult.steps.slice(0, visibleOdeSteps).map((step, index) => (
                        <div className={`calculation-step ${expandedStep === index ? 'expanded' : ''}`} key={step.n}>
                          <button
                            type="button"
                            className="step-toggle"
                            aria-expanded={expandedStep === index}
                            onClick={() => setExpandedStep(expandedStep === index ? -1 : index)}
                          >
                            <span className="step-chip">{String(step.n).padStart(2, '0')}</span>
                            <span>
                              <strong>Step {step.n}</strong>
                              <small>x: {formatNumber(step.x0)} → {formatNumber(step.x)} · y: {formatNumber(step.y, 8)}</small>
                            </span>
                            <span className="expand-mark" aria-hidden="true">{expandedStep === index ? '−' : '+'}</span>
                          </button>
                          {expandedStep === index && (
                            <div className="step-details">
                              {step.details.map((detail, detailIndex) => (
                                <p key={detailIndex}>
                                  <span>{String(detailIndex + 1).padStart(2, '0')}</span>
                                  {detail}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    {visibleOdeSteps < odeResult.steps.length && (
                      <div className="pagination-row">
                        <button type="button" className="secondary-button" onClick={() => setVisibleOdeSteps(count => Math.min(count + ROW_PAGE_SIZE, odeResult.steps.length))}>
                          Show {Math.min(ROW_PAGE_SIZE, odeResult.steps.length - visibleOdeSteps)} more steps
                        </button>
                        <button type="button" className="text-button" onClick={() => setVisibleOdeSteps(odeResult.steps.length)}>
                          Show all ({odeResult.steps.length})
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}
          </section>
        )}

        {page === 'pde' && (
          <section className="page-content solver-page">
            <div className="page-intro">
              <div>
                <div className="eyebrow"><span className="eyebrow-line" /> ELLIPTIC PDE</div>
                <h1>Elliptic PDE <em>solver.</em></h1>
                <p>Approximate solutions to ∇²u = f(x, y) on a rectangular domain.</p>
              </div>
              <div className="intro-mark" aria-hidden="true">
                <Icon name="chart" size={28} />
                <span>FINITE<br />DIFFERENCE<br />METHOD</span>
              </div>
            </div>

            <div className="pde-layout">
              <form className="solver-panel" onSubmit={runPDE} noValidate>
                <div className="panel-title">
                  <span className="step-number">01</span>
                  <div>
                    <h2>Equation &amp; boundary conditions</h2>
                    <p>Enter the source term and the four boundary functions.</p>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor={pdeSourceId}>SOURCE TERM · f(x, y)</label>
                  <input
                    id={pdeSourceId}
                    value={pdeForm.source}
                    onChange={event => setPdeValue('source', event.target.value)}
                    placeholder="0"
                    spellCheck={false}
                  />
                  <small>Poisson equation: ∂²u/∂x² + ∂²u/∂y² = f(x, y) (leave blank for Laplace, f = 0)</small>
                </div>

                <div className="boundary-grid">
                  <Field label="Left · u(xmin, y)" value={pdeForm.left} onChange={value => setPdeValue('left', value)} />
                  <Field label="Right · u(xmax, y)" value={pdeForm.right} onChange={value => setPdeValue('right', value)} />
                  <Field label="Bottom · u(x, ymin)" value={pdeForm.bottom} onChange={value => setPdeValue('bottom', value)} />
                  <Field label="Top · u(x, ymax)" value={pdeForm.top} onChange={value => setPdeValue('top', value)} />
                </div>

                <div className="syntax-hint">
                  Use <code>y</code> on left/right edges and <code>x</code> on bottom/top edges. Adjacent boundary functions must agree at the four corners. Piecewise expressions support <code>condition ? a : b</code>.
                </div>

                <div className="field-group-label">RECTANGULAR DOMAIN</div>
                <div className="fields-grid">
                  <Field label="x minimum" value={pdeForm.xMin} onChange={value => setPdeValue('xMin', value)} inputMode="decimal" />
                  <Field label="x maximum" value={pdeForm.xMax} onChange={value => setPdeValue('xMax', value)} inputMode="decimal" />
                  <Field label="y minimum" value={pdeForm.yMin} onChange={value => setPdeValue('yMin', value)} inputMode="decimal" />
                  <Field label="y maximum" value={pdeForm.yMax} onChange={value => setPdeValue('yMax', value)} inputMode="decimal" />
                  <Field label="Interior columns" value={pdeForm.columns} onChange={value => setPdeValue('columns', value)} type="number" min="1" max="20" step="1" inputMode="numeric" hint="1–20" />
                  <Field label="Interior rows" value={pdeForm.rows} onChange={value => setPdeValue('rows', value)} type="number" min="1" max="20" step="1" inputMode="numeric" hint="1–20" />
                </div>

                <div className="fields-grid single-field">
                  <Field label="Convergence tolerance" value={pdeForm.tolerance} onChange={value => setPdeValue('tolerance', value)} inputMode="decimal" hint="Maximum absolute discrete PDE residual over all interior nodes." />
                </div>

                <div className="sample-row">
                  <span>ELLIPTIC PDE · EXAMPLE 1</span>
                  <button type="button" onClick={() => { setPdeForm(PDE_SAMPLE); setPdeError(''); }}>
                    Load manufactured-solution example
                  </button>
                </div>

                <button className="primary-button calculate-button" type="submit">
                  <Icon name="activity" size={18} /> Solve grid <Icon name="arrow" size={16} />
                </button>

                {pdeError && (
                  <div className="error-message" role="alert">
                    <Icon name="alert" size={17} />
                    <span>{pdeError}</span>
                  </div>
                )}
              </form>

              <aside className="method-aside">
                <div className="method-card">
                  <span className="eyebrow">FINITE DIFFERENCE METHOD</span>
                  <span className="method-index" aria-hidden="true">∇²</span>
                  <h3>Five-point stencil</h3>
                  <p>The five-point stencil discretizes the Laplacian at every interior node.</p>
                  <div className="stencil-diagram" aria-hidden="true">
                    <span className="stencil-n">N</span>
                    <span className="stencil-w">W</span>
                    <strong>C</strong>
                    <span className="stencil-e">E</span>
                    <span className="stencil-s">S</span>
                  </div>
                  <div className="formula-box">
                    <span>WHEN Δx = Δy = h</span>
                    <strong>uE + uW + uN + uS − 4uC = h² f(i, j)</strong>
                  </div>
                  <span className="lecture-source"><Icon name="book" size={14} />Five-point central-difference stencil</span>
                </div>

                <div className="precision-note">
                  <span className="note-check"><Icon name="check" size={14} /></span>
                  <div>
                    <strong>Iterative grid solver</strong>
                    <p>Lexicographic Gauss–Seidel iteration continues until the discrete PDE residual meets the requested tolerance.</p>
                  </div>
                </div>
              </aside>
            </div>

            {pdeResult && (
              <section className="results-section" ref={pdeResultsRef} aria-label="PDE grid solution results">
                <div className="result-header">
                  <div>
                    <span className="eyebrow"><span className="eyebrow-line" /> GRID SOLUTION READY</span>
                    <h2>Your grid <em>solution.</em></h2>
                    <p>Finite Difference Method · {pdeResult.interior.length} interior nodes</p>
                  </div>
                  <div className="result-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => downloadCSV(
                        'numera-pde-grid.csv',
                        [['y / x', ...pdeResult.xValues], ...pdeResult.grid.slice().reverse().map((row, index) => [pdeResult.yValues[pdeResult.yValues.length - 1 - index], ...row])],
                      )}
                    >
                      <Icon name="download" size={16} /> Export CSV
                    </button>
                    <button type="button" className="secondary-button" onClick={() => window.print()}>
                      Print / PDF
                    </button>
                  </div>
                </div>

                <div className="metrics-row">
                  <div><span>ITERATIONS</span><strong>{pdeResult.iterations.toLocaleString()}</strong></div>
                  <div><span>MAX UPDATE</span><strong>{formatNumber(pdeResult.maxChange, 5)}</strong></div>
                  <div><span>MAX RESIDUAL</span><strong>{formatNumber(pdeResult.residual, 5)}</strong></div>
                  <div><span>GRID SPACING</span><strong>{formatNumber(pdeResult.dx, 4)} × {formatNumber(pdeResult.dy, 4)}</strong></div>
                </div>

                <div className={`convergence-banner ${pdeResult.converged ? 'success' : 'warning'}`}>
                  <Icon name={pdeResult.converged ? 'check' : 'activity'} size={17} />
                  <span>{pdeResult.converged ? 'Converged within the requested tolerance.' : 'Maximum iteration count reached before the requested tolerance.'}</span>
                </div>

                <PDEHeatmap pdeResult={pdeResult} />

                <div className="table-card">
                  <div className="card-heading">
                    <div>
                      <span className="eyebrow">INTERIOR NODES</span>
                      <h3>Numerical values</h3>
                    </div>
                    <span className="muted-copy">{pdeResult.interior.length} nodes (row j, column i)</span>
                  </div>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr><th>Node u(j,i)</th><th>x</th><th>y</th><th>u(x, y)</th></tr>
                      </thead>
                      <tbody>
                        {pdeResult.interior.map(node => (
                          <tr key={`${node.i}-${node.j}`}>
                            <td>u({node.j},{node.i})</td>
                            <td>{formatNumber(node.x, 7)}</td>
                            <td>{formatNumber(node.y, 7)}</td>
                            <td className="final-value">{formatNumber(node.value, 10)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="steps-card">
                  <div className="card-heading">
                    <div>
                      <span className="eyebrow">DISCRETIZATION</span>
                      <h3>Difference equation</h3>
                    </div>
                  </div>
                  <div className="discretization-note">
                    <strong>{pdeResult.formula}</strong>
                    <p>Interior values are updated successively using the latest available neighbouring values (Gauss–Seidel iteration). Boundary values remain fixed throughout the iterations.</p>
                  </div>
                </div>
              </section>
            )}
          </section>
        )}

        {page === 'history' && (
          <section className="page-content">
            <div className="page-intro">
              <div>
                <div className="eyebrow"><span className="eyebrow-line" /> WORKSPACE</div>
                <h1>Calculation <em>history.</em></h1>
                <p>Your recent work is stored locally in this browser. Select any saved entry to reload its inputs.</p>
              </div>
              <div className="intro-mark" aria-hidden="true">
                <Icon name="history" size={28} />
                <span>RECENT<br />ACTIVITY</span>
              </div>
            </div>

            {clearedHistoryBackup && (
              <div className="undo-banner" role="status">
                <span>Cleared {clearedHistoryBackup.length} saved calculation{clearedHistoryBackup.length === 1 ? '' : 's'}.</span>
                <button type="button" className="secondary-button" onClick={undoClearHistory}>Undo</button>
              </div>
            )}

            <div className="history-panel">
              {history.length ? (
                <>
                  {history.map(item => (
                    <HistoryRow
                      key={item.id}
                      item={item}
                      large
                      onLoad={loadHistoryRecord}
                      onRemove={removeHistoryRecord}
                    />
                  ))}
                  <div className="history-actions">
                    <span>{history.length} saved calculation{history.length === 1 ? '' : 's'} · stored on this device</span>
                    <button type="button" className="text-button danger-text" onClick={clearHistory}>
                      Clear history
                    </button>
                  </div>
                </>
              ) : (
                <div className="empty-state">
                  <span className="empty-icon large"><Icon name="history" size={25} /></span>
                  <h3>Your history is empty</h3>
                  <p>Run an ODE or PDE calculation and it will appear here for this browser.</p>
                  <button type="button" className="primary-button" onClick={() => navigateTo('ode')}>
                    Start calculating <Icon name="arrow" size={15} />
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        {page === 'guide' && (
          <section className="page-content">
            <div className="page-intro">
              <div>
                <div className="eyebrow"><span className="eyebrow-line" /> QUICK REFERENCE</div>
                <h1>Method <em>guide.</em></h1>
                <p>A concise guide to the numerical methods and their assumptions.</p>
              </div>
              <div className="intro-mark" aria-hidden="true">
                <Icon name="book" size={28} />
                <span>NUMERICAL<br />METHODS</span>
              </div>
            </div>

            <div className="guide-section">
              <div className="guide-section-head">
                <span className="eyebrow">ORDINARY DIFFERENTIAL EQUATIONS</span>
                <h2>Initial-value methods</h2>
                <p>For problems of the form y′ = f(x, y), with a starting value y(x₀) = y₀.</p>
              </div>
              <div className="guide-grid">
                {Object.entries(METHOD_INFO).map(([key, item], index) => (
                  <article className="guide-card" key={key}>
                    <span className="guide-number" aria-hidden="true">0{index + 1}</span>
                    <span className="lecture-tag">{item.accuracy}</span>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                    <div className="guide-formula">{item.formula}</div>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => {
                        changeMethod(key, { forceSample: true });
                        navigateTo('ode');
                      }}
                    >
                      Open this method <Icon name="arrow" size={14} />
                    </button>
                  </article>
                ))}
              </div>
            </div>

            <div className="guide-section pde-guide">
              <div className="guide-section-head">
                <span className="eyebrow">ELLIPTIC PARTIAL DIFFERENTIAL EQUATIONS</span>
                <h2>Finite difference method</h2>
                <p>For a boundary-value problem ∇²u = f(x, y) over a rectangular region Ω.</p>
              </div>
              <div className="pde-guide-card">
                <div className="guide-step">
                  <span>01</span>
                  <div>
                    <strong>Generate the mesh</strong>
                    <p>Divide the rectangular domain into equally spaced grid points with Δx and Δy.</p>
                  </div>
                </div>
                <div className="guide-step">
                  <span>02</span>
                  <div>
                    <strong>Apply boundary conditions</strong>
                    <p>Evaluate the prescribed values along the four boundary edges of the grid.</p>
                  </div>
                </div>
                <div className="guide-step">
                  <span>03</span>
                  <div>
                    <strong>Form the difference equations</strong>
                    <p>Approximate the second derivatives using the neighbouring grid values and solve for the interior nodes.</p>
                  </div>
                </div>
                <div className="guide-equation">(uE − 2uC + uW)/Δx² + (uN − 2uC + uS)/Δy² = f(x, y)</div>
                <button type="button" className="primary-button" onClick={() => navigateTo('pde')}>
                  Open PDE solver <Icon name="arrow" size={15} />
                </button>
              </div>
            </div>

            <div className="source-note">
              <Icon name="book" size={16} />
              <span>Methods are described by their standard numerical-analysis definitions. The ODE solvers expose their update stages; the elliptic solver uses a five-point central-difference stencil and Gauss–Seidel iteration, with convergence checked by the discrete residual.</span>
            </div>
          </section>
        )}

        <footer className="site-footer">
          <span>© {new Date().getFullYear()} Numera</span>
          <span>Built for curious minds <b aria-hidden="true">·</b> Numerical Methods Workspace</span>
          <a href="https://github.com/abdelrhman-elmsawy/Numera" target="_blank" rel="noopener noreferrer">
            Open-source on GitHub <Icon name="arrow" size={12} />
          </a>
        </footer>
      </main>
    </div>
  );
}

function HistoryRow({ item, large = false, onLoad, onRemove }) {
  const date = new Date(item.createdAt);
  const formattedDate = Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const canLoad = Boolean(item.input && onLoad);

  return (
    <div className={`history-row ${large ? 'history-row-large' : ''}`}>
      <span className={`history-type ${item.kind === 'PDE' ? 'type-pde' : ''}`}>{item.kind}</span>
      <div className="history-info">
        <strong>{item.method}</strong>
        <small>{item.expression}</small>
      </div>
      <div className="history-result">
        <strong>{formatNumber(Number(item.result), 8)}</strong>
        {formattedDate && <small>{formattedDate}</small>}
      </div>
      {(canLoad || onRemove) && (
        <div className="history-row-actions">
          {canLoad && (
            <button
              type="button"
              className="secondary-button history-load-button"
              onClick={() => onLoad(item)}
              aria-label={`Reload ${item.kind} calculation ${item.expression}`}
            >
              Load
            </button>
          )}
          {onRemove && (
            <button
              type="button"
              className="icon-button history-delete-button"
              onClick={() => onRemove(item.id)}
              aria-label={`Delete ${item.kind} calculation ${item.expression}`}
            >
              <Icon name="trash" size={15} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
