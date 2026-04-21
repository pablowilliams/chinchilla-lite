// APG manual activation tabs. Arrow keys move focus, Home/End jump,
// Enter or Space activates. Tab from the active tab moves focus to the
// tabpanel which carries tabindex="0".

import { announce } from "./live-region.js";

export function initTabs(root) {
  const tablist = root.querySelector("[role='tablist']");
  if (!tablist) return;
  const tabs = Array.from(tablist.querySelectorAll("[role='tab']"));
  const panels = tabs.map((t) => root.querySelector(`#${t.getAttribute("aria-controls")}`));

  const emitter = new EventTarget();

  function select(index, { focus = true, announceChange = true } = {}) {
    tabs.forEach((tab, i) => {
      const selected = i === index;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
      tab.tabIndex = selected ? 0 : -1;
      if (panels[i]) {
        if (selected) {
          panels[i].removeAttribute("hidden");
        } else {
          panels[i].setAttribute("hidden", "");
        }
      }
    });
    if (focus) tabs[index].focus();
    if (announceChange) {
      const label = tabs[index].textContent.trim();
      announce(`${label} view active.`);
    }
    emitter.dispatchEvent(new CustomEvent("tabchange", {
      detail: { tabId: tabs[index].id, index },
    }));
  }

  tablist.addEventListener("keydown", (event) => {
    const currentIndex = tabs.findIndex((t) => t === document.activeElement);
    if (currentIndex < 0) return;
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      select(currentIndex, { focus: false });
      if (panels[currentIndex]) panels[currentIndex].focus();
      return;
    } else return;
    event.preventDefault();
    tabs[nextIndex].focus();
  });

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(i, { focus: false }));
  });

  // Initial state
  const initial = Math.max(0, tabs.findIndex((t) => t.getAttribute("aria-selected") === "true"));
  select(initial, { focus: false, announceChange: false });

  return {
    select,
    selectById: (id) => {
      const idx = tabs.findIndex((t) => t.id === id);
      if (idx >= 0) select(idx, { focus: false });
    },
    activate: (id) => {
      const idx = tabs.findIndex((t) => t.id === id);
      if (idx >= 0) select(idx, { focus: false, announceChange: false });
    },
    addEventListener: emitter.addEventListener.bind(emitter),
    removeEventListener: emitter.removeEventListener.bind(emitter),
  };
}
