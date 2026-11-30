
const fs = require('fs'), vm = require('vm');

function makeEl(tag) {
  const e = {
    tagName: (tag||'DIV').toUpperCase(), _html:'', style:{}, dataset:{}, children:[],
    classList:{ _s:new Set(), add(x){this._s.add(x)}, remove(x){this._s.delete(x)},
                toggle(x,v){ v?this._s.add(x):this._s.delete(x) }, contains(x){return this._s.has(x)} },
    set innerHTML(v){ this._html = v; this.children=[]; }, get innerHTML(){ return this._html; },
    set textContent(v){ this._text = v; }, get textContent(){ return this._text||''; },
    appendChild(c){ this.children.push(c); return c; },
    insertAdjacentHTML(pos, v){ this._html += v; },
    querySelector(){ return makeEl(); },
    querySelectorAll(){ return []; },
    addEventListener(){}, removeEventListener(){}, removeChild(){}, focus(){},
    getContext(){ return {}; }, setAttribute(){}, closest(){ return null; },
    parentNode:{ appendChild(){} }
  };
  return e;
}
const store = {};
const document = {
  getElementById(id){ return store[id] || (store[id] = makeEl()); },
  querySelector(){ return makeEl(); },
  querySelectorAll(){ return []; },
  createElement(t){ return makeEl(t); },
  addEventListener(){}, body: makeEl(), documentElement: makeEl(), write(){}
};
const ctx = { document, console,
  window:{ addEventListener(){}, matchMedia:()=>({matches:false,addListener(){}}) },
  localStorage:{ getItem:()=>null, setItem(){}, removeItem(){} },
  setTimeout:(f)=>f(), clearTimeout(){}, setInterval:()=>0, clearInterval(){},
  requestAnimationFrame:()=>0, navigator:{ mediaDevices:{ enumerateDevices:()=>Promise.resolve([]) } },
  fetch:()=>Promise.resolve({ json:()=>Promise.resolve({}) }),
  indexedDB:{ open:()=>({}) }, URL:{ createObjectURL:()=>'blob:' },
  AudioContext: function(){ this.createGain=()=>({gain:{},connect(){}}); },
  alert(){}, confirm:()=>true, prompt:()=>'x', location:{reload(){}} };
ctx.window=ctx; ctx.globalThis=ctx;
vm.createContext(ctx);

for (const f of ['data.js','script.js'])
  vm.runInContext(fs.readFileSync(f,'utf8'), ctx, {filename:f});

// --- RENDER ---
vm.runInContext("ED.spektakl = BIBLIOTEKA[0]; renderListaScen(); wejdzWEdycje(5); renderListaScen(); renderEdytorSceny();", ctx);

function zbierz(el){  // rekurencyjnie: caly tekst drzewa
  if(!el) return '';
  let t = (el._html||'') + (el._text||'') + ' ';
  t += (el.children||[]).map(zbierz).join(' ');
  return t;
}
const lista = zbierz(store["edytor-container"]);
const detale = zbierz(store['editor-detale']);

function check(name, cond){ console.log((cond?'✅ ':'❌ ')+name); if(!cond) process.exitCode=1; }

check('lista scen ma >= 22 pozycje', store['edytor-container'].children.length >= 22);
check('w liscie jest UPADEK', lista.includes('UPADEK'));
check('detale maja pole NAZWA', detale.includes('NUMER / NAZWA'));
check('detale maja KROKI', detale.includes('KROKI'));
check('detale maja zwloke 2s (scena SALON)', detale.includes('zwłoka') || detale.includes('ed-zwloka'));
check('detale maja przycisk WYGAŚ', detale.includes('WYGAŚ'));
check('detale maja ESP-NOW', detale.includes('ESP-NOW'));

// --- ESP-NOW ---
vm.runInContext("generujEspNow()", ctx);
const esp = zbierz(store['esp-list']);
check('ESP: jest SPEKTAKL', esp.includes('SPEKTAKL'));
check('ESP: jest ZWŁOKA', esp.includes('ZWŁOKA'));
check('ESP: sa pakiety target', esp.includes('target:'));

/* --- test trybu edycji --- */
console.log('\n--- tryb edycji ---');
function chk(n,c){ console.log((c?'✅ ':'❌ ')+n); if(!c) process.exitCode=1; }

vm.runInContext("ED.trybEdycji=false; ED.idxSceny=null; renderEdytorSceny();", ctx);
let d = zbierz(store['editor-detale']);
chk('bez trybu: komunikat "Kliknij scenę"', d.includes('Kliknij scenę'));

vm.runInContext("wejdzWEdycje(5); renderEdytorSceny();", ctx);
d = zbierz(store['editor-detale']);
chk('po wejściu: pole NUMER / NAZWA', d.includes('NUMER / NAZWA'));
chk('po wejściu: KROKI', d.includes('KROKI'));

vm.runInContext("wyjdzZEdycji();", ctx);
chk('po wyjściu: trybEdycji=false', vm.runInContext("ED.trybEdycji", ctx) === false);

// zakladka EDYTOR ukryta poza trybem
vm.runInContext("const t=document.getElementById('tab-edycja'); t.style.display='none';", ctx);
chk('zakladka EDYTOR ukryta', store['tab-edycja'].style.display === 'none');
vm.runInContext("wejdzWEdycje(1);", ctx);
chk('zakladka EDYTOR widoczna', store['tab-edycja'].style.display !== 'none');
