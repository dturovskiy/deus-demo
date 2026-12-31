"use strict";
(() => {
  let stored;
  try { stored = localStorage.getItem("deus-demo:theme"); } catch {}
  const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = ["light","dark"].includes(stored) ? stored : dark ? "dark" : "light";
})();
