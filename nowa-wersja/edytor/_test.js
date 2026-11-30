// Mini-harness: ładuje data.js + script.js w atrapie DOM (bez przeglądarki).
const fs = require('fs');
const vm = require('vm');

const el = () => ({
  style:{}, dataset:{}, classList:{add(){},remove(){},toggle(){},contains(){return false}},
  innerHTML:'', textContent:'', value:'', children:[], parentNode:{appendChild(){}},
  appendChild(c){this.children.push(c);return c;}, querySelector(){return el();},
  querySelectorAll(){return [];}, addEventListener(){}, removeChild(){}, onclick:null
});

const store = {};
const document = {
  getElementById: id => (store[id] = store[id] || el()),
  querySelector: () => el(),
  querySelectorAll: () => [],
  createElement: () => el(),
  addEventListener: () => {},
  write: () => {}
};
const ctx = { document, window:{}, console, localStorage:{getItem:()=>null,setItem:()=>{}},
  setTimeout:()=>{}, prompt:()=>null, confirm:()=>true, alert:()=>{}, navigator:{},
  requestAnimationFrame:()=>{}, indexedDB:{open:()=>({})}, fetch:()=>Promise.resolve({json:()=>({})}),
  URL:{createObjectURL:()=>''}, AudioContext:function(){}, FileReader:function(){} };
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);

for (const f of ['data.js','script.js']) {
  try { vm.runInContext(fs.readFileSync(f,'utf8'), ctx, {filename:f}); }
  catch(e) { console.log(`❌ ${f}: ${e.message}`); process.exit(1); }
}
console.log('✅ oba pliki wykonane bez wyjątku');

// --- testy logiki ---
const ev = expr => vm.runInContext(expr, ctx);
const t = [];
const ok = (n,c)=>t.push([n,c]);

ok('27 lamp', ev('LAMPY.length') === 27);
ok('L0 WYGAŚ', ev('LAMPA_GAS.nr') === 0 && ev("LAMPA_GAS.typ") === 'gas');
ok('akcjaGas()', ev("akcjaGas().typ") === 'gas');
ok('Paulina 22 scen', ev('BIBLIOTEKA[0].sceny.length') === 22);
ok('typy DMX: 5', ev('TYPY_DMX.length') === 5);
ok('duzy ma 6 kanalow', ev("typDmx('duzy').kanaly.length") === 6);
ok('UruchomScene', ev("typeof UruchomScene") === 'function');
ok('pokazEspNow', ev("typeof pokazEspNow") === 'function');
ok('dodajGas', ev("typeof dodajGas") === 'function');
ok('Blackout', ev("typeof Blackout") === 'function');
ok('generujEspNow', ev("typeof generujEspNow") === 'function');
ok('przelaczZakladke', ev("typeof przelaczZakladke") === 'function');
ok('renderEdytorDuzy', ev("typeof renderEdytorDuzy") === 'function');

let bad=0;
t.forEach(([n,c])=>{ if(!c){console.log('❌ '+n); bad++;} });
console.log(bad? `${bad} błędów` : `✅ ${t.length}/${t.length} testów OK`);
process.exit(bad?1:0);
