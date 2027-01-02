"""Run the game and two phone controllers over HTTPS on the same Wi-Fi."""
import argparse
import base64
from collections import deque
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import hmac
import json
from pathlib import Path
import secrets
import ssl
from threading import Condition
from time import monotonic
from urllib.parse import urlsplit

import qrcode
from qrcode.image.svg import SvgPathFillImage

SITE = Path(__file__).resolve().parents[2] / "build" / "rally-web"
API = "/__motion/"
LIVE_FOR = 3.0
SHOTS = {"高远", "杀球", "平推"}


def secret():
    return secrets.token_urlsafe(24)


class Room:
    def __init__(self, origin):
        self.origin = origin
        self.host = secret()
        self.condition = Condition()
        self.id = None
        self.keys = []
        self.seen = []
        self.last_shot = []
        self.events = deque(maxlen=16)

    def ready(self, now):
        return [now - seen < LIVE_FOR for seen in self.seen]

    def request(self, path, data):
        key = data.get("key")
        key = key if isinstance(key, str) and key.isascii() else ""
        host = hmac.compare_digest(key, self.host)
        with self.condition:
            if path == "open" and host:
                self.id = secret()
                self.keys = [secret(), secret()]
                self.seen = [float("-inf")] * 2
                self.last_shot = self.seen.copy()
                self.events.clear()
                self.condition.notify_all()
                return {"room": self.id, "urls": [f"{self.origin}/phone.html#key={key}" for key in self.keys]}
            current = self.id is not None and data.get("room") == self.id
            if path == "close" and host and current:
                self.id = None
                self.keys.clear()
                self.seen.clear()
                self.events.clear()
                self.condition.notify_all()
                return {}
            if path == "poll" and host and current:
                self.condition.wait_for(lambda: data["room"] != self.id or self.events, timeout=.4)
                if data["room"] != self.id:
                    raise PermissionError("房间已关闭，请重新配对")
                now = monotonic()
                events = [{"player": index, "shot": shot, "direction": direction}
                          for t, index, shot, direction in self.events if now-t < .55]
                self.events.clear()
                return {"ready": self.ready(now), "events": events}
            if path == "phone":
                index = next((i for i, token in enumerate(self.keys) if hmac.compare_digest(key, token)), None)
                if index is None:
                    raise PermissionError("配对码已失效，请重新扫码")
                now = monotonic()
                shot = data.get("shot")
                direction = data.get("direction", 0)
                if shot is not None:
                    if not isinstance(shot, str) or shot not in SHOTS or type(direction) is not int or direction not in (-1, 0, 1):
                        raise ValueError("无效动作")
                    if all(self.ready(now)) and now-self.last_shot[index]>=.25:
                        self.events.append((now,index,shot,direction))
                        self.last_shot[index] = now
                self.seen[index] = now
                self.condition.notify_all()
                return {"player": index+1}
        raise PermissionError("不允许该请求")


class Handler(SimpleHTTPRequestHandler):
    def log_request(self, code="-", size="-"):
        if code == 200 and self.path in (API + "poll", API + "phone"):
            return
        super().log_request(code, size)

    def do_POST(self):
        room = self.server.room
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not self.path.startswith(API) or self.headers.get("Origin") != room.origin:
                raise PermissionError("请求来源不匹配")
            if not 0 < size <= 1024 or self.headers.get_content_type() != "application/json":
                raise ValueError("无效请求")
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise ValueError("无效请求")
            result = room.request(self.path.removeprefix(API), data)
            if "urls" in result:
                result["codes"] = [
                    "data:image/svg+xml;base64," + base64.b64encode(
                        qrcode.make(url, image_factory=SvgPathFillImage).to_string()).decode("ascii")
                    for url in result.pop("urls")
                ]
        except PermissionError as error:
            return self.reply(403, {"error": str(error)})
        except ValueError as error:
            return self.reply(400, {"error": str(error)})
        self.reply(200, result)

    def reply(self, code, data):
        body = json.dumps(data).encode()
        try:
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except ConnectionError:
            pass  # A browser can abort an outstanding poll when switching modes.


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", required=True, help="e.g. https://192.168.1.10:8443")
    parser.add_argument("--cert", required=True)
    parser.add_argument("--key", required=True)
    args = parser.parse_args()
    origin = args.origin.rstrip("/")
    url = urlsplit(origin)
    if url.scheme != "https" or not url.hostname or url.username or url.password or url.path or url.query or url.fragment:
        parser.error("--origin must be an HTTPS origin with no path")
    if not (SITE / "phone.html").is_file():
        parser.error("Run python web/rally/build.py first")
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(args.cert,args.key)
    with ThreadingHTTPServer(("0.0.0.0", url.port or 443), partial(Handler,directory=str(SITE))) as server:
        server.room = Room(origin)
        server.socket = context.wrap_socket(server.socket, server_side=True)
        print(f"PC: {origin}/#host={server.room.host}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
