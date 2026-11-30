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

    // EDYTOR: start
    document.querySelectorAll('.tab[data-tab]').forEach(t => {
        t.onclick = () => przelaczZakladke(t.dataset.tab);
    });
    document.querySelectorAll('.tab[data-rtab]').forEach(t => {
        t.onclick = () => przelaczPrawa(t.dataset.rtab);
    });
    ED.spektakl = BIBLIOTEKA[0];
    renderSpektakle();
    renderScenes();
    przelaczZakladke('graj');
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
    let max = "?";
    if (typeof ED !== 'undefined' && ED.spektakl && ED.spektakl.sceny[id - 1]) {
        max = ED.spektakl.sceny[id - 1].kroki.length;
    }
    txt.textContent=`KROK: ${step} / ${max}`;
}

function renderScenes() {
    const con = document.getElementById('scenes-container');
    con.innerHTML='';
    // jeśli edytor ma wybrany spektakl — pokazujemy jego sceny
    if (typeof ED !== 'undefined' && ED.spektakl) {
        ED.spektakl.sceny.forEach((sc, i) => {
            const d = document.createElement('div');
            d.className = 'btn btn-scene';
            d.dataset.sceneId = i + 1;
            d.onclick = () => sendScene(i + 1);
            d.innerHTML = `<div class="btn-content">
                <span class="btn-main">${sc.nazwa} ${sc.opis || ''}</span>
                <span class="btn-sub">${sc.gasi ? 'CIEMNOŚĆ' : sc.kroki.length + ' kroków'}</span></div>
                <input type="text" class="time-input" value="${sc.czas || ''}"
                       onchange="ED.spektakl.sceny[${i}].czas=this.value" onclick="event.stopPropagation()">`;
            con.appendChild(d);
        });
        return;
    }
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
   EDYTOR SCEN (noCode) — zakładki: ŚWIATŁA / SPEKTAKLE / EDYTOR
   Wpięte w istniejący układ. Nie zmienia logiki grania scen.
   ========================================================================== */

let ED = {
    spektakl: BIBLIOTEKA[0],
    idxSceny: null,
    krokIdx: null,
    akcjaIdx: null,
    seq: null
};

/* ---------------- ZAKŁADKI ---------------- */

function przelaczZakladke(nazwa) {
    // lewe zakladki (SWIATLA / SPEKTAKLE / EDYTOR)
    document.querySelectorAll('.panel-header .tabs .tab[data-tab]').forEach(t =>
        t.classList.toggle('active', t.dataset.tab === nazwa));
    document.querySelectorAll('.tab-pane').forEach(p =>
        p.classList.toggle('active', p.dataset.pane === nazwa));

    if (nazwa === 'spektakle') renderSpektakle();

    if (nazwa === 'edytor') {
        przelaczPrawa('edycja');      // edycja swiatel na wierzchu
        renderEdytor(); renderEdytorDuzy();
    } else {
        przelaczPrawa('pdf');          // w grze widac scenariusz
    }
}

/* zakladki PRAWEJ kolumny: EDYCJA SWIATEL / SCENARIUSZ (PDF) */
function przelaczPrawa(ktora) {
    document.querySelectorAll('.tab[data-rtab]').forEach(t =>
        t.classList.toggle('active', t.dataset.rtab === ktora));
    document.querySelectorAll('[data-rpane]').forEach(p => {
        const widoczna = (p.dataset.rpane === ktora);
        p.style.display = widoczna ? (p.classList.contains('pdf-viewer') ? 'block' : 'flex') : 'none';
    });
}

/* ---------------- SPEKTAKLE ---------------- */
function renderSpektakle() {
    const box = document.getElementById('spektakle-container');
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
            renderSpektakle();
            renderScenes();
            renderEdytor();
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
        renderSpektakle(); renderEdytor(); renderScenes();
    };
    box.appendChild(nowy);
}

/* ---------------- EDYTOR: lista scen ---------------- */
function odswiez() { renderEdytor(); renderEdytorDuzy(); }

function renderEdytor() {
    const box = document.getElementById('edytor-container');
    if (!box) return;
    box.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'ed-head';
    head.innerHTML = `<button onclick="nowaScenaEd()">+ NOWA SCENA</button>`;
    box.appendChild(head);

    if (!ED.spektakl.sceny.length) {
        box.innerHTML += `<div class="ed-empty">Ten spektakl nie ma jeszcze scen.</div>`;
        return;
    }

    ED.spektakl.sceny.forEach((sc, i) => {
        const d = document.createElement('div');
        d.className = 'ed-scena';
        d.innerHTML = `
            <div class="ed-scena-c">
                <div class="ed-scena-n">${sc.nazwa} ${sc.opis || ''}</div>
                <div class="ed-scena-o">${sc.gasi ? 'CIEMNOŚĆ' : sc.kroki.length + ' kroków'}</div>
            </div>
            <span class="ed-scena-t">${sc.czas || '--:--'}</span>
            <button class="ed-x" title="usuń">×</button>`;
        d.onclick = (e) => {
            if (e.target.classList.contains('ed-x')) return;
            ED.idxSceny = i;
            przelaczPrawa('edycja');   // parametry sceny na wierzchu
            renderEdytor(); renderEdytorDuzy(); generujEspNow();
        };
        d.querySelector('.ed-x').onclick = (e) => {
            e.stopPropagation();
            if (!confirm('Usunąć scenę "' + sc.nazwa + ' ' + (sc.opis || '') + '"?')) return;
            ED.spektakl.sceny.splice(i, 1);
            renderEdytor(); renderScenes();
        };
        box.appendChild(d);
    });
}

function nowaScenaEd() {
    const n = prompt('Numer sceny (np. 1.0):', (ED.spektakl.sceny.length + 1) + '.0');
    if (!n) return;
    const o = prompt('Nazwa/opis sceny (np. UPADEK):', 'NOWA SCENA');
    if (o === null) return;
    const sc = nowaScena(n);
    sc.opis = o;
    if (/ciemno/i.test(o)) { sc.gasi = true; sc.kroki = []; }
    ED.spektakl.sceny.push(sc);
    renderEdytor(); renderScenes();
}

/* ---------------- EDYTOR: DUZY WIDOK (prawa kolumna) ---------------- */
function renderEdytorDuzy() {
    const box = document.getElementById('editor-detale');
    if (!box) return;
    box.innerHTML = '';

    if (ED.idxSceny === null) {
        box.innerHTML = `<div class="ed-empty" style="padding:30px 20px; line-height:1.8;">
            <div style="font-size:1.6em; color:#3498db; font-weight:900; margin-bottom:10px;">EDYCJA ŚWIATEŁ</div>
            Spektakl: <b style="color:#2ecc71">${ED.spektakl.nazwa}</b><br>
            Scen: <b>${ED.spektakl.sceny.length}</b><br><br>
            <span style="color:#f39c12">← Kliknij scenę na liście po lewej</span>,<br>
            żeby zobaczyć i edytować jej parametry.
        </div>`;
        return;
    }
    const sc = ED.spektakl.sceny[ED.idxSceny];
    renderEdytorSceny(box);
}

/* ---------------- EDYTOR: jedna scena ---------------- */
function renderEdytorSceny(box) {
    const sc = ED.spektakl.sceny[ED.idxSceny];

    const powrot = document.createElement('div');
    powrot.className = 'ed-head';
    powrot.innerHTML = `<button onclick="ED.idxSceny=null;renderEdytor();renderScenes();">← SCENY</button>
                        <button class="zapis" onclick="zapiszScene()">ZAPISZ</button>`;
    box.appendChild(powrot);

    const pole = (lab, val, fn) => {
        const d = document.createElement('div');
        d.innerHTML = `<div class="ed-label">${lab}</div>
                       <input class="ed-pole" value="${val || ''}" onchange="${fn}">`;
        return d;
    };
    box.appendChild(pole('Numer / nazwa', sc.nazwa, "ED.spektakl.sceny[ED.idxSceny].nazwa=this.value"));
    box.appendChild(pole('Opis', sc.opis, "ED.spektakl.sceny[ED.idxSceny].opis=this.value"));
    box.appendChild(pole('Czas dla operatora (mm:ss)', sc.czas, "ED.spektakl.sceny[ED.idxSceny].czas=this.value"));

    if (sc.gasi) {
        box.innerHTML += `<div class="ed-uwaga">SCENA TYPU „CIEMNOŚĆ" — gasi wszystko (stopAll).</div>`;
        return;
    }

    box.innerHTML += `<div class="ed-label" style="margin-top:8px;">KROKI</div>`;

    // Krok 1 nie ma zwloki (nie ma przed nim przejscia) — normalizujemy,
    // zeby w danych nie zostala ukryta wartosc, ktorej nie da sie edytowac.
    if (sc.kroki.length) sc.kroki[0].czasS = 0;

    sc.kroki.forEach((k, ki) => {

        // ---- wiersz ZWLOKI: pojawia sie PRZED kazdym krokiem poza pierwszym ----
        if (ki > 0) {
            const zw = document.createElement('div');
            zw.className = 'ed-zwloka';
            zw.innerHTML = `
                <span class="ed-zwloka-icon">⏱</span>
                <span class="ed-zwloka-txt">zwłoka czasowa</span>
                <input class="ed-czas" type="number" min="0" step="0.1" value="${k.czasS}"
                       onchange="ED.spektakl.sceny[ED.idxSceny].kroki[${ki}].czasS=parseFloat(this.value)||0">
                <span class="ed-zwloka-txt">s</span>`;
            box.appendChild(zw);
        }

        // ---- wiersz KROKU ----
        const d = document.createElement('div');
        d.className = 'ed-krok';
        d.innerHTML = `
            <div class="ed-krok-head">
                <span class="ed-krok-nr">KROK ${ki + 1}</span>
                <button class="ed-x" onclick="usunKrok(${ki})" title="usuń krok">×</button>
            </div>`;

        k.akcje.forEach((a, ai) => d.appendChild(RenderAkcjaHTML(a, ki, ai)));

        if (!k.akcje.length) {
            const puste = document.createElement('div');
            puste.className = 'ed-empty';
            puste.style.padding = '4px';
            puste.textContent = 'brak akcji';
            d.appendChild(puste);
        }

        const addRow = document.createElement('div');
        addRow.style.display = 'flex';
        addRow.style.gap = '4px';

        const add = document.createElement('button');
        add.className = 'ed-add';
        add.style.flex = '1';
        add.textContent = '+ akcja';
        add.onclick = () => otworzModal(ki, null);
        addRow.appendChild(add);

        const gas = document.createElement('button');
        gas.className = 'ed-add ed-add-gas';
        gas.style.width = 'auto';
        gas.textContent = '■ WYGAŚ';
        gas.title = 'Dodaj WYGAŚ WSZYSTKO (stopAll) do tego kroku';
        gas.onclick = () => dodajGas(ki);
        addRow.appendChild(gas);

        d.appendChild(addRow);

        box.appendChild(d);
    });

    const addKrok = document.createElement('button');
    addKrok.className = 'ed-nowy';
    addKrok.style.background = '#2980b9';
    addKrok.textContent = '+ DODAJ KROK';
    addKrok.onclick = () => {
        ED.spektakl.sceny[ED.idxSceny].kroki.push(nowyKrok());
        renderEdytor(); renderEdytorDuzy(); generujEspNow();
    };
    box.appendChild(addKrok);

    const row = document.createElement('div');
    row.className = 'ed-head';
    row.style.marginTop = '8px';
    row.innerHTML = `<button class="zapis" onclick="pokazEspNow()">▶ CO POJEDZIE PO ESP-NOW</button>
                     <button style="background:#e67e22;border-color:#e67e22;" onclick="testSceny()">▶ TEST NA ŚWIATŁACH</button>`;
    box.appendChild(row);
}

function testSceny() {
    UruchomScene(ED.spektakl, ED.idxSceny);
    pokazEspNow();
}

function usunKrok(ki) {
    const kroki = ED.spektakl.sceny[ED.idxSceny].kroki;
    if (!confirm('Usunąć krok ' + (ki + 1) + '?')) return;

    // Zwloka nalezy do PRZEJSCIA W DANY KROK (czyli jest wlasnoscia tego kroku).
    // Usuniecie kroku N zabiera jego zwloke, a zwloka nastepnego kroku zostaje bez zmian.
    kroki.splice(ki, 1);

    // po usunieciu krok 1 nie moze miec zwloki (nie ma przed nim przejscia)
    if (kroki.length && kroki[0]) kroki[0].czasS = 0;

    renderEdytor(); renderEdytorDuzy(); generujEspNow();
}

function zapiszScene() {
    renderScenes();
    renderEdytor();
}

function RenderAkcjaHTML(a, ki, ai) {
    const el = document.createElement('div');
    el.className = 'ed-akcja ' + a.typ;
    let txt = '';

    if (a.typ === 'gas') {
        txt = `<span class="ed-tag gas">STOP</span> <b>WYGAŚ WSZYSTKO</b> <small>(master + slave + DMX)</small>`;
    } else if (a.typ === 'onoff') {
        txt = `<span class="ed-tag onoff">ON/OFF</span> L${a.lampa} <b>${a.on ? 'ON' : 'OFF'}</b>`;
    } else if (a.typ === 'dim') {
        txt = `<span class="ed-tag dim">DIM</span> L${a.lampa} <b>${a.start} → ${a.koniec}</b> w ${a.czasS}s`;
    } else {
        const t = typDmx(a.typLampy);
        const k0 = a.seq.kroki[0] ? a.seq.kroki[0].wartosci : {};
        txt = `<span class="ed-tag dmx">DMX</span> L${a.lampa} · adres ${a.adres}
               <br><small>${t.kanaly.map(c => c + ':' + (k0[c] ?? 0)).join('  ')}</small>`;
        if (a.seq.kroki.length > 1) txt += `<br><small style="color:#1abc9c">sekwencja: ${a.seq.kroki.length} kroków</small>`;
    }

    el.innerHTML = `<div class="ed-akcja-txt">${txt}</div><button class="ed-x">×</button>`;
    el.querySelector('.ed-x').onclick = () => {
        ED.spektakl.sceny[ED.idxSceny].kroki[ki].akcje.splice(ai, 1);
        renderEdytor();
    };
    return el;
}

/* ---------------- MODAL ---------------- */
function otworzModal(krokIdx, akcjaIdx) {
    ED.krokIdx = krokIdx;
    ED.akcjaIdx = akcjaIdx;
    ED.seq = null;

    const sel = document.getElementById('sel-lamp');
    sel.innerHTML = `<option value="0" style="background:#c0392b;color:#fff;">${LAMPA_GAS.label}</option>`
        + LAMPY.map(l => `<option value="${l.nr}">${l.label}</option>`).join('');
    sel.value = 10;

    document.getElementById('akcja-title').textContent =
        akcjaIdx === null ? 'Dodaj akcję' : 'Edytuj akcję';
    document.getElementById('akcja-overlay').style.display = 'flex';
    onLampaChange();
}

function zamknijModal() {
    document.getElementById('akcja-overlay').style.display = 'none';
    ED.seq = null;
}

function onLampaChange() {
    const nr = +document.getElementById('sel-lamp').value;

    // L0 — WYGAŚ WSZYSTKO
    if (nr === 0) {
        document.getElementById('form-onoff').style.display = 'none';
        document.getElementById('form-dim').style.display = 'none';
        document.getElementById('form-dmx').style.display = 'none';
        document.getElementById('gas-info').style.display = 'flex';
        return;
    }
    const gi = document.getElementById('gas-info');
    if (gi) gi.style.display = 'none';

    const l = lampa(nr);
    const fo = document.getElementById('form-onoff');
    const fd = document.getElementById('form-dim');
    const fx = document.getElementById('form-dmx');
    fo.style.display = 'none'; fd.style.display = 'none'; fx.style.display = 'none';

    if (l.typ === 'onoff') {
        fo.style.display = 'block';
    } else if (l.typ === 'dim') {
        fd.style.display = 'block';
        aktualizujDim();
    } else {
        fx.style.display = 'block';
        const st = document.getElementById('sel-type');
        st.innerHTML = TYPY_DMX.map(t => `<option value="${t.id}">${t.nazwa}</option>`).join('');
        document.getElementById('seq-preview').style.display = 'none';
        ED.seq = null;
        onDmxChange();
    }
}

function wybierzOnOff(btn) {
    document.querySelectorAll('#form-onoff .seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
}

function aktualizujDim() {
    const s = +document.getElementById('dim-start').value;
    const k = +document.getElementById('dim-end').value;
    const t = +document.getElementById('dim-time').value;
    document.getElementById('dim-info').textContent = `${s} → ${k} w ${t} s`;
    const dir = document.getElementById('dim-dir');
    if (s > k) { dir.textContent = 'WYGASZANIE'; dir.style.color = '#e74c3c'; }
    else if (s < k) { dir.textContent = 'ROZJAŚNIANIE'; dir.style.color = '#2ecc71'; }
    else { dir.textContent = 'BEZ ZMIAN'; dir.style.color = '#f39c12'; }
}

function onDmxChange() {
    const typ = typDmx(document.getElementById('sel-type').value);
    const bus = +document.getElementById('sel-bus').value;
    const addr = +document.getElementById('in-addr').value;

    // kolizje adresów na tej samej magistrali
    const zajete = zbierzZajete(bus);
    const zakres = [];
    for (let i = 0; i < typ.kanaly.length; i++) zakres.push(addr + i);
    const kol = zakres.filter(a => zajete.includes(a));
    const info = document.getElementById('addr-info');
    if (kol.length) info.innerHTML = `<span class="err">⚠ kolizja: kanały ${kol.join(', ')}</span>`;
    else info.innerHTML = `<span class="ok">✓ kanały ${addr}–${addr + typ.kanaly.length - 1} wolne</span>`;

    // pola parametrów
    const box = document.getElementById('dmx-params');
    box.innerHTML = '';
    typ.kanaly.forEach(kan => {
        const d = document.createElement('div');
        d.className = 'ed-param';
        const v = (kan === 'R' || kan === 'G' || kan === 'B') ? 255 : 0;
        const kol = kan === 'R' ? '#ff0000' : kan === 'G' ? '#00ff00' : kan === 'B' ? '#0000ff' : '#ffffff';
        d.innerHTML = `<label>${POLE_LABEL[kan] || kan}</label>
                       <input type="number" min="0" max="255" value="${v}" data-kan="${kan}">
                       <input type="color" value="${kol}" data-kolor="${kan}">`;
        box.appendChild(d);
    });
}

function zbierzZajete(bus) {
    const out = [];
    if (!ED.spektakl) return out;
    ED.spektakl.sceny.forEach(sc => {
        (sc.kroki || []).forEach(k => k.akcje.forEach(a => {
            if (a.typ === 'dmx' && a.lampa === bus) {
                const t = typDmx(a.typLampy);
                for (let i = 0; i < t.kanaly.length; i++) out.push(a.adres + i);
            }
        }));
    });
    return out;
}

/* ---------------- SEKWENCJA ---------------- */
function utworzSekwencje() {
    const wart = {};
    document.querySelectorAll('#dmx-params [data-kan]').forEach(i => wart[i.dataset.kan] = +i.value);
    ED.seq = { kroki: [{ wartosci: { ...wart }, czasS: 0 }] };
    rysujSekwencje();
}

function rysujSekwencje() {
    const box = document.getElementById('seq-preview');
    if (!ED.seq) { box.style.display = 'none'; return; }
    box.style.display = 'block';
    const typ = typDmx(document.getElementById('sel-type').value);

    box.innerHTML = `<div class="ed-seq-head">SEKWENCJA</div>`;
    ED.seq.kroki.forEach((kr, i) => {
        const row = document.createElement('div');
        row.className = 'ed-seq-row';
        row.innerHTML = `<span class="ed-seq-nr">KROK ${i + 1}</span>`
            + typ.kanaly.map(c => `<span class="ed-seq-mini">${c}<input type="number" min="0" max="255"
                value="${kr.wartosci[c] ?? 0}" onchange="ED.seq.kroki[${i}].wartosci['${c}']=+this.value"></span>`).join('')
            + `<span class="ed-seq-mini czas">czas<input type="number" min="0" step="0.1"
                value="${kr.czasS}" onchange="ED.seq.kroki[${i}].czasS=+this.value"> s</span>
               <button class="ed-x" onclick="ED.seq.kroki.splice(${i},1);rysujSekwencje()">×</button>`;
        box.appendChild(row);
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

/* ---------------- ZAPIS AKCJI ---------------- */
function zapiszAkcje() {
    const nr = +document.getElementById('sel-lamp').value;
    const krok = ED.spektakl.sceny[ED.idxSceny].kroki[ED.krokIdx];

    // L0 — WYGAŚ WSZYSTKO (nic wiecej nie trzeba)
    if (nr === 0) {
        krok.akcje.push(akcjaGas());
        zamknijModal();
        renderEdytor(); renderEdytorDuzy(); generujEspNow();
        return;
    }

    const l = lampa(nr);
    let akcja = null;

    if (l.typ === 'onoff') {
        const act = document.querySelector('#form-onoff .seg-btn.active');
        akcja = { lampa: nr, typ: 'onoff', on: act ? +act.dataset.v : 1 };

    } else if (l.typ === 'dim') {
        aktualizujDim();
        akcja = {
            lampa: nr, typ: 'dim',
            start: +document.getElementById('dim-start').value,
            koniec: +document.getElementById('dim-end').value,
            czasS: +document.getElementById('dim-time').value
        };

    } else {
        const typ = typDmx(document.getElementById('sel-type').value);
        const bus = +document.getElementById('sel-bus').value;
        const addr = +document.getElementById('in-addr').value;
        let seq = ED.seq;
        if (!seq) {
            const wart = {};
            document.querySelectorAll('#dmx-params [data-kan]').forEach(i => wart[i.dataset.kan] = +i.value);
            seq = { kroki: [{ wartosci: wart, czasS: 0 }] };
        }
        akcja = { lampa: bus, typ: 'dmx', typLampy: typ.id, adres: addr, seq };
    }

    if (!akcja) return;
    krok.akcje.push(akcja);
    zamknijModal();
    renderEdytor(); renderEdytorDuzy(); generujEspNow();
}

/* ==========================================================================
   ESP-NOW — podglad tego, co poleci po radiu
   Odwzorowuje executeCommand() z main.cpp:
     type 0 = ON/OFF, type 1 = PWM (0..100), type 2 = DMX (kanal, wartosc)
   ========================================================================== */

function pokazEspNow() {
    const panel = document.getElementById('espnow-panel');
    const btn = document.querySelector('.esp-btn');
    panel.style.display = 'flex';
    if (btn) btn.classList.add('active');
    generujEspNow();
}

function linia(txt, cls) {
    const d = document.createElement('div');
    d.className = 'esp-linia ' + (cls || '');
    d.textContent = txt;
    return d;
}

function generujEspNow() {
    const box = document.getElementById('esp-list');
    if (!box) return;
    box.innerHTML = '';

    if (ED.idxSceny === null) {
        box.appendChild(linia('(wybierz scene)', 'info'));
        return;
    }
    const sc = ED.spektakl.sceny[ED.idxSceny];
    box.appendChild(linia(`SPEKTAKL: ${ED.spektakl.nazwa}`, 'naglowek'));
    box.appendChild(linia(`SCENA:   ${sc.nazwa} ${sc.opis || ''}`, 'naglowek'));

    if (sc.gasi) {
        box.appendChild(linia('DATA_PACKET { target: 1, type: 0xFF }  → SLAVE LEWY', 'stop'));
        box.appendChild(linia('DATA_PACKET { target: 2, type: 0xFF }  → SLAVE PRAWY', 'stop'));
        box.appendChild(linia('MASTER: dmx.clear() + wszystkie GPIO LOW + PWM 0', 'stop'));
        return;
    }

    if (!sc.kroki.length) {
        box.appendChild(linia('(scena bez krokow — nic nie wysle)', 'info'));
        return;
    }

    let suma = 0;
    sc.kroki.forEach((k, ki) => {
        if (ki > 0) {
            suma += (k.czasS || 0) * 1000;
            const ile = (k.czasS || 0);
            box.appendChild(linia(
                ile > 0 ? `   ⏱  ZWŁOKA ${ile} s  (przejście do kroku ${ki + 1})`
                        : `   ⏱  ZWŁOKA 0 s  (natychmiast, min. 10 ms)` , 'czeka'));
        }
        box.appendChild(linia(`KROK ${ki + 1}`, 'krok'));

        k.akcje.forEach(a => {
            if (a.typ === 'gas') {
                box.appendChild(linia('  DATA_PACKET { target:1, type:0xFF }  → SLAVE LEWY', 'stop'));
                box.appendChild(linia('  DATA_PACKET { target:2, type:0xFF }  → SLAVE PRAWY', 'stop'));
                box.appendChild(linia('  MASTER: dmx.clear() + GPIO LOW + PWM 0', 'stop'));
                suma = 0;   // po stopie licznik czasu od nowa
                return;
            }
            if (a.typ === 'onoff') {
                const l = lampa(a.lampa);
                const tgt = l.plytka === 'master' ? 0 : (l.plytka === 'lewy' ? 1 : 2);
                box.appendChild(linia(
                    `  { target:${tgt}, type:0, param1:${l.pin}, param2:${a.on} }   L${a.lampa} ${a.on ? 'ON' : 'OFF'}   [${l.plytkaNazwa}]`,
                    a.on ? 'akcja-on' : 'akcja-off'));

            } else if (a.typ === 'dim') {
                const l = lampa(a.lampa);
                const tgt = l.plytka === 'master' ? 0 : (l.plytka === 'lewy' ? 1 : 2);
                const pct = v => Math.round(v / 2.55);   // 0..255 -> 0..100
                box.appendChild(linia(
                    `  RAMP ${a.start}→${a.koniec} w ${a.czasS}s   L${a.lampa}   [${l.plytkaNazwa}]`,
                    'akcja-dim'));
                box.appendChild(linia(
                    `    start: { target:${tgt}, type:1, param1:${l.pin}, param2:${pct(a.start)} }`,
                    'akcja-dim'));
                box.appendChild(linia(
                    `    koniec:{ target:${tgt}, type:1, param1:${l.pin}, param2:${pct(a.koniec)} }`,
                    'akcja-dim'));

            } else if (a.typ === 'dmx') {
                const mag = lampa(a.lampa);
                const tgt = mag.plytka === 'master' ? 0 : (mag.plytka === 'lewy' ? 1 : 2);
                const t = typDmx(a.typLampy);
                a.seq.kroki.forEach((kr, si) => {
                    if (si > 0) box.appendChild(linia(`    ⏱  ${kr.czasS} s`, 'czeka'));
                    box.appendChild(linia(
                        `  SEK ${si + 1}  adres ${a.adres}  [${t.nazwa}]  [${mag.plytkaNazwa}]`, 'akcja-dmx'));
                    t.kanaly.forEach((c, off) => {
                        const v = kr.wartosci[c] ?? 0;
                        box.appendChild(linia(
                            `    { target:${tgt}, type:2, param1:${a.adres + off}, param2:${v} }   ch${a.adres + off} ${c}`,
                            'akcja-dmx'));
                    });
                });
            }
        });
    });

    const ile = box.querySelectorAll('.esp-linia').length;
    const kroki = sc.kroki.length;
    box.appendChild(linia(`— ${kroki} krok(ów), ${ile} linii, ~${suma / 1000} s przejść —`, 'info'));
}

/* ==========================================================================
   WYKONANIE SCENY — kolejka jak w maszynie stanów z main.cpp
   ========================================================================== */
let KOLEJKA = [];
let kolejkaBusy = false;

function UruchomScene(sp, idx) {
    const sc = sp.sceny[idx];
    if (!sc) return;
    KOLEJKA = [];
    kolejkaBusy = false;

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

    const odstep = Math.max(10, (item.krok.czasS || 0) * 1000);  // min 10 ms
    setTimeout(() => {
        (item.krok.akcje || []).forEach(a => {
            if (a.typ === 'onoff' && a.lampa === 0) { Blackout(); return; }
            if (a.typ === 'dim' && a.lampa === 0) { Blackout(); return; }
        });
        kolejkaBusy = false;
        przetwarzajKolejke();
    }, odstep);
}

function Blackout() {
    console.log('ESP-NOW: STOP ALL do wszystkich plytek');
}

/* --------------------------------------------------------------------------
   SZYBKA AKCJA: WYGAŚ WSZYSTKO jednym kliknięciem (bez modala)
   -------------------------------------------------------------------------- */
function dodajGas(krokIdx) {
    ED.spektakl.sceny[ED.idxSceny].kroki[krokIdx].akcje.push(akcjaGas());
    renderEdytor(); renderEdytorDuzy(); generujEspNow();
}
