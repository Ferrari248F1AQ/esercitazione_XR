"""Server locale per la web app, come `python -m http.server`, ma senza cache, e riceve la prova dal visore.

Uso (dalla cartella principale, quella con web/ e data/):   python serve.py [porta]
Poi http://localhost:8000/web/ sul PC, oppure nel visore dopo `adb reverse tcp:8000 tcp:8000`.

Perché: senza intestazioni il browser del visore riusa i moduli JavaScript che ha in memoria
e, dopo una modifica, continua a eseguire il codice vecchio.

Prova nel visore: la pagina invia a POST /__consegna i risultati (tempi dei passi, misura, note).
Il server li salva in consegna/prova_<gruppo>_<ora>.json, nella cartella da cui è avviato:
è il file da consegnare (slide «La prova finale nel visore»). Con `adb reverse` la richiesta arriva al PC collegato.
"""
import http.server
import json
import pathlib
import re
import sys

MAX_BYTES = 1_000_000


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        if self.path != "/__consegna":
            self.send_error(404)
            return
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 < n <= MAX_BYTES:
            self.send_error(413)
            return
        try:
            data = json.loads(self.rfile.read(n))
        except ValueError:
            self.send_error(400, "JSON non valido")
            return
        safe = lambda v, d: re.sub(r"[^A-Za-z0-9_-]", "_", str(v or d))[:40]
        name = f"prova_{safe(data.get('gruppo'), 'senza_gruppo')}_{safe(data.get('id'), 'x')}.json"
        out = pathlib.Path("consegna")
        out.mkdir(exist_ok=True)
        (out / name).write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        body = json.dumps({"file": f"consegna/{name}"}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f"http://localhost:{port}/web/  (Ctrl+C per fermare)")
    http.server.ThreadingHTTPServer(("127.0.0.1", port), NoCache).serve_forever()
