// Progress helper, wraps a native <progress> and posts throttled announcements
// at every 10 percent. Identical API to attention-lens so the rest of the
// codebase can swap the two freely.

import { announce } from "./live-region.js";
import { throttle10Percent } from "./format.js";

export class ProgressReporter {
  constructor({ progressEl, meterEl }) {
    this.progressEl = progressEl;
    this.meterEl = meterEl;
    this.lastPct = -1;
  }

  set({ loaded, total, label = "Grid load" }) {
    const pct = total > 0 ? Math.min(100, Math.floor((loaded / total) * 100)) : 0;
    if (this.progressEl) {
      this.progressEl.value = pct;
      this.progressEl.max = 100;
      this.progressEl.setAttribute("aria-valuetext", `${pct} percent`);
    }
    if (this.meterEl) {
      this.meterEl.textContent = `${pct}%`;
    }
    if (this.lastPct < 0) {
      announce(`${label} started.`);
    } else if (throttle10Percent(this.lastPct, pct)) {
      announce(`${label} ${Math.floor(pct / 10) * 10} percent complete.`);
    }
    this.lastPct = pct;
  }

  complete(message = "Grid ready.") {
    if (this.progressEl) this.progressEl.value = 100;
    if (this.meterEl) this.meterEl.textContent = "100%";
    announce(message);
  }

  reset() {
    this.lastPct = -1;
    if (this.progressEl) {
      this.progressEl.removeAttribute("value");
      this.progressEl.setAttribute("aria-valuetext", "Idle");
    }
    if (this.meterEl) this.meterEl.textContent = "Idle";
  }
}
