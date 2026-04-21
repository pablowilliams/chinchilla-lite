import { describe, it, expect } from "vitest";
import {
  hoffmannLoss,
  optimalAllocation,
  tokenRatio,
  formatFlops,
  formatParams,
  formatTokens,
  formatLoss,
  residuals,
  rSquaredLog,
} from "../js/fit-math.js";

const FIT = { E: 1.70, A: 406.4, alpha: 0.34, B: 410.7, beta: 0.28 };

describe("hoffmannLoss", () => {
  it("is monotone decreasing in N with D held constant", () => {
    const D = 1e8;
    const l1 = hoffmannLoss(1e6, D, FIT);
    const l2 = hoffmannLoss(1e7, D, FIT);
    const l3 = hoffmannLoss(1e8, D, FIT);
    expect(l1).toBeGreaterThan(l2);
    expect(l2).toBeGreaterThan(l3);
  });

  it("is monotone decreasing in D with N held constant", () => {
    const N = 1e7;
    const l1 = hoffmannLoss(N, 1e7, FIT);
    const l2 = hoffmannLoss(N, 1e8, FIT);
    const l3 = hoffmannLoss(N, 1e9, FIT);
    expect(l1).toBeGreaterThan(l2);
    expect(l2).toBeGreaterThan(l3);
  });

  it("converges to the irreducible loss E as N, D go to infinity", () => {
    const big = hoffmannLoss(1e30, 1e30, FIT);
    expect(Math.abs(big - FIT.E)).toBeLessThan(1e-5);
  });
});

describe("optimalAllocation", () => {
  it("satisfies the FLOPs constraint 6 * N * D = C", () => {
    const flops = 1e21;
    const { nOpt, dOpt } = optimalAllocation(flops, FIT);
    expect(Math.abs(6 * nOpt * dOpt - flops) / flops).toBeLessThan(1e-9);
  });

  it("places alpha * A / N^alpha equal to beta * B / D^beta at the optimum", () => {
    const { nOpt, dOpt } = optimalAllocation(1e21, FIT);
    const marginalN = FIT.alpha * FIT.A / Math.pow(nOpt, FIT.alpha);
    const marginalD = FIT.beta * FIT.B / Math.pow(dOpt, FIT.beta);
    expect(Math.abs(marginalN - marginalD) / marginalN).toBeLessThan(1e-6);
  });

  it("scales N and D with the expected power of the budget", () => {
    const a = optimalAllocation(1e20, FIT);
    const b = optimalAllocation(1e21, FIT);
    const scale = b.flops / a.flops;
    const expectedN = Math.pow(scale, FIT.beta / (FIT.alpha + FIT.beta));
    const expectedD = Math.pow(scale, FIT.alpha / (FIT.alpha + FIT.beta));
    expect(Math.abs(b.nOpt / a.nOpt - expectedN) / expectedN).toBeLessThan(1e-6);
    expect(Math.abs(b.dOpt / a.dOpt - expectedD) / expectedD).toBeLessThan(1e-6);
  });
});

describe("tokenRatio", () => {
  it("scales with C^((alpha - beta) / (alpha + beta))", () => {
    // With alpha > beta, the optimal D/N ratio grows as the FLOP budget
    // increases, because tokens become more valuable relative to parameters.
    const r1 = tokenRatio(FIT, 1e20);
    const r2 = tokenRatio(FIT, 1e21);
    const expectedScale = Math.pow(10, (FIT.alpha - FIT.beta) / (FIT.alpha + FIT.beta));
    expect(Math.abs(r2 / r1 - expectedScale) / expectedScale).toBeLessThan(1e-6);
  });
  it("is positive and finite for any positive budget", () => {
    expect(tokenRatio(FIT, 1e18)).toBeGreaterThan(0);
    expect(tokenRatio(FIT, 1e22)).toBeGreaterThan(0);
    expect(Number.isFinite(tokenRatio(FIT, 1e22))).toBe(true);
  });
});

describe("formatters", () => {
  it("formats FLOPs as a one-decimal mantissa with explicit exponent", () => {
    expect(formatFlops(1e21)).toBe("1.0e+21 FLOPs");
    expect(formatFlops(3.2e20)).toBe("3.2e+20 FLOPs");
    expect(formatFlops(0)).toBe("0 FLOPs");
  });

  it("formats params with B/M/K suffixes", () => {
    expect(formatParams(1.3e9)).toBe("1.30B");
    expect(formatParams(4.8e6)).toBe("4.80M");
    expect(formatParams(2500)).toBe("2.5K");
    expect(formatParams(42)).toBe("42");
  });

  it("formats tokens with T/B/M suffixes", () => {
    expect(formatTokens(1.4e12)).toBe("1.40T tokens");
    expect(formatTokens(1e9)).toBe("1.00B tokens");
    expect(formatTokens(1e7)).toBe("10.0M tokens");
  });

  it("formats loss with configurable digits", () => {
    expect(formatLoss(1.9999, 2)).toBe("2.00");
    expect(formatLoss(Number.NaN)).toBe("n/a");
  });
});

describe("residuals + R squared", () => {
  const runs = [
    { run_id: 0, params: 1e6, tokens: 1e7, final_loss: hoffmannLoss(1e6, 1e7, FIT) },
    { run_id: 1, params: 1e7, tokens: 1e8, final_loss: hoffmannLoss(1e7, 1e8, FIT) },
    { run_id: 2, params: 1e8, tokens: 1e9, final_loss: hoffmannLoss(1e8, 1e9, FIT) },
  ];

  it("returns zero residuals when the runs come from the fit itself", () => {
    const res = residuals(runs, FIT);
    for (const r of res) expect(Math.abs(r.residual)).toBeLessThan(1e-10);
  });

  it("has R squared of 1 when observed matches prediction exactly", () => {
    expect(rSquaredLog(runs, FIT)).toBeCloseTo(1, 9);
  });

  it("drops R squared below 1 when noise is injected", () => {
    const noisy = runs.map((r) => ({ ...r, final_loss: r.final_loss + 0.2 }));
    expect(rSquaredLog(noisy, FIT)).toBeLessThan(1);
  });
});
