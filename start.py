"""Run the local hackathon demo with Python's standard library."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser


def main():
    parser = argparse.ArgumentParser(description="啟動款前哨本機展示")
    parser.add_argument("--port", type=int, default=8765, help="本機連接埠，0 表示自動選取")
    parser.add_argument("--no-browser", action="store_true", help="僅啟動伺服器")
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    handler = partial(SimpleHTTPRequestHandler, directory=str(root))
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    except OSError as error:
        parser.exit(1, f"無法開啟連接埠 {args.port}（{error}）。可改用 --port 0。\n")
    with server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print(f"款前哨  {url}\n按 Ctrl+C 結束展示。", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
