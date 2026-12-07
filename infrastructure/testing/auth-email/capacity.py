"""One controlled 50-request burst against the owned backend and TLS/AUTH sink."""
import concurrent.futures
import json
import re
import sys
import time
import urllib.request
import uuid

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
