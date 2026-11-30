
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
vm.runInContext("ED.spektakl = BIBLIOTEKA[0]; ustawTryb('edytuj'); renderListaScen();", ctx);

function check(name, cond){ console.log((cond?'✅ ':'❌ ')+name); if(!cond) process.exitCode=1; }

function zbierz(el){
  if(!el) return '';
  let t = (el._html||'') + (el._text||'') + ' ';
  t += (el.children||[]).map(zbierz).join(' ');
  return t;
}
const lista  = zbierz(store['lista-scen']);

vm.runInContext("otworzSceneWEdycji(5);", ctx);
const detale = zbierz(store['editor-detale']);

check('lista scen ma >= 22 pozycje', store['lista-scen'].children.length >= 22);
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

vm.runInContext("ustawTryb('graj'); renderEdytorSceny();", ctx);
let d = zbierz(store['editor-detale']);
chk('bez trybu: komunikat o trybie EDYTUJ', d.includes('EDYTUJ'));

vm.runInContext("ustawTryb('edytuj'); otworzSceneWEdycji(5);", ctx);
d = zbierz(store['editor-detale']);
chk('po wejściu: pole NUMER / NAZWA', d.includes('NUMER / NAZWA'));
chk('po wejściu: KROKI', d.includes('KROKI'));

vm.runInContext("ustawTryb('graj');", ctx);
chk('po wyjściu: tryb=graj', vm.runInContext("ED.tryb", ctx) === 'graj');

// zakladka EDYTOR ukryta poza trybem
// zakladka EDYTOR SWIATEL jest ZAWSZE widoczna
const html = fs.readFileSync('index.html','utf8');
chk('zakladka EDYTOR SWIATEL istnieje', html.includes('EDYTOR ŚWIATEŁ'));
chk('brak display:none na zakladce', !/id="tab-edycja"\s+style="display:none;"/.test(html));
chk('pasek GRAJ/EDYTUJ', html.includes('btn-graj') && html.includes('btn-edytuj'));

/* --- drag & drop + WYGAŚ WSZYSTKO --- */
console.log('\n--- drag&drop + WYGAŚ ---');
(function(){ const s=fs.readFileSync('script.js','utf8');
  chk('drag&drop: draggable', s.includes("d.draggable"));
  chk('drag&drop: ondragstart', s.includes('ondragstart'));
  chk('drag&drop: ondrop', s.includes('ondrop'));
  chk('drag&drop: przeniesScene', s.includes('function przeniesScene'));
  chk('WYGAŚ w liscie lamp', s.includes('WYGAŚ WSZYSTKO</option>'));
  chk('przycisk + DODAJ SCENĘ', s.includes('DODAJ SCENĘ'));
})();

// test kolejnosci po przeniesieniu
vm.runInContext("ED.spektakl = BIBLIOTEKA[0]; ED.tryb='edytuj';", ctx);
const przed = vm.runInContext("ED.spektakl.sceny.map(s=>s.opis).join(',')", ctx);
vm.runInContext("przeniesScene(0, 2)", ctx);
const po = vm.runInContext("ED.spektakl.sceny.map(s=>s.opis).join(',')", ctx);
chk('przeniesScene zmienia kolejnosc', przed !== po);
chk('przeniesiona scena jest na miejscu 3', 
    vm.runInContext("ED.spektakl.sceny[2].opis", ctx) === 'UPADEK');
