// URL hash codec for Chinchilla Lite. Encodes which panel tab is active, the
// selected run id, and the compute-budget slider position into the URL
// fragment, e.g.
//
//   #tab=tab-slider&run=4&lf=21.0
//
// We use history.replaceState so the back button does not get flooded with
// every slider tick.

const KEYS = ["tab", "run", "lf"];

export function encodeState(state) {
  const params = new URLSearchParams();
  if (state.tab) params.set("tab", state.tab);
  if (state.run != null) params.set("run", String(state.run));
  if (typeof state.logFlops === "number" && Number.isFinite(state.logFlops)) {
    params.set("lf", state.logFlops.toFixed(2));
  }
  return params.toString();
}

export function decodeState(hash) {
  if (!hash) return {};
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const params = new URLSearchParams(raw);
  const out = {};
  if (params.has("tab")) out.tab = params.get("tab");
  if (params.has("run")) {
    const n = Number(params.get("run"));
    if (Number.isFinite(n)) out.run = n;
  }
  if (params.has("lf")) {
    const n = Number(params.get("lf"));
    if (Number.isFinite(n)) out.logFlops = n;
  }
  return out;
}

export function writeHash(state) {
  const encoded = encodeState(state);
  const next = encoded ? `#${encoded}` : "";
  if (typeof history !== "undefined" && typeof history.replaceState === "function") {
    try { history.replaceState(null, "", next || window.location.pathname); return; } catch (_err) { /* fall through */ }
  }
  if (typeof window !== "undefined") window.location.hash = next;
}

export function readHash() {
  if (typeof window === "undefined") return {};
  return decodeState(window.location.hash);
}
