from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from socket import SOMAXCONN
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent


class PreviewServer(ThreadingHTTPServer):
    request_queue_size = SOMAXCONN


class PreviewHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 30

    def send_head(self):
        path = Path(self.translate_path(self.path))
        if any(part.casefold() == ".git" for part in path.parts):
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        path = urlsplit(self.path).path
        suffix = PurePosixPath(path).suffix
        if path.endswith("/") or suffix in (".html", ".js", ".css"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    parser = ArgumentParser()
    parser.add_argument("--port", type=int, default=8768)
    args = parser.parse_args()
    handler = partial(PreviewHandler, directory=str(ROOT))
    with PreviewServer(("127.0.0.1", args.port), handler) as server:
        print(f"Serving at http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nPreview stopped.")


if __name__ == "__main__":
    main()
