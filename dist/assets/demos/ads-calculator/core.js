"use strict";
/* Single calculation and request model. No profile-specific literals or DOM. */
(function (root) {
  function createCalculator(config) {
    const t = config.tariffs, text = config.text, messages = config.messages;
    const integer = new Intl.NumberFormat(config.locale);
    const plural = new Intl.PluralRules(config.locale);
    const count = n => integer.format(n);
    const currencyFormat = [0,2].map(digits => new Intl.NumberFormat(config.locale, {
      style:"currency", currency:"EUR", minimumFractionDigits:digits, maximumFractionDigits:digits
    }));
    const money = cents => {
      if (!Number.isSafeInteger(cents) || cents < 0) throw new RangeError("Invalid cents");
      // Locale determines the position and spacing of EUR. Never divide cents into a binary decimal.
      const remainder = cents % 100, euros = BigInt(Math.floor(cents / 100));
      return currencyFormat[remainder ? 1 : 0].formatToParts(euros)
        .map(p => p.type === "fraction" ? String(remainder).padStart(2,"0") : p.value).join("");
    };
    const fmt = (key, values = {}) => {
      const pattern = messages[key] ?? text[key];
      if (typeof pattern !== "string") throw new Error("Missing text: " + key);
      const data = {company:config.company, days:t.plans.days, ...values};
      return pattern.replace(/\{([a-zA-Z]+)\}/g, (_,k) => {
        if (!Object.hasOwn(data,k)) throw new Error("Missing interpolation: " + k);
        return String(data[k]);
      });
    };
    const pluralKey = (stem,n) => stem + plural.select(n).replace(/^./, c=>c.toUpperCase());
    const times = n => fmt(pluralKey("daily",n), {daily:count(n)});
    const groupLabel = n => fmt(pluralKey("group",n), {groups:count(n)});
    const publications = n => fmt(pluralKey("publication",n), {total:count(n)});
    const allGroups = t.plans.all[0].groups;
    const planFor = (groups, frequency) => Number(groups) === allGroups
      ? t.plans.all.find(p=>p.daily===Number(frequency))
      : t.plans.selected.find(p=>p.groups===Number(groups));
    const positiveQuantity = (value,badInput=false) => {
      if (badInput || !/^[0-9]+$/.test(String(value))) return null;
      const n = Number(value);
      return Number.isSafeInteger(n) && n > 0 && Number.isSafeInteger(n * t.manual.perPlacementCents) ? n : null;
    };
    function target(s) {
      if (s.target === "suggest") return text.targetSuggest;
      if (s.target === "custom") return String(s.wishes || "").trim();
      return t.countries.includes(s.target) ? config.countries[s.target] : "";
    }
    const linesFor = data => [fmt("greeting"),...data,fmt("confirmRequest")].join("\n");
    const locationLine = where => fmt("whereRequest",{where});
    const sumLine = cents => fmt("sumRequest",{sum:money(cents)});
    function model(s) {
      if (!s.role) return {expression:text.initial};
      if (s.role === "self") {
        const all = s.selfScope === "all";
        const where = all ? text.selfAll : t.countries.includes(s.country) ? config.countries[s.country] : "";
        const cents = all ? t.self.allCents : t.self.countryCents;
        return {cents,period:fmt("selfPeriod",{period:text.selfMonth}),
          expression:where ? fmt("selfExpression",{where}) : fmt("missingCountry"),
          request:where && linesFor([fmt("selfRequest"),locationLine(where),fmt("selfTermRequest"),sumLine(cents)])};
      }
      if (s.role !== "admin") return {expression:text.initial};
      const where = target(s);
      if (s.adminType === "once") {
        const n = positiveQuantity(s.quantity,s.badInput);
        if (n === null) return {expression:fmt("manualInvalid")};
        const cents = n * t.manual.perPlacementCents;
        return {cents,total:n,period:fmt("manualPeriod"),expression:fmt("manualFormula",{n:count(n),rate:money(t.manual.perPlacementCents),sum:money(cents)}),
          request:where && linesFor([fmt("manualRequest"),locationLine(where),fmt("quantityRequest",{total:count(n)}),sumLine(cents)])};
      }
      if (s.adminType !== "plan") return {expression:fmt("planMissing")};
      const p = planFor(s.groups,s.frequency);
      if (!p) return {expression:fmt("planMissing")};
      const total = p.groups * p.daily * t.plans.days, individual = total * t.manual.perPlacementCents, difference = individual - p.cents;
      const values = {groups:count(p.groups),groupLabel:groupLabel(p.groups),daily:count(p.daily),times:times(p.daily),total:count(total),publicationLabel:publications(total)};
      const placement = p.groups === allGroups ? fmt("allPlacement",values) : where;
      return {cents:p.cents,total,individual,difference,period:fmt("planPeriod"),expression:fmt("planFormula",values),
        comparisonBase:fmt("compare",{individual:money(individual)}),
        comparisonDelta:fmt(difference>0?"compareLess":difference<0?"compareMore":"compareEqual",{difference:money(Math.abs(difference))}),
        comparison:fmt("compare",{individual:money(individual)})+fmt(difference>0?"compareLess":difference<0?"compareMore":"compareEqual",{difference:money(Math.abs(difference))}),
        request:placement && linesFor([fmt("adminRequest"),locationLine(placement),fmt("planRequest",values),fmt("totalRequest",values),sumLine(p.cents)])};
    }
    return Object.freeze({count,money,fmt,times,groupLabel,publications,allGroups,planFor,positiveQuantity,model});
  }
  if (typeof module !== "undefined" && module.exports) module.exports = {createCalculator};
  else root.createCalculator = createCalculator;
})(typeof window !== "undefined" ? window : globalThis);
