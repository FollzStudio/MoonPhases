"""Server lokal sederhana untuk mencoba situs ini di komputer sendiri.
Jalankan:  python serve.py   lalu buka http://localhost:8000
(Perlu karena peramban memblokir pemuatan model .glb bila index.html dibuka langsung lewat file://)"""
import http.server, socketserver, webbrowser, os, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".glb": "model/gltf-binary", ".js": "text/javascript"}
socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("", PORT), H) as httpd:
    url = "http://localhost:%d" % PORT
    print("Situs berjalan di", url, "(tekan Ctrl+C untuk berhenti)")
    try: webbrowser.open(url)
    except Exception: pass
    try: httpd.serve_forever()
    except KeyboardInterrupt: print("\nBerhenti.")
