// Entry point for the Chinchilla Lite dashboard. Loads the pre-computed grid
// from data/grid.json, hands the payload to each panel module, wires the
// budget slider to the IsoFLOP overlay, and persists state via the URL hash.
//
// The page is deliberately zero-config: every figure, table, and KPI updates
// from the same payload so a user running scripts/train_one.py or
// scripts/generate_grid.py will see the dashboard reflect their run without
// code changes.

import { initLiveRegions, announce, alert as liveAlert } from "./live-region.js";
import { initThemeToggle } from "./theme.js";
import { initTabs } from "./tabs.js";
import { ProgressReporter } from "./progress.js";
import { loadGrid } from "./data-loader.js";
import { renderIsoflopScatter } from "./isoflop-scatter.js";
import { renderContourPlot } from "./contour-plot.js";
import { renderBudgetSlider } from "./budget-slider.js";
import { renderLossCurves } from "./loss-curves.js";
import { renderRunsTable } from "./runs-table.js";
import { renderResidualsPlot } from "./residuals-plot.js";
import { readHash, writeHash } from "./hash-state.js";
import { formatFlops, formatParams, formatTokens, formatLoss, rSquaredLog } from "./fit-math.js";

const state = {
  grid: null,
  selectedRunId: null,
  logFlops: 20.5,
  activeTab: "tab-scatter",
};

async function main() {
  initLiveRegions();
  initThemeToggle(document.getElementById("theme-toggle"));
  const tabs = initTabs(document.getElementById("panel-tabs-root"));

  const progress = new ProgressReporter({
    progressEl: document.getElementById("load-progress"),
    meterEl: document.getElementById("load-meter"),
  });
  progress.set({ loaded: 0, total: 100, label: "Grid load" });

  let grid;
  try {
    progress.set({ loaded: 30, total: 100, label: "Grid load" });
    grid = await loadGrid();
    progress.set({ loaded: 100, total: 100, label: "Grid load" });
    progress.complete("Grid ready.");
  } catch (err) {
    liveAlert(`Error loading grid: ${err.message}`);
    document.getElementById("load-meter").textContent = `Error: ${err.message}`;
    return;
  }
  state.grid = grid;

  applyInitialHashState(tabs);

  renderHeader(grid);
  renderAll();
  wireControls(tabs);

  // Hash state is written on every change so reloads resume where the user
  // left off — matches the attention-lens pattern for parity.
  window.addEventListener("hashchange", () => {
    const hash = readHash();
    if (hash && hash.tab && hash.tab !== state.activeTab) {
      state.activeTab = hash.tab;
      tabs.activate(hash.tab);
    }
  });
}

function renderHeader(grid) {
  const { fit, intervals } = grid;
  document.getElementById("summary-alpha").textContent = fit.alpha.toFixed(3);
  document.getElementById("summary-beta").textContent = fit.beta.toFixed(3);
  document.getElementById("summary-E").textContent = fit.E.toFixed(3);
  document.getElementById("summary-r2").textContent = rSquaredLog(grid.runs, fit).toFixed(4);
  document.getElementById("summary-alpha-ci").textContent = `${intervals.alpha.lo5.toFixed(3)} to ${intervals.alpha.hi95.toFixed(3)}`;
  document.getElementById("summary-beta-ci").textContent = `${intervals.beta.lo5.toFixed(3)} to ${intervals.beta.hi95.toFixed(3)}`;
  document.getElementById("summary-source").textContent = grid.meta.source.replace(/_/g, " ");
}

function renderAll() {
  const grid = state.grid;
  renderIsoflopScatter(document.getElementById("panel-scatter"), grid.runs, {
    selectedRunId: state.selectedRunId,
    onSelect: (id) => {
      state.selectedRunId = id;
      announce(`Selected run ${id}.`);
      renderIsoflopScatter(document.getElementById("panel-scatter"), grid.runs, {
        selectedRunId: id,
        onSelect: (nid) => {
          state.selectedRunId = nid;
          renderAll();
          writeHash({ tab: state.activeTab, run: nid, logFlops: state.logFlops });
        },
      });
      renderLossCurves(document.getElementById("panel-curves"), grid.runs, { selectedRunId: id });
      writeHash({ tab: state.activeTab, run: id, logFlops: state.logFlops });
    },
  });

  renderContourPlot(document.getElementById("panel-contour"), grid.fit);

  renderBudgetSlider(document.getElementById("panel-slider"), grid.fit, grid.presets, {
    initialLogFlops: state.logFlops,
    onChange: ({ logFlops }) => {
      state.logFlops = logFlops;
      writeHash({ tab: state.activeTab, run: state.selectedRunId, logFlops });
    },
  });

  renderLossCurves(document.getElementById("panel-curves"), grid.runs, { selectedRunId: state.selectedRunId });
  renderRunsTable(document.getElementById("panel-table"), grid.runs, grid.residuals);
  renderResidualsPlot(document.getElementById("panel-residuals"), grid.residuals);
}

function wireControls(tabs) {
  tabs.addEventListener("tabchange", (event) => {
    state.activeTab = event.detail.tabId;
    writeHash({ tab: state.activeTab, run: state.selectedRunId, logFlops: state.logFlops });
  });

  const exportBtn = document.getElementById("export-json");
  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.grid, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "chinchilla-lite-grid.json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      announce("Grid exported as JSON.");
    });
  }
}

function applyInitialHashState(tabs) {
  const hash = readHash();
  if (!hash) return;
  if (hash.tab) {
    state.activeTab = hash.tab;
    tabs.activate(hash.tab);
  }
  if (typeof hash.run === "number" && Number.isFinite(hash.run)) {
    state.selectedRunId = hash.run;
  }
  if (typeof hash.logFlops === "number" && Number.isFinite(hash.logFlops)) {
    state.logFlops = Math.min(22, Math.max(19, hash.logFlops));
  }
}

// Expose the formatters for the inline template rendering in index.html.
window.__chinchilla__ = { formatFlops, formatParams, formatTokens, formatLoss };

document.addEventListener("DOMContentLoaded", () => {
  main().catch((err) => {
    console.error(err);
    liveAlert(`Error: ${err.message}`);
  });
});
