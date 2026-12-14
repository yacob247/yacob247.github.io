from __future__ import annotations

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

DEMO_ROOT = Path(__file__).resolve().parents[2] / "demo-site"

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        print("[demo]", format % args)

def main(port: int = 8765) -> None:
    if not 1024 <= port <= 65535:
        raise ValueError("Demo server port must be between 1024 and 65535.")
    handler = partial(QuietHandler, directory=str(DEMO_ROOT))
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    print(f"BAST local demo: http://127.0.0.1:{port}")
    print("Bound to 127.0.0.1 only; other devices cannot connect.")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping BAST demo server.")
    finally:
        server.server_close()

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--port",type=int,default=8765)
    main(parser.parse_args().port)
