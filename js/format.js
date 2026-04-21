// Pure number and string helpers used across the visualisation modules and the
// research report. Exported from a single file so the vitest suite can exercise
// them without a DOM.

export function clamp(value, min, max) {
  if (Number.isNaN(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function clamp01(value) {
  return clamp(value, 0, 1);
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return `${v.toFixed(digits)} ${units[i]}`;
}

export function formatPercent(ratio, digits = 0) {
  const r = clamp01(ratio);
  return `${(r * 100).toFixed(digits)} percent`;
}

export function formatWeight(weight, digits = 3) {
  if (!Number.isFinite(weight)) return "0.000";
  return weight.toFixed(digits);
}

export function truncateToken(token, max = 6) {
  if (!token) return "";
  const cleaned = token.replace(/\u0020/g, "·");
  if (cleaned.length <= max) return cleaned;
  return `${cleaned.slice(0, max - 1)}…`;
}

export function qualitativeBucket(weight) {
  if (weight >= 0.5) return "high";
  if (weight >= 0.15) return "moderate";
  if (weight >= 0.05) return "low";
  return "negligible";
}

export function roundTo(value, digits = 3) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function throttle10Percent(previousPct, currentPct) {
  // Return true when the announcement should fire. Called with two ints.
  const prevBucket = Math.floor(previousPct / 10);
  const currBucket = Math.floor(currentPct / 10);
  return currBucket > prevBucket;
}
