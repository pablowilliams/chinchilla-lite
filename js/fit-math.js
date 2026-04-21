// Hoffmann et al. 2022 scaling-law helpers in JavaScript.
//
// The Python generator fits (A, alpha, B, beta, E) against observed finals;
// this module reproduces the predictions and the compute-optimal allocation
// so the slider panel can update interactively without round-tripping.
//
// All functions are pure, no DOM, no fetch, so they are directly covered by
// the vitest suite. Numerical parity with the Python fit is checked to 1e-3
// in tests/fit-math.test.js.

export function hoffmannLoss(N, D, fit) {
  const { E, A, alpha, B, beta } = fit;
  return E + A / Math.pow(N, alpha) + B / Math.pow(D, beta);
}

// Given a FLOPs budget and a fit, return the compute-optimal (N, D) and the
// predicted loss. Derivation: substitute D = C / (6N) into
//   L(N) = E + A / N^a + B / D^b,
// differentiate, set to zero, and solve for N:
//   N_opt = (G * C^b / 6^b) ^ (1 / (a + b)),   G = (a * A) / (b * B).
// The same derivation underlies Hoffmann et al. 2022 section 3.
export function optimalAllocation(flops, fit) {
  const { A, alpha, B, beta } = fit;
  const G = (alpha * A) / (beta * B);
  const nOpt = Math.pow((G * Math.pow(flops, beta)) / Math.pow(6, beta), 1 / (alpha + beta));
  const dOpt = flops / (6 * nOpt);
  const lossOpt = hoffmannLoss(nOpt, dOpt, fit);
  return { nOpt, dOpt, lossOpt, flops };
}

// Chinchilla token-to-param ratio.
export function tokenRatio(fit, flops) {
  const { nOpt, dOpt } = optimalAllocation(flops, fit);
  return dOpt / nOpt;
}

// Human readable FLOPs label, e.g. 1e21 -> "1.0e+21 FLOPs".
export function formatFlops(flops) {
  if (!Number.isFinite(flops) || flops <= 0) return "0 FLOPs";
  const exp = Math.floor(Math.log10(flops));
  const mantissa = flops / Math.pow(10, exp);
  return `${mantissa.toFixed(1)}e+${exp} FLOPs`;
}

// Human readable parameter count, e.g. 1.3e9 -> "1.3B".
export function formatParams(n) {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return `${Math.round(n)}`;
}

// Human readable token count.
export function formatTokens(d) {
  if (!Number.isFinite(d) || d <= 0) return "0 tokens";
  if (d >= 1e12) return `${(d / 1e12).toFixed(2)}T tokens`;
  if (d >= 1e9) return `${(d / 1e9).toFixed(2)}B tokens`;
  if (d >= 1e6) return `${(d / 1e6).toFixed(1)}M tokens`;
  return `${Math.round(d)} tokens`;
}

export function formatLoss(l, digits = 3) {
  if (!Number.isFinite(l)) return "n/a";
  return l.toFixed(digits);
}

// Predict final loss for a full grid of (N, D) using a fit.
export function predictGrid(Ns, Ds, fit) {
  const out = [];
  for (const n of Ns) {
    const row = [];
    for (const d of Ds) {
      row.push(hoffmannLoss(n, d, fit));
    }
    out.push(row);
  }
  return out;
}

// Residual diagnostics.
export function residuals(runs, fit) {
  return runs.map((r) => {
    const pred = hoffmannLoss(r.params, r.tokens, fit);
    return {
      run_id: r.run_id,
      params: r.params,
      tokens: r.tokens,
      observed: r.final_loss,
      predicted: pred,
      residual: r.final_loss - pred,
    };
  });
}

// R squared on the log-loss for reporting.
export function rSquaredLog(runs, fit) {
  const logObs = runs.map((r) => Math.log(r.final_loss));
  const logPred = runs.map((r) => Math.log(hoffmannLoss(r.params, r.tokens, fit)));
  const mean = logObs.reduce((a, b) => a + b, 0) / logObs.length;
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < logObs.length; i += 1) {
    ssRes += (logObs[i] - logPred[i]) ** 2;
    ssTot += (logObs[i] - mean) ** 2;
  }
  if (ssTot === 0) return 1;
  return 1 - ssRes / ssTot;
}
