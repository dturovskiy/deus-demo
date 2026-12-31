/* R1 core remains byte-identical. Scope limits are applied before allocation. */
(function(root,factory){const api=factory(typeof module==="object"&&module.exports?require("./reconciliation.js"):root.DASReconcile);if(typeof module==="object"&&module.exports)module.exports=api;else root.DemoReconcile=api;})(globalThis,function(R){
"use strict";
const maxima=Object.freeze({orders:20,stock:100});
function check(orders,stock){
 const parsed={orders:R.parseFile(orders,"orders"),stock:R.parseFile(stock,"stock")};
 const counts={orders:new Set(parsed.orders.rows.map(x=>x.commande).filter(Boolean)).size,stock:new Set(parsed.stock.rows.map(x=>x.reference).filter(Boolean)).size};
 const exceeded=Object.keys(maxima).filter(k=>counts[k]>maxima[k]);
 return {counts,exceeded};
}
function run(orders,stock){const limits=check(orders,stock);return {...limits,result:limits.exceeded.length?null:R.reconcile(orders,stock)};}
return Object.freeze({maxima,check,run});
});
