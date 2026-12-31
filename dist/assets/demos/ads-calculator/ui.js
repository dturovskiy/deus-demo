"use strict";
(() => {
  const config = window.DEMO_CONFIG, tariffs = config.tariffs;
  const { count, money, fmt, times, allGroups: allGroupCount, planFor, positiveQuantity, model, publications } = window.createCalculator(config);
  const $ = id => document.getElementById(id);
  const form = $("configuration");
  const radio = name => form.querySelector('input[name="' + name + '"]:checked')?.value || "";
  const check = (name, value) => { const el = form.querySelector('input[name="' + name + '"][value="' + value + '"]'); if (el) el.checked = true; };
  const show = (id, yes) => { $(id).hidden = !yes; };
  let request = "", revision = 0, quantityTouched = false;
  let previousRole = "admin", previousType = "plan", previousScope = "country", previousGroups = String(tariffs.plans.selected[0].groups);
  const defaultStatus = config.text.defaultStatus;
  function resetTarget() {
    $("target").value = "";
    $("wishes").value = "";
  }
  function resetAdmin() {
    check("adminType", "once");
    $("quantity").value = ""; quantityTouched = false;
    check("groups", tariffs.plans.selected[0].groups);
    check("frequency", tariffs.plans.all[0].daily);
    resetTarget();
  }
  function resetSelf() {
    check("selfScope", "country");
    $("selfCountry").value = "";
  }
  function state() {
    return {role:radio("role"),selfScope:radio("selfScope"),country:$("selfCountry").value,
      adminType:radio("adminType"),quantity:$("quantity").value,badInput:$("quantity").validity.badInput,
      groups:radio("groups"),frequency:radio("frequency"),target:$("target").value,wishes:$("wishes").value};
  }
  function render() {
    const role = radio("role"), type = radio("adminType"), allSelf = radio("selfScope") === "all";
    const isPlan = type === "plan", allGroups = Number(radio("groups")) === allGroupCount;
    show("selfFields", role === "self");
    show("selfCountryField", role === "self" && !allSelf);
    show("adminFields", role === "admin");
    show("onceFields", role === "admin" && !isPlan);
    show("planFields", role === "admin" && isPlan);
    show("frequencyField", role === "admin" && isPlan && allGroups);
    show("targetField", role === "admin" && (!isPlan || !allGroups));
    show("wishesField", role === "admin" && (!isPlan || !allGroups) && $("target").value === "custom");
    const plan = planFor(radio("groups"), radio("frequency"));
    $("planHint").textContent = plan ? fmt("planHint",{times:times(plan.daily)}) : "";
    const bad = role === "admin" && !isPlan && (quantityTouched || $("quantity").value !== "" || $("quantity").validity.badInput) && positiveQuantity($("quantity").value,$("quantity").validity.badInput) === null;
    show("quantityError", bad);
    $("quantity").setAttribute("aria-invalid", String(bad));
    const data = model(state());
    $("price").textContent = data.cents === undefined ? config.text.emptyPrice : money(data.cents);
    $("period").textContent = data.period || "";
    show("period", !!data.period);
    $("calculation").textContent = data.expression || "";
    $("compareBase").textContent = data.comparisonBase || "";
    $("compareDelta").textContent = data.comparisonDelta || "";
    show("comparison", !!data.comparison);
    $("meter-price").textContent = $("price").textContent;
    $("meter-period").textContent = data.period || "";
    $("meter-total").textContent = data.total === undefined ? "" : publications(data.total);
    request = data.request || "";
    $("requestText").value = request;
    $("copy").disabled = !request;
    $("selectText").disabled = !request;
    // Keep an expanded request area visible for explicit missing-field feedback.
    // Hidden branches are stripped from the model by R2. No stale request survives a transition.
    $("copyStatus").textContent = request ? defaultStatus : fmt("incomplete");
    revision++;
  }
  form.addEventListener("change", e => {
    const name = e.target.name;
    if (name === "role" && radio("role") !== previousRole) {
      resetAdmin(); resetSelf(); $("requestDetails").open = false;
    } else if (name === "adminType" && radio("adminType") !== previousType) {
      $("quantity").value = ""; quantityTouched = false; resetTarget(); check("groups", tariffs.plans.selected[0].groups); check("frequency", tariffs.plans.all[0].daily);
      $("requestDetails").open = false;
    } else if (name === "selfScope" && radio("selfScope") !== previousScope) {
      $("selfCountry").value = ""; $("requestDetails").open = false;
    } else if (name === "groups" && radio("groups") !== previousGroups) {
      if (Number(radio("groups")) === allGroupCount || Number(previousGroups) === allGroupCount) resetTarget();
      check("frequency", tariffs.plans.all[0].daily);
    } else if (e.target.id === "target" && $("target").value !== "custom") $("wishes").value = "";
    previousRole = radio("role"); previousType = radio("adminType"); previousScope = radio("selfScope"); previousGroups = radio("groups");
    render();
  });
  form.addEventListener("input", e => { if (e.target.id === "quantity") quantityTouched = true; if (e.target.id === "quantity" || e.target.id === "wishes") render(); });
  function selectRequest() {
    if (!request) return;
    $("requestDetails").open = true;
    const el = $("requestText");
    el.focus();
    el.select();
    el.setSelectionRange(0, el.value.length);
    $("copyStatus").textContent = fmt("selected");
  }
  $("selectText").addEventListener("click", selectRequest);
  $("copy").addEventListener("click", async () => {
    if (!request) return;
    const captured = request, rev = revision;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(captured);
      if (rev === revision) $("copyStatus").textContent = fmt("copied");
      else $("copyStatus").textContent = fmt("changed");
    } catch {
      if (rev === revision) selectRequest();
    }
  });
  render();
})();
