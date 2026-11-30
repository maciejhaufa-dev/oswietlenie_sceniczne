// Mini-harness: ładuje data.js + script.js w atrapie DOM (bez przeglądarki).
const fs = require('fs');
const vm = require('vm');

const el = () => ({
  style:{}, dataset:{}, classList:{add(){},remove(){},toggle(){},contains(){return false}},
  innerHTML:'', textContent:'', value:'', children:[], parentNode:{appendChild(){}},
  appendChild(c){this.children.push(c);return c;}, querySelector(){return el();},
  querySelectorAll(){return [];}, insertAdjacentHTML(){}, addEventListener(){},
  removeChild(){}, onclick:null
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
ok('ustawTryb', ev("typeof ustawTryb") === 'function');
ok('przeniesScene', ev("typeof przeniesScene") === 'function');
ok('otworzSceneWEdycji', ev("typeof otworzSceneWEdycji") === 'function');
ok('Blackout', ev("typeof Blackout") === 'function');
ok('generujEspNow', ev("typeof generujEspNow") === 'function');
ok('przelaczZakladke', ev("typeof przelaczZakladke") === 'function');
ok('renderEdytorSceny', ev("typeof renderEdytorSceny") === 'function');
ok('przelaczPrawa', ev("typeof przelaczPrawa") === 'function');

let bad=0;
t.forEach(([n,c])=>{ if(!c){console.log('❌ '+n); bad++;} });
console.log(bad? `${bad} błędów` : `✅ ${t.length}/${t.length} testów OK`);

/* --- test struktury zwloki --- */
console.log('\n--- test: zwloka miedzy krokami ---');
let pass = 0, fail = 0;
const chk = (n, c) => { c ? pass++ : (fail++, console.log('❌ ' + n)); };

ev("ED.spektakl = BIBLIOTEKA[0]; ED.idxSceny = 5;");  // 3.1 SALON: 2 kroki

// krok 1 nie ma zwloki, krok 2 ma czas 2s
chk('krok1 czas=0',  ev("ED.spektakl.sceny[5].kroki[0].czasS") === 0);
chk('krok2 czas=2',  ev("ED.spektakl.sceny[5].kroki[1].czasS") === 2);
chk('2 kroki',       ev("ED.spektakl.sceny[5].kroki.length") === 2);

// dodanie 3. kroku -> domyslnie 0
ev("ED.spektakl.sceny[5].kroki.push(nowyKrok())");
chk('nowy krok ma czas 0', ev("ED.spektakl.sceny[5].kroki[2].czasS") === 0);
chk('3 kroki',             ev("ED.spektakl.sceny[5].kroki.length") === 3);

// usuniecie kroku 2 -> zostaja 2 kroki, krok 1 zawsze bez zwloki
ctx.confirm = () => true;
ev("ED.spektakl.sceny[5].kroki[1].czasS = 3");
ev("usunKrok(1)");
chk('po usunieciu: 2 kroki',      ev("ED.spektakl.sceny[5].kroki.length") === 2);
chk('krok1 bez zwloki (0s)',      ev("ED.spektakl.sceny[5].kroki[0].czasS") === 0);

// usuniecie pierwszego kroku -> nowy pierwszy tez bez zwloki
ev("ED.spektakl.sceny[5].kroki[1].czasS = 7");
ev("usunKrok(0)");
chk('nowy krok1 bez zwloki',      ev("ED.spektakl.sceny[5].kroki[0].czasS") === 0);

console.log(fail === 0 ? `✅ ${pass}/${pass} testów zwloki OK` : `${fail} błędów`);
process.exit(fail ? 1 : 0);
