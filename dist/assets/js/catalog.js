"use strict";
(() => {
  const config = window.DEMO_CONFIG, c = window.createCalculator(config);
  const plan = config.tariffs.plans.selected[0];
  const data = c.model({role:"admin",adminType:"plan",groups:String(plan.groups),frequency:String(plan.daily),target:"FR"});
  document.getElementById("mini-groups").textContent = c.groupLabel(plan.groups);
  document.getElementById("mini-days").textContent = c.fmt("planDays");
  document.getElementById("mini-price").textContent = c.money(data.cents);
  document.getElementById("mini-total").textContent = c.publications(data.total);
})();
