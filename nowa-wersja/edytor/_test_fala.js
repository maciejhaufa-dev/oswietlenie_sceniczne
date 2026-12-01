/* ==========================================================================
   TESTY FALI — efekt ciągły na dwóch magistralach DMX
   Uruchomienie: node _test_fala.js
   ========================================================================== */

const fs = require('fs');
const vm = require('vm');

let ok = 0, zle = 0;
function check(nazwa, warunek) {
    if (warunek) { ok++; console.log('✅ ' + nazwa); }
    else { zle++; console.log('❌ ' + nazwa); }
}

// ---------- środowisko jak w przeglądarce ----------
// Atrapa elementu DOM — na tyle bogata, by _ed.js wykonało się bez wyjątku
// (startEdytora() woła renderSpektakle(), które sięga po querySelector).
function nowyEl(id) {
    return {
        id: id || '', value: '', innerHTML: '', textContent: '', className: '',
        style: {}, children: [], dataset: {}, onclick: null,
        parentNode: { appendChild() {}, querySelector() { return nowyEl(); } },
        classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
        appendChild(c) { this.children.push(c); return c; },
        insertAdjacentHTML() {},
        addEventListener() {},
        removeChild() {},
        querySelector() { return nowyEl(); },
        querySelectorAll() { return []; }
    };
}

const elementy = {};
function el(id) {
    if (!elementy[id]) elementy[id] = nowyEl(id);
    return elementy[id];
}

const document = {
    getElementById: el,
    querySelector: () => nowyEl(),
    querySelectorAll: () => [],
    createElement: () => nowyEl(),
    addEventListener() {},
    readyState: 'complete'
};

const sandbox = {
    document,
    console,
    setTimeout: (f) => f(),
    Math, Date, JSON, Object, Array, String, Number, parseInt, parseFloat, isNaN
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;

vm.createContext(sandbox);

const dataJs = fs.readFileSync('data.js', 'utf8');
const edJs = fs.readFileSync('_ed.js', 'utf8');
vm.runInContext(dataJs, sandbox, { filename: 'data.js' });
vm.runInContext(edJs, sandbox, { filename: '_ed.js' });

// const/let z vm nie lądują na obiekcie sandbox - dlatego czytamy przez runInContext
const ev = expr => vm.runInContext(expr, sandbox);
const FALA = ev('FALA_DOMYSLNA');

console.log('\n================ FALA: model danych ================');

check('FALA_DOMYSLNA istnieje', typeof FALA === 'object');
check('bus A = 18 (lewy)', FALA.busA === 18);
check('adres A = 30', FALA.adresA === 30);
check('bus B = 27 (prawy)', FALA.busB === 27);
check('adres B = 60', FALA.adresB === 60);
check('turkus: r=0 g=120 b=190', FALA.r === 0 && FALA.g === 120 && FALA.b === 190);
check('moc 100–200', FALA.mocMin === 100 && FALA.mocMax === 200);
check('rozbieg 4 s', FALA.rozbiegS === 4);
check('zamach 2 s', FALA.zamachS === 2);
check('cykl 8 s', FALA.okresS === 8);
check('iskrzenie domyślnie OFF', FALA.iskrzenie === 0);

console.log('\n================ FALA: strobe ================');

check('0% → 0 (wyłączony)', ev('falaStrobe')(0) === 0);
check('null → 0', ev('falaStrobe')(null) === 0);
check('1% → 11', ev('falaStrobe')(1) === 11);
check('100% → 255', ev('falaStrobe')(100) === 255);
check('101% przycięte do 255', ev('falaStrobe')(101) === 255);
let zleStrobe = 0;
for (let i = 1; i <= 100; i++) if (ev('falaStrobe')(i) < 11) zleStrobe++;
check('żaden procent >0 nie wpada w 1–10', zleStrobe === 0);

console.log('\n================ FALA: kanały ================');

const ka = ev('falaKanaly')(30);
check('adres 30: R=30', ka.R === 30);
check('adres 30: G=31', ka.G === 31);
check('adres 30: B=32', ka.B === 32);
check('adres 30: W=33', ka.W === 33);
check('adres 30: moc=34', ka.moc === 34);
check('adres 30: strobe=35', ka.strobe === 35);

const kb = ev('falaKanaly')(60);
check('adres 60: moc=64', kb.moc === 64);
check('adres 60: strobe=65', kb.strobe === 65);

console.log('\n================ FALA: formularz → akcja ================');

// wypełnij formularz jak operator
el('fala-bus-a').value = '18';
el('fala-addr-a').value = '30';
el('fala-bus-b').value = '27';
el('fala-addr-b').value = '60';
el('fala-r').value = '10';
el('fala-g').value = '130';
el('fala-b').value = '200';
el('fala-w').value = '5';
el('fala-min').value = '120';
el('fala-max').value = '210';
el('fala-okres').value = '10';
el('fala-rozbieg').value = '3';
el('fala-zamach').value = '1.5';
el('fala-iskrzenie').value = '25';

const akcja = ev('zbierzFale')();
check('typ = fala', akcja.typ === 'fala');
check('busA 18', akcja.busA === 18);
check('adresA 30', akcja.adresA === 30);
check('busB 27', akcja.busB === 27);
check('adresB 60', akcja.adresB === 60);
check('kolor r=10', akcja.r === 10);
check('kolor g=130', akcja.g === 130);
check('kolor b=200', akcja.b === 200);
check('kolor w=5', akcja.w === 5);
check('mocMin 120', akcja.mocMin === 120);
check('mocMax 210', akcja.mocMax === 210);
check('okresS 10', akcja.okresS === 10);
check('rozbiegS 3', akcja.rozbiegS === 3);
check('zamachS 1.5', akcja.zamachS === 1.5);
check('iskrzenie 25', akcja.iskrzenie === 25);
check('typLampy sredni', akcja.typLampy === 'sredni');

console.log('\n================ FALA: lista lamp ================');

// otworzModal powinien dodac opcje FALA na koncu
ev('otworzModal')(0);
const htmlOpcji = el('sel-lamp').innerHTML;
check('opcja WYGAŚ jest pierwsza', htmlOpcji.indexOf('WYGAŚ WSZYSTKO') < htmlOpcji.indexOf('FALA'));
check('opcja FALA istnieje', htmlOpcji.indexOf('FALA') > -1);
check('FALA ma value="fala"', htmlOpcji.indexOf('value="fala"') > -1);
check('FALA jest po lampach', htmlOpcji.indexOf('value="fala"') > htmlOpcji.lastIndexOf('L27'));

console.log('\n================ FALA: render akcji ================');

const sceny = ev('BIBLIOTEKA')[0].sceny;
sceny[2].kroki = [{ czasS: 0, akcje: [akcja] }];
ev('ED.spektakl = BIBLIOTEKA[0]');
ev('ED.idxSceny = 2');

const elAkcji = ev('RenderAkcjaHTML')(akcja, 0, 0);
const tekstAkcji = elAkcji.innerHTML;
check('render: tag FALA', tekstAkcji.indexOf('FALA') > -1);
check('render: oba adresy', tekstAkcji.indexOf('30') > -1 && tekstAkcji.indexOf('60') > -1);
check('render: zakres mocy', tekstAkcji.indexOf('120') > -1 && tekstAkcji.indexOf('210') > -1);
check('render: informacja o efekcie ciągłym', tekstAkcji.indexOf('efekt ciągły') > -1);

console.log('\n================ FALA: generator ESP-NOW ================');

ev('generujEspNow')();
const espHtml = el('esp-list').children.map(c => c.textContent || c.innerHTML).join('\n');
check('ESP: jest nagłówek FALA CIĄGŁA', espHtml.indexOf('FALA CIĄGŁA') > -1);
check('ESP: kanał mocy A = 34', espHtml.indexOf('34') > -1);
check('ESP: kanał mocy B = 64', espHtml.indexOf('64') > -1);
check('ESP: kanał strobe A = 35', espHtml.indexOf('35') > -1);
check('ESP: kanał strobe B = 65', espHtml.indexOf('65') > -1);
check('ESP: opis rozbiegu', espHtml.indexOf('rozbieg') > -1);
check('ESP: cykl', espHtml.indexOf('cykl') > -1);
check('ESP: trwa do zmiany sceny', espHtml.indexOf('zmiany sceny') > -1);

console.log('\n================ FALA: iskrzenie OFF w ESP ================');

const bezStrobe = Object.assign({}, akcja, { iskrzenie: 0 });
sceny[2].kroki = [{ czasS: 0, akcje: [bezStrobe] }];
el('esp-list').children = [];
ev('generujEspNow')();
const espBez = el('esp-list').children.map(c => c.textContent || c.innerHTML).join('\n');
check('ESP: przy iskrzeniu 0 pisze wyłączony', espBez.indexOf('wyłączony') > -1);

console.log('\n=========================================================');
console.log(ok + ' OK, ' + zle + ' błędów');
process.exit(zle ? 1 : 0);
