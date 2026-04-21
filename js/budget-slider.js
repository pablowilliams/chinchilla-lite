// Compute-budget slider panel. Uses a native <input type="range"> on a
// log-flops scale, with aria-valuetext updated on every change and a polite
// live region that debounces to 150 ms so rapid drag events do not spam
// screen readers. Seven preset tick values line up with the ticks baked into
// data/grid.json so the fast path (arrow keys) lands on meaningful values.
//
// Accessibility notes:
//   - Slider carries aria-label and aria-valuetext (SC 4.1.2, 1.3.1).
//   - Announcements go through the polite region, no interruption of speech.
//   - The KPI figures duplicate the slider state as visible text; the number
//     block is not the sole output of the interaction.
//   - Keyboard step is 0.1 in log10-flops (one order of magnitude per ten).

import { announce, schedule } from "./live-region.js";
import { optimalAllocation, formatFlops, formatParams, formatTokens, formatLoss } from "./fit-math.js";

export function renderBudgetSlider(container, fit, presets, { initialLogFlops = 20.5, onChange = () => {} } = {}) {
  container.innerHTML = "";

  const wrap = document.createElement("div");
  wrap.className = "budget-slider";

  const label = document.createElement("label");
  label.className = "budget-slider__label";
  label.setAttribute("for", "budget-input");
  label.textContent = "Compute budget (log10 FLOPs)";
  wrap.appendChild(label);

  const sliderRow = document.createElement("div");
  sliderRow.className = "budget-slider__row";

  const slider = document.createElement("input");
  slider.type = "range";
  slider.id = "budget-input";
  slider.className = "budget-slider__input";
  slider.min = "19";
  slider.max = "22";
  slider.step = "0.1";
  slider.value = String(initialLogFlops);
  slider.setAttribute("aria-label", "Compute budget in log10 FLOPs");

  // Tick list matches preset values so arrow keys land on meaningful marks.
  const datalist = document.createElement("datalist");
  datalist.id = "budget-ticks";
  for (const p of presets) {
    const opt = document.createElement("option");
    opt.value = String(p.log_flops);
    opt.label = formatFlops(p.flops);
    datalist.appendChild(opt);
  }
  slider.setAttribute("list", "budget-ticks");

  sliderRow.appendChild(slider);
  sliderRow.appendChild(datalist);

  const valueBox = document.createElement("output");
  valueBox.className = "budget-slider__value";
  valueBox.setAttribute("for", "budget-input");
  sliderRow.appendChild(valueBox);

  wrap.appendChild(sliderRow);

  // KPI grid.
  const kpiGrid = document.createElement("dl");
  kpiGrid.className = "kpi-grid";
  kpiGrid.innerHTML = `
    <div class="kpi"><dt>Optimal parameters</dt><dd id="kpi-params">—</dd></div>
    <div class="kpi"><dt>Optimal tokens</dt><dd id="kpi-tokens">—</dd></div>
    <div class="kpi"><dt>Predicted loss</dt><dd id="kpi-loss">—</dd></div>
    <div class="kpi"><dt>Tokens per parameter</dt><dd id="kpi-ratio">—</dd></div>
  `;
  wrap.appendChild(kpiGrid);

  container.appendChild(wrap);

  const update = (logFlops, { announceChange = false, debounced = false } = {}) => {
    const flops = Math.pow(10, logFlops);
    const { nOpt, dOpt, lossOpt } = optimalAllocation(flops, fit);
    const ratio = dOpt / nOpt;
    valueBox.textContent = `${formatFlops(flops)} · N* ${formatParams(nOpt)} · D* ${formatTokens(dOpt)}`;
    slider.setAttribute("aria-valuetext",
      `${logFlops.toFixed(1)} log10 FLOPs, ${formatFlops(flops)}, optimal model ${formatParams(nOpt)} parameters trained on ${formatTokens(dOpt)}, predicted loss ${formatLoss(lossOpt)}.`);
    document.getElementById("kpi-params").textContent = formatParams(nOpt);
    document.getElementById("kpi-tokens").textContent = formatTokens(dOpt);
    document.getElementById("kpi-loss").textContent = formatLoss(lossOpt);
    document.getElementById("kpi-ratio").textContent = `${ratio.toFixed(1)} : 1`;
    onChange({ logFlops, flops, nOpt, dOpt, lossOpt, ratio });
    if (announceChange) {
      const message = `Budget ${formatFlops(flops)}. Optimal ${formatParams(nOpt)} parameters, ${formatTokens(dOpt)}, predicted loss ${formatLoss(lossOpt)}.`;
      if (debounced) schedule(message, 150);
      else announce(message);
    }
  };

  slider.addEventListener("input", () => {
    const v = Number(slider.value);
    update(v, { announceChange: true, debounced: true });
  });
  slider.addEventListener("change", () => {
    const v = Number(slider.value);
    update(v, { announceChange: true, debounced: false });
  });

  update(Number(slider.value), { announceChange: false });

  return {
    setLogFlops(value) {
      slider.value = String(value);
      update(Number(slider.value), { announceChange: true });
    },
    getLogFlops() {
      return Number(slider.value);
    },
  };
}
