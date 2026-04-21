// Sortable results table. Each column header is a <button> inside the <th>,
// which owns the aria-sort state. A sort click announces the new ordering via
// the polite live region so screen-reader users hear the change rather than
// discovering it only on next focus.

import { announce } from "./live-region.js";
import { formatParams, formatTokens, formatFlops, formatLoss } from "./fit-math.js";

const COLUMNS = [
  { key: "run_id", label: "Run", format: (v) => String(v), numeric: true },
  { key: "params", label: "Parameters N", format: formatParams, numeric: true },
  { key: "tokens", label: "Tokens D", format: formatTokens, numeric: true },
  { key: "flops", label: "Compute (FLOPs)", format: formatFlops, numeric: true },
  { key: "final_loss", label: "Final loss", format: (v) => formatLoss(v, 3), numeric: true },
  { key: "predicted", label: "Fit prediction", format: (v) => formatLoss(v, 3), numeric: true },
  { key: "residual", label: "Residual", format: (v) => formatLoss(v, 3), numeric: true },
];

export function renderRunsTable(container, runs, residuals) {
  container.innerHTML = "";

  const rows = runs.map((r) => {
    const res = residuals.find((x) => x.run_id === r.run_id) || {};
    return {
      run_id: r.run_id,
      params: r.params,
      tokens: r.tokens,
      flops: r.flops,
      final_loss: r.final_loss,
      predicted: res.predicted ?? null,
      residual: res.residual ?? null,
    };
  });

  const state = { sortKey: "run_id", direction: "asc" };

  const table = document.createElement("table");
  table.className = "runs-table";

  const caption = document.createElement("caption");
  caption.textContent = "All nine scaling-law runs with observed loss, fit prediction, and residual. Click or press Enter on a column header to sort.";
  table.appendChild(caption);

  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  COLUMNS.forEach((col) => {
    const th = document.createElement("th");
    th.scope = "col";
    th.setAttribute("aria-sort", col.key === state.sortKey ? "ascending" : "none");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "runs-table__sort";
    btn.textContent = col.label;
    btn.addEventListener("click", () => sortBy(col.key));
    th.appendChild(btn);
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  table.appendChild(tbody);

  function render() {
    // Reset aria-sort on every header.
    [...thead.querySelectorAll("th")].forEach((th, i) => {
      const col = COLUMNS[i];
      if (col.key === state.sortKey) {
        th.setAttribute("aria-sort", state.direction === "asc" ? "ascending" : "descending");
      } else {
        th.setAttribute("aria-sort", "none");
      }
    });
    const sorted = [...rows].sort((a, b) => {
      const va = a[state.sortKey];
      const vb = b[state.sortKey];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      if (va < vb) return state.direction === "asc" ? -1 : 1;
      if (va > vb) return state.direction === "asc" ? 1 : -1;
      return 0;
    });
    tbody.innerHTML = "";
    for (const row of sorted) {
      const tr = document.createElement("tr");
      for (const col of COLUMNS) {
        const cell = col.key === "run_id" ? document.createElement("th") : document.createElement("td");
        if (col.key === "run_id") cell.setAttribute("scope", "row");
        const v = row[col.key];
        cell.textContent = v == null ? "—" : col.format(v);
        tr.appendChild(cell);
      }
      tbody.appendChild(tr);
    }
  }

  function sortBy(key) {
    if (state.sortKey === key) {
      state.direction = state.direction === "asc" ? "desc" : "asc";
    } else {
      state.sortKey = key;
      state.direction = "asc";
    }
    render();
    const colLabel = COLUMNS.find((c) => c.key === key).label;
    announce(`Table sorted by ${colLabel} ${state.direction === "asc" ? "ascending" : "descending"}. ${rows.length} rows.`);
  }

  render();
  container.appendChild(table);
}
