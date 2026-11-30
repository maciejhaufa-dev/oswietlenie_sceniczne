#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Serwer podglądu edytora oświetlenia.

Po co własny serwer zamiast `python3 -m http.server`:
  1. `no-store` — bez tego przeglądarka dostaje 304 i pokazuje STARĄ wersję
     po przebudowie (dokładnie ten błąd gubił nas przy „trzeciej kolumnie").
  2. Atrapa API ESP32 — oryginalny script.js odpytuje /api/status co sekundę.
     Bez tego log zalewa się błędami 404, a panel statusu pokazuje zera.
  3. POST /api/scene i /api/skip są przyjmowane i logowane, więc tryb GRAJ
     zachowuje się jak na urządzeniu.

Uruchomienie:
    python3 nowa-wersja/edytor/serve.py

Podgląd: http://localhost:8000/
"""
import json
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

KATALOG = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get('PORT', '8000'))


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=KATALOG, **kw)

    # ------------------------------------------------------------------ GET
    def do_GET(self):
        if self.path.startswith('/api/'):
            return self._api()
        return super().do_GET()

    # ----------------------------------------------------------------- POST
    def do_POST(self):
        dlugosc = int(self.headers.get('Content-Length') or 0)
        cialo = self.rfile.read(dlugosc).decode('utf-8', 'replace') if dlugosc else ''

        if self.path.startswith('/api/scene'):
            print(f'[GRAJ] scena -> {cialo or "(brak)"}')
            return self._json({'status': 'ok'})
        if self.path.startswith('/api/skip'):
            print('[GRAJ] POMIŃ krok')
            return self._json({'status': 'skipped'})
        if self.path.startswith('/api/reset'):
            print(f'[RESET] {cialo or "(brak)"}')
            return self._json({'status': 'ok'})

        return self._json({'status': 'nieznany endpoint'}, 404)

    # ---------------------------------------------------------------- atrapa
    def _api(self):
        """Atrapa API mastera — dokładnie te pola, których oczekuje script.js."""
        if self.path.startswith('/api/status'):
            return self._json({
                'leftSlave':  {'connected': True, 'quality': 100},
                'rightSlave': {'connected': True, 'quality': 100},
                'currentScene': 0,
                'currentStep': 0,
                'scenes': [],          # lista scen idzie z data.js (ED.spektakl)
                'podglad': True        # nasz znacznik: to nie jest prawdziwy ESP32
            })
        return self._json({'error': 'nieznany endpoint'}, 404)

    # ------------------------------------------------------------------ JSON
    def _json(self, obj, kod=200):
        dane = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(kod)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(dane)))
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        self.end_headers()
        self.wfile.write(dane)

    # --------------------------------------------------------------- nagłówki
    def end_headers(self):
        # KLUCZOWE: bez tego przeglądarka cache'uje i pokazuje starą wersję
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    # ---------------------------------------------------------------- logi
    def log_message(self, fmt, *args):
        # nie zaśmiecaj logu każdym żądaniem /api/status
        if '/api/status' in (fmt % args):
            return
        sys.stderr.write('%s - %s\n' % (self.address_string(), fmt % args))


def main():
    os.chdir(KATALOG)
    with ThreadingHTTPServer(('0.0.0.0', PORT), Handler) as httpd:
        print(f'Edytor oświetlenia: http://localhost:{PORT}/')
        print(f'Katalog: {KATALOG}')
        print('Atrapa API: /api/status, /api/scene, /api/skip, /api/reset')
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print('\nZatrzymano.')


if __name__ == '__main__':
    main()
