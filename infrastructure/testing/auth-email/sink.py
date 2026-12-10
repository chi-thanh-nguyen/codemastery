"""Lifecycle-owned TLS/AUTH SMTP sink with a loopback-published synthetic mailbox."""
import base64
import email.policy
import hmac
import json
import os
import socketserver
import ssl
import subprocess
import stat
import threading
from email.parser import BytesParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

messages = []
mutex = threading.Lock()
# Container-local custody survives restart; deleting the owned container retires it.
work = "/tmp/codemastery-smtp-fixture"
try:
    os.mkdir(work, 0o700)
except FileExistsError:
    pass
custody = os.lstat(work)
if not stat.S_ISDIR(custody.st_mode) or custody.st_uid != os.geteuid() or stat.S_IMODE(custody.st_mode) != 0o700:
    raise RuntimeError("Invalid isolated SMTP certificate custody")
cert, key = work + "/cert.pem", work + "/key.pem"
if not os.path.exists(cert) and not os.path.exists(key):
    subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                    "-subj", "/CN=smtp", "-addext", "subjectAltName=DNS:smtp,DNS:localhost,IP:127.0.0.1",
                    "-keyout", key, "-out", cert], check=True, umask=0o077,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
# Partial/corrupt custody fails closed rather than silently changing backend trust.
for path in (cert, key):
    item = os.lstat(path)
    if not stat.S_ISREG(item.st_mode) or item.st_uid != os.geteuid() or stat.S_IMODE(item.st_mode) != 0o600 or item.st_nlink != 1:
        raise RuntimeError("Invalid isolated SMTP certificate file")
username, password = os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"]


class SMTP(socketserver.BaseRequestHandler):
    def handle(self):
        sock = self.request
        sock.settimeout(15)
        stream = sock.makefile("rb")
        tls = authenticated = False
        recipients = []

        def reply(value):
            sock.sendall((value + "\r\n").encode("ascii"))

        reply("220 isolated CodeMastery SMTP")
        try:
            while True:
                line = stream.readline(8193)
                if not line or len(line) > 8192:
                    return
                command = line.decode("ascii", "strict").strip()
                verb = command.split(" ", 1)[0].upper()
                if verb in ("EHLO", "HELO"):
                    reply("250-smtp\r\n250-AUTH LOGIN PLAIN\r\n250 SIZE 65536" if tls else
                          "250-smtp\r\n250-STARTTLS\r\n250 SIZE 65536")
                elif verb == "STARTTLS" and not tls:
                    reply("220 Begin TLS")
                    stream.close()
                    # Keep restriction and use in one local flow so scanners also see
                    # the TLS floor; retain the secure default cipher/options policy.
                    tls_context = ssl.create_default_context(ssl.Purpose.CLIENT_AUTH)
                    tls_context.minimum_version = ssl.TLSVersion.TLSv1_2
                    tls_context.load_cert_chain(cert, key)
                    sock = tls_context.wrap_socket(sock, server_side=True)
                    stream = sock.makefile("rb")
                    tls = True
                elif verb == "AUTH" and tls:
                    fields = command.split()
                    if fields[1].upper() == "LOGIN":
                        reply("334 VXNlcm5hbWU6")
                        user = base64.b64decode(stream.readline().strip()).decode()
                        reply("334 UGFzc3dvcmQ6")
                        supplied = base64.b64decode(stream.readline().strip()).decode()
                    elif fields[1].upper() == "PLAIN":
                        if len(fields) < 3:
                            reply("334 ")
                        raw = base64.b64decode(fields[2] if len(fields) >= 3 else stream.readline().strip()).decode()
                        _, user, supplied = raw.split("\0")
                    else:
                        reply("504 Unsupported mechanism")
                        continue
                    authenticated = hmac.compare_digest(user, username) and hmac.compare_digest(supplied, password)
                    reply("235 Authenticated" if authenticated else "535 Refused")
                elif verb == "MAIL" and tls and authenticated:
                    recipients = []
                    reply("250 Sender accepted")
                elif verb == "RCPT" and tls and authenticated:
                    recipients.append(command.split(":", 1)[1].strip().strip("<>"))
                    reply("250 Recipient accepted")
                elif verb == "DATA" and tls and authenticated and recipients:
                    reply("354 End with dot")
                    data = bytearray()
                    while True:
                        part = stream.readline(8193)
                        if not part or len(data) + len(part) > 65536:
                            return
                        if part == b".\r\n":
                            break
                        data.extend(part[1:] if part.startswith(b"..") else part)
                    parsed = BytesParser(policy=email.policy.default).parsebytes(bytes(data))
                    plain = parsed.get_body(preferencelist=("plain",))
                    if plain is None:
                        raise ValueError("Synthetic message has no plain-text body")
                    text = plain.get_content()
                    with mutex:
                        messages.append({"id": len(messages) + 1, "to": recipients[:], "subject": str(parsed["Subject"]), "text": text})
                    reply("250 Stored in isolated mailbox")
                elif verb == "QUIT":
                    reply("221 Bye")
                    return
                elif verb in ("RSET", "NOOP"):
                    reply("250 OK")
                else:
                    reply("530 TLS and authentication required")
        except (OSError, ValueError, UnicodeError):
            return
        finally:
            stream.close()


class Mailbox(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        if self.path != "/certificate":
            self.send_error(404)
            return
        with open(cert, "rb") as source:
            data = source.read()
        self.send_response(200)
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        try:
            if self.path != "/mailbox":
                raise ValueError()
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 4096:
                raise ValueError()
            body = json.loads(self.rfile.read(size))
            with mutex:
                data = json.dumps([m for m in messages if body["email"] in m["to"]
                                   and m["id"] > body.get("after", 0)]).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)
        except (ValueError, KeyError, TypeError):
            self.send_error(400)


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


smtp = Server(("0.0.0.0", 587), SMTP)
threading.Thread(target=smtp.serve_forever, daemon=True).start()
ThreadingHTTPServer(("0.0.0.0", 8025), Mailbox).serve_forever()
