// Numerical parity between the Python generator's fit (A, alpha, B, beta, E)
// and the JavaScript Hoffmann implementation. If either one drifts the fit
// reported on the page disagrees with the fit used to simulate the runs, and
// the dashboard would quietly mis-locate the compute-optimal frontier. The
// tolerance is 1e-3 on predicted loss across the nine runs.

import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { hoffmannLoss, optimalAllocation } from "../js/fit-math.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const GRID_PATH = resolve(__dirname, "..", "data", "grid.json");

describe("python/js fit parity", () => {
  if (!existsSync(GRID_PATH)) {
    it.skip("skipped because data/grid.json has not been generated yet", () => {});
    return;
  }

  const grid = JSON.parse(readFileSync(GRID_PATH, "utf8"));

  it("uses the expected schema version", () => {
    expect(grid.schema).toBe("chinchilla-lite.grid.v1");
  });

  it("reproduces Python residuals within 1e-6 from the same fit", () => {
    for (const r of grid.residuals) {
      const jsPred = hoffmannLoss(r.params, r.tokens, grid.fit);
      expect(Math.abs(jsPred - r.predicted)).toBeLessThan(1e-6);
    }
  });

  it("matches Python presets for optimal N, D, loss within 1e-3", () => {
    for (const p of grid.presets) {
      const { nOpt, dOpt, lossOpt } = optimalAllocation(p.flops, grid.fit);
      expect(Math.abs(nOpt / p.n_opt - 1)).toBeLessThan(1e-3);
      expect(Math.abs(dOpt / p.d_opt - 1)).toBeLessThan(1e-3);
      expect(Math.abs(lossOpt - p.loss_opt)).toBeLessThan(1e-3);
    }
  });
});
