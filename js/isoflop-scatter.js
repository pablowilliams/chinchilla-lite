// IsoFLOP scatter panel. Plots every run with N on the x axis (log) and final
// loss on the y axis (linear), grouping by token budget with distinct SVG
// marker shapes so colour is never the only channel that distinguishes series.
//
// Accessibility:
//   - Each point is a <g> with role="graphics-symbol" and aria-label carrying
//     the full run description, so any AT can reach it with arrow keys.
//   - The SVG root is role="img" with an aria-labelledby pointing at a visible
//     caption and aria-describedby pointing at a short narrative summary.
//   - A hidden <table> mirror is rendered after the SVG so screen-reader users
//     who prefer tabular form can toggle to it (SC 1.1.1 equivalent alternative).

import {
  CHART_MARGINS, el, clearChildren, logScale, linearScale,
  logTicks, linearTicks, xAxis, yAxis, gridLinesY, markerShape,
} from "./svg-chart.js";
import { uniqueTokens } from "./data-loader.js";
import { formatParams, formatTokens, formatLoss, formatFlops } from "./fit-math.js";

export function renderIsoflopScatter(container, runs, { width = 620, height = 360, selectedRunId = null, onSelect = () => {} } = {}) {
  clearChildren(container);

  const svg = el("svg", {
    class: "chart-svg chart-isoflop",
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    tabindex: "0",
    "aria-labelledby": "isoflop-title",
    "aria-describedby": "isoflop-desc",
  });

  const margin = CHART_MARGINS;
  const plotX0 = margin.left;
  const plotX1 = width - margin.right;
  const plotY0 = margin.top;
  const plotY1 = height - margin.bottom;

  const nMin = Math.min(...runs.map((r) => r.params));
  const nMax = Math.max(...runs.map((r) => r.params));
  const lMin = Math.min(...runs.map((r) => r.final_loss));
  const lMax = Math.max(...runs.map((r) => r.final_loss));
  const xScale = logScale([nMin / 1.2, nMax * 1.2], [plotX0, plotX1]);
  const yScale = linearScale([Math.max(lMin - 0.3, 0), lMax + 0.3], [plotY1, plotY0]);

  const xTicks = logTicks(nMin / 1.2, nMax * 1.2);
  const yTicks = linearTicks(Math.max(lMin - 0.3, 0), lMax + 0.3, 5);
  gridLinesY(svg, yScale, yTicks, plotX0, plotX1);
  xAxis(svg, xScale, xTicks, plotY1, { label: "Parameters N (log scale)", format: formatParams });
  yAxis(svg, yScale, yTicks, plotX0, { label: "Final loss", format: (v) => formatLoss(v, 2) });

  const tokens = uniqueTokens(runs);
  const tokenIndex = new Map(tokens.map((t, i) => [t, i]));

  const pointsGroup = el("g", { class: "points" });
  for (const r of runs) {
    const cx = xScale(r.params);
    const cy = yScale(r.final_loss);
    const shapeIdx = tokenIndex.get(r.tokens);
    const fill = `var(--series-${shapeIdx})`;
    const g = el("g", {
      class: "point",
      role: "graphics-symbol",
      "aria-roledescription": "data point",
      tabindex: "0",
      "data-run": String(r.run_id),
      "aria-label": `Run ${r.run_id}: ${formatParams(r.params)} params trained on ${formatTokens(r.tokens)}, compute ${formatFlops(r.flops)}, final loss ${formatLoss(r.final_loss)}.`,
    });
    if (selectedRunId === r.run_id) g.setAttribute("data-selected", "true");
    g.appendChild(markerShape(shapeIdx, cx, cy, 6.5, fill));
    g.addEventListener("click", () => onSelect(r.run_id));
    g.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onSelect(r.run_id);
      }
    });
    pointsGroup.appendChild(g);
  }
  svg.appendChild(pointsGroup);

  container.appendChild(svg);

  // Legend mapping token-count to shape+colour (not colour alone).
  const legend = el("ul", { class: "legend", role: "list" });
  for (const [i, t] of tokens.entries()) {
    const item = el("li", { class: "legend__item" });
    const swatch = el("svg", { class: "legend__swatch", width: 20, height: 20, "aria-hidden": "true" });
    swatch.appendChild(markerShape(i, 10, 10, 7, `var(--series-${i})`));
    item.appendChild(swatch);
    item.appendChild(el("span", {}, [`${formatTokens(t)}`]));
    legend.appendChild(item);
  }
  container.appendChild(legend);

  // Data-table mirror for non-visual access (SC 1.1.1 alternative).
  const table = el("table", { class: "chart-table", "aria-label": "IsoFLOP scatter, tabular mirror" });
  const thead = el("thead", {}, [
    el("tr", {}, [
      el("th", { scope: "col" }, ["Run"]),
      el("th", { scope: "col" }, ["Parameters"]),
      el("th", { scope: "col" }, ["Tokens"]),
      el("th", { scope: "col" }, ["Compute (FLOPs)"]),
      el("th", { scope: "col" }, ["Final loss"]),
    ]),
  ]);
  const tbody = el("tbody");
  for (const r of runs) {
    tbody.appendChild(el("tr", { "data-run": String(r.run_id) }, [
      el("th", { scope: "row" }, [String(r.run_id)]),
      el("td", {}, [formatParams(r.params)]),
      el("td", {}, [formatTokens(r.tokens)]),
      el("td", {}, [formatFlops(r.flops)]),
      el("td", {}, [formatLoss(r.final_loss)]),
    ]));
  }
  table.appendChild(thead);
  table.appendChild(tbody);
  container.appendChild(table);
}
