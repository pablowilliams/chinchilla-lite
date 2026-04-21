// Per-run loss curves panel. Draws one polyline per run, each with a distinct
// dash pattern plus a distinct colour, so the panel is legible in monochrome
// as well (SC 1.4.1). Each polyline is focusable and announces the run's
// parameter count, token count, and final loss when focused.
//
// A hidden "sparkline table" mirror gives the same data in tabular form,
// listing run id, final loss, and a small ascii spark of the curve (n bars).

import { CHART_MARGINS, el, clearChildren, linearScale, logScale, logTicks, linearTicks, xAxis, yAxis, gridLinesY } from "./svg-chart.js";
import { formatParams, formatTokens, formatLoss } from "./fit-math.js";

const DASHES = [
  "",
  "6 4",
  "2 3",
  "10 3 2 3",
  "4 2 2 2",
  "8 2",
  "3 3",
  "12 3",
  "2 2",
];

export function renderLossCurves(container, runs, { width = 620, height = 360, selectedRunId = null } = {}) {
  clearChildren(container);

  const margin = CHART_MARGINS;
  const plotX0 = margin.left;
  const plotX1 = width - margin.right;
  const plotY0 = margin.top;
  const plotY1 = height - margin.bottom;

  const svg = el("svg", {
    class: "chart-svg chart-loss-curves",
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": "Training loss curves for every run, one line per configuration. Each line uses a different dash pattern so the chart reads without colour.",
  });

  // Scales: x is training steps (log so the early collapse is visible), y is loss.
  const allSteps = runs.flatMap((r) => r.steps);
  const allLosses = runs.flatMap((r) => r.losses);
  const sMin = Math.max(1, Math.min(...allSteps));
  const sMax = Math.max(...allSteps);
  const lMin = Math.max(0.1, Math.min(...allLosses));
  const lMax = Math.max(...allLosses);

  const xScale = logScale([sMin, sMax], [plotX0, plotX1]);
  const yScale = linearScale([lMin - 0.3, lMax + 0.3], [plotY1, plotY0]);

  const xTicks = logTicks(sMin, sMax);
  const yTicks = linearTicks(lMin - 0.3, lMax + 0.3, 5);

  gridLinesY(svg, yScale, yTicks, plotX0, plotX1);
  xAxis(svg, xScale, xTicks, plotY1, {
    label: "Training step (log scale)",
    format: (v) => v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(0)}K` : String(v),
  });
  yAxis(svg, yScale, yTicks, plotX0, { label: "Loss", format: (v) => formatLoss(v, 2) });

  const series = el("g", { class: "series" });
  runs.forEach((r, idx) => {
    const pts = r.steps.map((s, i) => `${xScale(Math.max(1, s)).toFixed(1)},${yScale(r.losses[i]).toFixed(1)}`).join(" ");
    const line = el("polyline", {
      points: pts,
      fill: "none",
      stroke: `var(--series-${idx % 9})`,
      "stroke-width": selectedRunId === r.run_id ? 3 : 1.8,
      "stroke-dasharray": DASHES[idx % DASHES.length],
      class: "loss-curve",
      role: "graphics-symbol",
      "aria-roledescription": "loss curve",
      tabindex: "0",
      "data-run": String(r.run_id),
      "aria-label": `Run ${r.run_id}: ${formatParams(r.params)} params, ${formatTokens(r.tokens)}. Final loss ${formatLoss(r.final_loss)}. ${r.steps.length} logged points from step ${r.steps[0]} to step ${r.steps[r.steps.length - 1]}.`,
    });
    if (selectedRunId === r.run_id) line.setAttribute("data-selected", "true");
    series.appendChild(line);
  });
  svg.appendChild(series);

  container.appendChild(svg);

  // Legend mapping dash pattern + colour to run.
  const legend = el("ul", { class: "legend legend--curves", role: "list" });
  runs.forEach((r, idx) => {
    const item = el("li", { class: "legend__item" });
    const swatch = el("svg", { class: "legend__swatch", width: 36, height: 10, "aria-hidden": "true" });
    swatch.appendChild(el("line", {
      x1: 0, x2: 36, y1: 5, y2: 5,
      stroke: `var(--series-${idx % 9})`,
      "stroke-width": 2,
      "stroke-dasharray": DASHES[idx % DASHES.length],
    }));
    item.appendChild(swatch);
    item.appendChild(el("span", {}, [`Run ${r.run_id} · ${formatParams(r.params)} · ${formatTokens(r.tokens)}`]));
    legend.appendChild(item);
  });
  container.appendChild(legend);
}
