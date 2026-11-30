// ============================================================================
//  EDYTOR — logika UI
// ============================================================================

let stan = {
  widok: 'shows',
  spektakl: null,
  scenaIdx: null,
  edytowanaAkcja: null,   // { krokIdx, akcjaIdx | null }
  simOpen: false,
  seq: null               // budowana sekwencja
};

const $  = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));

// ---------------------------------------------------------------- NAWIGACJA
function pokaz(id) {
  $$('.screen').forEach(s => s.classList.remove('active'));
  $('#screen-' + id).classList.add('active');
  stan.widok = id;
}

// ---------------------------------------------------------------- BIBLIOTEKA
function renderShows() {
  const box = $('#shows-list');
  box.innerHTML = '';
  BIBLIOTEKA.forEach(sp => {
    const d = document.createElement('div');
    d.className = 'card';
    d.innerHTML = `
      <div class="card-title">${sp.nazwa}</div>
      <div class="card-sub">${sp.opis || ''}</div>
      <div class="card-meta">${sp.sceny.length} scen</div>
      <div class="card-actions">
        <button class="btn-primary" data-open="${sp.id}">OTWÓRZ</button>
      </div>`;
    box.appendChild(d);
  });
  box.querySelectorAll('[data-open]').forEach(b =>
    b.onclick = () => {
      stan.spektakl = BIBLIOTEKA.find(s => s.id === b.dataset.open);
      renderScenes(); pokaz('scenes');
    });
}

// ---------------------------------------------------------------- SCENY
function renderScenes() {
  $('#show-name').textContent = stan.spektakl.nazwa;
  const box = $('#scenes-list');
  box.innerHTML = '';
  stan.spektakl.sceny.forEach((sc, i) => {
    const d = document.createElement('div');
    d.className = 'scene-row';
    d.innerHTML = `
      <span class="scene-id">${i + 1}</span>
      <span class="scene-name">${sc.nazwa} <b>${sc.opis || ''}</b></span>
      <span class="scene-time">${sc.czas || '--:--'}</span>
      <span class="scene-steps">${sc.gasi ? 'CIEMNOŚĆ' : sc.kroki.length + ' kroków'}</span>
      <button class="btn-ghost" data-edit="${i}">EDYTUJ</button>`;
    box.appendChild(d);
  });
  box.querySelectorAll('[data-edit]').forEach(b =>
    b.onclick = () => OtworzScene(+b.dataset.edit));
}

// ---------------------------------------------------------------- EDYTOR SCENY
function OtworzScene(i) {
  stan.scenaIdx = i;
  const sc = stan.spektakl.sceny[i];
  $('#scene-name').textContent = `${sc.nazwa} ${sc.opis || ''}`;
  $('#in-scene-name').value = sc.nazwa;
  $('#in-scene-desc').value = sc.opis || '';
  $('#in-scene-time').value = sc.czas || '';
  renderSteps();
  pokaz('editor');
}

function renderSteps() {
  const sc = stan.spektakl.sceny[stan.scenaIdx];
  const box = $('#steps');
  box.innerHTML = '';

  if (sc.gasi) {
    box.innerHTML = `<div class="gasnie">Ta scena to <b>CIEMNOŚĆ</b> — gasi wszystko (stopAll).</div>`;
    return;
  }

  sc.kroki.forEach((k, ki) => {
    const wrap = document.createElement('div');
    wrap.className = 'step';
    wrap.innerHTML = `
      <div class="step-head">
        <strong>KROK ${ki + 1}</strong>
        <label class="inline">czas <input type="number" min="0" step="0.1" value="${k.czasS}" data-czas="${ki}"> s</label>
        <button class="x" data-delstep="${ki}">×</button>
      </div>
      <div class="akcje" data-akcje="${ki}"></div>
      <button class="btn-ghost small" data-addakcja="${ki}">+ akcja</button>`;

    const akcjeBox = wrap.querySelector('[data-akcje]');
    k.akcje.forEach((a, ai) => akcjeBox.appendChild(RenderAkcja(a, ki, ai)));

    wrap.querySelector('[data-addakcja]').onclick = () => OtworzModal(ki, null);
    wrap.querySelector('[data-delstep]').onclick = () => {
      if (!confirm('Usunąć krok?')) return;
      sc.kroki.splice(ki, 1); renderSteps();
    };
    const czasIn = wrap.querySelector('[data-czas]');
    if (czasIn) czasIn.onchange = e => { k.czasS = parseFloat(e.target.value) || 0; };

    box.appendChild(wrap);
  });

  if (!sc.kroki.length) box.innerHTML = `<div class="empty">Brak kroków. Kliknij „+ DODAJ KROK".</div>`;
}

function RenderAkcja(a, ki, ai) {
  const el = document.createElement('div');
  el.className = 'akcja';
  let opis = '';

  if (a.typ === 'onoff') {
    opis = `<span class="badge onoff">ON/OFF</span> L${a.lampa} <b>${a.on ? 'ON' : 'OFF'}</b>`;
  } else if (a.typ === 'dim') {
    opis = `<span class="badge dim">DIM</span> L${a.lampa} ${a.start} → ${a.koniec} w ${a.czasS}s`;
  } else if (a.typ === 'dmx') {
    const t = typDmx(a.typLampy);
    const k0 = a.seq.kroki[0] ? a.seq.kroki[0].wartosci : {};
    const par = t.kanaly.map(c => `${c}:${k0[c] ?? 0}`).join(' ');
    opis = `<span class="badge dmx">DMX</span> L${a.lampa} · ${t.nazwa} · adres ${a.adres}
            <br><small>${par}</small>`;
    if (a.seq.kroki.length > 1) opis += `<br><small class="seq-badge">sekwencja: ${a.seq.kroki.length} kroków</small>`;
  }

  el.innerHTML = `<div>${opis}</div>
    <button class="x" data-del="${ki}:${ai}">×</button>`;
  el.querySelector('[data-del]').onclick = () => {
    stan.spektakl.sceny[stan.scenaIdx].kroki[ki].akcje.splice(ai, 1);
    renderSteps();
  };
  return el;
}

// ---------------------------------------------------------------- MODAL: DODAJ AKCJĘ
function OtworzModal(krokIdx, akcjaIdx) {
  stan.edytowanaAkcja = { krokIdx, akcjaIdx };
  stan.seq = null;

  // lista lamp
  const sel = $('#sel-lamp');
  sel.innerHTML = LAMPY.map(l => `<option value="${l.nr}">${l.label}</option>`).join('');
  sel.value = 10;
  onLampaChange();

  $('#sel-bus').onchange = onLampaChange;
  $('#sel-type').onchange = onLampaChange;
  $('#in-addr').onchange = onLampaChange;

  $('#modal').classList.remove('hidden');
  $('#modal-title').textContent = akcjaIdx === null ? 'Dodaj akcję' : 'Edytuj akcję';
}

function onLampaChange() {
  const nr = +$('#sel-lamp').value;
  const l = lampa(nr);
  const fOnOff = $('#form-onoff'), fDim = $('#form-dim'), fDmx = $('#form-dmx');
  fOnOff.classList.add('hidden'); fDim.classList.add('hidden'); fDmx.classList.add('hidden');

  if (l.typ === 'onoff') {
    fOnOff.classList.remove('hidden');
  } else if (l.typ === 'dim') {
    fDim.classList.remove('hidden');
    aktualizujDim();
  } else {
    fDmx.classList.remove('hidden');
    $('#sel-type').innerHTML = TYPY_DMX.map(t =>
      `<option value="${t.id}">${t.nazwa}</option>`).join('');
    if (!stan.seq) stan.seq = null;
    rysujPolaDmx();
  }
}

function aktualizujDim() {
  const s = +$('#dim-start').value, k = +$('#dim-end').value, t = +$('#dim-time').value;
  $('#dim-barival').textContent = `${s} → ${k} w ${t} s`;
  $('#dim-dir').textContent = s > k ? 'wygaszanie' : (s < k ? 'rozjaśnianie' : 'bez zmian');
}

function rysujPolaDmx() {
  const typ = typDmx($('#sel-type').value);
  const bus = +$('#sel-bus').value;
  const addr = +$('#in-addr').value;

  // ---- zajętość adresów ----
  const zajete = zbierzZajete(bus);
  const zakres = [];
  for (let i = 0; i < typ.kanaly.length; i++) zakres.push(addr + i);
  const kolizja = zakres.filter(a => zajete.includes(a));
  const info = $('#addr-info');
  if (kolizja.length) {
    info.innerHTML = `<span class="err">⚠ kolizja na kanałach: ${kolizja.join(', ')}</span>`;
  } else {
    info.innerHTML = `<span class="ok">✓ kanały ${addr}–${addr + typ.kanaly.length - 1} wolne</span>`;
  }

  // ---- pola parametrów ----
  const box = $('#dmx-params');
  box.innerHTML = '';
  typ.kanaly.forEach(kan => {
    const lab = document.createElement('label');
    lab.className = 'param';
    lab.innerHTML = `${POLE_LABEL[kan] || kan}
      <input type="number" min="0" max="255" value="${(kan === 'R' || kan === 'G' || kan === 'B') ? 255 : 0}"
             data-kan="${kan}">
      <input type="color" data-kolor="${kan}" value="${kan === 'R' ? '#ff0000' : kan === 'G' ? '#00ff00' : kan === 'B' ? '#0000ff' : '#ffffff'}">`;
    box.appendChild(lab);
  });
}

// zbierz zajęte kanały na danej magistrali (z całego spektaklu)
function zbierzZajete(bus) {
  const out = [];
  if (!stan.spektakl) return out;
  stan.spektakl.sceny.forEach(sc => (sc.kroki || []).forEach(k => k.akcje.forEach(a => {
    if (a.typ === 'dmx' && a.lampa === bus) {
      const t = typDmx(a.typLampy);
      for (let i = 0; i < t.kanaly.length; i++) out.push(a.adres + i);
    }
  })));
  return out;
}

// ---------------------------------------------------------------- SEKWENCJA
$('#btn-make-seq').onclick = () => {
  const typ = typDmx($('#sel-type').value);
  const wart = {};
  $$('#dmx-params [data-kan]').forEach(inp => wart[inp.dataset.kan] = +inp.value);
  stan.seq = { kroki: [{ wartosci: { ...wart }, czasS: 0 }] };
  rysujSekwencje();
};

function rysujSekwencje() {
  const box = $('#seq-preview');
  if (!stan.seq) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');
  const typ = typDmx($('#sel-type').value);
  box.innerHTML = `<div class="seq-head">SEKWENCJA</div>`;

  stan.seq.kroki.forEach((kr, i) => {
    const row = document.createElement('div');
    row.className = 'seq-row';
    row.innerHTML = `
      <span class="seq-nr">KROK ${i + 1}</span>
      ${typ.kanaly.map(c => `
        <label class="mini">${c}<input type="number" min="0" max="255" value="${kr.wartosci[c] ?? 0}" data-sk="${i}:${c}"></label>
      `).join('')}
      <label class="mini czas">czas<input type="number" min="0" step="0.1" value="${kr.czasS}" data-st="${i}"> s</label>
      <button class="x" data-sdel="${i}">×</button>`;
    box.appendChild(row);
  });

  const add = document.createElement('button');
  add.className = 'btn-ghost small';
  add.textContent = '+ kolejny krok sekwencji';
  add.onclick = () => {
    const last = stan.seq.kroki[stan.seq.kroki.length - 1];
    stan.seq.kroki.push({ wartosci: { ...last.wartosci }, czasS: 0 });
    rysujSekwencje();
  };
  box.appendChild(add);

  box.querySelectorAll('[data-sk]').forEach(inp => inp.onchange = e => {
    const [i, c] = e.target.dataset.sk.split(':');
    stan.seq.kroki[+i].wartosci[c] = +e.target.value;
  });
  box.querySelectorAll('[data-st]').forEach(inp => inp.onchange = e => {
    stan.seq.kroki[+e.target.dataset.st].czasS = +e.target.value;
  });
  box.querySelectorAll('[data-sdel]').forEach(b => b.onclick = () => {
    stan.seq.kroki.splice(+b.dataset.sdel, 1);
    rysujSekwencje();
  });
}

// ---------------------------------------------------------------- ZAPIS AKCJI
$('#btn-ok').onclick = () => {
  const { krokIdx } = stan.edytowanaAkcja;
  const sc = stan.spektakl.sceny[stan.scenaIdx];
  const nr = +$('#sel-lamp').value;
  const l = lampa(nr);
  let akcja = null;

  if (l.typ === 'onoff') {
    const act = document.querySelector('#form-onoff .seg-btn.active');
    const v = act ? +act.dataset.v : 1;
    akcja = { lampa: nr, typ: 'onoff', on: v };

  } else if (l.typ === 'dim') {
    aktualizujDim();
    akcja = {
      lampa: nr, typ: 'dim',
      start: +$('#dim-start').value,
      koniec: +$('#dim-end').value,
      czasS: +$('#dim-time').value
    };

  } else {
    const typ = typDmx($('#sel-type').value);
    const bus = +$('#sel-bus').value;
    const addr = +$('#in-addr').value;
    let seq = stan.seq;
    if (!seq) {
      const wart = {};
      $$('#dmx-params [data-kan]').forEach(inp => wart[inp.dataset.kan] = +inp.value);
      seq = { kroki: [{ wartosci: wart, czasS: 0 }] };
    }
    akcja = { lampa: bus, typ: 'dmx', typLampy: typ.id, adres: addr, seq };
  }

  if (!akcja) return;
  sc.kroki[krokIdx].akcje.push(akcja);
  $('#modal').classList.add('hidden');
  renderSteps();
};

$('#btn-cancel').onclick = () => $('#modal').classList.add('hidden');

// wybór ON/OFF
$$('#form-onoff .seg-btn').forEach(b => b.onclick = () => {
  $$('#form-onoff .seg-btn').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
});

// zmiana DIM — live podgląd
['#dim-start', '#dim-end', '#dim-time'].forEach(s => $(s).oninput = aktualizujDim);

// ---------------------------------------------------------------- DODAJ KROK
$('#btn-add-step').onclick = () => {
  stan.spektakl.sceny[stan.scenaIdx].kroki.push(nowyKrok());
  renderSteps();
};

// ---------------------------------------------------------------- ZAPIS SCENY
$('#btn-save').onclick = () => {
  const sc = stan.spektakl.sceny[stan.scenaIdx];
  sc.nazwa = $('#in-scene-name').value;
  sc.opis = $('#in-scene-desc').value;
  sc.czas = $('#in-scene-time').value;
  alert('Zapisane (w prototypie: tylko w pamięci przeglądarki).');
  renderScenes(); pokaz('scenes');
};

// ---------------------------------------------------------------- NOWY SPEKTAKL
$('#btn-new-show').onclick = () => {
  const n = prompt('Nazwa spektaklu:', 'Nowy spektakl');
  if (!n) return;
  BIBLIOTEKA.push(nowySpektakl(n));
  renderShows();
};

$('#btn-new-scene').onclick = () => {
  const n = prompt('Numer/etykieta sceny:', String(stan.spektakl.sceny.length + 1) + '.0');
  if (!n) return;
  stan.spektakl.sceny.push(nowaScena(n));
  renderScenes();
};

// ---------------------------------------------------------------- NAWIGACJA
$('#back-shows').onclick = e => { e.preventDefault(); renderShows(); pokaz('shows'); };
$('#back-scenes').onclick = e => { e.preventDefault(); renderScenes(); pokaz('scenes'); };

$$('.mode').forEach(b => b.onclick = () => {
  $$('.mode').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  if (b.dataset.mode === 'graj') { renderPlay(); pokaz('play'); }
  else { renderShows(); pokaz('shows'); }
});

// ---------------------------------------------------------------- TRYB GRAJ
function renderPlay() {
  const sp = stan.spektakl && stan.spektakl.sceny.length ? stan.spektakl : BIBLIOTEKA[0];
  $('#play-show').textContent = sp.nazwa;
  const box = $('#play-scenes');
  box.innerHTML = '';
  sp.sceny.forEach((sc, i) => {
    const b = document.createElement('button');
    b.className = 'play-btn';
    b.innerHTML = `<span class="pn">${sc.nazwa}</span><span class="pd">${sc.opis || ''}</span>
                   <span class="pt">${sc.czas || '--:--'}</span>`;
    b.onclick = () => UruchomScene(sp, i);
    box.appendChild(b);
  });
}

// ============================================================================
//  WYKONANIE — to odpowiada silnikowi w C++ (SilnikScen.h)
// ============================================================================
const KOLEJKA = [];
let kolejkaBusy = false;

function naladuj(sc) {
  if (sc.gasi) { KOLEJKA.length = 0; Blackout(); return; }
  KOLEJKA.length = 0;
  sc.kroki.forEach((k, ki) => KOLEJKA.push({ krok: k, idx: ki }));
  przetwarzajKolejke();
}

function przetwarzajKolejke() {
  if (kolejkaBusy) return;
  const item = KOLEJKA.shift();
  if (!item) return;
  kolejkaBusy = true;

  const odstep = Math.max(10, (item.krok.czasS || 0) * 1000);
  setTimeout(() => {
    item.krok.akcje.forEach(a => WykonajAkcje(a));
    kolejkaBusy = false;
    przetwarzajKolejke();
  }, odstep);
}

function UruchomScene(sp, i) {
  const sc = sp.sceny[i];
  log(`▶ SCENA ${sc.nazwa} ${sc.opis || ''}`, 'scene');
  naladuj(sc);
}

function WykonajAkcje(a) {
  if (a.typ === 'onoff') {
    log(`${a.on ? 'ON ' : 'OFF'}  L${a.lampa}`, a.on ? 'on' : 'off');
  } else if (a.typ === 'dim') {
    log(`DIM  L${a.lampa}: ${a.start} → ${a.koniec} w ${a.czasS}s`, 'dim');
    // symulacja przejścia
    const steps = 8, dt = Math.max(10, a.czasS * 1000 / steps);
    for (let i = 0; i <= steps; i++) {
      const v = Math.round(a.start + (a.koniec - a.start) * (i / steps));
      setTimeout(() => log(`     L${a.lampa} = ${v}`, 'dim-v'), dt * i);
    }
  } else if (a.typ === 'dmx') {
    const t = typDmx(a.typLampy);
    a.seq.kroki.forEach((kr, ki) => {
      const ch = t.kanaly.map((c, off) => `${a.adres + off}:${kr.wartosci[c] ?? 0}`).join(' ');
      setTimeout(() => {
        log(`DMX L${a.lampa} k${ki + 1} → [${ch}]`, 'dmx');
        pokazNaMagistrali(a.lampa, a.adres, t.kanaly, kr.wartosci);
      }, (a.seq.kroki.slice(0, ki).reduce((s, x) => s + (x.czasS || 0), 0)) * 1000);
    });
  }
}

function Blackout() {
  log('■ STOP ALL', 'stop');
  ['9', '18', '27'].forEach(b => $('#' + 'bus-' + b).innerHTML = '');
}

// ---------------------------------------------------------------- SYMULATOR
function log(txt, cls = '') {
  const d = document.createElement('div');
  d.className = 'log-line ' + cls;
  d.textContent = txt;
  const list = $('#sim-log-list');
  list.appendChild(d);
  list.scrollTop = list.scrollHeight;
  if (list.children.length > 400) list.removeChild(list.children[0]);
}

function pokazNaMagistrali(bus, addr, kanaly, wart) {
  const box = $('#bus-' + bus);
  if (!box) return;
  kanaly.forEach((c, off) => {
    const id = `ch-${bus}-${addr + off}`;
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      el.className = 'chip';
      box.appendChild(el);
    }
    const v = wart[c] ?? 0;
    el.innerHTML = `<b>${addr + off}</b><span>${v}</span>`;
    el.style.opacity = 0.25 + (v / 255) * 0.75;
    el.style.borderColor = `hsl(${(v / 255) * 120}, 70%, 50%)`;
  });
}

$('#btn-sim').onclick = () => {
  const p = $('#sim');
  p.classList.toggle('open');
  $('#sim-conn').classList.toggle('on', p.classList.contains('open'));
};
$('#sim-close').onclick = () => { $('#sim').classList.remove('open'); $('#sim-conn').classList.remove('on'); };

// ---------------------------------------------------------------- START
renderShows();
