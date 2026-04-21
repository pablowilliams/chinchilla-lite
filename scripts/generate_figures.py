"""Render static figures from data/grid.json for the research report.

The dashboard renders the same numbers interactively; the report cites
figures as static PNGs, so this script exports them at 300 dpi with matching
colour choices (emerald accent on near-black) and no em-dashes anywhere in
labels or titles. Figures are saved to figures/.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import matplotlib.pyplot as plt
import matplotlib as mpl
import numpy as np

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
GRID = json.loads((REPO / "data" / "grid.json").read_text())
OUT = REPO / "figures"
OUT.mkdir(exist_ok=True)

mpl.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 10,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.edgecolor": "#2B3142",
    "axes.labelcolor": "#1F2432",
    "xtick.color": "#1F2432",
    "ytick.color": "#1F2432",
    "figure.facecolor": "white",
    "axes.facecolor": "white",
    "savefig.dpi": 300,
    "savefig.bbox": "tight",
})

SERIES = ["#047857", "#1D4ED8", "#B45309", "#6D28D9", "#BE185D", "#B91C1C", "#0369A1", "#A16207", "#7C3AED"]


def hoffmann_loss(n, d, fit):
    return fit["E"] + fit["A"] / (n ** fit["alpha"]) + fit["B"] / (d ** fit["beta"])


def optimal_allocation(flops, fit):
    a, b = fit["alpha"], fit["beta"]
    G = (a * fit["A"]) / (b * fit["B"])
    n_opt = (G * flops ** b / 6 ** b) ** (1.0 / (a + b))
    d_opt = flops / (6.0 * n_opt)
    return n_opt, d_opt, hoffmann_loss(n_opt, d_opt, fit)


def fig_isoflop(runs):
    fig, ax = plt.subplots(figsize=(6.5, 4))
    tokens_unique = sorted(set(r["tokens"] for r in runs))
    shapes = ["o", "s", "^", "D", "P"]
    for i, t in enumerate(tokens_unique):
        pts = [r for r in runs if r["tokens"] == t]
        xs = [r["params"] for r in pts]
        ys = [r["final_loss"] for r in pts]
        ax.scatter(xs, ys, s=80, marker=shapes[i % len(shapes)],
                   facecolor=SERIES[i], edgecolor="#0B0D12", linewidth=1.2,
                   label=f"D = {t/1e6:.0f} M tokens")
    ax.set_xscale("log")
    ax.set_xlabel("Parameters N (log scale)")
    ax.set_ylabel("Final training loss")
    ax.set_title("IsoFLOP scatter over the nine-run grid")
    ax.grid(True, which="both", linestyle=":", alpha=0.3)
    ax.legend(frameon=False, loc="upper right", fontsize=8)
    fig.savefig(OUT / "fig_isoflop.png")
    plt.close(fig)


def fig_contour(fit):
    fig, ax = plt.subplots(figsize=(6.5, 4))
    Ns = np.logspace(5.7, 9.3, 120)
    Ds = np.logspace(6.7, 11.3, 120)
    Ngrid, Dgrid = np.meshgrid(Ns, Ds)
    Lgrid = hoffmann_loss(Ngrid, Dgrid, fit)
    cs = ax.contourf(Ngrid, Dgrid, Lgrid, levels=16, cmap="viridis")
    fig.colorbar(cs, ax=ax, label="Predicted loss")

    # Frontier.
    flops = np.logspace(19, 22, 40)
    ns = []
    ds = []
    for c in flops:
        n, d, _ = optimal_allocation(c, fit)
        ns.append(n)
        ds.append(d)
    ax.plot(ns, ds, color="#F5F5F4", lw=2.0, label="Compute-optimal frontier")
    ax.plot(ns, ds, color="#047857", lw=1.0, linestyle="--")
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xlabel("Parameters N (log scale)")
    ax.set_ylabel("Tokens D (log scale)")
    ax.set_title("Loss surface with compute-optimal frontier overlaid")
    ax.legend(frameon=False, loc="upper left", fontsize=8)
    fig.savefig(OUT / "fig_contour.png")
    plt.close(fig)


def fig_curves(runs):
    fig, ax = plt.subplots(figsize=(6.5, 4))
    for i, r in enumerate(runs):
        ax.plot(r["steps"], r["losses"], color=SERIES[i % len(SERIES)],
                lw=1.4, label=f"Run {r['run_id']}")
    ax.set_xscale("log")
    ax.set_xlabel("Training step (log scale)")
    ax.set_ylabel("Loss")
    ax.set_title("Per-run training loss curves")
    ax.grid(True, which="both", linestyle=":", alpha=0.3)
    ax.legend(frameon=False, ncol=3, fontsize=7, loc="upper right")
    fig.savefig(OUT / "fig_curves.png")
    plt.close(fig)


def fig_residuals(residuals):
    fig, ax = plt.subplots(figsize=(6.5, 3.4))
    xs = [r["params"] for r in residuals]
    ys = [r["residual"] for r in residuals]
    ax.axhline(0, color="#2B3142", lw=1.0, linestyle="--")
    ax.scatter(xs, ys, s=70, facecolor="#047857", edgecolor="#0B0D12", linewidth=1.0)
    for r in residuals:
        ax.vlines(r["params"], 0, r["residual"], color="#047857", alpha=0.4, lw=1.0)
    ax.set_xscale("log")
    ax.set_xlabel("Parameters N (log scale)")
    ax.set_ylabel("Residual (observed minus predicted)")
    ax.set_title("Fit residuals across the nine-run grid")
    fig.savefig(OUT / "fig_residuals.png")
    plt.close(fig)


def fig_budget_sweep(fit):
    fig, axes = plt.subplots(1, 2, figsize=(7.5, 3.2))
    flops = np.logspace(19, 22, 60)
    ns, ds, ls = zip(*[optimal_allocation(c, fit) for c in flops])
    axes[0].loglog(flops, ns, color=SERIES[0], lw=1.8, label="N_opt")
    axes[0].loglog(flops, ds, color=SERIES[1], lw=1.8, label="D_opt")
    axes[0].set_xlabel("Compute budget C (FLOPs)")
    axes[0].set_ylabel("Optimal count (log scale)")
    axes[0].set_title("Optimal allocation vs budget")
    axes[0].legend(frameon=False, fontsize=8)
    axes[0].grid(True, which="both", linestyle=":", alpha=0.3)

    axes[1].semilogx(flops, ls, color=SERIES[2], lw=1.8)
    axes[1].set_xlabel("Compute budget C (FLOPs)")
    axes[1].set_ylabel("Predicted loss at optimum")
    axes[1].set_title("Best attainable loss vs budget")
    axes[1].grid(True, which="both", linestyle=":", alpha=0.3)
    fig.savefig(OUT / "fig_budget_sweep.png")
    plt.close(fig)


def fig_coefficient_intervals(fit, intervals):
    fig, ax = plt.subplots(figsize=(6.5, 2.8))
    keys = ["alpha", "beta", "E"]
    y_pos = np.arange(len(keys))
    for i, k in enumerate(keys):
        lo = intervals[k]["lo5"]
        med = intervals[k]["med"]
        hi = intervals[k]["hi95"]
        ax.errorbar([med], [i], xerr=[[med - lo], [hi - med]], fmt="o",
                    color="#047857", ecolor="#1F2432", capsize=4, lw=1.5, markersize=7)
        ax.plot([fit[k]], [i], marker="x", color="#B91C1C", markersize=10, label=None)
    ax.set_yticks(y_pos)
    ax.set_yticklabels(keys)
    ax.set_xlabel("Coefficient value")
    ax.set_title("Bootstrap 90 percent intervals (median and 5 to 95 percentile)")
    fig.savefig(OUT / "fig_intervals.png")
    plt.close(fig)


def main():
    runs = GRID["runs"]
    fit = GRID["fit"]
    residuals = GRID["residuals"]
    intervals = GRID["intervals"]

    fig_isoflop(runs)
    fig_contour(fit)
    fig_curves(runs)
    fig_residuals(residuals)
    fig_budget_sweep(fit)
    fig_coefficient_intervals(fit, intervals)
    print(f"Wrote 6 figures to {OUT}")


if __name__ == "__main__":
    main()
