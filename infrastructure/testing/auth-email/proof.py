"""Fixture-only client, executed inside the owned SMTP sink; no proof persistence."""
import json
import re
import sys
import time
import urllib.request

body = json.load(sys.stdin)
host = sys.argv[1]
reset = host == "--reset"
if not reset and not re.fullmatch(r"[a-zA-Z0-9_.-]+", host):
    raise SystemExit("Invalid owned backend name")


def post(url, value):
    request = urllib.request.Request(url, data=json.dumps(value).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=5) as response:
        return json.load(response)


challenge = None if reset else post("http://" + host + ":8080/api/auth/registration-email-requests", {"email": body["email"]})
deadline = time.monotonic() + 30
while time.monotonic() < deadline:
    messages = post("http://127.0.0.1:8025/mailbox", {"email": body["email"]})
    for message in reversed(messages):
        if reset:
            found = re.search(r"#token=([A-Za-z0-9_-]{43})", message.get("text", ""))
            if found:
                print(found.group(1))
                raise SystemExit(0)
            continue
        found = re.search(r"code is: ([0-9]{6})", message.get("text", ""))
        if found:
            body.update(challenge=challenge["challenge"], code=found.group(1))
            print(json.dumps(body))
            raise SystemExit(0)
    time.sleep(.1)
raise SystemExit("No code reached the isolated mailbox")
