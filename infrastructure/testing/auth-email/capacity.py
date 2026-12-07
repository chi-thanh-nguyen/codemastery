"""SMTP policy probes and one controlled burst against the owned backend/sink."""
import concurrent.futures
import json
import os
import re
import smtplib
import ssl
import subprocess
import sys
import time
import urllib.request
import uuid

def verify_transport():
    if os.geteuid() == 0:
        raise SystemExit("The isolated SMTP fixture must run without root")
    # OpenSSL must receive the server's protocol-version alert. A local cipher
    # refusal would not prove that the server rejected the obsolete ClientHello.
    for version in ("-tls1", "-tls1_1"):
        probe = subprocess.run(["openssl", "s_client", "-connect", "127.0.0.1:587", "-starttls", "smtp",
                                version, "-cipher", "ALL:@SECLEVEL=0"], input=b"", capture_output=True, timeout=5)
        if probe.returncode == 0 or b"alert protocol version" not in probe.stderr:
            raise SystemExit("The SMTP server did not reject the obsolete TLS protocol")
    with urllib.request.urlopen("http://127.0.0.1:8025/certificate", timeout=5) as response:
        certificate = response.read().decode("ascii")
    for version in (ssl.TLSVersion.TLSv1_2, ssl.TLSVersion.TLSv1_3):
        context = ssl.create_default_context(cadata=certificate)
        context.minimum_version = context.maximum_version = version
        with smtplib.SMTP("127.0.0.1", 587, timeout=5) as smtp:
            smtp.ehlo()
            if smtp.docmd("AUTH", "PLAIN")[0] != 530 or smtp.mail("policy@example.test")[0] != 530:
                raise SystemExit("SMTP accepted authentication or submission before TLS")
            smtp.starttls(context=context)
            smtp.ehlo()
            if smtp.mail("policy@example.test")[0] != 530:
                raise SystemExit("SMTP accepted submission without authentication")
            try:
                smtp.login(os.environ["SMTP_USERNAME"], "deliberately-incorrect-synthetic-password")
            except smtplib.SMTPAuthenticationError:
                pass
            else:
                raise SystemExit("SMTP accepted incorrect credentials")
            if smtp.mail("policy@example.test")[0] != 530:
                raise SystemExit("SMTP accepted submission after failed authentication")
            smtp.login(os.environ["SMTP_USERNAME"], os.environ["SMTP_PASSWORD"])
            if smtp.mail("policy@example.test")[0] != 250:
                raise SystemExit("SMTP refused correctly authenticated submission")
    print("AUTH_EMAIL_TRANSPORT_PASS: non-root; TLS 1.0/1.1 refused, verified TLS 1.2/1.3 and AUTH enforced")


verify_transport()
if sys.argv[1:] == ["--transport-only"]:
    raise SystemExit(0)
host = sys.argv[1]
if not re.fullmatch(r"[a-zA-Z0-9_.-]+", host):
    raise SystemExit("Invalid owned backend name")
addresses = ["capacity-" + uuid.uuid4().hex + "@example.test" for _ in range(50)]


def post(url, value):
    with urllib.request.urlopen(urllib.request.Request(url, data=json.dumps(value).encode(),
            headers={"Content-Type": "application/json"}), timeout=5) as response:
        return response.status, json.load(response)


started = time.monotonic()
with concurrent.futures.ThreadPoolExecutor(max_workers=50) as workers:
    admitted = list(workers.map(lambda address: post("http://" + host + ":8080/api/auth/registration-email-requests",
                                                  {"email": address})[0], addresses))
if admitted != [202] * 50:
    raise SystemExit("Controlled burst did not receive generic acknowledgements")
pending = set(addresses)
while pending and time.monotonic() - started < 30:
    for address in list(pending):
        _, messages = post("http://127.0.0.1:8025/mailbox", {"email": address})
        if any(message["subject"] == "Verify your CodeMastery email" for message in messages):
            pending.remove(address)
    if pending:
        time.sleep(.1)
if pending:
    raise SystemExit("Controlled burst exceeded its 30-second admission window")
print("AUTH_EMAIL_CAPACITY_PASS: 50 synthetic TLS/AUTH deliveries in %.2fs; isolated sink only" % (time.monotonic() - started))
