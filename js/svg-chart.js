// Small SVG primitive helpers for scatter and line charts. Keeping them in
// one place means every panel uses the same margins, axis style, and focus
// affordances, which is what the accessibility checklist demands.

export const CHART_MARGINS = { top: 24, right: 28, bottom: 40, left: 56 };

export function svgNS() { return "http://www.w3.org/2000/svg"; }

export function el(name, attrs = {}, children = []) {
  const node = document.createElementNS(svgNS(), name);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child == null) continue;
    if (typeof child === "string") node.appendChild(document.createTextNode(child));
    else node.appendChild(child);
  }
  return node;
}

export function clearChildren(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function linearScale(domain, range) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0;
  return (x) => {
    if (span === 0) return (r0 + r1) / 2;
    return r0 + ((x - d0) / span) * (r1 - r0);
  };
}

export function logScale(domain, range) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const ld0 = Math.log10(d0);
  const ld1 = Math.log10(d1);
  const span = ld1 - ld0;
  return (x) => {
    if (x <= 0) return r0;
    if (span === 0) return (r0 + r1) / 2;
    return r0 + ((Math.log10(x) - ld0) / span) * (r1 - r0);
  };
}

// Generate pleasant log10 tick locations between d0 and d1 inclusive.
export function logTicks(d0, d1) {
  const ticks = [];
  const start = Math.floor(Math.log10(d0));
  const end = Math.ceil(Math.log10(d1));
  for (let e = start; e <= end; e += 1) {
    const val = Math.pow(10, e);
    if (val >= d0 * 0.99 && val <= d1 * 1.01) ticks.push(val);
  }
  return ticks;
}

// Linear ticks, pleasant step sizes.
export function linearTicks(d0, d1, count = 6) {
  const span = d1 - d0;
  if (span === 0) return [d0];
  const rawStep = span / count;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  let step;
  if (normalized < 1.5) step = magnitude;
  else if (normalized < 3) step = 2 * magnitude;
  else if (normalized < 7) step = 5 * magnitude;
  else step = 10 * magnitude;
  const start = Math.ceil(d0 / step) * step;
  const ticks = [];
  for (let v = start; v <= d1 + 1e-12; v += step) ticks.push(v);
  return ticks;
}

export function xAxis(svg, scale, ticks, y, { label, format }) {
  const group = el("g", { class: "axis axis--x", transform: `translate(0, ${y})` });
  group.appendChild(el("line", { x1: scale(ticks[0]), x2: scale(ticks[ticks.length - 1]), y1: 0, y2: 0 }));
  for (const t of ticks) {
    const x = scale(t);
    group.appendChild(el("line", { x1: x, x2: x, y1: 0, y2: 4 }));
    const text = el("text", { x, y: 16, "text-anchor": "middle" }, [format ? format(t) : String(t)]);
    group.appendChild(text);
  }
  if (label) {
    const xMid = (scale(ticks[0]) + scale(ticks[ticks.length - 1])) / 2;
    const title = el("text", { class: "label", x: xMid, y: 32, "text-anchor": "middle" }, [label]);
    group.appendChild(title);
  }
  svg.appendChild(group);
}

export function yAxis(svg, scale, ticks, x, { label, format }) {
  const group = el("g", { class: "axis axis--y", transform: `translate(${x}, 0)` });
  group.appendChild(el("line", { x1: 0, x2: 0, y1: scale(ticks[0]), y2: scale(ticks[ticks.length - 1]) }));
  for (const t of ticks) {
    const y = scale(t);
    group.appendChild(el("line", { x1: 0, x2: -4, y1: y, y2: y }));
    const text = el("text", { x: -8, y: y + 3, "text-anchor": "end" }, [format ? format(t) : String(t)]);
    group.appendChild(text);
  }
  if (label) {
    const yMid = (scale(ticks[0]) + scale(ticks[ticks.length - 1])) / 2;
    const title = el("text", { class: "label", x: -44, y: yMid, "text-anchor": "middle", transform: `rotate(-90 ${-44} ${yMid})` }, [label]);
    group.appendChild(title);
  }
  svg.appendChild(group);
}

export function gridLinesX(svg, scale, ticks, y0, y1) {
  const group = el("g", { class: "grid" });
  for (const t of ticks) {
    const x = scale(t);
    group.appendChild(el("line", { x1: x, x2: x, y1: y0, y2: y1 }));
  }
  svg.appendChild(group);
}

export function gridLinesY(svg, scale, ticks, x0, x1) {
  const group = el("g", { class: "grid" });
  for (const t of ticks) {
    const y = scale(t);
    group.appendChild(el("line", { x1: x0, x2: x1, y1: y, y2: y }));
  }
  svg.appendChild(group);
}

// Shape variety for categorical encoding so we satisfy SC 1.4.1.
export function markerShape(index, cx, cy, size, fill) {
  const r = size;
  switch (index % 5) {
    case 0:
      return el("circle", { cx, cy, r, fill });
    case 1: {
      const half = r;
      return el("rect", { x: cx - half, y: cy - half, width: 2 * half, height: 2 * half, fill });
    }
    case 2: {
      const h = r * 1.2;
      const p = `${cx},${cy - h} ${cx - h},${cy + h * 0.6} ${cx + h},${cy + h * 0.6}`;
      return el("polygon", { points: p, fill });
    }
    case 3: {
      const d = `M ${cx} ${cy - r} L ${cx + r} ${cy} L ${cx} ${cy + r} L ${cx - r} ${cy} Z`;
      return el("path", { d, fill });
    }
    default: {
      const pts = [];
      for (let i = 0; i < 10; i += 1) {
        const ang = (Math.PI / 5) * i - Math.PI / 2;
        const rr = i % 2 === 0 ? r * 1.3 : r * 0.6;
        pts.push(`${cx + Math.cos(ang) * rr},${cy + Math.sin(ang) * rr}`);
      }
      return el("polygon", { points: pts.join(" "), fill });
    }
  }
}
