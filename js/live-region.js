// Two ARIA live regions, polite (status) and assertive (alert), available at
// page load. Announcements are throttled to avoid chatter.

let politeEl = null;
let alertEl = null;
let lastPolite = "";
let lastAlert = "";
let scheduleHandle = null;

export function initLiveRegions(doc = document) {
  politeEl = doc.getElementById("live-polite");
  alertEl = doc.getElementById("live-assertive");
}

export function announce(msg) {
  if (!politeEl) return;
  if (msg === lastPolite) {
    // force re-announce by blanking first
    politeEl.textContent = "";
    requestAnimationFrame(() => {
      politeEl.textContent = msg;
    });
  } else {
    politeEl.textContent = msg;
    lastPolite = msg;
  }
}

export function alert(msg) {
  if (!alertEl) return;
  if (msg === lastAlert) {
    alertEl.textContent = "";
    requestAnimationFrame(() => {
      alertEl.textContent = msg;
    });
  } else {
    alertEl.textContent = msg;
    lastAlert = msg;
  }
}

// Debounced polite announcement. Rapid slider movement calls schedule many
// times; only the most recent message fires after the quiet period, so
// screen readers are not interrupted mid-utterance.
export function schedule(msg, delayMs = 150) {
  if (scheduleHandle) clearTimeout(scheduleHandle);
  scheduleHandle = setTimeout(() => {
    announce(msg);
    scheduleHandle = null;
  }, delayMs);
}
