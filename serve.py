"""Neon Shadow Fighters launcher: serves the game from this PC through a temporary
Cloudflare link and passes messages between the two players.

  python serve.py
"""
import base64
import collections
import gzip
import hashlib
import http.server
import json
import os
import re
import socket
import struct
import subprocess
import sys
import threading
import time
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
TUNNEL = os.path.join(ROOT, "tools", "cloudflared.exe")
PORT = 8126
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8"}
MAX_ROOMS, MAX_GUESTS, MAX_SOCKETS, MAX_MESSAGE = 20, 4, 80, 16 * 1024
TEXT, BIN, OPEN, CLOSE = 0, 1, 2, 3

public_url = ""
rooms = {}
lock = threading.Lock()
socket_count = 0


def game_files():
    """Only these files are ever sent out. Nothing else in the folder or on the PC is reachable."""
    files = {"/": "index.html", "/index.html": "index.html"}
    for folder in ("js", "lib"):
        for name in os.listdir(os.path.join(ROOT, folder)):
            if name.endswith(".js"):
                files[f"/{folder}/{name}"] = os.path.join(folder, name)
    return files


FILES = game_files()


class Link:
    """One WebSocket. Sending happens on its own thread so a slow player never delays the others."""

    def __init__(self, handler):
        self.sock, self.rfile = handler.connection, handler.rfile
        self.sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        self.sock.settimeout(75)  # browsers answer our 20 second pings
        self.queue, self.wake, self.closed = collections.deque(), threading.Condition(), False
        threading.Thread(target=self._writer, daemon=True).start()

    def send(self, op, data):
        with self.wake:
            if self.closed:
                return
            if len(self.queue) > 1500:
                self.closed = True
            elif op == 1 and len(self.queue) > 10 and data[:1] == b"{":
                return  # a slow player skips messages; the next one is complete anyway
            else:
                self.queue.append((op, data))
            self.wake.notify()

    def close(self, code=1000):
        with self.wake:
            if not self.closed:
                self.queue.append((8, struct.pack(">H", code)))
                self.closed = True
                self.wake.notify()

    def _writer(self):
        try:
            while True:
                with self.wake:
                    if not self.queue and not self.closed:
                        self.wake.wait(20)
                    if self.queue:
                        op, data = self.queue.popleft()
                    elif self.closed:
                        break
                    else:
                        op, data = 9, b""
                n = len(data)
                size = bytes([n]) if n < 126 else b"\x7e" + struct.pack(">H", n) if n < 65536 else b"\x7f" + struct.pack(">Q", n)
                self.sock.sendall(bytes([0x80 | op]) + size + data)
        except OSError:
            pass
        self.closed = True
        try:
            self.sock.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass

    def _exact(self, n):
        data = self.rfile.read(n) if n else b""
        if len(data) != n:
            raise ConnectionError
        return data

    def messages(self):
        """Yields (is_text, bytes) until the connection ends."""
        parts, kind, total = [], 0, 0
        try:
            while True:
                a, b = self._exact(2)
                op, n = a & 15, b & 127
                if n == 126:
                    n = struct.unpack(">H", self._exact(2))[0]
                elif n == 127:
                    n = struct.unpack(">Q", self._exact(8))[0]
                if not b & 128 or n + total > MAX_MESSAGE:
                    return
                mask, data = self._exact(4), self._exact(n)
                if n:
                    key = (mask * (n // 4 + 1))[:n]
                    data = (int.from_bytes(data, "big") ^ int.from_bytes(key, "big")).to_bytes(n, "big")
                if op == 8:
                    return
                if op == 9:
                    self.send(10, data)
                elif op in (0, 1, 2):
                    if op:
                        parts, kind, total = [], op, 0
                    parts.append(data)
                    total += n
                    if a & 128:
                        yield kind == 1, b"".join(parts)
                        parts, total = [], 0
        except (OSError, ValueError):
            return


class Room:
    def __init__(self, host):
        self.host, self.guests, self.next = host, {}, 1


def run_host(link, room_id):
    room = Room(link)
    with lock:
        code = 4009 if room_id in rooms else 4013 if len(rooms) >= MAX_ROOMS else 0
        if not code:
            rooms[room_id] = room
    if code:
        link.close(code)
        return
    link.send(1, b"ok")
    try:
        for is_text, data in link.messages():
            if is_text or len(data) < 3:
                continue
            guest = room.guests.get(data[0] << 8 | data[1])
            if not guest:
                continue
            if data[2] == CLOSE:
                guest.close()
            else:
                guest.send(1 if data[2] == TEXT else 2, data[3:])
    finally:
        with lock:
            rooms.pop(room_id, None)
            left = list(room.guests.values())
        for guest in left:
            guest.close()


def run_guest(link, room_id):
    with lock:
        room = rooms.get(room_id)
        full = room and len(room.guests) >= MAX_GUESTS
        if room and not full:
            gid, room.next = room.next, room.next % 65000 + 1
            room.guests[gid] = link
    if not room or full:
        link.close(4013 if full else 4004)
        return
    tag = struct.pack(">H", gid)
    room.host.send(2, tag + bytes([OPEN]))
    link.send(1, b"ok")
    try:
        for is_text, data in link.messages():
            if len(data) <= 20000:
                room.host.send(2, tag + bytes([TEXT if is_text else BIN]) + data)
    finally:
        with lock:
            room.guests.pop(gid, None)
        room.host.send(2, tag + bytes([CLOSE]))


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 60

    def do_GET(self):
        path = self.path.split("?")[0]
        if path.startswith("/relay/"):
            self.relay(path)
        elif path == "/info":
            self.reply(200, "application/json", json.dumps({"relay": True, "url": public_url}).encode())
        elif path in FILES:
            with open(os.path.join(ROOT, FILES[path]), "rb") as f:
                self.reply(200, TYPES[os.path.splitext(FILES[path])[1]], f.read())
        else:
            self.reply(404, "text/plain", b"Not found")

    def reply(self, status, kind, body):
        self.send_response(status)
        if len(body) > 2000 and "gzip" in self.headers.get("Accept-Encoding", ""):
            body = gzip.compress(body, 6)
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def relay(self, path):
        global socket_count
        self.close_connection = True
        m = re.fullmatch(r"/relay/(host|guest)/([A-Za-z0-9-]{1,60})", path)
        key = self.headers.get("Sec-WebSocket-Key")
        origin = re.sub(r"^https?://", "", self.headers.get("Origin", ""))
        allowed = {self.headers.get("Host", ""), re.sub(r"^https?://", "", public_url)}
        if not m or not key or origin not in allowed:  # other websites may not use the relay
            self.reply(400, "text/plain", b"Bad request")
            return
        with lock:
            busy = socket_count >= MAX_SOCKETS
            if not busy:
                socket_count += 1
        if busy:
            self.reply(503, "text/plain", b"Busy")
            return
        try:
            accept = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
            self.send_response(101)
            self.send_header("Upgrade", "websocket")
            self.send_header("Connection", "Upgrade")
            self.send_header("Sec-WebSocket-Accept", accept)
            self.end_headers()
            link = Link(self)
            (run_host if m[1] == "host" else run_guest)(link, m[2])
            link.close()
            time.sleep(0.3)  # let the writer deliver the closing message
        finally:
            with lock:
                socket_count -= 1

    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    allow_reuse_address = False  # on Windows, reuse would let two launchers share one port

    def handle_error(self, request, client_address):
        pass  # players closing their browser is normal


def tie_to_launcher(proc):
    """Windows closes the tunnel with the launcher, even if the launcher is killed."""
    import ctypes
    from ctypes import wintypes as w

    class Limits(ctypes.Structure):  # JOBOBJECT_EXTENDED_LIMIT_INFORMATION
        _fields_ = [("times", ctypes.c_int64 * 2), ("flags", w.DWORD), ("sizes", ctypes.c_size_t * 2), ("active", w.DWORD),
                    ("affinity", ctypes.c_size_t), ("priority", w.DWORD), ("scheduling", w.DWORD),
                    ("io", ctypes.c_uint64 * 6), ("memory", ctypes.c_size_t * 4)]

    k = ctypes.WinDLL("kernel32", use_last_error=True)
    k.CreateJobObjectW.restype = w.HANDLE
    k.CreateJobObjectW.argtypes = [ctypes.c_void_p, w.LPCWSTR]
    k.SetInformationJobObject.argtypes = [w.HANDLE, ctypes.c_int, ctypes.c_void_p, w.DWORD]
    k.AssignProcessToJobObject.argtypes = [w.HANDLE, w.HANDLE]
    job, limits = k.CreateJobObjectW(None, None), Limits()
    limits.flags = 0x2000  # kill on close; the handle stays open until the launcher ends
    if not (job and k.SetInformationJobObject(job, 9, ctypes.byref(limits), ctypes.sizeof(limits))
            and k.AssignProcessToJobObject(job, int(proc._handle))):
        print("Note: if the online link stays on after closing, end cloudflared in Task Manager.")


def dns_has(name, server):
    """Asks one name server directly whether the name exists."""
    query = os.urandom(2) + b"\x01\x00\x00\x01" + bytes(6)
    query += b"".join(bytes([len(p)]) + p.encode() for p in name.split(".")) + b"\x00\x00\x01\x00\x01"
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.settimeout(2)
        s.sendto(query, (server, 53))
        reply = s.recv(1500)
    return reply[:2] == query[:2] and reply[3] & 15 == 0 and reply[6:8] != b"\0\0"


def wait_for_name(name):
    """Waits until the new link exists. Asking a normal DNS server too early would make it
    remember "not found" for minutes, so only Cloudflare's own name servers are asked."""
    try:
        out = subprocess.run(["nslookup", "-type=ns", "trycloudflare.com"], capture_output=True, text=True, timeout=10).stdout
        servers = [socket.gethostbyname(h) for h in sorted(set(re.findall(r"nameserver\s*=\s*(\S+?)\.?\s", out)))]
    except (OSError, subprocess.SubprocessError):
        servers = []
    end, good = time.time() + 60, 0
    while servers and time.time() < end:
        try:
            good = good + 1 if all(dns_has(name, s) for s in servers) else 0
        except OSError:
            good = 0
        if good >= 3:
            time.sleep(2)
            return
        time.sleep(1)
    if not servers:
        time.sleep(20)
    print("The link may need another minute before it opens.\n")

def open_tunnel():
    """Starts cloudflared and returns (process, link). The link is None if it fails."""
    proc = subprocess.Popen([TUNNEL, "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{PORT}"],
                            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace")
    tie_to_launcher(proc)
    found, ready, tail = [], threading.Event(), collections.deque(maxlen=6)

    def read():
        for line in proc.stderr:
            tail.append(line.strip())
            m = re.search(r"https://(?!api\.)[a-z0-9-]+\.trycloudflare\.com", line)
            if m and not found:
                found.append(m[0])
            if found and "Registered tunnel connection" in line:
                ready.set()
        ready.set()

    threading.Thread(target=read, daemon=True).start()
    ready.wait(45)
    if found and proc.poll() is None:
        wait_for_name(found[0][8:])
        return proc, found[0]
    print("Could not open the online link. Cloudflare's tool said:\n")
    print("\n".join(tail))
    return proc, None


def main():
    global public_url
    if not os.path.exists(TUNNEL):
        print("tools\\cloudflared.exe is missing. The README explains where to download it.")
        return
    try:
        server = Server(("127.0.0.1", PORT), Handler)
    except OSError:
        print("The game is already running in another window. Close that one first.")
        return
    threading.Thread(target=server.serve_forever, daemon=True).start()
    tunnel = None
    try:
        print("Opening an online link, this can take up to a minute...\n", flush=True)
        tunnel, public_url = open_tunnel()
        if not public_url:
            return
        print(f"  Online link:  {public_url}\n")
        print("  The game opens in your browser now. Choose Online with a friend,")
        print("  then Create a room, then Copy invite link, and send it to your friend.")
        print("  Closing this window turns the link off.\n", flush=True)
        if "--no-browser" not in sys.argv:
            webbrowser.open(f"http://127.0.0.1:{PORT}")
        while tunnel.poll() is None:
            time.sleep(1)
        print("The online link was closed.")
    except KeyboardInterrupt:
        pass
    finally:
        if tunnel and tunnel.poll() is None:
            tunnel.terminate()


if __name__ == "__main__":
    main()
