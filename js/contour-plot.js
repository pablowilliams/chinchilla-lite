// Loss contour plot. Renders a canvas-based colour field of predicted loss over
// the (N, D) plane, with the compute-optimal frontier overlaid as an SVG line
// so it stays crisp. A data-table fallback lets screen-reader users read the
// same numbers as a structured grid (SC 1.1.1 complex image).

import { el } from "./svg-chart.js";
import { hoffmannLoss, optimalAllocation, formatLoss, formatParams, formatTokens } from "./fit-math.js";

export function renderContourPlot(container, fit, { width = 620, height = 360, flopsMin = 1e19, flopsMax = 1e22, nMin = 5e5, nMax = 5e8, dMin = 5e6, dMax = 1e10 } = {}) {
  container.innerHTML = "";

  const margin = { top: 24, right: 28, bottom: 40, left: 64 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  // Build the canvas pixel field. We pick a coarse grid (60 by 60) then scale
  // via imageSmoothingDisabled for a crisp mosaic. Each pixel is a predicted
  // loss value at (N, D).
  const gridN = 80;
  const gridD = 80;
  const canvas = document.createElement("canvas");
  canvas.className = "chart-canvas chart-contour__canvas";
  canvas.width = gridN;
  canvas.height = gridD;
  canvas.style.width = `${plotW}px`;
  canvas.style.height = `${plotH}px`;
  canvas.setAttribute("role", "img");
  canvas.id = "contour-canvas";
  canvas.setAttribute("aria-label",
    `Predicted loss surface over parameter counts from ${formatParams(nMin)} to ${formatParams(nMax)} and token counts from ${formatTokens(dMin)} to ${formatTokens(dMax)}. Stronger green shading indicates lower predicted loss. A tabular mirror follows below for non-visual readers.`);
  canvas.setAttribute("aria-describedby", "contour-mirror-caption");

  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(gridN, gridD);

  const logN0 = Math.log10(nMin);
  const logN1 = Math.log10(nMax);
  const logD0 = Math.log10(dMin);
  const logD1 = Math.log10(dMax);

  // First pass: compute the loss field so we can normalise the colour range.
  const field = new Float32Array(gridN * gridD);
  let lo = Infinity; let hi = -Infinity;
  for (let j = 0; j < gridD; j += 1) {
    const d = Math.pow(10, logD0 + ((gridD - 1 - j) / (gridD - 1)) * (logD1 - logD0));
    for (let i = 0; i < gridN; i += 1) {
      const n = Math.pow(10, logN0 + (i / (gridN - 1)) * (logN1 - logN0));
      const L = hoffmannLoss(n, d, fit);
      field[j * gridN + i] = L;
      if (L < lo) lo = L;
      if (L > hi) hi = L;
    }
  }

  // Second pass: fill pixels with a monotone ramp from surface to accent.
  // We stay greyscale-compatible by mapping low to dark, high to light so the
  // ramp still reads on a printed-out page.
  const root = getComputedStyle(document.documentElement);
  const cStart = parseColor(root.getPropertyValue("--heatmap-start").trim() || "#0B0D12");
  const cEnd = parseColor(root.getPropertyValue("--heatmap-end").trim() || "#34D399");

  for (let j = 0; j < gridD; j += 1) {
    for (let i = 0; i < gridN; i += 1) {
      const L = field[j * gridN + i];
      const t = hi > lo ? 1 - (L - lo) / (hi - lo) : 0.5; // invert: low loss = strong
      const r = Math.round(cStart[0] + (cEnd[0] - cStart[0]) * t);
      const g = Math.round(cStart[1] + (cEnd[1] - cStart[1]) * t);
      const b = Math.round(cStart[2] + (cEnd[2] - cStart[2]) * t);
      const idx = (j * gridN + i) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const wrap = el("div", { class: "chart-contour" });
  const inner = el("div", { class: "chart-contour__stack" });
  inner.appendChild(canvas);

  // SVG overlay for axes and the optimal-compute frontier line.
  // The overlay duplicates information already conveyed through the canvas
  // aria-label and the tabular mirror, so it is marked decorative.
  const svg = el("svg", {
    class: "chart-svg chart-contour__overlay",
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    "aria-hidden": "true",
    focusable: "false",
  });

  const xToSvg = (log10N) => margin.left + ((log10N - logN0) / (logN1 - logN0)) * plotW;
  const yToSvg = (log10D) => margin.top + (1 - (log10D - logD0) / (logD1 - logD0)) * plotH;

  // Axes.
  const axisX = el("g", { class: "axis axis--x", transform: `translate(0, ${margin.top + plotH})` });
  axisX.appendChild(el("line", { x1: margin.left, x2: margin.left + plotW, y1: 0, y2: 0 }));
  for (let e = Math.ceil(logN0); e <= Math.floor(logN1); e += 1) {
    const x = xToSvg(e);
    axisX.appendChild(el("line", { x1: x, x2: x, y1: 0, y2: 4 }));
    axisX.appendChild(el("text", { x, y: 16, "text-anchor": "middle" }, [formatParams(Math.pow(10, e))]));
  }
  axisX.appendChild(el("text", { class: "label", x: margin.left + plotW / 2, y: 32, "text-anchor": "middle" }, ["Parameters N (log scale)"]));
  svg.appendChild(axisX);

  const axisY = el("g", { class: "axis axis--y", transform: `translate(${margin.left}, 0)` });
  axisY.appendChild(el("line", { x1: 0, x2: 0, y1: margin.top, y2: margin.top + plotH }));
  for (let e = Math.ceil(logD0); e <= Math.floor(logD1); e += 1) {
    const y = yToSvg(e);
    axisY.appendChild(el("line", { x1: 0, x2: -4, y1: y, y2: y }));
    axisY.appendChild(el("text", { x: -8, y: y + 3, "text-anchor": "end" }, [formatTokens(Math.pow(10, e))]));
  }
  axisY.appendChild(el("text", { class: "label", x: -52, y: margin.top + plotH / 2, "text-anchor": "middle", transform: `rotate(-90 ${-52} ${margin.top + plotH / 2})` }, ["Tokens D (log scale)"]));
  svg.appendChild(axisY);

  // Compute-optimal frontier: plot the optimal (N_opt, D_opt) as flops varies.
  const frontier = [];
  const steps = 60;
  for (let s = 0; s <= steps; s += 1) {
    const lf = Math.log10(flopsMin) + (s / steps) * (Math.log10(flopsMax) - Math.log10(flopsMin));
    const flops = Math.pow(10, lf);
    const { nOpt, dOpt } = optimalAllocation(flops, fit);
    if (nOpt <= 0 || dOpt <= 0) continue;
    const x = xToSvg(Math.log10(nOpt));
    const y = yToSvg(Math.log10(dOpt));
    frontier.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  svg.appendChild(el("polyline", {
    points: frontier.join(" "),
    class: "frontier",
    fill: "none",
    "stroke-width": 2.5,
  }));

  // Frontier endpoints.
  svg.appendChild(el("text", {
    class: "frontier-label",
    x: xToSvg(Math.log10(optimalAllocation(flopsMin, fit).nOpt)) + 4,
    y: yToSvg(Math.log10(optimalAllocation(flopsMin, fit).dOpt)) - 4,
  }, ["1e19 FLOPs"]));
  svg.appendChild(el("text", {
    class: "frontier-label",
    x: xToSvg(Math.log10(optimalAllocation(flopsMax, fit).nOpt)) - 60,
    y: yToSvg(Math.log10(optimalAllocation(flopsMax, fit).dOpt)) - 6,
  }, ["1e22 FLOPs"]));

  inner.appendChild(svg);
  wrap.appendChild(inner);

  // Tabular mirror: coarse 5 by 5 grid of the field so AT users can read it.
  const mirrorN = 5;
  const mirrorD = 5;
  const table = el("table", { class: "chart-table", id: "contour-mirror", "aria-labelledby": "contour-mirror-caption" });
  const caption = el("caption", { id: "contour-mirror-caption" }, ["Loss contour mirror — predicted loss at a 5 by 5 log-spaced grid of parameter and token counts."]);
  table.appendChild(caption);
  const headRow = el("tr", {}, [el("th", { scope: "col" }, ["N \\ D"])]);
  for (let i = 0; i < mirrorD; i += 1) {
    const d = Math.pow(10, logD0 + (i / (mirrorD - 1)) * (logD1 - logD0));
    headRow.appendChild(el("th", { scope: "col" }, [formatTokens(d)]));
  }
  const thead = el("thead", {}, [headRow]);
  const tbody = el("tbody");
  for (let j = 0; j < mirrorN; j += 1) {
    const n = Math.pow(10, logN0 + (j / (mirrorN - 1)) * (logN1 - logN0));
    const tr = el("tr", {}, [el("th", { scope: "row" }, [formatParams(n)])]);
    for (let i = 0; i < mirrorD; i += 1) {
      const d = Math.pow(10, logD0 + (i / (mirrorD - 1)) * (logD1 - logD0));
      tr.appendChild(el("td", {}, [formatLoss(hoffmannLoss(n, d, fit), 2)]));
    }
    tbody.appendChild(tr);
  }
  table.appendChild(thead);
  table.appendChild(tbody);
  wrap.appendChild(table);
  container.appendChild(wrap);
}

function parseColor(hex) {
  const h = hex.replace("#", "");
  if (h.length === 3) {
    return [
      parseInt(h[0] + h[0], 16),
      parseInt(h[1] + h[1], 16),
      parseInt(h[2] + h[2], 16),
    ];
  }
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}
