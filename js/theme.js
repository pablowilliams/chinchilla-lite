// Theme toggle with localStorage persistence, system preference fallback, and
// an announcement on change.

import { announce } from "./live-region.js";

const KEY = "chinchilla-lite-theme";

export function resolveInitialTheme() {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch (_err) {
    // no op
  }
  if (typeof window !== "undefined" && window.matchMedia) {
    if (window.matchMedia("(prefers-color-scheme: light)").matches) return "light";
  }
  return "dark";
}

export function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

export function initThemeToggle(button) {
  const theme = resolveInitialTheme();
  applyTheme(theme);
  if (!button) return;
  updateButton(button, theme);
  button.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "dark";
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem(KEY, next); } catch (_err) { /* ignore */ }
    updateButton(button, next);
    announce(`Theme changed to ${next}.`);
    document.dispatchEvent(new CustomEvent("themechange", { detail: { theme: next } }));
  });
}

function updateButton(button, theme) {
  button.setAttribute("aria-pressed", theme === "light" ? "true" : "false");
  const label = theme === "light" ? "Switch to dark theme" : "Switch to light theme";
  button.setAttribute("aria-label", label);
  button.title = label;
  button.textContent = theme === "light" ? "☾" : "☀";
}
