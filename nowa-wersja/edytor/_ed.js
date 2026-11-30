/* ==========================================================================
   EDYTOR NO-CODE — logika dopisana do oryginalnego script.js
   Nie rusza grania scen: renderScenes()/sendScene() zostają jak były,
   ale lista scen czyta z aktywnego spektaklu (ED.spektakl).
   ========================================================================== */

let ED = { spektakl: null, idxSceny: null, krokIdx: null, akcjaIdx: null, seq: null,
           trybEdycji: false };

const $id = x => document.getElementById(x);

/* ------------------------------------------------------------------ ZAKŁADKI LEWE */
function przelaczZakladke(nazwa) {
    document.querySelectorAll('.tab[data-tab]').forEach(t =>
        t.classList.toggle('active', t.dataset.tab === nazwa));
    document.querySelectorAll('.tab-pane').forEach(p =>
        p.classList.toggle('active', p.dataset.pane === nazwa));

    if (nazwa === 'spektakle') renderSpektakle();
    if (nazwa === 'graj') renderScenes();
}

/* ------------------------------------------------------------------ ZAKŁADKI PRAWE */
function przelaczPrawa(ktora) {
    document.querySelectorAll('.tab[data-rtab]').forEach(t =>
        t.classList.toggle('active', t.dataset.rtab === ktora));
    document.querySelectorAll('.right-pane').forEach(p =>
        p.classList.toggle('active', p.id === 'pane-' + ktora));
    if (ktora === 'edycja') renderEdytorSceny();
}

/* ------------------------------------------------------------------ TRYB EDYCJI */
function wejdzWEdycje(i) {
    ED.trybEdycji = true;
    ED.idxSceny = i;
    const tab = document.getElementById('tab-edycja');
    if (tab) tab.style.display = '';          // zakladka sie pojawia
    przelaczPrawa('edycja');
    renderScenes();                            // lista po lewej: zaznaczona scena
}

function wyjdzZEdycji() {
    ED.trybEdycji = false;
    ED.idxSceny = null;
    const tab = document.getElementById('tab-edycja');
    if (tab) tab.style.display = 'none';       // zakladka znika
    przelaczPrawa('pdf');
    renderScenes();
}

/* ------------------------------------------------------------------ SPEKTAKLE */
function renderSpektakle() {
    const box = $id('spektakle-container');
    if (!box) return;
    box.innerHTML = '';

    BIBLIOTEKA.forEach(sp => {
        const akt = ED.spektakl && ED.spektakl.id === sp.id;
        const d = document.createElement('div');
        d.className = 'sp-row' + (akt ? ' aktualny' : '');
        d.innerHTML = `
            <div class="sp-info">
                <div class="sp-name">${sp.nazwa}</div>
                <div class="sp-meta">${sp.sceny.length} scen ${akt ? '· AKTUALNY' : ''}</div>
            </div>
            <button class="sp-btn ${akt ? 'zielony' : ''}">${akt ? '✓' : 'WYBIERZ'}</button>`;
        d.querySelector('button').onclick = () => {
            ED.spektakl = sp;
            ED.idxSceny = null;
            renderSpektakle();
            renderListaScen();
            renderEdytorSceny();
            renderScenes();          // odśwież też tryb grania
        };
        box.appendChild(d);
    });

    const nowy = document.createElement('button');
    nowy.className = 'ed-nowy';
    nowy.textContent = '+ NOWY SPEKTAKL';
    nowy.onclick = () => {
        const n = prompt('Nazwa nowego spektaklu:', 'Nowy spektakl');
        if (!n) return;
        const sp = nowySpektakl(n);
        BIBLIOTEKA.push(sp);
        ED.spektakl = sp;
        ED.idxSceny = null;
        renderSpektakle();
        renderListaScen();
        renderEdytorSceny();
        renderScenes();
    };
    box.appendChild(nowy);
}

/* ------------------------------------------------------------------ LISTA SCEN (lewa) */
function renderListaScen() {
    const box = $id('edytor-container');
    if (!box) return;
    box.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'ed-head';
    head.innerHTML = `<button onclick="nowaScenaEd()">+ NOWA SCENA</button>`;
    box.appendChild(head);

    if (!ED.spektakl) {
        box.insertAdjacentHTML('beforeend', `<div class="ed-empty">Wybierz spektakl w zakładce SPEKTAKLE.</div>`);
        return;
    }
    if (!ED.spektakl.sceny.length) {
        box.insertAdjacentHTML('beforeend', `<div class="ed-empty">Ten spektakl nie ma jeszcze scen.</div>`);
        return;
    }

    ED.spektakl.sceny.forEach((sc, i) => {
        const d = document.createElement('div');
        d.className = 'ed-scena' + (ED.idxSceny === i ? ' wybrana' : '');
        d.innerHTML = `
            <div class="ed-scena-c">
                <div class="ed-scena-n">${sc.nazwa} ${sc.opis || ''}</div>
                <div class="ed-scena-o">${sc.gasi ? 'CIEMNOŚĆ' : sc.kroki.length + ' kroków'}</div>
            </div>
            <span class="ed-scena-t">${sc.czas || '--:--'}</span>
            <button class="ed-edit" title="edytuj scenę">✎</button>
            <button class="ed-x" title="usuń">×</button>`;

        // klik w wiersz = wejscie w edycje tej sceny
        d.onclick = e => {
            if (e.target.classList.contains('ed-x') || e.target.classList.contains('ed-edit')) return;
            wejdzWEdycje(i);
            renderListaScen();
            renderEdytorSceny();
        };
        d.querySelector('.ed-edit').onclick = e => {
            e.stopPropagation();
            wejdzWEdycje(i);
            renderListaScen();
            renderEdytorSceny();
        };
        d.querySelector('.ed-x').onclick = e => {
            e.stopPropagation();
            if (!confirm(`Usunąć scenę "${sc.nazwa} ${sc.opis || ''}"?`)) return;
            ED.spektakl.sceny.splice(i, 1);
            if (ED.idxSceny >= ED.spektakl.sceny.length) { ED.idxSceny = null; ED.trybEdycji = false; }
            renderListaScen();
            renderEdytorSceny();
            renderScenes();
        };
        box.appendChild(d);
    });
}

function nowaScenaEd() {
    if (!ED.spektakl) return;
    const n = prompt('Numer sceny (np. 1.0):', (ED.spektakl.sceny.length + 1) + '.0');
    if (!n) return;
    const o = prompt('Nazwa / opis (np. UPADEK):', 'NOWA SCENA');
    if (o === null) return;

    const sc = nowaScena(n);
    sc.opis = o;
    if (/ciemno/i.test(o)) { sc.gasi = true; sc.kroki = []; }

    ED.spektakl.sceny.push(sc);
    ED.idxSceny = ED.spektakl.sceny.length - 1;
    renderListaScen();
    przelaczPrawa('edycja');
    renderEdytorSceny();
    renderScenes();
}

/* ------------------------------------------------------------------ EDYTOR SCENY (prawa) */
function renderEdytorSceny() {
    const box = $id('editor-detale');
    if (!box) return;
    box.innerHTML = '';

    if (!ED.spektakl) {
        box.innerHTML = `<div class="ed-empty" style="padding:30px 20px;line-height:1.9;">
            <div style="font-size:1.5em;color:#3498db;font-weight:900;margin-bottom:10px;">EDYCJA ŚWIATEŁ</div>
            Wybierz spektakl w zakładce <b>SPEKTAKLE</b>.
        </div>`;
        return;
    }
    if (!ED.trybEdycji || ED.idxSceny === null || !ED.spektakl.sceny[ED.idxSceny]) {
        box.innerHTML = `<div class="ed-empty" style="padding:30px 20px;line-height:1.9;">
            <div style="font-size:1.5em;color:#3498db;font-weight:900;margin-bottom:10px;">EDYTOR ŚWIATEŁ</div>
            Spektakl: <b style="color:#2ecc71;">${ED.spektakl.nazwa}</b><br>
            Scen: <b>${ED.spektakl.sceny.length}</b><br><br>
            <span style="color:#f39c12;">← Kliknij scenę na liście „ŚWIATŁA"</span>,<br>
            żeby wejść w edycję.
        </div>`;
        return;
    }

    const sc = ED.spektakl.sceny[ED.idxSceny];

    /* --- pola podstawowe --- */
    const pole = (lab, val, onch) => {
        const d = document.createElement('div');
        d.innerHTML = `<div class="ed-label">${lab}</div>
                       <input class="ed-pole" value="${(val || '').replace(/"/g, '&quot;')}">`;
        d.querySelector('input').onchange = e => { onch(e.target.value); };
        return d;
    };
    box.appendChild(pole('NUMER / NAZWA', sc.nazwa, v => { sc.nazwa = v; renderListaScen(); }));
    box.appendChild(pole('OPIS', sc.opis, v => { sc.opis = v; renderListaScen(); }));
    box.appendChild(pole('CZAS DLA OPERATORA (mm:ss)', sc.czas, v => { sc.czas = v; renderListaScen(); renderScenes(); }));

    /* --- scena typu CIEMNOŚĆ --- */
    if (sc.gasi) {
        box.insertAdjacentHTML('beforeend',
            `<div class="ed-uwaga">SCENA TYPU „CIEMNOŚĆ" — gasi wszystko (stopAll).</div>`);
        return;
    }

    box.insertAdjacentHTML('beforeend', `<div class="ed-label">KROKI</div>`);

    // krok 1 nie ma zwłoki (nie ma przed nim przejścia)
    if (sc.kroki.length) sc.kroki[0].czasS = 0;

    sc.kroki.forEach((k, ki) => {

        /* --- wiersz zwłoki PRZED krokiem (poza pierwszym) --- */
        if (ki > 0) {
            const zw = document.createElement('div');
            zw.className = 'ed-zwloka';
            zw.innerHTML = `<span class="ed-zwloka-icon">⏱</span>
                            <span class="ed-zwloka-txt">zwłoka czasowa</span>
                            <input class="ed-czas" type="number" min="0" step="0.1" value="${k.czasS}">
                            <span class="ed-zwloka-txt">s</span>`;
            zw.querySelector('input').onchange = e => { k.czasS = parseFloat(e.target.value) || 0; };
            box.appendChild(zw);
        }

        /* --- krok --- */
        const d = document.createElement('div');
        d.className = 'ed-krok';
        d.innerHTML = `<div class="ed-krok-head">
                           <span class="ed-krok-nr">KROK ${ki + 1}</span>
                           <button class="ed-x" title="usuń krok">×</button>
                       </div>`;
        d.querySelector('.ed-x').onclick = () => usunKrok(ki);

        k.akcje.forEach((a, ai) => d.appendChild(RenderAkcjaHTML(a, ki, ai)));

        if (!k.akcje.length) {
            d.insertAdjacentHTML('beforeend',
                `<div class="ed-empty" style="padding:4px;">brak akcji</div>`);
        }

        const addRow = document.createElement('div');
        addRow.style.cssText = 'display:flex;gap:4px;';

        const add = document.createElement('button');
        add.className = 'ed-add';
        add.textContent = '+ akcja';
        add.onclick = () => otworzModal(ki);
        addRow.appendChild(add);

        const gas = document.createElement('button');
        gas.className = 'ed-add ed-add-gas';
        gas.textContent = '■ WYGAŚ';
        gas.title = 'Dodaj WYGAŚ WSZYSTKO (stopAll) do tego kroku';
        gas.onclick = () => dodajGas(ki);
        addRow.appendChild(gas);

        d.appendChild(addRow);
        box.appendChild(d);
    });

    /* --- przyciski pod krokami --- */
    const foot = document.createElement('div');
    foot.className = 'ed-head';
    foot.style.marginTop = '8px';
    foot.innerHTML = `<button style="background:#2980b9;border-color:#2980b9;"
                       onclick="dodajKrok()">+ DODAJ KROK</button>`;
    box.appendChild(foot);

    const foot2 = document.createElement('div');
    foot2.className = 'ed-head';
    foot2.innerHTML = `<button onclick="pokazEspNow()">▶ ESP-NOW</button>
                       <button style="background:#e67e22;border-color:#e67e22;"
                          onclick="testSceny()">▶ TEST</button>`;
    box.appendChild(foot2);
}

function dodajKrok() {
    if (ED.idxSceny === null) return;
    ED.spektakl.sceny[ED.idxSceny].kroki.push(nowyKrok());
    renderEdytorSceny();
    renderListaScen();
}

function usunKrok(ki) {
    if (ED.idxSceny === null) return;
    const kroki = ED.spektakl.sceny[ED.idxSceny].kroki;
    if (!confirm('Usunąć krok ' + (ki + 1) + '?')) return;
    kroki.splice(ki, 1);
    if (kroki.length) kroki[0].czasS = 0;
    renderEdytorSceny();
    renderListaScen();
}

function dodajGas(krokIdx) {
    if (ED.idxSceny === null) return;
    ED.spektakl.sceny[ED.idxSceny].kroki[krokIdx].akcje.push(akcjaGas());
    renderEdytorSceny();
}

function RenderAkcjaHTML(a, ki, ai) {
    const el = document.createElement('div');
    el.className = 'ed-akcja ' + a.typ;
    let txt = '';

    if (a.typ === 'gas') {
        txt = `<span class="ed-tag gas">STOP</span> <b>WYGAŚ WSZYSTKO</b>
               <small>(master + slave + DMX)</small>`;
    } else if (a.typ === 'onoff') {
        txt = `<span class="ed-tag onoff">ON/OFF</span> L${a.lampa}
               <b>${a.on ? 'ON' : 'OFF'}</b>`;
    } else if (a.typ === 'dim') {
        txt = `<span class="ed-tag dim">DIM</span> L${a.lampa}
               <b>${a.start} → ${a.koniec}</b> w ${a.czasS} s`;
    } else if (a.typ === 'dmx') {
        const t = typDmx(a.typLampy);
        const k0 = a.seq.kroki[0] ? a.seq.kroki[0].wartosci : {};
        txt = `<span class="ed-tag dmx">DMX</span> L${a.lampa} · ${t.nazwa} · adres ${a.adres}
               <br><small>${t.kanaly.map(c => c + ':' + (k0[c] ?? 0)).join('  ')}</small>`;
        if (a.seq.kroki.length > 1) {
            txt += `<br><small style="color:#1abc9c;">sekwencja: ${a.seq.kroki.length} kroków</small>`;
        }
    }

    el.innerHTML = `<div class="ed-akcja-txt">${txt}</div><button class="ed-x">×</button>`;
    el.querySelector('.ed-x').onclick = () => {
        ED.spektakl.sceny[ED.idxSceny].kroki[ki].akcje.splice(ai, 1);
        renderEdytorSceny();
    };
    return el;
}

/* ------------------------------------------------------------------ MODAL AKCJI */
function otworzModal(krokIdx) {
    ED.krokIdx = krokIdx;
    ED.seq = null;

    const sel = $id('sel-lamp');
    sel.innerHTML = `<option value="0">${LAMPA_GAS.label}</option>`
        + LAMPY.map(l => `<option value="${l.nr}">${l.label}</option>`).join('');
    sel.value = 10;

    $id('akcja-overlay').style.display = 'flex';
    onLampaChange();
}

function zamknijModal() { $id('akcja-overlay').style.display = 'none'; }

function onLampaChange() {
    const nr = +$id('sel-lamp').value;
    ['form-onoff', 'form-dim', 'form-dmx', 'gas-info'].forEach(id => {
        const e = $id(id); if (e) e.style.display = 'none';
    });

    if (nr === 0) { $id('gas-info').style.display = 'flex'; return; }

    const l = lampa(nr);
    if (l.typ === 'onoff') {
        $id('form-onoff').style.display = 'block';
    } else if (l.typ === 'dim') {
        $id('form-dim').style.display = 'block';
        aktualizujDim();
    } else {
        $id('form-dmx').style.display = 'block';
        $id('sel-type').innerHTML = TYPY_DMX.map(t =>
            `<option value="${t.id}">${t.nazwa}</option>`).join('');
        $id('seq-preview').style.display = 'none';
        ED.seq = null;
        onDmxChange();
    }
}

function wybierzOnOff(btn) {
    btn.parentNode.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
}

function aktualizujDim() {
    const s = +$id('dim-start').value, k = +$id('dim-end').value, t = +$id('dim-time').value;
    $id('dim-info').textContent = `${s} → ${k} w ${t} s`;
    const dir = $id('dim-dir');
    if (s > k)      { dir.textContent = 'WYGASZANIE';  dir.style.color = '#e74c3c'; }
    else if (s < k) { dir.textContent = 'ROZJAŚNIANIE'; dir.style.color = '#2ecc71'; }
    else            { dir.textContent = 'BEZ ZMIAN';   dir.style.color = '#f39c12'; }
}

function onDmxChange() {
    const typ = typDmx($id('sel-type').value);
    const bus = +$id('sel-bus').value;
    const addr = +$id('in-addr').value;

    const zajete = zbierzZajete(bus);
    const zakres = [];
    for (let i = 0; i < typ.kanaly.length; i++) zakres.push(addr + i);
    const kol = zakres.filter(a => zajete.includes(a));
    const info = $id('addr-info');
    info.innerHTML = kol.length
        ? `<span class="err">⚠ kolizja: kanały ${kol.join(', ')}</span>`
        : `<span class="ok">✓ kanały ${addr}–${addr + typ.kanaly.length - 1} wolne</span>`;

    const box = $id('dmx-params');
    box.innerHTML = '';
    typ.kanaly.forEach(kan => {
        const d = document.createElement('div');
        d.className = 'ed-param';
        const v = (kan === 'R' || kan === 'G' || kan === 'B') ? 255 : 0;
        const col = kan === 'R' ? '#ff0000' : kan === 'G' ? '#00ff00'
                  : kan === 'B' ? '#0000ff' : '#ffffff';
        d.innerHTML = `<label>${POLE_LABEL[kan] || kan}</label>
                       <input type="number" min="0" max="255" value="${v}" data-kan="${kan}">
                       <input type="color" value="${col}">`;
        box.appendChild(d);
    });
}

function zbierzZajete(bus) {
    const out = [];
    if (!ED.spektakl) return out;
    ED.spektakl.sceny.forEach(sc => (sc.kroki || []).forEach(k => k.akcje.forEach(a => {
        if (a.typ === 'dmx' && a.lampa === bus) {
            const t = typDmx(a.typLampy);
            for (let i = 0; i < t.kanaly.length; i++) out.push(a.adres + i);
        }
    })));
    return out;
}

function utworzSekwencje() {
    const wart = {};
    document.querySelectorAll('#dmx-params [data-kan]').forEach(i => { wart[i.dataset.kan] = +i.value; });
    ED.seq = { kroki: [{ wartosci: { ...wart }, czasS: 0 }] };
    rysujSekwencje();
}

function rysujSekwencje() {
    const box = $id('seq-preview');
    if (!ED.seq) { box.style.display = 'none'; return; }
    box.style.display = 'block';
    const typ = typDmx($id('sel-type').value);

    box.innerHTML = `<div class="ed-seq-head">SEKWENCJA</div>`;
    ED.seq.kroki.forEach((kr, i) => {
        const row = document.createElement('div');
        row.className = 'ed-seq-row';
        row.innerHTML = `<span class="ed-seq-nr">KROK ${i + 1}</span>`
            + typ.kanaly.map(c => `<span class="ed-seq-mini">${c}<input type="number"
                 min="0" max="255" value="${kr.wartosci[c] ?? 0}" data-sk="${i}:${c}"></span>`).join('')
            + `<span class="ed-seq-mini czas">czas<input type="number" min="0" step="0.1"
                 value="${kr.czasS}" data-st="${i}"> s</span>
               <button class="ed-x" data-sdel="${i}">×</button>`;
        box.appendChild(row);
    });

    box.querySelectorAll('[data-sk]').forEach(inp => inp.onchange = e => {
        const [i, c] = e.target.dataset.sk.split(':');
        ED.seq.kroki[+i].wartosci[c] = +e.target.value;
    });
    box.querySelectorAll('[data-st]').forEach(inp => inp.onchange = e => {
        ED.seq.kroki[+e.target.dataset.st].czasS = +e.target.value;
    });
    box.querySelectorAll('[data-sdel]').forEach(b => b.onclick = () => {
        ED.seq.kroki.splice(+b.dataset.sdel, 1);
        rysujSekwencje();
    });

    const add = document.createElement('button');
    add.className = 'ed-add';
    add.textContent = '+ kolejny krok sekwencji';
    add.onclick = () => {
        const last = ED.seq.kroki[ED.seq.kroki.length - 1];
        ED.seq.kroki.push({ wartosci: { ...last.wartosci }, czasS: 0 });
        rysujSekwencje();
    };
    box.appendChild(add);
}

function zapiszAkcje() {
    const nr = +$id('sel-lamp').value;
    const krok = ED.spektakl.sceny[ED.idxSceny].kroki[ED.krokIdx];

    if (nr === 0) {
        krok.akcje.push(akcjaGas());
        zamknijModal(); renderEdytorSceny(); return;
    }

    const l = lampa(nr);
    let akcja = null;

    if (l.typ === 'onoff') {
        const act = $id('form-onoff').querySelector('.seg-btn.active');
        akcja = { lampa: nr, typ: 'onoff', on: act ? +act.dataset.v : 1 };
    } else if (l.typ === 'dim') {
        akcja = {
            lampa: nr, typ: 'dim',
            start: +$id('dim-start').value,
            koniec: +$id('dim-end').value,
            czasS: +$id('dim-time').value
        };
    } else {
        const typ = typDmx($id('sel-type').value);
        const bus = +$id('sel-bus').value;
        const addr = +$id('in-addr').value;
        let seq = ED.seq;
        if (!seq) {
            const wart = {};
            document.querySelectorAll('#dmx-params [data-kan]').forEach(i => { wart[i.dataset.kan] = +i.value; });
            seq = { kroki: [{ wartosci: wart, czasS: 0 }] };
        }
        akcja = { lampa: bus, typ: 'dmx', typLampy: typ.id, adres: addr, seq };
    }

    if (!akcja) return;
    krok.akcje.push(akcja);
    zamknijModal();
    renderEdytorSceny();
}

/* ------------------------------------------------------------------ WYKONANIE */
let KOLEJKA = [], kolejkaBusy = false;

function UruchomScene(sp, idx) {
    const sc = sp.sceny[idx];
    if (!sc) return;
    KOLEJKA = []; kolejkaBusy = false;
    if (sc.gasi) { Blackout(); return; }
    if (!sc.kroki.length) return;
    KOLEJKA = sc.kroki.map(k => ({ krok: k }));
    przetwarzajKolejke();
}

function przetwarzajKolejke() {
    if (kolejkaBusy) return;
    const item = KOLEJKA.shift();
    if (!item) return;
    kolejkaBusy = true;
    const odstep = Math.max(10, (item.krok.czasS || 0) * 1000);
    setTimeout(() => {
        (item.krok.akcje || []).forEach(a => {
            if (a.typ === 'gas') Blackout();
        });
        kolejkaBusy = false;
        przetwarzajKolejke();
    }, odstep);
}

function Blackout() { console.log('ESP-NOW: STOP ALL'); }

function testSceny() {
    if (ED.idxSceny === null) return;
    UruchomScene(ED.spektakl, ED.idxSceny);
    pokazEspNow();
}

/* ------------------------------------------------------------------ ESP-NOW */
function pokazEspNow() {
    $id('esp-overlay').style.display = 'flex';
    generujEspNow();
}
function zamknijEsp() { $id('esp-overlay').style.display = 'none'; }

function linia(txt, cls) {
    const d = document.createElement('div');
    d.className = 'esp-linia ' + (cls || '');
    d.textContent = txt;
    return d;
}

function plytkaId(l) {
    return l.plytka === 'master' ? 0 : (l.plytka === 'lewy' ? 1 : 2);
}

function generujEspNow() {
    const box = $id('esp-list');
    if (!box) return;
    box.innerHTML = '';

    if (ED.idxSceny === null || !ED.spektakl) {
        box.appendChild(linia('(wybierz scenę)', 'info'));
        return;
    }
    const sc = ED.spektakl.sceny[ED.idxSceny];
    box.appendChild(linia(`SPEKTAKL: ${ED.spektakl.nazwa}`, 'naglowek'));
    box.appendChild(linia(`SCENA:    ${sc.nazwa} ${sc.opis || ''}`, 'naglowek'));

    if (sc.gasi) {
        box.appendChild(linia('DATA_PACKET { target:1, type:0xFF }  → SLAVE LEWY', 'stop'));
        box.appendChild(linia('DATA_PACKET { target:2, type:0xFF }  → SLAVE PRAWY', 'stop'));
        box.appendChild(linia('MASTER: dmx.clear() + GPIO LOW + PWM 0', 'stop'));
        return;
    }

    let suma = 0;
    sc.kroki.forEach((k, ki) => {
        if (ki > 0) {
            suma += (k.czasS || 0) * 1000;
            box.appendChild(linia(
                (k.czasS || 0) > 0
                    ? `   ⏱  ZWŁOKA ${k.czasS} s  (przejście do kroku ${ki + 1})`
                    : `   ⏱  ZWŁOKA 0 s  (natychmiast, min. 10 ms)`, 'czeka'));
        }
        box.appendChild(linia(`KROK ${ki + 1}`, 'krok'));

        k.akcje.forEach(a => {
            if (a.typ === 'gas') {
                box.appendChild(linia('  { target:1, type:0xFF }  → SLAVE LEWY', 'stop'));
                box.appendChild(linia('  { target:2, type:0xFF }  → SLAVE PRAWY', 'stop'));
                box.appendChild(linia('  MASTER: dmx.clear() + GPIO LOW + PWM 0', 'stop'));
                return;
            }
            if (a.typ === 'onoff') {
                const l = lampa(a.lampa);
                box.appendChild(linia(
                    `  { target:${plytkaId(l)}, type:0, param1:${l.pin}, param2:${a.on} }   L${a.lampa} ${a.on ? 'ON' : 'OFF'}   [${l.plytkaNazwa}]`,
                    a.on ? 'akcja-on' : 'akcja-off'));
            } else if (a.typ === 'dim') {
                const l = lampa(a.lampa);
                const pct = v => Math.round(v / 2.55);
                box.appendChild(linia(
                    `  RAMP ${a.start}→${a.koniec} w ${a.czasS}s   L${a.lampa}   [${l.plytkaNazwa}]`, 'akcja-dim'));
                box.appendChild(linia(
                    `    start:  { target:${plytkaId(l)}, type:1, param1:${l.pin}, param2:${pct(a.start)} }`, 'akcja-dim'));
                box.appendChild(linia(
                    `    koniec: { target:${plytkaId(l)}, type:1, param1:${l.pin}, param2:${pct(a.koniec)} }`, 'akcja-dim'));
            } else if (a.typ === 'dmx') {
                const mag = lampa(a.lampa);
                const t = typDmx(a.typLampy);
                a.seq.kroki.forEach((kr, si) => {
                    if (si > 0) box.appendChild(linia(`    ⏱  ${kr.czasS} s`, 'czeka'));
                    box.appendChild(linia(
                        `  SEK ${si + 1}  adres ${a.adres}  [${t.nazwa}]  [${mag.plytkaNazwa}]`, 'akcja-dmx'));
                    t.kanaly.forEach((c, off) => {
                        box.appendChild(linia(
                            `    { target:${plytkaId(mag)}, type:2, param1:${a.adres + off}, param2:${kr.wartosci[c] ?? 0} }   ch${a.adres + off} ${c}`,
                            'akcja-dmx'));
                    });
                });
            }
        });
    });

    box.appendChild(linia(`— ${sc.kroki.length} krok(ów), ~${suma / 1000} s przejść —`, 'info'));
}

/* ------------------------------------------------------------------ START */
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.tab[data-tab]').forEach(t => {
        t.onclick = () => przelaczZakladke(t.dataset.tab);
    });
    document.querySelectorAll('.tab[data-rtab]').forEach(t => {
        t.onclick = () => przelaczPrawa(t.dataset.rtab);
    });

    ED.spektakl = BIBLIOTEKA[0];
    ED.trybEdycji = false;
    renderSpektakle();
    renderEdytorSceny();
    renderScenes();

    // zakladka EDYTOR SWIATEL jest domyslnie ukryta (pojawia sie w trybie edycji)
    const tab = document.getElementById('tab-edycja');
    if (tab) tab.style.display = 'none';
});
