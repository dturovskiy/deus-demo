/* DAS-0004.1 — deterministic, browser-local CSV reconciliation.
 * No I/O, network, DOM, persistence, dependencies or formula evaluation.
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DASReconcile = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const LIMITS = Object.freeze({bytes: 1048576, rows: 2000, columns: 32, cell: 2048});
  const EXAMPLES = Object.freeze({
    orders: "commande;ligne;référence;quantité\n01;1;A;3\n02;1;A;2\n02;2;B;1\n03;1;A;2\n04;1;A;1\n05;1;C;1\n",
    stock: "référence;stock;réapprovisionnement\nA;5;\nB;0;2027-01-05\n"
  });
  const SCHEMA = Object.freeze({
    orders: {commande: ["commande"], ligne: ["ligne"], reference: ["reference","sku"], quantite: ["quantite","qty"]},
    stock: {reference: ["reference","sku"], stock: ["stock"], reapprovisionnement: ["reapprovisionnement"]}
  });
  const REQUIRED = {orders: ["commande", "ligne", "reference", "quantite"], stock: ["reference", "stock"]};
  const sourceName = kind => kind === "orders" ? "Commandes" : "Stock";
  const normalized = value => String(value).trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const fail = msg => { throw new Error(msg); };

  // RFC-style quoting, with whitespace tolerated outside quotes; row = physical starting line.
  function parseDelimited(raw, delimiter, maxRows = LIMITS.rows + 1) {
    if (typeof raw !== "string") fail("Le contenu doit être du texte UTF-8.");
    if (new TextEncoder().encode(raw).byteLength > LIMITS.bytes) fail("Fichier trop volumineux (maximum 1 Mio).");
    let text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) fail("Caractères de contrôle non valides.");
    let records = [], cells = [], field = "", state = "start", row = 1, line = 1;
    const add = () => {
      if (field.length > LIMITS.cell) fail("Ligne " + row + " : cellule trop longue.");
      cells.push(field.trim()); field = ""; state = "start";
      if (cells.length > LIMITS.columns) fail("Ligne " + row + " : trop de colonnes (maximum 32).");
    };
    const finish = () => {
      add();
      if (cells.length > 1 || cells.some(v => v !== "")) {
        records.push({line: row, cells});
        if (records.length > maxRows) fail("Trop de lignes (maximum 2 000 lignes de données).");
      }
      cells = []; row = line + 1;
    };
    for (let i=0; i<text.length; i++) {
      const c = text[i];
      if (state === "quoted") {
        if (c === '"') {
          if (text[i+1] === '"') {field += '"'; i++;}
          else state = "after";
        } else { field += c; if (c === "\n") line++; }
      } else if (c === delimiter) add();
      else if (c === "\n") { finish(); line++; }
      else if (state === "after") {
        if (!/\s/.test(c)) fail("Ligne " + line + " : caractère après les guillemets.");
      } else if (c === '"') {
        if (field.trim() !== "") fail("Ligne " + line + " : guillemet inattendu.");
        field = ""; state = "quoted";
      } else {
        field += c;
        if (c.trim() !== "") state = "field";
      }
      if (field.length > LIMITS.cell) fail("Ligne " + row + " : cellule trop longue.");
    }
    if (state === "quoted") fail("Ligne " + row + " : guillemets non fermés.");
    if (field !== "" || cells.length || state !== "start") finish();
    if (!records.length) fail("Le fichier est vide.");
    return records;
  }
  function mapHeader(cells, kind) {
    const seen = new Map(), cols = {};
    for (const [i, h] of cells.entries()) {
      // Ignore extra columns, but reject ambiguous aliases for any used field.
      const k = normalized(h);
      for (const [canonical, aliases] of Object.entries(SCHEMA[kind])) {
        if (!aliases.includes(k)) continue;
        if (seen.has(canonical)) fail("Colonnes ambiguës : « " + cells[seen.get(canonical)] + " » et « " + h + " ».");
        seen.set(canonical, i); cols[canonical] = i;
      }
    }
    const missing = REQUIRED[kind].filter(k => !(k in cols));
    if (missing.length) fail("Colonnes obligatoires manquantes : " + missing.join(", ") + ".");
    return cols;
  }
  function parseFile(raw, kind) {
    if (!Object.hasOwn(SCHEMA, kind)) fail("Type de fichier inconnu.");
    const candidates = [], errors = [];
    for (const delimiter of [";", ","]) {
      try {
        const records = parseDelimited(raw, delimiter);
        const cols = mapHeader(records[0].cells, kind);
        candidates.push({records, cols, delimiter});
      } catch (e) { errors.push(e.message); }
    }
    if (candidates.length !== 1) {
      if (candidates.length > 1) fail(sourceName(kind) + " : séparateur ambigu.");
      fail(sourceName(kind) + " : CSV non reconnu. " + [...new Set(errors)].join(" / "));
    }
    const {records, cols, delimiter} = candidates[0];
    const width = records[0].cells.length;
    return {
      delimiter, rows: records.slice(1).map(({line,cells}) => {
        const v = {line, errors: []};
        for (const [k,i] of Object.entries(cols)) v[k] = cells[i] ?? "";
        if (cells.length !== width) v.errors.push("Nombre de colonnes différent de l’en-tête.");
        return v;
      })
    };
  }
  function integer(v, min) {
    if (!/^\d+$/.test(v ?? "")) return null;
    const n = Number(v);
    return Number.isSafeInteger(n) && n >= min ? n : null;
  }
  function dateValue(v) {
    if (!v) return "";
    let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (!m) {
      const fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
      if (fr) m = [fr[0], fr[3], fr[2], fr[1]];
    }
    if (!m) return null;
    const [y,mo,d] = m.slice(1).map(Number);
    if (y < 1 || mo < 1 || mo > 12 || d < 1) return null;
    const leap = y%4===0 && (y%100!==0 || y%400===0);
    if (d > [31,leap?29:28,31,30,31,30,31,31,30,31,30,31][mo-1]) return null;
    return m.slice(1).join("-");
  }
  function rowIssue(kind, row, reason) {
    return {source: sourceName(kind), line: row.line, order: row.commande || "", reference: row.reference || "", reason};
  }
  function reconcile(ordersText, stockText) {
    const orderFile = parseFile(ordersText, "orders");
    const stockFile = parseFile(stockText, "stock");
    const issues = [], stockLookup = new Map(), inventory = new Map();
    for (const r of stockFile.rows) {
      r.value = integer(r.stock, 0);
      r.date = dateValue(r.reapprovisionnement);
      if (!r.reference) r.errors.push("Référence vide.");
      if (r.value === null) r.errors.push("Stock : entier positif ou nul attendu.");
      if (r.date === null) r.errors.push("Date invalide (AAAA-MM-JJ ou JJ/MM/AAAA attendu).");
      if (r.reference) {
        if (!stockLookup.has(r.reference)) stockLookup.set(r.reference, []);
        stockLookup.get(r.reference).push(r);
      }
    }
    for (const [sku, rows] of stockLookup) {
      if (rows.length > 1) {
        const lines = rows.map(r => r.line).join(", ");
        rows.forEach(r => r.errors.push("Référence répétée dans le stock (lignes " + lines + ")."));
      } else if (!rows[0].errors.length) inventory.set(sku, rows[0].value);
    }
    for (const r of stockFile.rows) for (const reason of r.errors) issues.push(rowIssue("stock",r,reason));

    // A missing order identifier is an individual non-releasable record, never merged with another.
    const groups = new Map();
    for (const r of orderFile.rows) {
      r.qty = integer(r.quantite, 1);
      if (!r.commande) r.errors.push("Commande vide.");
      if (!r.ligne) r.errors.push("Identifiant de ligne vide.");
      if (!r.reference) r.errors.push("Référence vide.");
      if (r.qty === null) r.errors.push("Quantité : entier strictement positif attendu.");
      const key = r.commande || Symbol("missing-order");
      if (!groups.has(key)) groups.set(key, {id:r.commande || "", rows:[], firstLine:r.line});
      groups.get(key).rows.push(r);
    }
    const results = [];
    for (const group of groups.values()) {
      const repeated = new Map();
      for (const r of group.rows) {
        if (!r.commande || !r.ligne) continue;
        if (!repeated.has(r.ligne)) repeated.set(r.ligne, []);
        repeated.get(r.ligne).push(r);
      }
      for (const rs of repeated.values()) if (rs.length > 1) {
        const lines = rs.map(r => r.line).join(", ");
        rs.forEach(r => r.errors.push("Paire commande + ligne répétée (lignes " + lines + ")."));
      }
      const aggregated = new Map(), details = [];
      let review = false, shortage = false;
      for (const r of group.rows) {
        if (r.errors.length) {
          review = true;
          for (const reason of r.errors) issues.push(rowIssue("orders",r,reason));
          details.push({reference:r.reference, need:r.qty, available:null, shortage:null, date:"", lines:[r.line], lineIds:[r.ligne], action:r.errors.join(" "), problem:true});
          continue;
        }
        let d = aggregated.get(r.reference);
        if (!d) {
          d = {reference:r.reference, need:0, available:null, shortage:null, date:"", lines:[], lineIds:[], action:"", problem:false};
          aggregated.set(r.reference,d); details.push(d);
        }
        if (d.need !== null) {
          const sum = d.need + r.qty;
          if (!Number.isSafeInteger(sum)) {
            d.need = null; d.problem = true; d.action = "Somme des quantités hors limite."; review = true;
            issues.push(rowIssue("orders",r,d.action));
          } else d.need = sum;
        }
        d.lines.push(r.line); d.lineIds.push(r.ligne);
      }
      for (const d of aggregated.values()) {
        if (d.problem) continue;
        if (!stockLookup.has(d.reference)) {
          review = true; d.problem = true; d.action = "Référence inconnue : vérifier le catalogue.";
          for (const line of d.lines) issues.push({source:"Commandes",line,order:group.id,reference:d.reference,reason:d.action});
        } else if (!inventory.has(d.reference)) {
          review = true; d.problem = true; d.action = "Données de stock invalides : vérifier les lignes " + stockLookup.get(d.reference).map(r=>r.line).join(", ") + ".";
          for (const line of d.lines) issues.push({source:"Commandes",line,order:group.id,reference:d.reference,reason:d.action});
        } else {
          d.available = inventory.get(d.reference);
          d.shortage = Math.max(0, d.need - d.available);
          d.date = stockLookup.get(d.reference)[0].date;
          if (d.shortage) {
            shortage = true;
            d.action = d.date ? "Attendre le réapprovisionnement." : "Réapprovisionner ou confirmer le délai.";
          } else d.action = "Disponible.";
        }
      }
      const state = review ? "review" : shortage ? "waiting" : "ready";
      if (state === "ready") for (const d of details) {
        inventory.set(d.reference, inventory.get(d.reference) - d.need);
        d.action = "Réservé pour cette commande.";
      }
      const totalShort = details.filter(d=>d.shortage!==null).reduce((sum,d)=>sum + BigInt(d.shortage),0n);
      // BigInt is converted to text so even a multi-SKU sum remains exact and JSON-compatible.
      results.push({id:group.id, label:group.id || "Non identifiée (ligne " + group.firstLine + ")", firstLine:group.firstLine,
        inputRows:group.rows.length, state, details, missing:totalShort.toString(),
        action:state==="ready"?"Préparer l’expédition.":state==="waiting"?"Attendre les articles manquants.":"Corriger les données avant toute réservation."});
    }
    const counts = {total:results.length, ready:0, waiting:0, review:0};
    for (const r of results) counts[r.state]++;
    return {counts, results, issues, remaining:[...inventory.entries()].map(([reference,stock])=>({reference,stock})),
      input:{orders:orderFile.rows.length,stock:stockFile.rows.length}};
  }
  const label = {ready:"Prête",waiting:"En attente",review:"À vérifier"};
  const protect = value => {
    const text = String(value ?? "");
    // Spreadsheet formula prefixes, including leading whitespace/control characters.
    return /^[\s\uFEFF]*[=+\-@]/u.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text;
  };
  const cell = value => '"' + protect(value).replace(/"/g,'""') + '"';
  const EXPORT_HEADERS = ["type","commande","état","lignes source","identifiants de ligne","référence","besoin","disponible avant décision","déficit","réapprovisionnement","action","source","anomalie"];
  function reportCSV(result) {
    const rows=[EXPORT_HEADERS];
    for (const order of result.results) for (const d of order.details) rows.push([
      "commande",order.id,label[order.state],d.lines.join(", "),d.lineIds.join(", "),d.reference,d.need,d.available,d.shortage,d.date,d.action,"Commandes",d.problem?d.action:""
    ]);
    // Keep stock-file anomalies even when no existing order references them.
    for (const e of result.issues.filter(e=>e.source==="Stock")) rows.push([
      "anomalie","","À vérifier",e.line,"",e.reference,"","","","","Corriger les données du stock.",e.source,e.reason
    ]);
    return "\uFEFF" + rows.map(row=>row.map(cell).join(";")).join("\r\n") + "\r\n";
  }
  return Object.freeze({LIMITS, EXAMPLES, parseDelimited, parseFile, reconcile, reportCSV, label});
});
