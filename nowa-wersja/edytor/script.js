let currentScene = 0;
let scenes = [];
let lastActiveScene = -1; 

// NOWA STRUKTURA AUDIO Z PAMIĘCIĄ GŁOŚNOŚCI
let tracks = [
    { blob: null, name: 'Dialogi (nazwa pliku)', ch: 1, vol: 100, lastVol: 100, muted: false, duration: 0, buffer: null, source: null, gainNode: null },
    { blob: null, name: 'Tło muzyczne (nazwa pliku)', ch: 2, vol: 100, lastVol: 100, muted: false, duration: 0, buffer: null, source: null, gainNode: null }
];

let isPlaying = false;
let pauseTime = 0;
let startTime = 0;
let maxDuration = 0;

// MAPA KROKÓW DLA SCEN
const SCENE_STEPS_MAP = {
    1: 100, 4: 255, 5: 100, 6: 202, 7: 357, 9: 376, 19: 257, 23: 256, 
    24: 255, 26: 255, 27: 255, 28: 100, 31: 256, 32: 255, 34: 151, 
    36: 100, 37: 255, 38: 255, 39: 351, 40: 355, 41: 256, 42: 75, 
    45: 255, 47: 100, 48: 201, 49: 199, 50: 255, 52: 100
};

// SILNIK AUDIO
let audioCtx;
let playbackMode = 'playlist'; 

document.addEventListener('DOMContentLoaded', function() {
    updateStatus();
    setInterval(updateStatus, 1000);
    
    setupPdfLoader();
    loadPdfFromDB(); 
    
    loadAudioFromDB();
    setupAudioControls();
    setupResizers();
    
    playbackMode = localStorage.getItem('playback_mode') || 'playlist';
    document.getElementById('playback-mode-select').value = playbackMode;
    applyPlaybackModeUI();
});

/* ================= UI & RESIZERS ================= */
function setupResizers() {
    const r1 = document.getElementById('resizer-1');
    const colL = document.getElementById('col-lights');
    const overlay = document.getElementById('resizer-overlay');
    let isResizing = false;

    if(r1) {
        r1.addEventListener('mousedown', () => { isResizing = true; overlay.style.display = 'block'; document.addEventListener('mousemove', resizeL); });
        document.addEventListener('mouseup', () => { isResizing = false; overlay.style.display = 'none'; document.removeEventListener('mousemove', resizeL); });
    }

    function resizeL(e) { let w = (e.clientX / window.innerWidth) * 100; if (w > 10 && w < 50) colL.style.width = w + '%'; }
}

/* ================= KONFIGURACJA AUDIO ================= */
function applyPlaybackModeUI() {
    const selects = document.querySelectorAll('.channel-select');
    if (playbackMode === 'playlist') {
        selects.forEach(s => { s.disabled = true; s.style.opacity = '0.4'; });
    } else {
        selects.forEach(s => { s.disabled = false; s.style.opacity = '1'; });
    }
}

async function openMixerConfig() {
    const modal = document.getElementById('mixer-config-overlay');
    const select = document.getElementById('audio-output-select');
    modal.style.display = 'flex';
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter(d => d.kind === 'audiooutput');
        select.innerHTML = outputs.map(d => `<option value="${d.deviceId}" ${d.deviceId === localStorage.getItem('x32_id') ? 'selected' : ''}>${d.label || 'Wyjście'}</option>`).join('');
    } catch (e) {}
}

function closeMixerConfig() { document.getElementById('mixer-config-overlay').style.display = 'none'; }

async function initAudioEngine() {
    playbackMode = document.getElementById('playback-mode-select').value;
    const deviceId = document.getElementById('audio-output-select').value;
    localStorage.setItem('playback_mode', playbackMode);
    localStorage.setItem('x32_id', deviceId);

    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    
    try {
        if (audioCtx.setSinkId && deviceId) {
            await audioCtx.setSinkId(deviceId);
        }
    } catch(e) {
        console.warn("Zabezpieczenie HTTP: Nie można przypisać wyjścia z poziomu przeglądarki. Gramy na domyślnym.");
    }
    
    applyPlaybackModeUI();
    closeMixerConfig();
}

/* ================= AUDIO PLAYER ================= */
function formatTime(s) {
    if (isNaN(s)) return "00:00:00";
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
    return `${h < 10 ? '0' + h : h}:${m < 10 ? '0' + m : m}:${sec < 10 ? '0' + sec : sec}`;
}

function setupAudioControls() {
    const s = document.getElementById('audio-seek-bar');
    
    s.addEventListener('input', () => {
        pauseTime = parseFloat(s.value);
        updateClockDisplay(pauseTime);
        if(isPlaying) {
            stopSources();
            playSources(pauseTime);
            startTime = audioCtx.currentTime;
        }
    });
    
    document.getElementById('seek-time-input').addEventListener('keypress', (e) => { if (e.key === 'Enter') seekToInput(); });

    // Obsługa kółka myszy
    [0, 1].forEach(i => {
        const slider = document.getElementById(`vol-${i}`);
        slider.addEventListener('wheel', (e) => {
            e.preventDefault();
            let step = e.deltaY > 0 ? -5 : 5; 
            let newVal = Math.max(0, Math.min(100, parseInt(slider.value) + step));
            slider.value = newVal;
            updateVolume(i, newVal);
        });
    });
}

function seekToInput() {
    const val = document.getElementById('seek-time-input').value.split(':').map(parseFloat);
    let total = 0;
    if (val.length === 3) total = val[0] * 3600 + val[1] * 60 + val[2];
    else if (val.length === 2) total = val[0] * 60 + val[1];
    else total = val[0];
    
    if (!isNaN(total)) {
        pauseTime = total;
        document.getElementById('audio-seek-bar').value = total;
        updateClockDisplay(total);
        if(isPlaying) {
            stopSources();
            playSources(pauseTime);
            startTime = audioCtx.currentTime;
        }
    }
}

async function loadTrackFile(index, input) {
    const file = input.files[0];
    if(!file) return;
    
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    
    tracks[index].blob = file;
    tracks[index].name = file.name;
    updateTrackUI(index);
    
    const arrayBuffer = await file.arrayBuffer();
    audioCtx.decodeAudioData(arrayBuffer, (buffer) => {
        tracks[index].buffer = buffer;
        tracks[index].duration = buffer.duration;
        calcMaxDuration();
        saveAudioToDB();
    });
}

function updateTrackUI(i) {
    const t = tracks[i];
    document.getElementById(`track-name-${i}`).textContent = t.name;
    document.getElementById(`track-ch-${i}`).value = t.ch;
    document.getElementById(`vol-${i}`).value = t.vol;
    document.getElementById(`vol-txt-${i}`).textContent = t.vol + '%';
    const mBtn = document.getElementById(`mute-${i}`);
    if(t.muted) mBtn.classList.add('muted'); else mBtn.classList.remove('muted');
}

function updateTrackChannel(index, ch) {
    tracks[index].ch = ch;
    saveAudioToDB();
}

// Logika przywracania i zerowania głośności
function updateVolume(index, val) {
    const t = tracks[index];
    t.vol = parseInt(val);
    document.getElementById(`vol-txt-${index}`).textContent = t.vol + '%';
    
    if (t.muted && t.vol > 0) {
        t.muted = false;
        document.getElementById(`mute-${index}`).classList.remove('muted');
    } else if (!t.muted && t.vol === 0) {
        t.muted = true;
        document.getElementById(`mute-${index}`).classList.add('muted');
    }

    if(!t.muted && t.gainNode) {
        t.gainNode.gain.value = t.vol / 100;
    }
    saveAudioToDB();
}

function toggleMute(index) {
    const t = tracks[index];
    const slider = document.getElementById(`vol-${index}`);
    const txt = document.getElementById(`vol-txt-${index}`);
    const mBtn = document.getElementById(`mute-${index}`);

    t.muted = !t.muted;
    if(t.muted) {
        t.lastVol = t.vol;
        t.vol = 0;
        slider.value = 0;
        txt.textContent = '0%';
        mBtn.classList.add('muted');
        if(t.gainNode) t.gainNode.gain.value = 0;
    } else {
        t.vol = t.lastVol || 100;
        slider.value = t.vol;
        txt.textContent = t.vol + '%';
        mBtn.classList.remove('muted');
        if(t.gainNode) t.gainNode.gain.value = t.vol / 100;
    }
    saveAudioToDB();
}

function calcMaxDuration() {
    maxDuration = Math.max(tracks[0].duration, tracks[1].duration);
    document.getElementById('audio-seek-bar').max = maxDuration;
}

async function togglePlay() { 
    if (!audioCtx) await initAudioEngine();
    if (audioCtx.state === 'suspended') await audioCtx.resume();

    const playBtn = document.getElementById('btn-play-pause');
    const stopBtn = document.getElementById('btn-stop');

    if (isPlaying) {
        pauseTime += audioCtx.currentTime - startTime;
        stopSources();
        isPlaying = false;
        playBtn.textContent = "▶ PLAY";
        stopBtn.classList.remove('active');
    } else {
        playSources(pauseTime);
        isPlaying = true;
        startTime = audioCtx.currentTime;
        playBtn.textContent = "⏸ PAUZA";
        stopBtn.classList.add('active');
        requestAnimationFrame(updateClock);
    }
}

function playSources(offset) {
    stopSources(); 
    
    let merger = null;
    if (playbackMode === 'mixer') {
        merger = audioCtx.createChannelMerger(32);
        merger.connect(audioCtx.destination);
    }

    tracks.forEach((t, i) => {
        if(!t.buffer) return;
        t.source = audioCtx.createBufferSource();
        t.source.buffer = t.buffer;
        
        t.gainNode = audioCtx.createGain();
        t.gainNode.gain.value = t.muted ? 0 : (t.vol / 100);

        t.source.connect(t.gainNode);

        if (playbackMode === 'mixer') {
            // W trybie miksera rozdziela na dany kanał
            t.gainNode.connect(merger, 0, parseInt(t.ch) - 1);
        } else {
            // W trybie komputera puszcza w stereo bez podziału na kanały
            t.gainNode.connect(audioCtx.destination);
        }
        t.source.start(0, offset);
    });
}

function stopSources() {
    tracks.forEach(t => {
        if(t.source) {
            try { t.source.stop(); } catch(e){}
            t.source = null;
        }
    });
}

function stopAudio() { 
    stopSources();
    isPlaying = false;
    pauseTime = 0;
    document.getElementById('audio-seek-bar').value = 0;
    document.getElementById('btn-play-pause').textContent = "▶ PLAY";
    document.getElementById('btn-stop').classList.remove('active');
    updateClockDisplay(0); 
}

function updateClock() {
    if(!isPlaying) return;
    let current = pauseTime + (audioCtx.currentTime - startTime);
    
    if (current >= maxDuration && maxDuration > 0) {
        stopAudio();
        return;
    }
    
    updateClockDisplay(current);
    document.getElementById('audio-seek-bar').value = current;
    requestAnimationFrame(updateClock);
}

function updateClockDisplay(t) {
    document.getElementById('main-clock').textContent = formatTime(t);
}

/* ================= BAZA DANYCH ================= */
const DB_NAME = 'StageLightDB_v9', DB_VERSION = 9, ST_PDF = 'pdf_store', ST_AUDIO = 'audio_store';
function openDB() { return new Promise((res, rej) => { const r = indexedDB.open(DB_NAME, DB_VERSION); r.onupgradeneeded = (e) => { const db = e.target.result; if (!db.objectStoreNames.contains(ST_PDF)) db.createObjectStore(ST_PDF); if (!db.objectStoreNames.contains(ST_AUDIO)) db.createObjectStore(ST_AUDIO); }; r.onsuccess = (e) => res(e.target.result); r.onerror = (e) => rej(e.target.error); }); }
async function savePdfToDB(f) { const db = await openDB(); db.transaction(ST_PDF, 'readwrite').objectStore(ST_PDF).put(f, 'currentPdf'); }
async function loadPdfFromDB() { const db = await openDB(); const r = db.transaction(ST_PDF, 'readonly').objectStore(ST_PDF).get('currentPdf'); r.onsuccess = () => { if(r.result) document.getElementById('pdf-frame').src = URL.createObjectURL(r.result); }; }
async function saveAudioToDB() { 
    const db = await openDB(); 
    const dataToSave = tracks.map(t => ({ blob: t.blob, name: t.name, ch: t.ch, vol: t.vol, lastVol: t.lastVol, muted: t.muted }));
    db.transaction(ST_AUDIO, 'readwrite').objectStore(ST_AUDIO).put(dataToSave, 'tracks2'); 
}
async function loadAudioFromDB() { 
    const db = await openDB(); 
    const r = db.transaction(ST_AUDIO, 'readonly').objectStore(ST_AUDIO).get('tracks2'); 
    r.onsuccess = async () => { 
        if(r.result && r.result.length === 2) { 
            if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            for(let i=0; i<2; i++) {
                tracks[i].blob = r.result[i].blob;
                tracks[i].name = r.result[i].name || tracks[i].name;
                tracks[i].ch = r.result[i].ch || tracks[i].ch;
                tracks[i].vol = r.result[i].vol !== undefined ? r.result[i].vol : 100;
                tracks[i].lastVol = r.result[i].lastVol !== undefined ? r.result[i].lastVol : 100;
                tracks[i].muted = r.result[i].muted || false;
                updateTrackUI(i);
                
                if(tracks[i].blob) {
                    const arrayBuffer = await tracks[i].blob.arrayBuffer();
                    audioCtx.decodeAudioData(arrayBuffer, (buffer) => {
                        tracks[i].buffer = buffer;
                        tracks[i].duration = buffer.duration;
                        calcMaxDuration();
                    });
                }
            }
        } 
    }; 
}
function setupPdfLoader() { document.getElementById('pdf-input').onchange = (e) => { if(e.target.files[0]) { document.getElementById('pdf-frame').src = URL.createObjectURL(e.target.files[0]); savePdfToDB(e.target.files[0]); } }; }

/* ================= SYSTEM API ================= */
function saveTime(id, val) { localStorage.setItem('scene_time_' + id, val); }
function getTime(id) { return localStorage.getItem('scene_time_' + id) || ""; }

async function resetMaster() { if(!confirm("Restart Master?")) return; try { await fetch('/api/reset', { method:'POST', body:JSON.stringify({target:'master'})}); setTimeout(()=>location.reload(),8000); } catch(e){} }
async function resetSlave(side) { try { await fetch('/api/reset', { method:'POST', body:JSON.stringify({target:side})}); } catch(e){} }
async function sendScene(id) { if(id!==0) lastActiveScene=id; let finalId=(id===currentScene && id!==0)?0:id; if(id===0) lastActiveScene=-1; currentScene=finalId; updateActiveButtons(); try{ await fetch('/api/scene', {method:'POST', body:JSON.stringify({sceneId:finalId})}); }catch(e){} }
async function skipStep() { try{await fetch('/api/skip',{method:'POST'});}catch(e){} }

async function updateStatus() {
    try {
        const res = await fetch('/api/status');
        const data = await res.json();
        updateSlaveUI('left', data.leftSlave);
        updateSlaveUI('right', data.rightSlave);
        if(!scenes.length && data.scenes) { scenes=data.scenes; renderScenes(); }
        if(currentScene !== data.currentScene) { currentScene = data.currentScene; if(currentScene!==0) lastActiveScene=currentScene; updateActiveButtons(); }
        updateInfoBar(data.currentScene, data.currentStep);
    } catch(e){}
}

function updateSlaveUI(side, data) {
    const led = document.getElementById(`${side}-led`), btn = document.getElementById(`${side}-reset-btn`), qual = document.getElementById(`${side}-quality`);
    if(data && data.connected) { led.classList.add('connected'); if(qual) qual.textContent=data.quality+"%"; btn.textContent="RESET"; } 
    else { led.classList.remove('connected'); if(qual) qual.textContent="0%"; btn.textContent="POŁĄCZ"; }
}

function updateInfoBar(id, step) {
    const name = document.getElementById('current-sequence-info'), txt = document.getElementById('progress-text');
    if(id===0) { name.textContent="WYGASZONE"; name.style.color="#7f8c8d"; txt.textContent="KROK: 0 / 0"; return; }
    const obj = scenes.find(s=>s.id===id);
    if(obj) { name.textContent=obj.name; name.style.color="#2ecc71"; }
    const max = SCENE_STEPS_MAP[id] || "?"; txt.textContent=`KROK: ${step} / ${max}`;
}

function renderScenesLegacy() {
    const con = document.getElementById('scenes-container');
    con.innerHTML='';
    scenes.forEach(s=>{
        if(s.id===0) return;
        const d=document.createElement('div'); 
        d.className='btn btn-scene'; 
        d.dataset.sceneId=s.id;
        d.onclick=(e)=>{ if(e.target.tagName!=='INPUT') sendScene(s.id); };
        let t=getTime(s.id);
        d.innerHTML=`<div class="btn-content"><span class="last-active-dot"></span><span class="btn-main">${s.name}</span><span class="btn-sub">${s.description||''}</span></div><input type="text" class="time-input" placeholder="--:--" value="${t}" onchange="saveTime(${s.id}, this.value)" onclick="event.stopPropagation()">`;
        con.appendChild(d);
    });
    updateActiveButtons();
}

function updateActiveButtons() {
    document.querySelectorAll('.btn-scene').forEach(b=>{
        const id=parseInt(b.dataset.sceneId), dot=b.querySelector('.last-active-dot');
        if(id===currentScene) { b.classList.add('active'); if(dot) dot.style.display='none'; }
        else if(currentScene===0 && id===lastActiveScene) { b.classList.remove('active'); if(dot) dot.style.display='block'; }
        else { b.classList.remove('active'); if(dot) dot.style.display='none'; }
    });
}

/* ==========================================================================
   EDYTOR NO-CODE — logika
   Układ: LEWA [ŚWIATŁA | SPEKTAKLE]  PRAWA [EDYTOR ŚWIATEŁ | SCENARIUSZ PDF]
   ========================================================================== */

let ED = {
    spektakl: null,
    idxSceny: null,
    krokIdx: null,
    seq: null,
    tryb: 'graj',        // 'graj' | 'edytuj'
    przeciagany: null    // indeks sceny podczas drag&drop
};

const $id = x => document.getElementById(x);

/* ========================================================== ZAKŁADKI LEWE */
function przelaczZakladke(nazwa) {
    document.querySelectorAll('.tab[data-tab]').forEach(t =>
        t.classList.toggle('active', t.dataset.tab === nazwa));
    document.querySelectorAll('.tab-pane').forEach(p =>
        p.classList.toggle('active', p.dataset.pane === nazwa));

    if (nazwa === 'spektakle') renderSpektakle();
    if (nazwa === 'graj') renderListaScen();
}

/* ========================================================== ZAKŁADKI PRAWE */
function przelaczPrawa(ktora) {
    document.querySelectorAll('.tab[data-rtab]').forEach(t =>
        t.classList.toggle('active', t.dataset.rtab === ktora));
    document.querySelectorAll('.right-pane').forEach(p =>
        p.classList.toggle('active', p.id === 'pane-' + ktora));
    if (ktora === 'edycja') renderEdytorSceny();
}

/* ========================================================== TRYB GRAJ / EDYTUJ */
function ustawTryb(tryb) {
    ED.tryb = tryb;

    const bGraj = $id('btn-graj'), bEdyt = $id('btn-edytuj');
    if (bGraj) bGraj.classList.toggle('active', tryb === 'graj');
    if (bEdyt) bEdyt.classList.toggle('active', tryb === 'edytuj');

    // Lista scen jest ZAWSZE widoczna - zmienia sie tylko jej zachowanie
    // (GRAJ: klik = odtworz; EDYTUJ: klik = pokaz parametry, drag&drop).
    if (tryb === 'edytuj') {
        przelaczPrawa('edycja');
    } else {
        ED.idxSceny = null;
        przelaczPrawa('pdf');
    }

    // w kazdym trybie lista ma byc narysowana i widoczna
    renderListaScen();
    renderEdytorSceny();
    renderScenes();
}

/* ========================================================== SPEKTAKLE */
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
            renderScenes();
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

/* ========================================================== LISTA SCEN (lewa) */
function renderListaScen() {
    const box = $id('lista-scen');
    if (!box) return;
    box.innerHTML = '';

    if (!ED.spektakl) {
        box.innerHTML = `<div class="ed-empty">Wybierz spektakl w zakładce SPEKTAKLE.</div>`;
        return;
    }
    if (!ED.spektakl.sceny.length) {
        box.innerHTML = `<div class="ed-empty">Ten spektakl nie ma jeszcze scen.</div>`;
        if (ED.tryb === 'edytuj') dodajPrzyciskNowaScena(box);
        return;
    }

    ED.spektakl.sceny.forEach((sc, i) => {
        const d = document.createElement('div');
        d.className = 'btn btn-scene'
            + (ED.idxSceny === i ? ' active' : '')
            + (ED.tryb === 'edytuj' ? ' w-edycji' : '');
        d.dataset.sceneId = i + 1;
        d.dataset.idx = i;
        d.draggable = (ED.tryb === 'edytuj');

        d.innerHTML = `<div class="btn-content">
                <span class="btn-main">${sc.nazwa} ${sc.opis || ''}</span>
                <span class="btn-sub">${sc.gasi ? 'CIEMNOŚĆ' : sc.kroki.length + ' kroków'}</span>
            </div>
            <input type="text" class="time-input" placeholder="--:--" value="${sc.czas || ''}"
                   onclick="event.stopPropagation()">`;

        const inp = d.querySelector('.time-input');
        inp.onchange = () => {
            sc.czas = inp.value;
            if (ED.tryb === 'edytuj') renderEdytorSceny();
        };
        // w trybie GRAJ czas nie jest edytowalny (klik = zagraj)
        inp.readOnly = (ED.tryb !== 'edytuj');

        if (ED.tryb === 'graj') {
            d.onclick = e => {
                if (e.target.tagName === 'INPUT') return;
                sendScene(i + 1);
                podswietlScene(i);
            };
        } else {
            // tryb EDYCJI: klik = otwórz scenę w edytorze
            d.onclick = e => {
                if (e.target.tagName === 'INPUT') return;
                otworzSceneWEdycji(i);
            };
            // drag & drop
            d.ondragstart = e => {
                ED.przeciagany = i;
                d.classList.add('przeciagany');
                e.dataTransfer.effectAllowed = 'move';
            };
            d.ondragend = () => {
                d.classList.remove('przeciagany');
                ED.przeciagany = null;
                document.querySelectorAll('.btn-scene').forEach(x =>
                    x.classList.remove('nad-scena'));
            };
            d.ondragover = e => {
                if (ED.przeciagny === null) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                d.classList.add('nad-scena');
            };
            d.ondragleave = () => d.classList.remove('nad-scena');
            d.ondrop = e => {
                e.preventDefault();
                d.classList.remove('nad-scena');
                if (ED.przeciagany === null) return;
                przeniesScene(ED.przeciagany, i);
            };
        }

        box.appendChild(d);
    });

    if (ED.tryb === 'edytuj') dodajPrzyciskNowaScena(box);
}

let podswietlonyIdx = null;
function podswietlScene(i) {
    podswietlonyIdx = i;
    document.querySelectorAll('.btn-scene').forEach(b =>
        b.classList.toggle('active', +b.dataset.idx === i));
}

function dodajPrzyciskNowaScena(box) {
    const b = document.createElement('button');
    b.className = 'ed-nowy';
    b.style.marginTop = '10px';
    b.textContent = '+ DODAJ SCENĘ';
    b.onclick = nowaScenaEd;
    box.appendChild(b);
}

/* ========================================================== DRAG & DROP */
function przeniesScene(z, na) {
    if (z === na) return;
    const sceny = ED.spektakl.sceny;
    const [przenoszona] = sceny.splice(z, 1);
    sceny.splice(na, 0, przenoszona);
    ED.idxSceny = na;
    renderListaScen();
    renderEdytorSceny();
    renderScenes();
}

/* ========================================================== NOWA SCENA */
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
    ustawTryb('edytuj');
    renderListaScen();
    renderEdytorSceny();
    renderScenes();
}

/* ========================================================== OTWÓRZ SCENĘ W EDYCJI */
function otworzSceneWEdycji(i) {
    ED.idxSceny = i;
    przelaczPrawa('edycja');
    renderListaScen();
    renderEdytorSceny();
}

/* ========================================================== EDYTOR SCENY (prawa) */
function renderEdytorSceny() {
    const box = $id('editor-detale');
    if (!box) return;
    box.innerHTML = '';

    const info = $id('ed-scena-info');
    if (info) info.textContent = '';

    if (!ED.spektakl) {
        box.innerHTML = pustyEkran('Wybierz spektakl w zakładce SPEKTAKLE.');
        return;
    }

    if (ED.tryb !== 'edytuj') {
        box.innerHTML = pustyEkran(`
            Naciśnij <b style="color:#2ecc71;">✎ EDYTUJ</b> nad listą scen,<br>
            żeby edytować oświetlenie.`);
        return;
    }

    if (ED.idxSceny === null || !ED.spektakl.sceny[ED.idxSceny]) {
        box.innerHTML = pustyEkran(`
            Spektakl: <b style="color:#2ecc71;">${ED.spektakl.nazwa}</b><br>
            <span style="color:#f39c12;">← Kliknij scenę na liście po lewej</span>`);
        return;
    }

    const sc = ED.spektakl.sceny[ED.idxSceny];
    if (info) info.textContent = `${sc.nazwa} ${sc.opis || ''}`;

    /* pola podstawowe */
    const pole = (lab, val, onch) => {
        const d = document.createElement('div');
        d.innerHTML = `<div class="ed-label">${lab}</div>
                       <input class="ed-pole" value="${String(val || '').replace(/"/g, '&quot;')}">`;
        d.querySelector('input').onchange = e => onch(e.target.value);
        return d;
    };
    box.appendChild(pole('NUMER / NAZWA', sc.nazwa, v => { sc.nazwa = v; renderListaScen(); renderScenes(); }));
    box.appendChild(pole('OPIS', sc.opis, v => { sc.opis = v; renderListaScen(); renderScenes(); }));
    box.appendChild(pole('CZAS DLA OPERATORA (mm:ss)', sc.czas, v => { sc.czas = v; renderListaScen(); renderScenes(); }));

    if (sc.gasi) {
        box.insertAdjacentHTML('beforeend',
            `<div class="ed-uwaga">SCENA TYPU „CIEMNOŚĆ" — gasi wszystko (stopAll).</div>`);
        return;
    }

    box.insertAdjacentHTML('beforeend', `<div class="ed-label">KROKI</div>`);
    if (sc.kroki.length) sc.kroki[0].czasS = 0;

    sc.kroki.forEach((k, ki) => {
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
        gas.title = 'WYGAŚ WSZYSTKO (stopAll)';
        gas.onclick = () => { k.akcje.push(akcjaGas()); renderEdytorSceny(); };
        addRow.appendChild(gas);

        d.appendChild(addRow);
        box.appendChild(d);
    });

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

function pustyEkran(txt) {
    return `<div class="ed-empty" style="padding:30px 20px;line-height:1.9;">
        <div style="font-size:1.5em;color:#3498db;font-weight:900;margin-bottom:10px;">EDYTOR ŚWIATEŁ</div>
        ${txt}</div>`;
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

function RenderAkcjaHTML(a, ki, ai) {
    const el = document.createElement('div');
    el.className = 'ed-akcja ' + a.typ;
    let txt = '';

    if (a.typ === 'gas') {
        txt = `<span class="ed-tag gas">STOP</span> <b>WYGAŚ WSZYSTKO</b>
               <small>(master + slave + DMX)</small>`;
    } else if (a.typ === 'onoff') {
        txt = `<span class="ed-tag onoff">ON/OFF</span> L${a.lampa} <b>${a.on ? 'ON' : 'OFF'}</b>`;
    } else if (a.typ === 'dim') {
        txt = `<span class="ed-tag dim">DIM</span> L${a.lampa}
               <b>${a.start} → ${a.koniec}</b> w ${a.czasS} s`;
    } else if (a.typ === 'fala') {
        const st = a.iskrzenie > 0 ? ` · strobe ${falaStrobe(a.iskrzenie)}` : '';
        txt = `<span class="ed-tag fala">FALA</span> L${a.busA}/${a.adresA} ↔ L${a.busB}/${a.adresB}
               <b>${a.mocMin} ↔ ${a.mocMax}</b>
               <br><small>kolor rgb(${a.r},${a.g},${a.b}) · cykl ${a.okresS} s${st}</small>
               <br><small style="color:#1abc9c;">efekt ciągły — trwa do zmiany sceny</small>`;
    } else if (a.typ === 'fala') {
        const st = a.iskrzenie > 0 ? ` · strobe ${falaStrobe(a.iskrzenie)}` : '';
        txt = `<span class="ed-tag fala">FALA</span> L${a.busA}/${a.adresA} ↔ L${a.busB}/${a.adresB}
               <b>${a.mocMin} ↔ ${a.mocMax}</b>
               <br><small>kolor rgb(${a.r},${a.g},${a.b}) · cykl ${a.okresS} s${st}</small>
               <br><small style="color:#1abc9c;">efekt ciągły — trwa do zmiany sceny</small>`;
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

/* ========================================================== MODAL AKCJI */
function otworzModal(krokIdx) {
    ED.krokIdx = krokIdx;
    ED.seq = null;

    const sel = $id('sel-lamp');
    sel.innerHTML = `<option value="0">WYGAŚ WSZYSTKO</option>`
        + LAMPY.map(l => `<option value="${l.nr}">${l.label}</option>`).join('')
        + `<option value="fala">FALA — efekt ciągły (dwie magistrale DMX)</option>`;
    sel.value = '10';

    $id('akcja-overlay').style.display = 'flex';
    onLampaChange();
}

function zamknijModal() { $id('akcja-overlay').style.display = 'none'; }

function onLampaChange() {
    const nr = +$id('sel-lamp').value;
    ['form-onoff', 'form-dim', 'form-dmx', 'form-fala', 'gas-info'].forEach(id => {
        const e = $id(id); if (e) e.style.display = 'none';
    });

    if (nr === 0) { $id('gas-info').style.display = 'flex'; return; }

    if ($id('sel-lamp').value === 'fala') {
        $id('form-fala').style.display = 'block';
        wczytajFaleDoFormularza();
        return;
    }

    const l = lampa(nr);
    if (!l) return;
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

/* ========================================================== FALA (efekt ciągły) */
// Model: { typ:'fala', busA, adresA, busB, adresB, typLampy,
//          r,g,b,w, mocMin, mocMax, rozbiegS, zamachS, okresS, iskrzenie }
// Fala NIE jest sekwencją kroków — trwa do zmiany sceny / WYGAŚ.

function wczytajFaleDoFormularza() {
    const f = FALA_DOMYSLNA;
    $id('fala-bus-a').value = f.busA;
    $id('fala-addr-a').value = f.adresA;
    $id('fala-bus-b').value = f.busB;
    $id('fala-addr-b').value = f.adresB;
    $id('fala-r').value = f.r;
    $id('fala-g').value = f.g;
    $id('fala-b').value = f.b;
    $id('fala-w').value = f.w;
    $id('fala-min').value = f.mocMin;
    $id('fala-max').value = f.mocMax;
    $id('fala-okres').value = f.okresS;
    $id('fala-rozbieg').value = f.rozbiegS;
    $id('fala-zamach').value = f.zamachS;
    $id('fala-iskrzenie').value = f.iskrzenie;
    aktualizujFale();
}

function zbierzFale() {
    return {
        typ: 'fala',
        busA: +$id('fala-bus-a').value,
        adresA: +$id('fala-addr-a').value,
        busB: +$id('fala-bus-b').value,
        adresB: +$id('fala-addr-b').value,
        typLampy: 'sredni',
        r: +$id('fala-r').value,
        g: +$id('fala-g').value,
        b: +$id('fala-b').value,
        w: +$id('fala-w').value,
        mocMin: +$id('fala-min').value,
        mocMax: +$id('fala-max').value,
        rozbiegS: +$id('fala-rozbieg').value,
        zamachS: +$id('fala-zamach').value,
        okresS: +$id('fala-okres').value,
        iskrzenie: +$id('fala-iskrzenie').value
    };
}

// Kanały „DMX średni": +0 R, +1 G, +2 B, +3 W, +4 moc, +5 strobe
function falaKanaly(adres) {
    return { R: adres, G: adres + 1, B: adres + 2, W: adres + 3, moc: adres + 4, strobe: adres + 5 };
}

function aktualizujFale() {
    const f = zbierzFale();

    // podgląd koloru
    const sw = $id('fala-swatch');
    if (sw) {
        sw.style.background = `rgb(${f.r},${f.g},${f.b})`;
        sw.style.opacity = 0.35 + 0.65 * (f.mocMax / 255);
    }

    // zajętość kanałów — ostrzeżenie, nie blokada
    [['A', f.busA, f.adresA], ['B', f.busB, f.adresB]].forEach(([lit, bus, adr]) => {
        const info = $id('fala-info-' + lit.toLowerCase());
        if (!info) return;
        const zajete = zbierzZajete(bus);
        const kol = [adr, adr + 1, adr + 2, adr + 3, adr + 4, adr + 5].filter(a => zajete.includes(a));
        info.innerHTML = kol.length
            ? `<span class="err">⚠ kolizja: ${kol.join(', ')}</span>`
            : `<span class="ok">✓ kanały ${adr}–${adr + 5}</span>`;
    });

    // ostrzeżenie o strobe
    const ostr = $id('fala-ostrzezenie');
    if (ostr) ostr.style.display = f.iskrzenie > 0 ? 'block' : 'none';

    // opis słowny
    const opis = $id('fala-opis');
    if (opis) {
        const st = f.iskrzenie > 0 ? ` · strobe ${falaStrobe(f.iskrzenie)}/255` : ' · strobe OFF';
        opis.innerHTML =
            `<b>${f.mocMin}</b> ↔ <b>${f.mocMax}</b> (spotkanie w ${Math.round((f.mocMin + f.mocMax) / 2)})`
            + ` · rozbieg ${f.rozbiegS} s · zamach ${f.zamachS} s · cykl ${f.okresS} s` + st;
    }

    rysujWykresFali(f);
}

// Wykres: pokazuje pierwsze 2 cykle, żeby operator widział, co kupuje.
function rysujWykresFali(f) {
    const box = $id('fala-wykres');
    if (!box) return;

    const W = 100, H = 34;
    const tMax = (f.rozbiegS + f.zamachS + 2 * f.okresS) || 1;

    const poziom = t => {
        const roz = f.rozbiegS * 1000, zam = f.zamachS * 1000;
        const e = t * 1000;
        if (roz > 0 && e < roz) {
            const k = e / roz, s = k * k * (3 - 2 * k);
            const v = f.mocMin * s;
            return [v, v];
        }
        const t2 = roz > 0 ? e - roz : e;
        if (zam > 0 && t2 < zam) {
            const k = t2 / zam, s = k * k * (3 - 2 * k);
            return [f.mocMin, f.mocMin + (f.mocMax - f.mocMin) * s];
        }
        const t3 = (t2 - zam) / 1000;
        const srodek = (f.mocMin + f.mocMax) / 2, amp = (f.mocMax - f.mocMin) / 2;
        const okres = Math.max(1, f.okresS);
        const c = Math.cos(2 * Math.PI * t3 / okres);
        return [srodek - amp * c, srodek + amp * c];
    };

    const punkty = ktory => {
        const pts = [];
        for (let i = 0; i <= 120; i++) {
            const t = i * tMax / 120;
            const v = poziom(t)[ktory];
            pts.push(`${(i * W / 120).toFixed(1)},${(H - (v / 255) * H).toFixed(1)}`);
        }
        return pts.join(' ');
    };

    box.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="fala-svg">
            <line x1="0" y1="${H - (f.mocMin / 255) * H}" x2="${W}" y2="${H - (f.mocMin / 255) * H}" class="fala-linia-min"/>
            <line x1="0" y1="${H - (f.mocMax / 255) * H}" x2="${W}" y2="${H - (f.mocMax / 255) * H}" class="fala-linia-max"/>
            <polyline points="${punkty(0)}" class="fala-svg-a"/>
            <polyline points="${punkty(1)}" class="fala-svg-b"/>
        </svg>
        <div class="fala-legenda"><span class="a">■ magistrala A</span><span class="b">■ magistrala B</span></div>`;
}

function zapiszAkcje() {
    const nr = +$id('sel-lamp').value;
    const krok = ED.spektakl.sceny[ED.idxSceny].kroki[ED.krokIdx];

    if ($id('sel-lamp').value === 'fala') {
        krok.akcje.push(zbierzFale());
        zamknijModal(); renderEdytorSceny(); return;
    }

    if (nr === 0) {
        krok.akcje.push(akcjaGas());
        zamknijModal(); renderEdytorSceny(); return;
    }

    const l = lampa(nr);
    if (!l) return;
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

    krok.akcje.push(akcja);
    zamknijModal();
    renderEdytorSceny();
}

/* ========================================================== WYKONANIE */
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
        (item.krok.akcje || []).forEach(a => { if (a.typ === 'gas') Blackout(); });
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

/* ========================================================== ESP-NOW */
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
            } else if (a.typ === 'fala') {
                const ka = falaKanaly(a.adresA), kb = falaKanaly(a.adresB);
                const st = falaStrobe(a.iskrzenie);
                box.appendChild(linia(
                    `  FALA CIĄGŁA  L${a.busA}/${a.adresA} ↔ L${a.busB}/${a.adresB}  [DMX średni 6ch]`, 'akcja-fala'));
                box.appendChild(linia(
                    `    kolor  { ${ka.R}=${a.r} } { ${ka.G}=${a.g} } { ${ka.B}=${a.b} } { ${ka.W}=${a.w} }`, 'akcja-fala'));
                box.appendChild(linia(
                    `    strobe { param1:${ka.strobe}, param2:${st} } / { param1:${kb.strobe}, param2:${st} }${st === 0 ? '   (wyłączony)' : ''}`, 'akcja-fala'));
                box.appendChild(linia(
                    `    moc    { target:1, type:2, param1:${ka.moc} } ↔ { target:2, type:2, param1:${kb.moc} }   ${a.mocMin}↔${a.mocMax}`, 'akcja-fala'));
                box.appendChild(linia(
                    `    sekwencja: 0→${a.mocMin} rozbieg ${a.rozbiegS}s · ${a.mocMin}→${a.mocMax} zamach ${a.zamachS}s · cykl ${a.okresS}s`, 'czeka'));
                box.appendChild(linia(
                    `    ♾  trwa do zmiany sceny / WYGAŚ  (~30 Hz)`, 'info'));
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

/* ========================================================== MOST DO STAREJ CZĘŚCI */
// Stara funkcja renderScenes() zostala przemianowana na ...Legacy (w buildzie).
// Ta wersja jest jedynym zrodlem prawdy dla listy scen: czyta ED.spektakl.
function renderScenes() {
    renderListaScen();
    if (typeof updateActiveButtons === 'function') updateActiveButtons();
}

/* ========================================================== START */
function startEdytora() {
    if (window.__edStarted) return;
    window.__edStarted = true;
    document.querySelectorAll('.tab[data-tab]').forEach(t => {
        t.onclick = () => przelaczZakladke(t.dataset.tab);
    });
    document.querySelectorAll('.tab[data-rtab]').forEach(t => {
        t.onclick = () => przelaczPrawa(t.dataset.rtab);
    });

    ED.spektakl = BIBLIOTEKA[0];
    renderSpektakle();
    ustawTryb('graj');
    renderScenes();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startEdytora);
} else {
    startEdytora();   // skrypt zaladowany po DOM - start od razu
}
