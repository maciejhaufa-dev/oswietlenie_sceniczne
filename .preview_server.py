import http.server, socketserver, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
EDITOR = '/nowa-wersja/edytor/'
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path in ('/', '/index.html'):
            self.send_response(302)
            self.send_header('Location', '/nowa-wersja/edytor/')
            self.end_headers()
            return
        return super().do_GET()
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()
socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(('0.0.0.0', 8000), H) as httpd:
    print('Edytor: http://0.0.0.0:8000/')
    httpd.serve_forever()
