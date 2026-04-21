// Loads the grid.json artefact produced by scripts/generate_grid.py and
// validates the schema version before handing it back. Any deviation throws a
// clear error rather than letting the visualisation render silently wrong
// numbers, which matches the honesty-over-polish rule in the research brief.

const EXPECTED_SCHEMA = "chinchilla-lite.grid.v1";

export async function loadGrid(url = "./data/grid.json") {
  const resp = await fetch(url, { cache: "force-cache" });
  if (!resp.ok) throw new Error(`Failed to load grid: ${resp.status}`);
  const payload = await resp.json();
  if (payload.schema !== EXPECTED_SCHEMA) {
    throw new Error(`Unexpected schema ${payload.schema}, expected ${EXPECTED_SCHEMA}.`);
  }
  if (!Array.isArray(payload.runs) || payload.runs.length === 0) {
    throw new Error("Grid payload has no runs.");
  }
  if (!payload.fit || typeof payload.fit.alpha !== "number") {
    throw new Error("Grid payload has no valid fit.");
  }
  return payload;
}

// Helper: deduplicate the parameter and token grids, preserving insertion.
export function uniqueParams(runs) {
  const seen = new Set();
  const out = [];
  for (const r of runs) {
    if (!seen.has(r.params)) {
      seen.add(r.params);
      out.push(r.params);
    }
  }
  out.sort((a, b) => a - b);
  return out;
}

export function uniqueTokens(runs) {
  const seen = new Set();
  const out = [];
  for (const r of runs) {
    if (!seen.has(r.tokens)) {
      seen.add(r.tokens);
      out.push(r.tokens);
    }
  }
  out.sort((a, b) => a - b);
  return out;
}

export function runsByParam(runs) {
  const map = new Map();
  for (const r of runs) {
    if (!map.has(r.params)) map.set(r.params, []);
    map.get(r.params).push(r);
  }
  for (const list of map.values()) list.sort((a, b) => a.tokens - b.tokens);
  return map;
}
