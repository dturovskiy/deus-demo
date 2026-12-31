"use strict";
(() => {
  const root = document.documentElement, button = document.getElementById("theme"), menu = document.getElementById("languages");
  let explicit = false;
  try { explicit = ["light","dark"].includes(localStorage.getItem("deus-demo:theme")); } catch {}
  const media = matchMedia("(prefers-color-scheme: dark)");
  function render(mode) {
    root.dataset.theme = mode;
    button.setAttribute("aria-label", mode === "dark" ? button.dataset.lightLabel : button.dataset.darkLabel);
    button.setAttribute("title",button.getAttribute("aria-label"));
    button.setAttribute("aria-pressed", String(mode === "dark"));
  }
  render(root.dataset.theme === "dark" ? "dark" : "light");
  button.addEventListener("click", () => {
    const mode = root.dataset.theme === "dark" ? "light" : "dark";
    explicit = true;
    try { localStorage.setItem("deus-demo:theme",mode); } catch {}
    render(mode);
  });
  media.addEventListener("change", e => { if (!explicit) render(e.matches ? "dark" : "light"); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && menu.open) { menu.open = false; menu.querySelector("summary").focus(); }
  });
  document.addEventListener("pointerdown", e => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
})();
