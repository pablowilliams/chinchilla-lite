// Residuals scatter. For each run we show (params on log x axis, residual on
// linear y axis) with a visible y=0 reference line. The reference line is
// aria-hidden because the same information is in the per-point aria-labels
// and the Results table mirror.

import { CHART_MARGINS, el, clearChildren, logScale, linearScale, logTicks, linearTicks, xAxis, yAxis, gridLinesY } from "./svg-chart.js";
import { formatParams, formatLoss, formatTokens } from "./fit-math.js";

export function renderResidualsPlot(container, residuals, { width = 620, height = 320 } = {}) {
  clearChildren(container);

  const margin = CHART_MARGINS;
  const plotX0 = margin.left;
  const plotX1 = width - margin.right;
  const plotY0 = margin.top;
  const plotY1 = height - margin.bottom;

  const svg = el("svg", {
    class: "chart-svg chart-residuals",
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": "Residuals between observed final loss and the Hoffmann fit prediction. A reference line at zero shows perfect agreement.",
  });

  const nMin = Math.min(...residuals.map((r) => r.params));
  const nMax = Math.max(...residuals.map((r) => r.params));
  const rMax = Math.max(0.06, ...residuals.map((r) => Math.abs(r.residual)));
  const xScale = logScale([nMin / 1.2, nMax * 1.2], [plotX0, plotX1]);
  const yScale = linearScale([-rMax * 1.2, rMax * 1.2], [plotY1, plotY0]);

  const xTicks = logTicks(nMin / 1.2, nMax * 1.2);
  const yTicks = linearTicks(-rMax * 1.2, rMax * 1.2, 5);
  gridLinesY(svg, yScale, yTicks, plotX0, plotX1);
  xAxis(svg, xScale, xTicks, plotY1, { label: "Parameters N (log scale)", format: formatParams });
  yAxis(svg, yScale, yTicks, plotX0, { label: "Residual (observed minus predicted)", format: (v) => formatLoss(v, 2) });

  // Zero reference line.
  svg.appendChild(el("line", {
    x1: plotX0,
    x2: plotX1,
    y1: yScale(0),
    y2: yScale(0),
    class: "zero-line",
    "aria-hidden": "true",
  }));

  const points = el("g", { class: "points" });
  for (const r of residuals) {
    const cx = xScale(r.params);
    const cy = yScale(r.residual);
    const g = el("g", {
      class: "point",
      role: "graphics-symbol",
      "aria-roledescription": "residual point",
      tabindex: "0",
      "aria-label": `Run ${r.run_id}: ${formatParams(r.params)} params, ${formatTokens(r.tokens)}. Observed ${formatLoss(r.observed)}, predicted ${formatLoss(r.predicted)}, residual ${formatLoss(r.residual)}.`,
    });
    g.appendChild(el("circle", { cx, cy, r: 5, class: "residual-dot" }));
    // Vertical line from y=0 to the point, makes sign direction obvious.
    g.appendChild(el("line", { x1: cx, x2: cx, y1: yScale(0), y2: cy, class: "residual-stem", "aria-hidden": "true" }));
    points.appendChild(g);
  }
  svg.appendChild(points);

  container.appendChild(svg);
}
