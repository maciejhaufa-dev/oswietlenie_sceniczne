# -*- coding: utf-8 -*-
"""Buduje index.html z ORYGINALNEGO data/index.html + czyste wstawki edytora.
Zero doklejania do poprzednich wersji — eliminuje wszystkie stare kolumny."""
import io, os

BASE_HTML = '../../data/index.html'
BASE_CSS  = '../../data/style.css'
BASE_JS   = '../../data/script.js'

html = io.open(BASE_HTML, encoding='utf-8').read()
html = html.replace('\r\n', '\n')

# ------------------------------------------------------------------ 1) DOLNA CZESC
start_marker = '            <!-- KOLUMNA 1: ŚWIATŁA (LEWA) -->'
end_marker   = '        </div>\n    </div>\n\n    <!-- PANEL KONFIGURACJI MIKSERA X32 (POPUP) -->'

if start_marker not in html:
    raise SystemExit('BRAK start_marker')
if end_marker not in html:
    raise SystemExit('BRAK end_marker')

i = html.index(start_marker)
j = html.index(end_marker)

nowa_dolna = '''            <!-- ================= LEWA KOLUMNA: SWIATLA + SPEKTAKLE ================= -->
            <div class="column col-lights" id="col-lights">
                <div class="panel-header">
                    <div class="tabs">
                        <button class="tab active" data-tab="graj">ŚWIATŁA</button>
                        <button class="tab" data-tab="spektakle">SPEKTAKLE</button>
                    </div>
                </div>

                <div id="tryb-pasek">
                    <button id="btn-graj" class="tryb-btn active" onclick="ustawTryb('graj')">▶ GRAJ</button>
                    <button id="btn-edytuj" class="tryb-btn" onclick="ustawTryb('edytuj')">✎ EDYTUJ</button>
                </div>

                <div id="scenes-wrapper" class="tab-pane active" data-pane="graj">
                    <div id="lista-scen"><!-- sceny biezacego spektaklu --></div>
                </div>

                <div id="spektakle-container" class="tab-pane" data-pane="spektakle">
                    <!-- wybor spektaklu -->
                </div>
            </div>

            <div class="resizer" id="resizer-1"></div>

            <!-- ================= PRAWA KOLUMNA: EDYTOR + PDF ================= -->
            <div class="column col-right" id="col-right">
                <div class="panel-header">
                    <div class="tabs">
                        <button class="tab" data-rtab="edycja" id="tab-edycja">EDYTOR ŚWIATEŁ</button>
                        <button class="tab active" data-rtab="pdf">SCENARIUSZ (PDF)</button>
                    </div>
                    <label for="pdf-input" class="pdf-btn">📂 Otwórz PDF</label>
                    <input type="file" id="pdf-input" accept="application/pdf">
                </div>

                <div id="pane-stack">
                <div id="pane-edycja" class="right-pane">
                    <div id="ed-pasek">
                        <span id="ed-tryb">EDYTOR ŚWIATEŁ</span>
                        <span id="ed-scena-info"></span>
                    </div>
                    <div id="editor-detale"></div>
                </div>

                <div id="pane-pdf" class="right-pane active">
                    <div class="pdf-viewer">
                        <div id="resizer-overlay"
                             style="display:none; position:absolute; top:0; left:0; width:100%; height:100%; z-index:10;"></div>
                        <iframe id="pdf-frame" src=""></iframe>
                    </div>
                </div>
                </div><!-- /pane-stack -->
            </div>

'''

html = html[:i] + nowa_dolna + html[j:]

# ------------------------------------------------------------------ 2) MODALE
modal_marker = '    <script src="script.js"></script>'

modale = '''    <!-- ================= MODAL: DODAJ AKCJE ================= -->
    <div id="akcja-overlay" class="modal-overlay" style="display:none;">
        <div class="modal-content ed-modal">
            <h3 style="margin-bottom:15px; color:#fff;">Dodaj akcję</h3>

            <div class="modal-row">
                <label>Lampa</label>
                <select id="sel-lamp" onchange="onLampaChange()"></select>
            </div>

            <div id="form-onoff" style="display:none;">
                <div class="seg">
                    <button class="seg-btn active" data-v="1" onclick="wybierzOnOff(this)">ON</button>
                    <button class="seg-btn" data-v="0" onclick="wybierzOnOff(this)">OFF</button>
                </div>
            </div>

            <div id="gas-info" class="ed-preview" style="display:none;">
                <span style="color:#e74c3c;">STOP ALL</span>
                <b style="font-size:0.85em;">master + oba slave'y + DMX</b>
            </div>

            <div id="form-dim" style="display:none;">
                <div class="ed-row3">
                    <div class="modal-row"><label>Start (0-255)</label>
                        <input id="dim-start" type="number" min="0" max="255" value="255" oninput="aktualizujDim()"></div>
                    <div class="modal-row"><label>Koniec (0-255)</label>
                        <input id="dim-end" type="number" min="0" max="255" value="0" oninput="aktualizujDim()"></div>
                    <div class="modal-row"><label>Czas (s)</label>
                        <input id="dim-time" type="number" min="0" max="60" value="5" oninput="aktualizujDim()"></div>
                </div>
                <div class="ed-preview">
                    <span id="dim-dir">WYGASZANIE</span>
                    <b id="dim-info">255 → 0 w 5 s</b>
                </div>
            </div>

            <!-- ================= FALA (efekt ciągły) ================= -->
            <div id="form-fala" style="display:none;">
                <div class="fala-head">
                    <span class="ed-tag fala">FALA</span>
                    <b>efekt ciągły — trwa do wygaszenia / zmiany sceny</b>
                </div>

                <div class="fala-grid">
                    <div class="fala-col">
                        <div class="fala-tytul">MAGISTRALA A</div>
                        <div class="modal-row"><label>Bus</label>
                            <select id="fala-bus-a" onchange="aktualizujFale()">
                                <option value="9">DMX master</option>
                                <option value="18" selected>DMX lewy</option>
                                <option value="27">DMX prawy</option>
                            </select></div>
                        <div class="modal-row"><label>Adres</label>
                            <input id="fala-addr-a" type="number" min="1" max="507" value="30" oninput="aktualizujFale()">
                            <small id="fala-info-a" class="fala-info"></small></div>
                    </div>
                    <div class="fala-col">
                        <div class="fala-tytul">MAGISTRALA B</div>
                        <div class="modal-row"><label>Bus</label>
                            <select id="fala-bus-b" onchange="aktualizujFale()">
                                <option value="9">DMX master</option>
                                <option value="18">DMX lewy</option>
                                <option value="27" selected>DMX prawy</option>
                            </select></div>
                        <div class="modal-row"><label>Adres</label>
                            <input id="fala-addr-b" type="number" min="1" max="507" value="60" oninput="aktualizujFale()">
                            <small id="fala-info-b" class="fala-info"></small></div>
                    </div>
                </div>

                <div class="fala-tytul">KOLOR — jeziorny błękit</div>
                <div class="fala-grid fala-kolory">
                    <div class="modal-row"><label>R</label>
                        <input id="fala-r" type="number" min="0" max="255" value="0" oninput="aktualizujFale()"></div>
                    <div class="modal-row"><label>G</label>
                        <input id="fala-g" type="number" min="0" max="255" value="120" oninput="aktualizujFale()"></div>
                    <div class="modal-row"><label>B</label>
                        <input id="fala-b" type="number" min="0" max="255" value="190" oninput="aktualizujFale()"></div>
                    <div class="modal-row"><label>Biały</label>
                        <input id="fala-w" type="number" min="0" max="255" value="0" oninput="aktualizujFale()"></div>
                    <div class="modal-row"><label>Podgląd</label>
                        <div id="fala-swatch" class="fala-swatch"></div></div>
                </div>

                <div class="fala-tytul">MOC (0–255) I TEMPO</div>
                <div class="ed-row3">
                    <div class="modal-row"><label>Moc min</label>
                        <input id="fala-min" type="number" min="0" max="255" value="100" oninput="aktualizujFale()"></div>
                    <div class="modal-row"><label>Moc max</label>
                        <input id="fala-max" type="number" min="0" max="255" value="200" oninput="aktualizujFale()"></div>
                    <div class="modal-row"><label>Cykl (s)</label>
                        <input id="fala-okres" type="number" min="1" max="120" step="0.5" value="8" oninput="aktualizujFale()"></div>
                </div>
                <div class="ed-row3">
                    <div class="modal-row"><label>Rozbieg (s)</label>
                        <input id="fala-rozbieg" type="number" min="0" max="60" step="0.5" value="4" oninput="aktualizujFale()"></div>
                    <div class="modal-row"><label>Zamach (s)</label>
                        <input id="fala-zamach" type="number" min="0" max="60" step="0.5" value="2" oninput="aktualizujFale()"></div>
                    <div class="modal-row"><label>Iskrzenie (strobe %)</label>
                        <input id="fala-iskrzenie" type="number" min="0" max="100" value="0" oninput="aktualizujFale()"></div>
                </div>

                <div id="fala-ostrzezenie" class="fala-ostrzezenie" style="display:none;">
                    ⚠ Stroboskop. Ryzyko dla osób z fotowrażliwością — używaj świadomie.
                </div>

                <div id="fala-wykres" class="fala-wykres"></div>
                <div id="fala-opis" class="fala-opis"></div>
            </div>

            <div id="form-dmx" style="display:none;">
                <div class="modal-row">
                    <label>Magistrala</label>
                    <select id="sel-bus" onchange="onDmxChange()">
                        <option value="9">DMX master</option>
                        <option value="18">DMX lewy</option>
                        <option value="27">DMX prawy</option>
                    </select>
                </div>
                <div class="modal-row">
                    <label>Typ lampy</label>
                    <select id="sel-type" onchange="onDmxChange()"></select>
                </div>
                <div class="modal-row">
                    <label>Adres startowy</label>
                    <input id="in-addr" type="number" min="1" max="512" value="1" onchange="onDmxChange()">
                    <small id="addr-info"></small>
                </div>
                <div id="dmx-params" class="ed-params"></div>
                <button class="ed-btn-seq" onclick="utworzSekwencje()">+ UTWÓRZ SEKWENCJĘ</button>
                <div id="seq-preview" class="ed-seq" style="display:none;"></div>
            </div>

            <div class="modal-buttons">
                <button class="btn-close" onclick="zamknijModal()">ANULUJ</button>
                <button class="btn-save" onclick="zapiszAkcje()">DODAJ</button>
            </div>
        </div>
    </div>

    <!-- ================= MODAL: ESP-NOW ================= -->
    <div id="esp-overlay" class="modal-overlay" style="display:none;">
        <div class="modal-content esp-modal">
            <h3 style="margin-bottom:4px; color:#1abc9c;">KOLEJKA ESP-NOW</h3>
            <div style="font-size:0.8em; color:#888; margin-bottom:12px;">
                dokładnie to, co master wyśle do płytek
            </div>
            <div id="esp-list" class="esp-list"></div>
            <div class="modal-buttons">
                <button class="btn-close" onclick="zamknijEsp()">ZAMKNIJ</button>
            </div>
        </div>
    </div>

    <script src="data.js"></script>
    <script src="script.js"></script>'''

assert modal_marker in html
html = html.replace(modal_marker, modale)

# --- cache-busting: dopisz wersje do CSS i JS ---
import time as _t
_v = str(int(_t.time()))
html = html.replace('href="style.css"', f'href="style.css?v={_v}"')
html = html.replace('src="script.js"',  f'src="script.js?v={_v}"')
html = html.replace('src="data.js"',    f'src="data.js?v={_v}"')

io.open('index.html', 'w', encoding='utf-8', newline='\n').write(html)

# ------------------------------------------------------------------ 3) CSS
css = io.open(BASE_CSS, encoding='utf-8').read().replace('\r\n', '\n')
css += '\n\n' + io.open('_ed.css', encoding='utf-8').read()
io.open('style.css', 'w', encoding='utf-8', newline='\n').write(css)

# ------------------------------------------------------------------ 4) JS
js = io.open(BASE_JS, encoding='utf-8').read().replace('\r\n', '\n')

# ORYGINALNY renderScenes() rysuje liste ze starej tablicy `scenes` i kasuje
# zawartosc kontenera. Zmieniamy jego nazwe na ...Legacy — nie jest juz wolany.
# Zamiast niego dziala renderScenes() z _ed.js, ktory czyta ED.spektakl.
assert "function renderScenes() {" in js
js = js.replace("function renderScenes() {", "function renderScenesLegacy() {", 1)

# ORYGINALNY renderScenes czysci #scenes-container i kasuje pasek GRAJ/EDYTUJ.
# Przekierowujemy go na #lista-scen i pozwalamy, by ED (edytor) rysowal liste.
js = js.replace(
    "function renderScenes() {\n    const con = document.getElementById('scenes-container');",
    "function renderScenes() {\n    const con = document.getElementById('lista-scen');")
js += '\n\n' + io.open('_ed.js', encoding='utf-8').read()
io.open('script.js', 'w', encoding='utf-8', newline='\n').write(js)

print('ZBUDOWANO: index.html / style.css / script.js')
print('kolumny w .main-content:', html.count('class="column '))
