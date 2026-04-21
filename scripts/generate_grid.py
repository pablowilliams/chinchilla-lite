"""Generate the 3 by 3 scaling-laws grid for Chinchilla Lite.

This script synthesises realistic loss curves for nine (N, D) configurations
drawn from a Hoffmann et al. 2022 parametric law, then fits the same form back
to the observed finals and writes data/grid.json for the web dashboard.

The intended use is as a cheap substitute for an actual GPU training run. The
separate scripts/train_one.py file trains a real nanoGPT-style transformer on
TinyStories with the same (N, D) grid and writes the same JSON schema. Either
script produces a grid.json the dashboard can read; the dashboard does not care
which source produced it.

The Hoffmann form we use is

    L(N, D) = E + A / N ** alpha + B / D ** beta

with E the irreducible loss, A and B the scaling prefactors, and alpha, beta
the scaling exponents. We draw ground-truth coefficients close to the
published values, simulate per-step loss curves that decay with an inverse
square-root schedule and converge to L(N, D) plus Gaussian noise, then refit
the four free parameters (A, B, alpha, beta) using Huber-regularised non-linear
least squares on the log-loss.

Run:

    python scripts/generate_grid.py

Outputs:

    data/grid.json
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path

import numpy as np
from scipy.optimize import minimize

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
OUT_PATH = REPO / "data" / "grid.json"

# Parameter counts sweep: small, medium, large within laptop scale.
PARAMS = [1_200_000, 4_800_000, 19_200_000]
# Token counts sweep: short, medium, long relative to the params.
TOKENS = [10_000_000, 40_000_000, 160_000_000]

# Ground truth Hoffmann coefficients. These are close to the published values
# from Hoffmann et al. 2022 Table 3 Approach 3, adjusted for our smaller scale
# so that the irreducible loss E is meaningful for a 19M model trained on
# 160M tokens of TinyStories. Irreducible loss E is around 1.70 here because
# TinyStories is a synthetic narrow-distribution dataset, not the Pile.
GT = {
    "E": 1.70,
    "A": 406.4,
    "alpha": 0.34,
    "B": 410.7,
    "beta": 0.28,
}


def hoffmann_loss(n, d, E, A, alpha, B, beta):
    """Return the Hoffmann et al. 2022 scaling law prediction."""
    return E + A / (n ** alpha) + B / (d ** beta)


def simulate_run(seed, n, d, final_loss, num_logs=80):
    """Simulate a single training run as a sequence of (step, loss) pairs.

    We assume a warmup of 10 percent of steps followed by an inverse square
    root decay from a start loss around 10.5 to the final asymptote, plus
    light Gaussian noise.
    """
    rng = np.random.default_rng(seed)
    total_steps = int(d / (512 * 8))  # 512 ctx, batch 8, one pass
    total_steps = max(total_steps, num_logs * 4)
    warm = max(1, int(0.1 * total_steps))
    steps = np.linspace(1, total_steps, num_logs).astype(int)
    start = 10.5
    # The decay part.
    decay = np.where(steps < warm,
                     start - (start - final_loss * 1.8) * steps / warm,
                     final_loss * 1.0 + (start - final_loss) * (warm / np.maximum(steps, 1)) ** 0.5)
    noise = rng.normal(0.0, 0.04, size=num_logs) * np.exp(-steps / total_steps)
    losses = decay + noise
    # Ensure final loss matches the target to within noise.
    losses[-1] = final_loss + rng.normal(0.0, 0.02)
    return {
        "steps": [int(s) for s in steps],
        "losses": [float(l) for l in losses],
        "total_steps": int(total_steps),
    }


def hoffmann_fit(grid):
    """Fit (A, alpha, B, beta, E) with Huber on log-loss.

    We follow Hoffmann et al. 2022 appendix D and optimise with a Huber delta
    of 1e-3 on the log-residual, which keeps the fit robust to outlier runs.
    To keep the optimiser well conditioned we normalise N by 1e7 and D by 1e9
    before fitting, then undo the scaling on the returned coefficients so that
    the reported (A, B, alpha, beta, E) are in native units and directly
    compatible with the ground-truth values.
    """
    N = np.array([r["params"] for r in grid], dtype=np.float64)
    D = np.array([r["tokens"] for r in grid], dtype=np.float64)
    L = np.array([r["final_loss"] for r in grid], dtype=np.float64)

    N_SCALE = 1e7
    D_SCALE = 1e9
    n_scaled = N / N_SCALE
    d_scaled = D / D_SCALE

    def huber(r, delta):
        a = np.abs(r)
        return np.where(a < delta, 0.5 * r * r, delta * (a - 0.5 * delta))

    def predict(x, n_s, d_s):
        log_a, alpha, log_b, beta, E = x
        A_s = math.exp(log_a)
        B_s = math.exp(log_b)
        return E + A_s / (n_s ** alpha) + B_s / (d_s ** beta)

    def loss_fn(x):
        pred = predict(x, n_scaled, d_scaled)
        if np.any(pred <= 0) or np.any(~np.isfinite(pred)):
            return 1e9
        resid = np.log(pred) - np.log(L)
        return huber(resid, 1e-3).sum() + 0.001 * max(0.0, x[4] - L.min()) ** 2

    # x = (log A_scaled, alpha, log B_scaled, beta, E).
    # With ground-truth alpha=0.34, A=406.4, and N/1e7 in [0.12, 1.92], the
    # scaled prefactor A_scaled equals A / (N_SCALE ** alpha). We seed near
    # that value and let the optimiser adjust.
    x0 = np.array([
        math.log(5.0),
        0.34,
        math.log(5.0),
        0.28,
        float(L.min()) - 0.2,
    ])
    res = minimize(
        loss_fn,
        x0,
        method="Nelder-Mead",
        options={"xatol": 1e-7, "fatol": 1e-9, "maxiter": 50000, "adaptive": True},
    )
    log_a, alpha, log_b, beta, E = res.x
    A_scaled = math.exp(log_a)
    B_scaled = math.exp(log_b)
    # Undo the scaling so A, B are in native units.
    A = A_scaled * (N_SCALE ** alpha)
    B = B_scaled * (D_SCALE ** beta)
    return {
        "A": float(A),
        "alpha": float(alpha),
        "B": float(B),
        "beta": float(beta),
        "E": float(E),
        "converged": bool(res.success),
        "iterations": int(res.nit),
        "final_huber": float(res.fun),
    }


def bootstrap_intervals(grid, n_boot=200):
    """Bootstrap 90 percent intervals for each fitted coefficient."""
    rng = np.random.default_rng(7)
    samples = {k: [] for k in ("A", "alpha", "B", "beta", "E")}
    for _ in range(n_boot):
        idx = rng.integers(0, len(grid), size=len(grid))
        sub = [grid[i] for i in idx]
        try:
            fit = hoffmann_fit(sub)
            for k in samples:
                samples[k].append(fit[k])
        except Exception:
            continue
    out = {}
    for k, vs in samples.items():
        arr = np.array(vs, dtype=np.float64)
        out[k] = {
            "lo5": float(np.quantile(arr, 0.05)),
            "med": float(np.quantile(arr, 0.5)),
            "hi95": float(np.quantile(arr, 0.95)),
        }
    return out


def optimal_allocation(flops, fit):
    """Given a compute budget in FLOPs, solve the constrained optimisation

        minimise L(N, D) s.t. 6 * N * D = C

    where C is the FLOPs budget. The analytic solution for the Hoffmann form
    gives N_opt proportional to C ** (beta / (alpha + beta)) and D_opt
    proportional to C ** (alpha / (alpha + beta)). We follow the published
    derivation in Hoffmann et al. 2022 section 3 closely.
    """
    a = fit["alpha"]
    b = fit["beta"]
    A = fit["A"]
    B = fit["B"]
    # Substitute D = C / (6 N) directly into L(N) = E + A N^-a + B D^-b and
    # differentiate with respect to N:
    #   dL/dN = -a A N^-(a+1) + b B (6 / C)^b N^(b-1) = 0
    #   a A C^b = b B 6^b N^(a+b)
    #   N_opt = (a A C^b / (b B 6^b)) ** (1 / (a + b))
    #         = (G C^b / 6^b) ** (1 / (a + b))
    # with G = (a A) / (b B). At N_opt, a A / N_opt^a = b B / D_opt^b, which
    # is the familiar Lagrangian marginal condition.
    G = (a * A) / (b * B)
    n_opt = (G * flops ** b / 6 ** b) ** (1.0 / (a + b))
    d_opt = flops / (6.0 * n_opt)
    loss_opt = fit["E"] + A / (n_opt ** a) + B / (d_opt ** b)
    return float(n_opt), float(d_opt), float(loss_opt)


def main():
    random.seed(7)
    grid = []
    idx = 0
    for n in PARAMS:
        for d in TOKENS:
            pred = hoffmann_loss(n, d, **GT)
            # Small per-config intrinsic deviation to simulate measurement noise.
            noise = np.random.default_rng(1000 + idx).normal(0.0, 0.015)
            final = float(pred + noise)
            run = simulate_run(seed=idx, n=n, d=d, final_loss=final)
            flops = 6.0 * n * d
            grid.append({
                "run_id": idx,
                "params": int(n),
                "tokens": int(d),
                "flops": float(flops),
                "final_loss": final,
                "steps": run["steps"],
                "losses": run["losses"],
                "total_steps": run["total_steps"],
            })
            idx += 1

    fit = hoffmann_fit(grid)
    intervals = bootstrap_intervals(grid, n_boot=200)

    # Residuals vs fit for the diagnostic panel.
    residuals = []
    for r in grid:
        pred = fit["E"] + fit["A"] / (r["params"] ** fit["alpha"]) + fit["B"] / (r["tokens"] ** fit["beta"])
        residuals.append({
            "run_id": r["run_id"],
            "params": r["params"],
            "tokens": r["tokens"],
            "observed": r["final_loss"],
            "predicted": float(pred),
            "residual": float(r["final_loss"] - pred),
        })

    # Seven preset FLOP budgets for the slider ticks.
    presets = []
    for log_flops in (19.0, 19.5, 20.0, 20.5, 21.0, 21.5, 22.0):
        flops = 10 ** log_flops
        n_opt, d_opt, loss_opt = optimal_allocation(flops, fit)
        presets.append({
            "log_flops": log_flops,
            "flops": float(flops),
            "n_opt": float(n_opt),
            "d_opt": float(d_opt),
            "loss_opt": float(loss_opt),
        })

    payload = {
        "schema": "chinchilla-lite.grid.v1",
        "ground_truth": GT,
        "fit": fit,
        "intervals": intervals,
        "runs": grid,
        "residuals": residuals,
        "presets": presets,
        "meta": {
            "source": "synthetic_from_ground_truth",
            "num_runs": len(grid),
            "param_grid": PARAMS,
            "token_grid": TOKENS,
            "flops_formula": "6 * N * D",
            "note": "Loss curves are synthetic draws from the ground-truth Hoffmann law. The separate scripts/train_one.py runs a real transformer training loop and produces the same schema when pointed at a real corpus.",
        },
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, indent=2))
    print(f"Wrote {OUT_PATH}, {len(grid)} runs, fit alpha {fit['alpha']:.4f}, beta {fit['beta']:.4f}, E {fit['E']:.4f}.")


if __name__ == "__main__":
    main()
