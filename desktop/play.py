"""Open the desktop game; enable two phone controllers with a trusted LAN certificate."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
import ssl
import sys
from threading import Thread
from urllib.parse import urlsplit

from PySide6.QtCore import QUrl
from PySide6.QtGui import QDesktopServices
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineSettings
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWidgets import QApplication, QMessageBox

from .build import SITE, prepare
from web.rally.serve import Handler, Room


class LocalPage(QWebEnginePage):
    def __init__(self, origin, window):
        super().__init__(window)
        self.origin = origin
        self.permissionRequested.connect(lambda permission: permission.deny())
        self.newWindowRequested.connect(self.external_link)

    def acceptNavigationRequest(self, url, kind, is_main_frame):
        return url == QUrl("about:blank") or (url.scheme(), url.host(), url.port()) == (
            self.origin.scheme(), self.origin.host(), self.origin.port())

    def external_link(self, request):
        url = request.requestedUrl()
        if request.isUserInitiated() and url.scheme() == "https":
            QDesktopServices.openUrl(url)


def make_window(origin, room=None):
    window = QWebEngineView()
    window.setWindowTitle("最后一拍 · Desktop")
    window.resize(1080, 720)
    page = LocalPage(origin, window)
    window.setPage(page)
    page.settings().setAttribute(QWebEngineSettings.WebAttribute.FullScreenSupportEnabled, True)

    def fullscreen(request):
        request.accept()
        window.showFullScreen() if request.toggleOn() else window.showNormal()

    page.fullScreenRequested.connect(fullscreen)
    page.loadFinished.connect(lambda ok: None if ok else QMessageBox.warning(
        window, "球场未加载", "请检查本地游戏文件，使用手机模式时也请确认已信任 HTTPS 证书。"))
    url = QUrl(origin)
    if room:
        url.setFragment(f"host={room.host}")
    window.load(url)
    return window


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", help="HTTPS address of this PC, e.g. https://192.168.1.10:8443")
    parser.add_argument("--cert")
    parser.add_argument("--key")
    args = parser.parse_args()
    room = context = None
    if args.origin:
        origin = args.origin.rstrip("/")
        url = urlsplit(origin)
        if url.scheme != "https" or not url.hostname or url.username or url.password or url.path or url.query or url.fragment:
            parser.error("--origin must be an HTTPS origin with no path")
        if not (args.cert and args.key):
            parser.error("Phone mode requires --cert and --key")
        room = Room(origin)
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        try:
            context.load_cert_chain(args.cert, args.key)
            address = ("0.0.0.0", url.port or 443)
        except (OSError, ValueError) as error:
            parser.error(f"Invalid LAN port or TLS certificate: {error}")
        handler = Handler
    else:
        if args.cert or args.key:
            parser.error("--cert and --key require --origin")
        address, handler = ("127.0.0.1", 0), SimpleHTTPRequestHandler
    try:
        prepare()
    except (OSError, ValueError) as error:
        parser.exit(1, f"Unable to prepare the original game: {error}\n")
    if sys.platform == "win32":
        # Qt can block WebGL2 on Windows without a supported hardware driver.
        os.environ.setdefault("QTWEBENGINE_CHROMIUM_FLAGS", "--use-angle=swiftshader --disable-gpu-compositing")
    app = QApplication([sys.argv[0]])
    with ThreadingHTTPServer(address, partial(handler, directory=str(SITE))) as server:
        if context:
            server.room = room
            server.socket = context.wrap_socket(server.socket, server_side=True)
        else:
            origin = f"http://127.0.0.1:{server.server_port}"
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        window = make_window(QUrl(origin), room)
        window.show()
        try:
            return app.exec()
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    sys.exit(main())
