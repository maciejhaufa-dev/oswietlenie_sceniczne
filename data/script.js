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

function renderScenes() {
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