from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys, webbrowser

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.mjs':'text/javascript', '.geojson':'application/geo+json', '.md':'text/plain; charset=utf-8'}
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(Path(__file__).parent.resolve()),**kwargs)
    def log_message(self,*args): pass

if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',8765),Handler) as server:
        url='http://127.0.0.1:8765/'
        print(url,flush=True)
        if '--no-browser' not in sys.argv: webbrowser.open(url)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
