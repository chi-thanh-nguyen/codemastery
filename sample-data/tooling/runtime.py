#!/usr/bin/env python3
"""Opt-in expanded-v1 provisioning. No production target or external API override exists."""
from __future__ import annotations

import argparse
import base64
import contextlib
import datetime as dt
import fcntl
import hashlib
import hmac
import http.client
import http.cookiejar
import io
from itertools import chain
import json
import os
from pathlib import Path
import re
import secrets
import socket
import stat
import subprocess
import sys
import time
import urllib.error
import urllib.request
import urllib.parse
import uuid
import zipfile

from .dataset import (REPO, HERE, Refused, uid, digest, read_json, asset, resource_rows,
                      build_payload, preflight, validate_resources, load_profile, validate_profile, verified_asset)
TOOLING = Path(__file__).resolve().parent
DEFAULT_STATE = REPO.parent / "sd05-expanded-v1-state"
SCHEMA = "codemastery-expanded-v1/1"
BASELINES = {"instructor": ("instructor@example.test", "interim-v1"),
             "learner": ("learner@example.test", "interim-v1"),
             **{key: (key + "@example.test", "final-v1") for key in ("admin", "p1", "p2", "p3")}}
SCHEDULERS = {"APP_QUIZ_AUTO_SUBMIT_ENABLED": "true", "APP_QUIZ_AUTO_SUBMIT_DELAY_MS": "1000",
              "APP_QUIZ_AUTO_SUBMIT_BATCH_SIZE": "20", "APP_DEADLINE_REMINDER_ENABLED": "false",
              "APP_DEADLINE_REMINDER_DELAY_MS": "1000", "APP_DEADLINE_REMINDER_LEAD_MINUTES": "90",
              "APP_DEADLINE_REMINDER_BATCH_SIZE": "20"}










def secure_directory(path: Path) -> Path:
    """Custody never follows a symlink, including a symlink in its parent chain."""
    path = Path(os.path.abspath(path))
    if path == REPO or REPO in path.parents:
        raise Refused("Credential custody must be outside the tracked checkout.")
    for ancestor in [*reversed(path.parents), path]:
        if ancestor.is_symlink():
            raise Refused("A custody path component is a symlink.")
    if not path.exists():
        if not path.parent.is_dir():
            raise Refused("The custody parent directory must already exist.")
        path.mkdir(mode=0o700)
    info = path.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise Refused("Custody must be an operator-owned directory with mode 0700.")
    return path


def private_read(path: Path):
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    except FileNotFoundError:
        return None
    except OSError:
        raise Refused("Private state cannot be opened without following links.") from None
    with os.fdopen(fd, "r", encoding="utf-8") as source:
        info = os.fstat(source.fileno())
        if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1
                or info.st_uid != os.getuid() or info.st_mode & 0o077 or info.st_size > 8 * 1024 * 1024):
            raise Refused("Private state must be a bounded owner-only single-link ordinary file.")
        try:
            return json.load(source)
        except (ValueError, UnicodeError):
            raise Refused("Private state is malformed; it has been preserved.") from None


def private_write(path: Path, value):
    if path.exists() or path.is_symlink():
        private_read(path)
    temporary = path.with_name("." + path.name + "." + secrets.token_hex(8))
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as target:
            json.dump(value, target, ensure_ascii=False, separators=(",", ":"))
            target.flush()
            os.fsync(target.fileno())
        os.replace(temporary, path)
        directory = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    finally:
        if temporary.exists():
            temporary.unlink()


@contextlib.contextmanager
def exclusive(path: Path):
    fd = os.open(path / "lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    try:
        info = os.fstat(fd)
        if info.st_uid != os.getuid() or info.st_nlink != 1 or info.st_mode & 0o077:
            raise Refused("Unsafe custody lock.")
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise Refused("Another SD05 operation owns this custody directory.") from None
        yield
    finally:
        os.close(fd)


def command(args, *, env=None, data=None, timeout=120, cwd=REPO, label="Local command"):
    try:
        result = subprocess.run(args, input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                env=env, cwd=cwd, timeout=timeout, check=False)
    except (OSError, subprocess.TimeoutExpired):
        raise Refused(label + " did not settle successfully; state is preserved.") from None
    if result.returncode:
        raise Refused(label + " failed (exit " + str(result.returncode) + "); sensitive diagnostics withheld.")
    return result.stdout.decode("utf-8", errors="strict").strip()


def password(root: str, key: str) -> str:
    raw = hmac.new(base64.b64decode(root, validate=True), key.encode("utf-8"), hashlib.sha256).digest()
    return "SD05-" + base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=") + "!"


def display_credential(email: str, selected_password: str):
    """Explicit private lookup uses the controlling terminal, never a loggable stdout pipe."""
    try:
        terminal = os.open("/dev/tty", os.O_WRONLY | os.O_NOFOLLOW | os.O_NOCTTY)
    except OSError:
        raise Refused("Credential lookup requires a private interactive controlling terminal; no secret was emitted.") from None
    try:
        if not os.isatty(terminal):
            raise Refused("Credential destination is not a terminal; no secret was emitted.")
        data = (email + "\n" + selected_password + "\n").encode("utf-8")
        while data:
            written = os.write(terminal, data)
            if written <= 0:
                raise Refused("Selected credential display could not complete.")
            data = data[written:]
    finally:
        os.close(terminal)








def answers_match_readback(observed, expected_answers):
    """Settle a pending save only from the exact intended membership and answer masks."""
    if not isinstance(observed, dict) or not isinstance(observed.get("questions"), list):
        return False

    def indexed(rows):
        if not isinstance(rows, list) or not rows:
            return None
        values = {}
        for row in rows:
            if not isinstance(row, dict):
                return None
            key, mask = row.get("questionId"), row.get("selectedOptions")
            if (not isinstance(key, str) or not re.fullmatch(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", key)
                    or key in values or not isinstance(mask, list) or len(mask) < 2
                    or any(type(value) is not bool for value in mask)):
                return None
            values[key] = mask
        return values

    expected, actual = indexed(expected_answers), indexed(observed["questions"])
    return expected is not None and actual is not None and expected == actual


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class OwnedBackendSocket:
    """One bounded HTTP exchange inside an immutable, positively owned backend.

    Docker exec selects the recorded ID atomically. Losing its host port cannot
    redirect credentials to a replacement listener. Secrets travel only on stdin;
    the fixed shell program uses tools already in the Ubuntu backend image.
    """
    LIMIT = 24 * 1024 * 1024 + 256 * 1024 + 1
    PROGRAM = ('exec 3<>/dev/tcp/127.0.0.1/8080 || exit 1; exec 4<&0; '
               'cat <&4 >&3 & writer=$!; head -c ' + str(LIMIT) + ' <&3; wait "$writer"')

    def __init__(self, task, identity, timeout):
        self.task, self.identity, self.timeout = task, identity, timeout
        self.buffers = []

    def sendall(self, data):
        self.buffers.append(bytes(data))

    def makefile(self, mode):
        try:
            result = subprocess.run(["docker", "exec", "-i", self.identity,
                "/usr/bin/timeout", "65", "/bin/bash", "-c", self.PROGRAM],
                input=b"".join(self.buffers), stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                env=self.task.docker_env(), timeout=self.timeout, check=False)
        except (OSError, subprocess.TimeoutExpired):
            raise Refused("Owned backend HTTP outcome UNKNOWN; no mutation replay.") from None
        if result.returncode or len(result.stdout) >= self.LIMIT:
            raise Refused("Owned backend HTTP transport did not settle; sensitive diagnostics withheld.")
        return io.BytesIO(result.stdout)

    def close(self):
        self.buffers.clear()


class OwnedBackendConnection(http.client.HTTPConnection):
    def __init__(self, task, host, **kwargs):
        super().__init__(host, **kwargs)
        self.task = task

    def connect(self):
        self.task.require_active()
        self.task.identify_daemon()
        backend = self.task.owned("backend", running=True)
        self.sock = OwnedBackendSocket(self.task, backend["Id"], self.timeout)


class OwnedBackendHandler(urllib.request.HTTPHandler):
    def __init__(self, task):
        super().__init__()
        self.task = task

    def http_open(self, req):
        if req.host != urllib.parse.urlsplit(self.task.state["api"]).netloc:
            raise Refused("HTTP transport is restricted to the owned backend.")
        return self.do_open(lambda host, **kwargs: OwnedBackendConnection(self.task, host, **kwargs), req)


class Provisioner:
    def __init__(self, state_dir: Path, profile="expanded-v1", *, admitted_profile=None):
        # The CLI passes the registry it already admitted, rather than reopening a
        # mutable checkout between admission and the first target operation.
        self.profile = load_profile(profile) if admitted_profile is None else admitted_profile
        if self.profile.get("id") != profile:
            raise Refused("Admitted profile does not match the requested dataset.")
        self.path = state_dir
        self.state = private_read(state_dir / "inventory.json")
        self.credentials = private_read(state_dir / "credentials.json")
        if (self.state is None) != (self.credentials is None):
            raise Refused("Incomplete custody; retain both files and reconcile manually. "
                          "Do not rotate credentials or adopt a target.")
        if self.state is not None and (self.state.get("schema") != SCHEMA or self.state.get("owner") != os.getuid()
                                       or self.state.get("checkout") != str(REPO)):
            raise Refused("Custody schema, operator or checkout does not match.")
        if self.state is not None and self.state.get("profile", "expanded-v1") != profile:
            raise Refused("Custody belongs to another dataset profile; use its original profile.")
        self.tokens = {}
        self.clients = {}

    def client(self, actor):
        # Separate browser-like cookie sessions: a login with another actor's refresh
        # cookie would revoke that actor's session under ADR014 login replacement.
        if actor not in self.clients:
            self.clients[actor] = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect(),
                OwnedBackendHandler(self), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        return self.clients[actor]

    def save(self):
        private_write(self.path / "inventory.json", self.state)

    def save_credentials(self):
        private_write(self.path / "credentials.json", self.credentials)

    def require_active(self):
        if self.state is not None and self.state.get("status") in ("retiring", "cleaned"):
            raise Refused("This installation is retired; only status and cleanup are permitted. "
                          "Finish cleanup and use new private custody for a fresh installation.")

    def docker_env(self, extra=None):
        environment = dict(os.environ)
        for key in list(environment):
            if key.startswith(("DOCKER_", "PG", "CODEMASTERY_SEED_")):
                environment.pop(key)
        environment["DOCKER_HOST"] = self.state["docker_endpoint"]
        environment.update(extra or {})
        return environment

    def docker(self, args, *, extra=None, data=None, timeout=120, label="Docker operation"):
        return command(["docker", *args], env=self.docker_env(extra), data=data, timeout=timeout, label=label)

    def identify_daemon(self):
        if self.state is None:
            endpoint = command(["docker", "context", "inspect", "--format", "{{.Endpoints.docker.Host}}"],
                               label="Local Docker context inspection")
            if not endpoint.startswith("unix://"):
                raise Refused("SD05 accepts only a local Unix-socket Docker daemon.")
            self.state = {"schema": SCHEMA, "owner": os.getuid(), "checkout": str(REPO),
                "run": "cm-sd05-" + uuid.uuid4().hex[:20], "docker_endpoint": endpoint,
                "resources": {}, "journal": {}, "phases": {}, "status": "preparing"}
            self.credentials = {"root": base64.b64encode(secrets.token_bytes(32)).decode("ascii"),
                                "hashes": {}, "deadlines": {}}
            self.state["profile"] = self.profile["id"]
            try:
                self.state["daemon_id"] = self.docker(["info", "--format", "{{.ID}}"], timeout=20)
                if not self.state["daemon_id"]:
                    raise Refused("Local Docker daemon identity is unavailable.")
            except Refused:
                self.state = self.credentials = None
                raise
            self.save_credentials()
            self.save()
        actual = self.docker(["info", "--format", "{{.ID}}"], timeout=20)
        if not actual or actual != self.state["daemon_id"]:
            raise Refused("Docker daemon identity changed; all resources are preserved.")

    def labels(self, role):
        return ["--label", "com.codemastery.sd05.run=" + self.state["run"],
                "--label", "com.codemastery.sd05.owner=" + str(os.getuid()),
                "--label", "com.codemastery.sd05.role=" + role]

    def owned(self, role, *, running=False):
        try:
            record = self.state["resources"].get(role)
            if not record or not record.get("id"):
                raise Refused("Unsettled creation intention for " + role + "; no automatic adoption or replay.")
            kind = record["kind"]
            result = json.loads(self.docker(["inspect", "--type", kind, record["id"]]))
            if len(result) != 1 or result[0]["Id"] != record["id"]:
                raise Refused("Resource identity mismatch for " + role + ".")
            item = result[0]
            labels = item.get("Config", {}).get("Labels", {}) if kind == "container" else item.get("Labels", {})
            if labels.get("com.codemastery.sd05.run") != self.state["run"] or labels.get("com.codemastery.sd05.owner") != str(os.getuid()):
                raise Refused("Resource ownership mismatch for " + role + ".")
            if kind == "container":
                if (not isinstance(item.get("State"), dict) or type(item["State"].get("Running")) is not bool
                        or not isinstance(item["State"].get("Status"), str)):
                    raise Refused("Resource running state is malformed for " + role + ".")
                if item["Image"] != record["image"]:
                    raise Refused("Resource image mismatch for " + role + ".")
                if running and not item["State"]["Running"]:
                    raise Refused("Owned service is stopped: " + role + ".")
                if role != "initializer":
                    network = self.state["resources"]["network"]["id"]
                    connected = network in [entry["NetworkID"] for entry in item["NetworkSettings"]["Networks"].values()]
                    # Docker records NetworkMode at create, but fills NetworkID only on start.
                    # Admit the pre-start state solely with its exact recorded network ID;
                    # a running/exited container must retain the actual network attachment.
                    created_on_owned_network = (item["State"]["Status"] == "created"
                        and item.get("HostConfig", {}).get("NetworkMode") == network)
                    if not connected and not created_on_owned_network:
                        raise Refused("Resource left the owned network: " + role + ".")
            return item
        except (ValueError, TypeError, KeyError, AttributeError):
            raise Refused("Resource inspection is malformed for " + role + "; ownership is unverified.") from None

    def create_network(self):
        if "network" in self.state["resources"]:
            return self.owned("network")["Id"]
        self.state["resources"]["network"] = {"kind": "network", "state": "pending"}
        self.save()
        identity = self.docker(["network", "create", *self.labels("network"), self.state["run"]])
        if not re.fullmatch(r"[0-9a-f]{64}", identity):
            raise Refused("Network creation outcome is unknown.")
        self.state["resources"]["network"].update(id=identity, state="created")
        self.save()
        return identity

    def image(self, component, build_args=()):
        key = "image_" + component
        if key in self.state:
            return self.state[key]
        print("[sd05] Building " + component + " from this checkout; no target data are used.", flush=True)
        identity_file = self.path / (component + ".iid")
        if identity_file.exists():
            # An image file is a non-secret build artifact, never an instruction or cleanup target.
            identity_file.unlink()
        context = REPO / ({"postgres": "infrastructure/postgres", "smtp": "infrastructure/testing/auth-email"}.get(component, component))
        self.docker(["build", "--iidfile", str(identity_file), *build_args, str(context)],
                    timeout=1800, label=component + " image build")
        identity = identity_file.read_text().strip()
        if not re.fullmatch(r"sha256:[0-9a-f]{64}", identity):
            raise Refused("Build did not record a valid immutable image.")
        self.state[key] = identity
        self.save()
        print("[sd05] " + component + " image ready.", flush=True)
        return identity

    def create_container(self, role, image, options=(), *, extra=None, tail=()):
        if role not in self.state["resources"]:
            # Resolve digest-pinned remote image to its immutable local config identity before creation.
            if not image.startswith("sha256:"):
                self.docker(["pull", image], timeout=600, label="Pinned storage image retrieval")
                image = self.docker(["image", "inspect", "--format", "{{.Id}}", image])
            self.state["resources"][role] = {"kind": "container", "state": "pending", "image": image,
                                              "start_state": "not_submitted"}
            self.save()
            identity = self.docker(["create", "--name", self.state["run"] + "-" + role,
                *self.labels(role), "--network", self.state["resources"]["network"]["id"],
                *options, image, *tail], extra=extra, label=role + " container creation")
            if not re.fullmatch(r"[0-9a-f]{64}", identity):
                raise Refused("Container creation outcome is unknown: " + role)
            self.state["resources"][role].update(id=identity, state="created")
            self.save()
        item = self.owned(role)
        record = self.state["resources"][role]
        if record.get("start_state") not in ("not_submitted", "done"):
            raise Refused("Container start outcome is pending or legacy-unknown: " + role
                          + ". Preserve custody and reconcile; no automatic start replay.")
        # All mounts must be Docker-created anonymous volumes associated with this recorded container.
        if any(mount["Type"] != "volume" or not re.fullmatch(r"[0-9a-f]{64}", mount.get("Name", ""))
               for mount in item.get("Mounts", [])):
            raise Refused("Unexpected mount on owned container; preserve and reconcile: " + role)
        self.state["resources"][role]["volumes"] = [mount["Name"] for mount in item.get("Mounts", [])]
        self.save()
        if not item["State"]["Running"] and not (role == "initializer" and item["State"]["Status"] == "exited"):
            record["start_state"] = "pending"
            self.save()
            self.docker(["start", item["Id"]], label=role + " start")
            record["start_state"] = "done"
            self.save()
        return self.owned(role)

    def service_secrets(self):
        root = self.credentials["root"]
        return {"POSTGRES_DB": "codemastery_sd05", "POSTGRES_USER": "codemastery_sd05",
            "POSTGRES_PASSWORD": password(root, "service/postgres"),
            "DB_NAME": "codemastery_sd05", "DB_USER": "codemastery_sd05",
            "DB_PASSWORD": password(root, "service/postgres"),
            "JWT_SECRET": hmac.new(base64.b64decode(root), b"service/jwt", hashlib.sha256).hexdigest(),
            "MINIO_ROOT_USER": "sd05root" + self.state["run"][-12:],
            "MINIO_ROOT_PASSWORD": password(root, "service/minio-root"),
            "STORAGE_ACCESS_KEY": "sd05app" + self.state["run"][-12:],
            "STORAGE_SECRET_KEY": password(root, "service/minio-app"), "STORAGE_BUCKET": "codemastery-sd05",
            "STORAGE_REGION": "us-east-1", **SCHEDULERS,
            "REGISTRATION_EMAIL_ENABLED": "true",
            "REGISTRATION_OTP_SECRET": hmac.new(base64.b64decode(root), b"service/registration-otp", hashlib.sha256).hexdigest(),
            "SMTP_HOST": "smtp", "SMTP_USERNAME": "synthetic", "SMTP_PASSWORD": password(root, "service/smtp"),
            "PASSWORD_RESET_EMAIL_FROM": "auth@example.test", "PASSWORD_RESET_FRONTEND_ORIGIN": "https://codemastery.test",
            "AUTH_EMAIL_DAILY_LIMIT": "100000", "AUTH_EMAIL_MONTHLY_LIMIT": "10000000",
            "AUTH_EMAIL_RECOVERY_DAILY_RESERVE": "1000", "AUTH_EMAIL_RECOVERY_MONTHLY_RESERVE": "10000"}

    def psql(self, sql, *, extra=None, timeout=180):
        self.owned("postgres", running=True)
        environment = {"PGPASSWORD": self.service_secrets()["POSTGRES_PASSWORD"], **(extra or {})}
        args = ["exec", "-i"]
        for key in environment:
            args += ["-e", key]
        args += [self.state["resources"]["postgres"]["id"], "psql", "-X", "-q", "-A", "-t",
                 "-v", "ON_ERROR_STOP=1", "-U", "codemastery_sd05", "-d", "codemastery_sd05"]
        return self.docker(args, extra=environment, data=sql.encode("utf-8"), timeout=timeout, label="Guarded seed/database operation")

    def wait(self, label, probe, timeout=180):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            try:
                if probe():
                    return
            except Refused:
                pass
            time.sleep(1)
        raise Refused(label + " readiness timed out; resources retained.")

    def prepare_stack(self):
        values = self.service_secrets()
        self.create_network()
        self.create_container("postgres", self.image("postgres"),
            ["--network-alias", "postgres", *chain.from_iterable(("-e", key) for key in ("POSTGRES_DB", "POSTGRES_USER", "POSTGRES_PASSWORD"))],
            extra=values)
        self.wait("PostgreSQL", lambda: self.psql("SELECT 1;\n") == "1")
        self.create_container("smtp", self.image("smtp"),
            ["--network-alias", "smtp", "-e", "SMTP_USERNAME", "-e", "SMTP_PASSWORD"], extra=values)
        self.wait("Isolated SMTP", lambda: self.docker(["exec", self.owned("smtp", running=True)["Id"],
            "python3", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8025/certificate',timeout=3).read()"] ) is not None)
        config = json.loads(self.docker(["compose", "--env-file", "/dev/null", "-f",
             str(REPO / "infrastructure/docker-compose.yml"), "config", "--format", "json"], extra=values))
        storage, initializer = config["services"]["minio"], config["services"]["minio-init"]
        if any(not re.search(r"@sha256:[0-9a-f]{64}$", item["image"]) for item in (storage, initializer)):
            raise Refused("Storage image is not digest-pinned.")
        self.create_container("minio", storage["image"], ["--network-alias", "minio", "-e", "MINIO_ROOT_USER",
             "-e", "MINIO_ROOT_PASSWORD"], extra=values, tail=storage["command"])
        if initializer["entrypoint"] != ["/bin/sh", "-ec"] or len(initializer["command"]) != 1:
            raise Refused("Unsupported reviewed storage initializer.")
        self.create_container("initializer", initializer["image"],
            [*chain.from_iterable(("-e", key) for key in ("MINIO_ROOT_USER", "MINIO_ROOT_PASSWORD", "STORAGE_ACCESS_KEY", "STORAGE_SECRET_KEY",
                                           "STORAGE_BUCKET", "STORAGE_REGION")), "--entrypoint", "/bin/sh"],
            extra=values, tail=["-ec", initializer["command"][0].replace("$$", "$")])
        self.wait("Storage initializer", lambda: self.owned("initializer")["State"]["Status"] == "exited")
        if self.owned("initializer")["State"]["ExitCode"] != 0:
            raise Refused("Storage initializer failed; resources retained.")
        if "frontend_port" not in self.state:
            with socket.socket() as listener:
                listener.bind(("127.0.0.1", 0))
                self.state["frontend_port"] = listener.getsockname()[1]
            self.save()
        values.update({"DB_HOST": "postgres", "DB_PORT": "5432", "STORAGE_ENDPOINT": "http://minio:9000",
                       "STORAGE_PATH_STYLE_ACCESS": "true", "CORS_ALLOWED_ORIGINS": "http://127.0.0.1:" + str(self.state["frontend_port"]),
                       "MAX_UPLOAD_SIZE": "1MB", "SERVER_PORT": "8080"})
        backend = self.create_container("backend", self.image("backend"),
            ["--network-alias", "backend", "-p", "127.0.0.1::8080", *chain.from_iterable(("-e", key) for key in values), "--entrypoint", "sh"], extra=values,
            tail=["-ec", "attempt=0; while [ ! -s /tmp/smtp.pem ]; do attempt=$((attempt+1)); [ \"$attempt\" -lt 300 ] || exit 1; sleep 0.1; done; rm -f /tmp/smtp.p12; "
                  "keytool -importcert -noprompt -alias smtp -file /tmp/smtp.pem -keystore /tmp/smtp.p12 -storepass changeit >/dev/null 2>&1; "
                  "exec java -Djavax.net.ssl.trustStore=/tmp/smtp.p12 -Djavax.net.ssl.trustStorePassword=changeit -jar /app/codemastery-backend.jar"])
        certificate = self.docker(["exec", self.owned("smtp", running=True)["Id"], "python3", "-c",
            "import urllib.request,sys; sys.stdout.buffer.write(urllib.request.urlopen('http://127.0.0.1:8025/certificate',timeout=5).read())"])
        self.docker(["exec", "-i", backend["Id"], "sh", "-c", "cat > /tmp/smtp.pem"], data=certificate.encode(), label="Owned SMTP certificate installation")
        bindings = backend["NetworkSettings"]["Ports"]["8080/tcp"]
        if len(bindings) != 1 or bindings[0]["HostIp"] != "127.0.0.1":
            raise Refused("Backend is not bound exclusively to loopback.")
        api = "http://127.0.0.1:" + bindings[0]["HostPort"]
        if self.state.get("api") not in (None, api):
            raise Refused("Owned backend port changed; preserve the frontend binding and reconcile before any API writes.")
        self.state["api"] = api
        self.state["frontend"] = values["CORS_ALLOWED_ORIGINS"]
        self.save()
        self.wait("Backend", lambda: self.request("GET", "/actuator/health", authenticated=False)[0] == 200, timeout=240)
        frontend_image = self.image("frontend", ["--build-arg", "VITE_API_BASE_URL=" + self.state["api"]])
        self.create_container("frontend", frontend_image,
            ["-p", "127.0.0.1:" + str(self.state["frontend_port"]) + ":8080"])
        # Only the freshly created, positively identified database may be automatically attested.
        expected = self.docker(["exec", "-u", "postgres", self.state["resources"]["postgres"]["id"], "pg_controldata"])
        match = re.search(r"^Database system identifier:\s*([1-9][0-9]{0,19})$", expected, re.MULTILINE)
        if not match:
            raise Refused("Out-of-band PostgreSQL control-file identity unavailable.")
        identifier = match[1]
        self.attest_owned_database(identifier)
        self.verify_targets()

    def database_attestation(self):
        return self.psql("SELECT entry FROM pg_catalog.pg_db_role_setting s CROSS JOIN LATERAL unnest(s.setconfig) entry "
             "WHERE s.setdatabase=(SELECT oid FROM pg_catalog.pg_database WHERE datname=current_database()) "
             "AND s.setrole=0 AND entry LIKE 'codemastery.seed_target=%';\n")

    def require_empty_database(self):
        # All application tables must be empty, not just users. Flyway's migration
        # history is the sole expected data in this newly owned migrated target.
        tables = self.psql("SELECT c.relname FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n "
            "ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') "
            "AND c.relname<>'flyway_schema_history' ORDER BY c.relname;\n").splitlines()
        if "users" not in tables or any(not re.fullmatch(r"[a-z_][a-z0-9_]*", table) for table in tables):
            raise Refused("Automatic attestation requires the known migrated application schema.")
        checks = ["EXISTS (SELECT 1 FROM public.\"" + table + "\")" for table in tables]
        if self.psql("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT "
                     + " OR ".join(checks) + "; COMMIT;\n") != "f":
            raise Refused("Pending attestation requires an empty owned database; retain custody, "
                          "finish cleanup and provision a fresh disposable installation.")

    def attest_owned_database(self, identifier):
        """Reconcile only a persisted initial attestation on the same empty cluster."""
        recorded = self.state.get("system_identifier")
        if recorded is not None and recorded != identifier:
            raise Refused("PostgreSQL cluster identity changed.")
        if self.psql("SELECT system_identifier FROM pg_catalog.pg_control_system();\n") != identifier:
            raise Refused("Connected database identity mismatches the control-file identity.")
        expected = "codemastery.seed_target=disposable:" + identifier
        observed = self.database_attestation()
        pending = self.state.get("attestation_pending", False)
        if recorded is not None and not pending:
            if observed != expected:
                raise Refused("Stored disposable-target attestation mismatches; it was not rewritten.")
            return
        if observed and (recorded is None or observed != expected):
            raise Refused("Existing attestation conflicts with the initial owned-target intention; it was not rewritten.")
        self.require_empty_database()
        if recorded is None:
            self.state["system_identifier"] = identifier
            self.state["attestation_pending"] = True
            self.save()
        if not observed:
            self.psql("ALTER DATABASE codemastery_sd05 SET codemastery.seed_target = 'disposable:" + identifier + "';\n")
        if self.database_attestation() != expected:
            raise Refused("Initial attestation readback did not match; pending intention retained.")
        self.state["attestation_pending"] = False
        self.save()

    def verify_targets(self):
        self.require_active()
        try:
            self.identify_daemon()
            for role in ("postgres", "minio", "backend"):
                self.owned(role, running=True)
            values = dict(entry.split("=", 1) for entry in self.owned("backend")["Config"]["Env"])
            ports = self.owned("backend")["NetworkSettings"]["Ports"].get("8080/tcp", [])
            if (len(ports) != 1 or ports[0]["HostIp"] != "127.0.0.1"
                    or self.state["api"] != "http://127.0.0.1:" + ports[0]["HostPort"]):
                raise Refused("Application loopback binding no longer matches the owned backend.")
            expected = self.service_secrets()
            if any(values.get(key) != expected[key] for key in ("DB_NAME", "DB_USER", "DB_PASSWORD", "STORAGE_ACCESS_KEY",
                                                                "STORAGE_SECRET_KEY", "STORAGE_BUCKET")):
                raise Refused("Application database or object-store identity mismatch.")
            if values.get("DB_HOST") != "postgres" or values.get("STORAGE_ENDPOINT") != "http://minio:9000":
                raise Refused("Application endpoints do not bind the owned services.")
            actual = self.psql("SELECT system_identifier FROM pg_catalog.pg_control_system();\n")
            if actual != self.state["system_identifier"]:
                raise Refused("Connected database identity mismatches the control-file identity.")
            attestation = self.database_attestation()
            if attestation != "codemastery.seed_target=disposable:" + actual:
                raise Refused("Stored disposable-target attestation mismatches; it was not rewritten.")
        except (ValueError, TypeError, KeyError, AttributeError):
            raise Refused("Target inspection is malformed; no restoration or data mutation is permitted.") from None

    def prepare_credentials(self, accounts):
        mapping = {row["key"]: row["email"] for row in accounts}
        mapping.update({"baseline/" + key: BASELINES[key][0] for key in self.profile["accounts"]})
        self.credentials["accounts"] = mapping
        missing = [key for key in mapping if key not in self.credentials["hashes"]]
        if missing:
            print("[sd05] Preparing " + str(len(missing)) + " unique local credentials with application BCrypt cost 14.", flush=True)
            classpath = REPO / "backend/target/sd05-credentials.classpath"
            command([str(REPO / "backend/mvnw"), "-q", "dependency:build-classpath", "-Dmdep.includeScope=runtime",
                     "-Dmdep.outputFile=target/sd05-credentials.classpath"], cwd=REPO / "backend", timeout=600,
                    label="Backend runtime classpath resolution")
            lines = [key + "\t" + base64.b64encode(password(self.credentials["root"], key).encode()).decode() for key in missing]
            output = command(["java", "--class-path", classpath.read_text().strip(), str(TOOLING / "Credentials.java"), "hash"],
                 data=("\n".join(lines) + "\n").encode(), timeout=600, label="Approved BCrypt generation")
            hashes = dict(line.split("\t", 1) for line in output.splitlines())
            if set(hashes) != set(missing) or len(set(hashes.values())) != len(hashes):
                raise Refused("Credential helper returned an inconsistent hash inventory.")
            self.credentials["hashes"].update(hashes)
            self.save_credentials()

    def relational_readback(self, identities):
        """Read only the canonical rows; API-created lab/activity rows are separate."""
        tables = ("users", "courses", "chapters", "lessons", "learning_materials", "skills",
                  "skill_prerequisites", "lesson_skills", "questions", "quizzes", "quiz_questions",
                  "assignments", "enrollments")
        if set(identities) != set(tables):
            raise Refused("Recorded relational inventory is malformed; no loader was replayed.")
        pairs = []
        for table in tables:
            selected = identities[table]
            if (not isinstance(selected, (list, dict)) or any(not isinstance(value, str)
                    or not re.fullmatch(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", value)
                    for value in selected)):
                raise Refused("Recorded relational identity is malformed.")
            operand = ",".join("'" + value + "'::uuid" for value in selected) or "NULL::uuid"
            where = "id IN (" + operand + ")"
            baseline_course = "'" + uid("course/python", "final-v1") + "'::uuid"
            baseline_skills = "SELECT id FROM public.skills WHERE course_id=" + baseline_course
            if table in ("skills", "skill_prerequisites"):
                # SD03 protects the complete baseline graph, including rows with
                # previously unseen IDs. Lab Courses retain their own graph.
                where += " OR course_id=" + baseline_course
            if table == "lesson_skills":
                where += (" OR skill_id IN (" + baseline_skills + ") OR lesson_id IN ("
                          "SELECT l.id FROM public.lessons l JOIN public.chapters c ON c.id=l.chapter_id "
                          "WHERE c.course_id=" + baseline_course + ")")
            if table == "questions":
                # SD04 likewise rejects extra Questions under baseline Skills.
                where += " OR skill_id IN (" + baseline_skills + ")"
            if table == "lessons":
                # Every published baseline Lesson must belong to the protected
                # SD03 mapping set; hidden authoring/lab additions stay separate.
                where += (" OR (publication_status='published' AND chapter_id IN ("
                          "SELECT id FROM public.chapters WHERE course_id=" + baseline_course + "))")
            if table == "quizzes":
                # CT25 permits only the original published diagnostic candidate.
                where += (" OR (course_id=" + baseline_course
                          + " AND kind='diagnostic' AND publication_status='published')")
            if table == "quiz_questions":
                quizzes = ",".join("'" + value + "'::uuid" for value in identities["quizzes"]) or "NULL::uuid"
                # Extra membership in an existing seeded Quiz is also drift.
                where += " OR quiz_id IN (" + quizzes + ")"
            pairs.extend(["'" + table + "'", "(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY id),'[]'::jsonb) "
                          "FROM public." + table + " t WHERE " + where + ")"])
        raw = self.psql("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; "
                        "SET LOCAL search_path=pg_catalog,pg_temp; SET LOCAL timezone='UTC'; "
                        "SELECT jsonb_build_object(" + ",".join(pairs) + "); COMMIT;\n")
        try:
            rows = json.loads(raw)
            if set(rows) != set(tables) or any(not isinstance(rows[table], list) for table in tables):
                raise ValueError()
            result = {}
            for table in tables:
                indexed = {}
                for row in rows[table]:
                    identity = row["id"]
                    if identity in indexed:
                        raise ValueError()
                    indexed[identity] = digest(json.dumps(row, sort_keys=True, separators=(",", ":")).encode("utf-8"))
                result[table] = indexed
            return result
        except (ValueError, TypeError, KeyError):
            raise Refused("Canonical relational readback is malformed; sensitive rows withheld.") from None

    def admin_probe_unsettled(self):
        journal = (self.state or {}).get("journal", {})
        return any(journal.get(change, {}).get("state") == "pending" or
                   (journal.get(change, {}).get("state") == "done" and
                    (journal.get(restore, {}).get("state") != "done"
                     or journal.get(restore, {}).get("readback_verified") is not True))
                   for change, restore in (("admin/role/instructor", "admin/role/restore-learner"),
                                           ("admin/status/lock", "admin/status/restore-active")))

    def checkpoint_admin_readback(self, keys):
        entries = [self.state["journal"][key] for key in keys]
        if not entries:
            return
        previous = [entry.get("readback_verified", False) for entry in entries]
        for entry in entries:
            entry["readback_verified"] = True
        try:
            self.save()
        except (Refused, OSError, KeyboardInterrupt):
            for entry, value in zip(entries, previous):
                entry["readback_verified"] = value
            raise

    def restore_admin_probe(self, catalogue, payload):
        """Reconcile only the known temporary Admin fields, never arbitrary row drift."""
        journal = self.state.get("journal", {})
        if not any(key.startswith(("admin/role/", "admin/status/")) for key in journal):
            return
        learners = [row["key"] for row in catalogue["accounts"] if row["role"] == "learner"
                    and row["account_status"] == "active"]
        members = set(learners[:45])
        account = next(row for row in catalogue["accounts"] if row["role"] == "learner"
                       and row["account_status"] == "active" and row["key"] not in members)
        expected = next(row for row in payload["users"] if row["id"] == uid(account["key"]))
        path = "/api/admin/users/" + expected["id"]

        def read():
            raw = self.psql("SELECT to_jsonb(t) FROM public.users t WHERE id='" + expected["id"] + "'::uuid;\n")
            try:
                row = json.loads(raw)
            except (TypeError, ValueError):
                raise Refused("Admin recovery account readback is unavailable.") from None
            if not isinstance(row, dict) or set(row) != set(expected):
                raise Refused("Admin recovery account readback is unavailable.")
            return row

        actions = (("role", "instructor", "admin/role/instructor", "admin/role/restore-learner", "/role", {"role": "Learner"}),
                   ("account_status", "locked", "admin/status/lock", "admin/status/restore-active", "/account-status", {"accountStatus": "active"}))
        observed = None
        try:
            observed = read()
            if {key: value for key, value in observed.items() if key not in ("role", "account_status")} != {
                    key: value for key, value in expected.items() if key not in ("role", "account_status")}:
                raise Refused("Admin recovery account has unrelated drift; no restoration was attempted.")
            for field, temporary, change_key, restore_key, suffix, body in actions:
                change, restoration = journal.get(change_key, {}), journal.get(restore_key, {})
                if observed[field] != expected[field]:
                    if (observed[field] != temporary or change.get("state") not in ("pending", "done")
                            or restoration.get("state") == "done"):
                        raise Refused("Admin recovery field lacks a matching temporary mutation intention.")
                    if change.get("state") == "pending":
                        change.update(state="done", result={"id": expected["id"]})
                        self.save()
                    self.mutate(restore_key, "PUT", path + suffix, "baseline/admin", body,
                                reconcile=lambda: {"id": expected["id"]} if read()[field] == expected[field] else None)
                elif restoration.get("state") == "pending":
                    self.mutate(restore_key, "PUT", path + suffix, "baseline/admin", body,
                                reconcile=lambda: {"id": expected["id"]} if read()[field] == expected[field] else None)
                observed = read()
            if observed != expected:
                raise Refused("Admin recovery did not restore the exact original account.")
            self.checkpoint_admin_readback(restore for _, _, change, restore, _, _ in actions
                if journal.get(change, {}).get("state") == "done" and journal.get(restore, {}).get("state") == "done")
            if self.admin_probe_unsettled():
                raise Refused("Admin recovery retains an unsettled temporary mutation intention.")
        except (Refused, KeyboardInterrupt, OSError) as failure:
            observed_temporary = any(
                isinstance(observed, dict) and observed.get(field) == temporary
                and journal.get(change, {}).get("state") in ("pending", "done")
                for field, temporary, change, restore, _, _ in actions)
            if self.state.get("status") != "retiring" and (self.admin_probe_unsettled() or observed_temporary):
                unresolved = self.retire_admin_recovery()
                if not isinstance(failure, KeyboardInterrupt):
                    raise Refused("Temporary Admin recovery did not settle; "
                                  + ("installation retired" if self.retirement_durable else "retirement persistence UNVERIFIED") + "; "
                                  + ("shutdown unresolved for " + ", ".join(unresolved) if unresolved
                                     else "owned applications quiesced") + ".") from None
            raise

    def retire_admin_recovery(self):
        self.state["status"] = "retiring"
        self.retirement_durable = False
        interrupted = False
        try:
            self.save()
            self.retirement_durable = True
        except (OSError, Refused, KeyboardInterrupt) as failure:
            interrupted = isinstance(failure, KeyboardInterrupt)
        # No deletion: keep the database, objects and pending journal as evidence.
        # One unavailable or mismatched frontend must not leave a validated
        # backend unattempted. Each stop uses the independently inspected full ID.
        unresolved = []
        daemon_verified = False
        try:
            self.identify_daemon()
            daemon_verified = True
        except (Refused, OSError, KeyboardInterrupt) as failure:
            interrupted = interrupted or isinstance(failure, KeyboardInterrupt)
        for role in ("frontend", "backend"):
            if not daemon_verified:
                unresolved.append(role)
                continue
            try:
                item = self.owned(role)
                if item["State"]["Running"]:
                    self.docker(["stop", "--time", "30", item["Id"]], timeout=60,
                                label="Owned unresolved Admin recovery shutdown")
                if self.owned(role)["State"]["Running"]:
                    raise Refused("Owned application did not quiesce.")
            except (Refused, OSError, KeyboardInterrupt) as failure:
                unresolved.append(role)
                interrupted = interrupted or isinstance(failure, KeyboardInterrupt)
        self.state.setdefault("phases", {})["retirement_shutdown_unresolved"] = unresolved
        shutdown_result_saved = False
        try:
            self.save()
            self.retirement_durable = True
            shutdown_result_saved = True
        except (OSError, Refused, KeyboardInterrupt) as failure:
            interrupted = interrupted or isinstance(failure, KeyboardInterrupt)
        if not self.retirement_durable:
            print("[sd05] Retirement persistence UNVERIFIED; application shutdown attempted. "
                  "Retain custody and reconcile manually before any further command.", file=sys.stderr)
        if not shutdown_result_saved:
            print("[sd05] Shutdown result persistence UNVERIFIED; "
                  + ("unresolved applications: " + ", ".join(unresolved) if unresolved
                     else "both owned applications observed quiesced")
                  + ". Reconcile retained custody manually.", file=sys.stderr)
        if interrupted:
            raise KeyboardInterrupt()
        return unresolved

    def load(self, catalogue, questions, resources):
        self.verify_targets()
        # Pin every baseline buffer before the first SQL stage; a build can take
        # long enough for the checkout to change after initial offline admission.
        seed_sql = [verified_asset(path, self.profile["seed_sha256"][path]).decode("utf-8")
                    for path in self.profile["seeds"]]
        self.prepare_credentials(catalogue["accounts"])
        final = self.profile["id"] != "interim-v1"
        if final and not self.credentials["deadlines"]:
            now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
            self.credentials["deadlines"] = {"baseline/loops": (now + dt.timedelta(days=30)).isoformat(),
                "baseline/files": (now + dt.timedelta(days=37)).isoformat(),
                **{assignment["key"]: (now + dt.timedelta(days=30 + index)).isoformat()
                   for index, assignment in enumerate(assignment for course in catalogue["courses"] for assignment in course["assignments"])}}
            self.save_credentials()
        environment = {"CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER": self.state["system_identifier"]}
        if final:
            environment.update({"CODEMASTERY_SEED_DATASET": "final-v1", "CODEMASTERY_SEED_ADAPTIVE_WEAK": "1/2",
            "CODEMASTERY_SEED_ADAPTIVE_MASTERED": "4/5", "CODEMASTERY_SEED_ADAPTIVE_MINIMUM_QUESTIONS_PER_SKILL": "6",
            "CODEMASTERY_SEED_ASSIGNMENT_LOOPS_DEADLINE": self.credentials["deadlines"]["baseline/loops"],
            "CODEMASTERY_SEED_ASSIGNMENT_FILES_DEADLINE": self.credentials["deadlines"]["baseline/files"]})
        for key in self.profile["accounts"]:
            environment["CODEMASTERY_SEED_" + key.upper() + "_PASSWORD_HASH"] = self.credentials["hashes"]["baseline/" + key]
        expanded = self.profile["id"] == "expanded-v1"
        payload = (build_payload(catalogue, questions, self.credentials["hashes"], self.credentials["deadlines"], resources)
                   if expanded else {})
        lookup = {row["id"]: row for row in resources if row.get("id")}
        for course in catalogue["courses"]:
            for chapter in course["chapters"]:
                for lesson in chapter["lessons"]:
                    for resource_id in lesson.get("videos", []):
                        video = lookup[resource_id]
                        payload["learning_materials"].append({"id": uid(lesson["key"] + "/material/" + resource_id),
                            "lesson_id": uid(lesson["key"]), "title": video["title"], "material_type": "external_video",
                            "publication_status": lesson.get("publication_status", course["publication_status"]),
                            "text_content": None, "object_key": None, "original_filename": None,
                            "external_video_url": video["embedUrl"]})
        signature = digest(json.dumps({"seeds": seed_sql, "environment": environment, "payload": payload},
                                      sort_keys=True, separators=(",", ":")).encode("utf-8"))
        snapshot = self.state.get("relational_snapshot")
        if snapshot is not None and (snapshot.get("schema") != 1 or snapshot.get("source_sha256") != signature):
            raise Refused("Completed relational inputs differ from original custody; no loader was replayed.")
        if expanded:
            self.restore_admin_probe(catalogue, payload)
        if snapshot is not None:
            if self.relational_readback(snapshot["rows"]) != snapshot["rows"]:
                raise Refused("Canonical relational rows drifted after loading; no loader was replayed.")
            return
        # Old custody without a successful exact-load snapshot is not sufficient
        # evidence to relax the immutable baseline's future-deadline admission.
        if final and any(dt.datetime.fromisoformat(value) <= dt.datetime.now(dt.timezone.utc)
                         for value in self.credentials["deadlines"].values()):
            raise Refused("Relational load lacks an exact completion snapshot and its original deadlines expired. "
                          "Preserve this custody, clean up its owned stack, and provision a new private state directory; "
                          "deadlines and historical rows were not rewritten.")
        for sql in seed_sql:
            self.psql(sql, extra=environment)
        if expanded:
            encoded = json.dumps({"dataset": "expanded-v1", **payload}, ensure_ascii=True, separators=(",", ":"))
            # psql single-quoted meta-variable syntax; JSON has no raw newlines, CRs or NULs.
            quoted = encoded.replace("\\", "\\\\").replace("'", "\\'")
            self.psql("\\set expanded_payload '" + quoted + "'\n" + (HERE / "load.sql").read_text(), extra={
                "CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER": self.state["system_identifier"]}, timeout=300)
            self.state["phases"]["relational"] = {key: len(value) for key, value in payload.items()}
        else:
            self.state["phases"]["seed_files"] = len(self.profile["seeds"])
        # All baseline identifiers are literal UUIDs in the checksum-pinned seed
        # buffers. References may repeat; global UUID uniqueness makes the union
        # safe for selecting each table's canonical rows without parsing SQL.
        baseline_ids = set(re.findall(r"'([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})'", "\n".join(seed_sql)))
        identities = {table: sorted(baseline_ids | {row["id"] for row in payload.get(table, [])})
                      for table in ("users", "courses", "chapters", "lessons", "learning_materials", "skills",
                                    "skill_prerequisites", "lesson_skills", "questions", "quizzes", "quiz_questions",
                                    "assignments", "enrollments")}
        self.state["relational_snapshot"] = {"schema": 1, "source_sha256": signature,
                                              "rows": self.relational_readback(identities)}
        self.save()

    def request(self, method, path, actor=None, body=None, *, authenticated=True, raw=None, content_type=None, headers=None):
        self.require_active()
        if not path.startswith("/") or path.startswith("//"):
            raise Refused("Invalid local API path.")
        headers = {"Origin": self.state["frontend"], "Accept": "application/json", **(headers or {})}
        if authenticated:
            if actor is None:
                raise Refused("Authenticated request requires an explicit actor.")
            headers["Authorization"] = "Bearer " + self.token(actor)
        if body is not None:
            raw = json.dumps(body).encode("utf-8")
            content_type = "application/json"
        if content_type:
            headers["Content-Type"] = content_type
        request = urllib.request.Request(self.state["api"] + path, data=raw, method=method, headers=headers)
        try:
            response = self.client(actor).open(request, timeout=60)
        except urllib.error.HTTPError as failure:
            response = failure
        except (OSError, TimeoutError, http.client.HTTPException):
            raise Refused("API outcome UNKNOWN for " + method + " " + path + "; no mutation replay.") from None
        with response:
            try:
                data = response.read(24 * 1024 * 1024 + 1)
            except http.client.HTTPException:
                raise Refused("API response was incomplete; no mutation replay.") from None
            if len(data) > 24 * 1024 * 1024:
                raise Refused("Local API response exceeds its bound.")
            framing = response.fp if isinstance(response, urllib.error.HTTPError) else response
            if getattr(framing, "length", 0):
                raise Refused("API response was incomplete; no mutation replay.")
            status = response.status
            if content_type == "application/octet-stream":
                return status, data, dict(response.headers)
            if response.headers.get("Content-Type", "").partition(";")[0].strip().lower() == "application/json":
                try:
                    return status, json.loads(data), dict(response.headers)
                except ValueError:
                    raise Refused("API returned invalid JSON; no mutation replay.") from None
            return status, data, dict(response.headers)

    def token(self, actor):
        cached = self.tokens.get(actor)
        if cached and time.monotonic() - cached[1] < 600:
            return cached[0]
        email = self.credentials["accounts"][actor]
        status, result, _ = self.request("POST", "/api/auth/login", actor, body={"email": email,
            "password": password(self.credentials["root"], actor)}, authenticated=False)
        if status != 200 or not isinstance(result.get("accessToken"), str):
            raise Refused("Generated credential login failed for " + actor + ".")
        self.tokens[actor] = (result["accessToken"], time.monotonic())
        return result["accessToken"]

    def get(self, path, actor):
        status, value, _ = self.request("GET", path, actor)
        if status != 200:
            raise Refused("Readback failed (HTTP " + str(status) + "): " + path)
        return value

    def mutate(self, key, method, path, actor, body=None, *, raw=None, content_type=None, reconcile=None, authenticated=True):
        self.require_active()
        entry = self.state["journal"].get(key)
        if entry and entry["state"] == "done":
            return entry.get("result", {})
        if entry and entry["state"] == "pending":
            observed = reconcile() if reconcile else None
            if observed is None:
                raise Refused("Mutation outcome remains UNKNOWN: " + key + ". Inspect/reconcile; no automatic replay.")
            result = observed
        else:
            # Resolve authentication before recording a business mutation intention.
            if authenticated:
                self.token(actor)
            self.state["journal"][key] = {"state": "pending", "method": method, "path": path}
            self.save()
            status, result, _ = self.request(method, path, actor, body, raw=raw, content_type=content_type, authenticated=authenticated)
            if status not in (200, 201, 204):
                # These contract-defined admission failures acknowledge no business write.
                # Server/transport/redirect failures remain pending and are never replayed.
                if status in (400, 401, 403, 404, 409, 415, 422):
                    self.state["journal"][key].update(state="rejected", status=status)
                    self.save()
                raise Refused("Mutation refused (HTTP " + str(status) + "): " + key + "; journal retained.")
        safe = {name: result[name] for name in ("id", "attemptId", "status", "submittedAt", "graded", "publicationStatus")
                if isinstance(result, dict) and name in result}
        self.state["journal"][key] = {"state": "done", "result": safe}
        self.save()
        return result

    def multipart(self, fields, filename, data, media):
        boundary = "sd05" + secrets.token_hex(16)
        parts = []
        for key, value in fields.items():
            parts.append(("--" + boundary + '\r\nContent-Disposition: form-data; name="' + key + '"\r\n\r\n' + value + "\r\n").encode())
        parts.append(("--" + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="' + filename
                      + '"\r\nContent-Type: ' + media + "\r\n\r\n").encode() + data + b"\r\n")
        return b"".join(parts) + ("--" + boundary + "--\r\n").encode(), "multipart/form-data; boundary=" + boundary

    def upload_materials(self, catalogue, resources, memberships, phase_key="protected_pdf_materials", denial_actors=None):
        inventory = {row["id"]: row for row in resources if row.get("id")}
        uploaded = 0
        for course in catalogue["courses"]:
            course_id, owner = uid(course["key"], course.get("dataset", "expanded-v1")), course["instructor"]
            for chapter in course["chapters"]:
                for lesson in chapter["lessons"]:
                    for resource_id in lesson.get("pdfs", []):
                        resource = inventory[resource_id]
                        data = verified_asset(resource["path"], resource["sha256"])
                        title = resource["title"]
                        lesson_id = uid(lesson["key"], course.get("dataset", "expanded-v1"))
                        owned_path = "/api/instructor/courses/" + course_id + "/lessons/" + lesson_id

                        def reconcile(path=owned_path, expected_title=title):
                            candidates = [row for row in self.get(path, owner)["materials"]
                                          if row["materialType"] == "file" and row["title"] == expected_title]
                            return candidates[0] if len(candidates) == 1 else None

                        body, media = self.multipart({"title": title}, Path(resource["path"]).name, data, "application/pdf")
                        key = "pdf/" + lesson["key"] + "/" + resource_id
                        result = self.mutate(key, "POST", owned_path + "/file-materials", owner,
                                             raw=body, content_type=media, reconcile=reconcile)
                        material_id = result.get("id")
                        if not material_id or not re.fullmatch(r"[0-9a-f-]{36}", material_id):
                            raise Refused("Uploaded PDF identity is unknown; do not upload again.")
                        download = "/api/courses/" + course_id + "/lessons/" + lesson_id + "/materials/" + material_id + "/file"
                        status, readback, headers = self.request("GET", download, owner)
                        if status != 200 or not isinstance(readback, bytes) or digest(readback) != resource["sha256"]:
                            raise Refused("PDF protected owner readback integrity failed.")
                        if headers.get("Cache-Control") != "no-store" or headers.get("X-Content-Type-Options") != "nosniff":
                            raise Refused("PDF protected response headers failed.")
                        status, _, _ = self.request("GET", download, authenticated=False)
                        if status != 401:
                            raise Refused("Anonymous PDF access was not rejected.")
                        foreign = "user/instructor-01" if owner != "user/instructor-01" else "user/instructor-02"
                        checks = ["user/learner-059", foreign] if denial_actors is None else denial_actors
                        for actor in checks:
                            status, _, _ = self.request("GET", download, actor)
                            if status != 403:
                                raise Refused("Nonmember or foreign Instructor PDF access was not rejected.")
                        if lesson.get("publication_status", course["publication_status"]) == "published":
                            self.mutate(key + "/publish", "PUT", owned_path + "/file-materials/" + material_id + "/publication",
                                        owner, {"publicationStatus": "published"},
                                        reconcile=lambda: reconcile() if reconcile().get("publicationStatus") == "published" else None)
                            learners = [actor for actor, courses in memberships.items() if course in courses]
                            if learners:
                                status, readback, _ = self.request("GET", download, learners[0])
                                if status != 200 or not isinstance(readback, bytes) or digest(readback) != resource["sha256"]:
                                    raise Refused("PDF protected learner readback integrity failed.")
                        uploaded += 1
        self.state["phases"][phase_key] = uploaded
        self.save()

    def upload_baseline_pdf(self):
        baseline = {"dataset": "final-v1", "key": "course/python", "instructor": "baseline/instructor",
                    "publication_status": "published", "chapters": [{"lessons": [
                        {"key": "course/python/chapter/1/lesson/1", "pdfs": ["baseline-slides"]}]}]}
        resource = {"id": "baseline-slides", "title": "Slides: Variable Declaration and Naming Conventions",
                    "path": "sample-data/materials/sample-slides.pdf",
                    "sha256": "c4b05622b87a9b45e46563a87fba220e27c7da6a89340cd0c3f409bcadb9935d"}
        if digest(asset(resource["path"])) != resource["sha256"]:
            raise Refused("Existing baseline slide bytes differ from their approved digest.")
        self.upload_materials({"courses": [baseline]}, [resource], {"baseline/p1": [baseline]},
                              phase_key="baseline_l01_pdf_materials", denial_actors=(None if self.profile["id"] == "expanded-v1"
                                                                        else ["baseline/learner"]))

    def verify_objects(self):
        """Stat every application-produced object through the real bucket-scoped S3 identity."""
        self.verify_targets()
        keys = self.psql("SELECT object_key FROM public.learning_materials WHERE material_type='file' "
                         "UNION ALL SELECT object_key FROM public.submissions ORDER BY 1;\n").splitlines()
        if not keys or any(not re.fullmatch(r"(?:materials|submissions)/[0-9a-f-]{36}", key) for key in keys):
            raise Refused("Application-produced object inventory is invalid.")
        values = self.service_secrets()
        verifier = self.create_container("storage-verifier", self.state["resources"]["initializer"]["image"],
            ["--entrypoint", "/bin/sh", "-e", "STORAGE_ACCESS_KEY", "-e", "STORAGE_SECRET_KEY", "-e", "STORAGE_BUCKET"],
            extra=values, tail=["-ec", "while :; do sleep 60; done"])
        script = """set -eu
umask 077
export MC_CONFIG_DIR=/tmp/sd05-verify-config
printf '%s\\n' "$STORAGE_SECRET_KEY" | mc alias set --api S3v4 --path on app http://minio:9000 "$STORAGE_ACCESS_KEY" >/dev/null 2>&1
while IFS= read -r object; do
    mc stat --json "app/$STORAGE_BUCKET/$object"
done
"""
        # The script is fixed, and object keys are validated operands, never executable text.
        output = self.docker(["exec", "-i", verifier["Id"], "/bin/sh", "-ec", script],
                             data=("\n".join(keys) + "\n").encode("ascii"), label="Real MinIO object integrity readback")
        records = [json.loads(line) for line in output.splitlines()]
        if len(records) != len(keys) or any(row.get("status") != "success" or not isinstance(row.get("size"), int) for row in records):
            raise Refused("MinIO object stat inventory did not verify every application file.")
        self.state["phases"]["verified_storage_objects"] = len(records)
        self.state["phases"]["object_storage_bytes"] = sum(row["size"] for row in records)
        self.docker(["stop", "--time", "10", verifier["Id"]], timeout=30, label="Owned storage verifier shutdown")
        self.save()

    def run_quiz(self, actor, course, quiz, answer_bank, profile, sequence=1):
        base = "/api/courses/" + uid(course["key"]) + "/quizzes/" + uid(quiz["key"]) + "/attempts"
        key = "attempt/" + actor + "/" + quiz["key"] + "/" + str(sequence)

        def recover_start():
            known = {entry.get("result", {}).get("attemptId") for name, entry in self.state["journal"].items()
                     if name.startswith("attempt/") and name.endswith("/start") and entry["state"] == "done"}
            candidates = [row for row in self.get(base + "?page=0&size=100", actor)["content"] if row["attemptId"] not in known]
            return candidates[0] if len(candidates) == 1 else None

        started = self.mutate(key + "/start", "POST", base, actor, reconcile=recover_start)
        attempt_id = started.get("attemptId")
        if not attempt_id:
            raise Refused("Quiz start identity remains unknown.")
        attempt = self.get(base + "/" + attempt_id, actor)
        expected = 0
        answers = []
        for index, question_key in enumerate(quiz["questions"]):
            question = answer_bank[question_key]
            correct = profile == "strong" or (profile == "developing" and index % 5 < 3) or (profile == "gap" and index % 5 == 0)
            mask = list(question["correct_options"])
            if not correct:
                # A wrong answer is still a legal answer shape for its Question kind.
                selected = next(i for i, value in enumerate(mask) if not value)
                mask = [i == selected for i in range(len(mask))]
            expected += correct
            answers.append({"questionId": uid(question_key), "selectedOptions": mask})
        body = {"answers": answers}
        attempt_path = base + "/" + attempt_id
        if attempt["status"] != "submitted":
            def recover_answers():
                observed = self.get(attempt_path, actor)
                return observed if answers_match_readback(observed, body["answers"]) else None

            self.mutate(key + "/answers", "PUT", attempt_path + "/answers", actor, body,
                        reconcile=recover_answers)
            self.mutate(key + "/submit", "POST", attempt_path + "/submission", actor, body,
                        reconcile=lambda: self.get(attempt_path, actor) if self.get(attempt_path, actor).get("status") == "submitted" else None)
        result = self.get(attempt_path + "/result", actor)
        expected_score = expected * 100 / len(answers)
        if result["status"] != "submitted" or abs(float(result["scorePercentage"]) - expected_score) > 0.011:
            raise Refused("Actual Quiz grading differs from the independently supplied answer script.")
        if sum(row["correct"] for row in result["answers"]) != expected:
            raise Refused("Quiz per-question correctness readback differs from the scripted profile.")
        return result

    def submissions(self, memberships):
        total = graded = 0
        for index, (actor, courses) in enumerate(list(memberships.items())[:30]):
            course = courses[0]
            assignment = next(row for row in course["assignments"] if row["publication_status"] == "published")
            base = "/api/courses/" + uid(course["key"])
            path = base + "/assignments/" + uid(assignment["key"])
            # A harmless valid ZIP: no executable payload, paths, hidden files, macros or scripts.
            archive = io.BytesIO()
            with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as zipped:
                info = zipfile.ZipInfo("README.md", date_time=(2026, 12, 4, 0, 0, 0))
                zipped.writestr(info, "# Synthetic portfolio submission\n\n" + assignment["title"]
                    + "\n\nDesign notes: separate input validation, normal processing and error handling.\n"
                    + "Evidence checklist: one normal case, one empty input and one invalid input.\n"
                    + "This local showcase artifact is intentionally not executed by the application.\n")
            payload = archive.getvalue()
            key = "submission/" + actor + "/" + assignment["key"]
            entry = self.state["journal"].get(key, {})
            deadline = dt.datetime.fromisoformat(self.credentials["deadlines"][assignment["key"]])
            if entry.get("state") not in ("done", "pending") and deadline <= dt.datetime.now(dt.timezone.utc):
                raise Refused("An unexecuted showcase submission needs its original unexpired Assignment deadline. "
                              "Preserve historical custody and rows; clean up the owned stack and use a new private "
                              "state directory for a fresh showcase. The original deadline was not rewritten.")

            def recover_submission():
                current = self.get(path, actor).get("submission")
                if not current:
                    return None
                status, observed, _ = self.request("GET", path + "/submission/file", actor)
                return (current if status == 200 and isinstance(observed, bytes)
                        and digest(observed) == digest(payload) else None)

            raw, media = self.multipart({}, "portfolio.zip", payload, "application/zip")
            self.mutate(key, "PUT", path + "/submission", actor, raw=raw, content_type=media,
                reconcile=recover_submission)
            current = self.get(path, actor)["submission"]
            if not current:
                raise Refused("Submission business readback is absent.")
            status, downloaded, _ = self.request("GET", path + "/submission/file", actor)
            if status != 200 or not isinstance(downloaded, bytes) or digest(downloaded) != digest(payload):
                raise Refused("Protected submission byte integrity failed.")
            owner_path = base + "/owned-assignments/" + uid(assignment["key"]) + "/submissions"
            rows = self.get(owner_path + "?page=0&size=100", course["instructor"])["content"]
            matched = [row for row in rows if row["learnerId"] == uid(actor)]
            if len(matched) != 1 or matched[0]["submittedAt"] != current["submittedAt"]:
                raise Refused("Instructor submission identity/timestamp readback failed.")
            if index < 20:
                grade_path = owner_path + "/" + matched[0]["id"] + "/grade"
                grade = 65 + index % 7 * 5
                self.mutate(key + "/grade", "PUT", grade_path, course["instructor"],
                    {"gradePercentage": grade, "feedback": "Clear structure and reproducible examples. Add one more boundary case to strengthen the portfolio.",
                     "submittedAt": current["submittedAt"]},
                    reconcile=lambda: self.get(path, actor)["submission"] if self.get(path, actor)["submission"]["graded"] else None)
                observed = self.get(path, actor)["submission"]
                if not observed["graded"] or float(observed["gradePercentage"]) != grade:
                    raise Refused("Instructor grading readback failed.")
                graded += 1
            total += 1
        self.state["phases"].update(assignment_submissions=total, graded_submissions=graded)
        self.save()

    def discussions(self, memberships):
        reports = []
        roots = replies = 0
        for index, (actor, courses) in enumerate(list(memberships.items())[:30]):
            course = courses[0]
            lesson = course["chapters"][0]["lessons"][0]
            lesson_id = uid(lesson["key"])
            path = "/api/lessons/" + lesson_id + "/discussion"
            content = "When practicing " + lesson["title"] + ", which boundary case best reveals an incorrect assumption? I traced the example and would like to compare an empty input with an ordinary input."

            def recover_root():
                candidates = [row for row in self.get(path + "?page=0&size=100", actor)["content"]
                              if row["authorId"] == uid(actor) and row["content"] == content]
                return candidates[0] if len(candidates) == 1 else None

            root_key = "discussion/" + actor + "/" + lesson["key"]
            root = self.mutate(root_key, "POST", path, actor, {"content": content, "parentPostId": None}, reconcile=recover_root)
            reply = "Start with the invariant demonstrated in the lesson, then trace one ordinary input and the smallest valid input. Explain where the two executions diverge before changing the implementation."

            def recover_reply():
                threads = self.get(path + "?page=0&size=100", course["instructor"])["content"]
                candidates = [row for thread in threads if thread["id"] == root["id"] for row in thread["replies"]
                              if row["authorId"] == uid(course["instructor"]) and row["content"] == reply]
                return candidates[0] if len(candidates) == 1 else None

            self.mutate(root_key + "/reply", "POST", path, course["instructor"],
                        {"content": reply, "parentPostId": root["id"]}, reconcile=recover_reply)
            roots += 1
            replies += 1
            if index < 10:
                report = self.mutate(root_key + "/report", "POST", "/api/lessons/" + lesson_id + "/reports", actor,
                    {"reason": "Synthetic moderation exercise: please review the explanation of the boundary example for clarity and accessibility."})
                reports.append(report["id"])
        for index, report in enumerate(reports[:5]):
            self.mutate("moderation/" + report, "PUT", "/api/admin/content-reports/" + report + "/decision", "baseline/admin",
                        {"decision": "dismiss"})
        self.state["phases"].update(discussion_roots=roots, discussion_replies=replies,
                                    content_reports=len(reports), resolved_reports=min(5, len(reports)))
        self.save()

    def activities(self, catalogue, questions, resources):
        self.verify_targets()
        print("[sd05] Producing memberships and progress through application APIs.", flush=True)
        published = [course for course in catalogue["courses"] if course["publication_status"] == "published"]
        learners = [row["key"] for row in catalogue["accounts"] if row["role"] == "learner" and row["account_status"] == "active"]
        memberships = {actor: [published[(index * 3 + offset) % len(published)] for offset in range(4)]
                       for index, actor in enumerate(learners[:45])}
        for index, (actor, courses) in enumerate(memberships.items()):
            for course in courses:
                path = "/api/courses/" + uid(course["key"])
                self.mutate("enrollment/" + actor + "/" + course["key"], "PUT", path + "/membership", actor,
                    reconcile=lambda: self.get(path + "/membership", actor)
                    if self.get(path + "/membership", actor)["status"] in ("active", "completed") else None)
            # Contrasting progress is application-produced and intentionally nonuniform.
            course = courses[0]
            lessons = [lesson for chapter in course["chapters"] for lesson in chapter["lessons"]]
            path = "/api/courses/" + uid(course["key"])
            if index < 20:
                lesson = lessons[index % len(lessons)]
                self.mutate("visit/" + actor + "/" + course["key"], "PUT", path + "/resume", actor,
                            {"lessonId": uid(lesson["key"])})
                for completed in lessons[:(len(lessons) if index == 0 else 1 + index % 3)]:
                    self.mutate("complete/" + actor + "/" + completed["key"], "PUT",
                        path + "/lessons/" + uid(completed["key"]) + "/completion", actor, {"completed": True})
            if (index + 1) % 10 == 0:
                print("[sd05] Memberships verified for " + str(index + 1) + " showcase learners.", flush=True)
        self.state["phases"]["enrollments"] = sum(len(courses) for courses in memberships.values())
        self.save()
        self.upload_baseline_pdf()
        self.upload_materials(catalogue, resources, memberships)
        print("[sd05] Protected PDFs verified; producing real graded Quiz attempts.", flush=True)
        answer_bank = {row["key"]: row for row in questions["questions"]}
        attempts = 0
        for index, (actor, courses) in enumerate(list(memberships.items())[:25]):
            profile = ("strong", "developing", "gap")[index % 3]
            for course in courses[:2]:
                quizzes = [row for row in course["quizzes"] if row["publication_status"] == "published"]
                diagnostics = [row for row in quizzes if row["kind"] == "diagnostic"]
                practice = [row for row in quizzes if row["kind"] == "practice"]
                finals = [row for row in quizzes if row["kind"] == "test"]
                selected = ([diagnostics[0], practice[0], finals[0]] if diagnostics else [practice[0], practice[1], finals[0]])
                for quiz in selected:
                    self.run_quiz(actor, course, quiz, answer_bank, profile)
                    attempts += 1
                    if attempts % 25 == 0:
                        print("[sd05] Verified " + str(attempts) + " graded Quiz attempts.", flush=True)
        self.state["phases"]["graded_quiz_attempts"] = attempts
        self.save()
        print("[sd05] Producing protected submissions, grading, discussions and reports.", flush=True)
        self.submissions(memberships)
        self.discussions(memberships)
        # Real notification producers above leave unread contrast; consume some through their APIs.
        for actor in list(memberships)[:5]:
            notifications = self.get("/api/me/notifications?page=0&size=20", actor)["content"]
            if notifications:
                self.mutate("notification/read/" + actor, "PUT", "/api/me/notifications/" + notifications[0]["id"] + "/read", actor)
        first = next(iter(memberships))
        self.mutate("notification/read-all/" + first, "PUT", "/api/me/notifications/read-all", first)
        for actor, courses in list(memberships.items())[35:38]:
            course = courses[-1]
            base = "/api/courses/" + uid(course["key"]) + "/membership"
            self.mutate("membership/leave/" + actor, "DELETE", base, actor)
            self.mutate("membership/rejoin/" + actor, "PUT", base, actor)
        actor, courses = list(memberships.items())[38]
        self.mutate("membership/left-retained/" + actor, "DELETE",
                    "/api/courses/" + uid(courses[-1]["key"]) + "/membership", actor)
        self.admin_account_scenarios(catalogue, memberships)
        # Source-derived readbacks across all six modules; these do not constitute independent acceptance.
        self.get("/api/admin/users?page=0&size=20", "baseline/admin")
        self.get("/api/admin/content-reports?page=0&size=20", "baseline/admin")
        self.get("/api/admin/audit-logs?page=0&size=20", "baseline/admin")
        self.get("/api/admin/metrics/courses?page=0&size=20", "baseline/admin")
        for course in published:
            owner = course["instructor"]
            self.get("/api/instructor/courses/" + uid(course["key"]) + "/learners?page=0&size=20", owner)
        for actor, courses in list(memberships.items())[:3]:
            for course in courses[:2]:
                if course["adaptive_enabled"]:
                    self.get("/api/courses/" + uid(course["key"]) + "/mastery-map", actor)
                    self.get("/api/courses/" + uid(course["key"]) + "/adaptive-guidance", actor)
        self.get("/api/me/recommendations?page=0&size=20", first)
        self.verify_auth_boundaries(catalogue, first, memberships[first][0]["key"])
        self.state["phases"]["database_bytes"] = int(self.psql("SELECT pg_database_size(current_database());\n"))
        self.verify_objects()
        self.save()

    def admin_account_scenarios(self, catalogue, memberships):
        account = next(row for row in catalogue["accounts"] if row["role"] == "learner"
                       and row["account_status"] == "active" and row["key"] not in memberships)
        path = "/api/admin/users/" + uid(account["key"])
        for change, restore, suffix, temporary, original in (
                ("admin/role/instructor", "admin/role/restore-learner", "/role", {"role": "Instructor"}, {"role": "Learner"}),
                ("admin/status/lock", "admin/status/restore-active", "/account-status", {"accountStatus": "locked"}, {"accountStatus": "active"})):
            try:
                self.mutate(change, "PUT", path + suffix, "baseline/admin", temporary)
                self.mutate(restore, "PUT", path + suffix, "baseline/admin", original)
            except (Refused, KeyboardInterrupt, OSError) as failure:
                journal = self.state["journal"]
                if journal.get(change, {}).get("state") in ("pending", "done") or self.admin_probe_unsettled():
                    unresolved = self.retire_admin_recovery()
                    if not isinstance(failure, KeyboardInterrupt):
                        raise Refused(("Original Admin probe retired; " if self.retirement_durable
                                       else "Original Admin probe retirement persistence UNVERIFIED; ") +
                            ("application shutdown unresolved for " + ", ".join(unresolved) if unresolved
                             else "owned applications quiesced") + "; journal/resources retained.") from None
                raise
        try:
            page = self.get("/api/admin/users?query=" + account["email"] + "&page=0&size=20", "baseline/admin")
            actual = page.get("content") if isinstance(page, dict) else None
            if (not isinstance(actual, list) or len(actual) != 1 or not isinstance(actual[0], dict)
                    or actual[0].get("userId") != uid(account["key"]) or actual[0].get("email") != account["email"]
                    or actual[0].get("role") != "Learner" or actual[0].get("accountStatus") != "active"):
                raise Refused("Administrative role/status restoration readback failed.")
            self.checkpoint_admin_readback(("admin/role/restore-learner", "admin/status/restore-active"))
        except (Refused, KeyboardInterrupt, OSError):
            self.retire_admin_recovery()
            raise
        # Fresh registration is a real Auth producer, separate from deterministic SQL account identities.
        actor = "runtime/registered-learner"
        email = "registered.showcase@example.test"
        self.credentials["accounts"][actor] = email
        self.save_credentials()

        def recover_registration():
            status, response, _ = self.request("POST", "/api/auth/login", actor, body={"email": email,
                "password": password(self.credentials["root"], actor)}, authenticated=False)
            return {"id": response["user"]["id"]} if status == 200 else None

        proof = {}
        previous = self.state["journal"].get("auth/registration", {})
        if previous.get("state") not in ("pending", "done"):
            proof = self.registration_proof(email)
        registered = self.mutate("auth/registration", "POST", "/api/auth/register", actor,
            {"email": email, "password": password(self.credentials["root"], actor), "displayName": "Showcase Registration Learner", **proof},
            authenticated=False, reconcile=recover_registration)
        if not registered.get("id"):
            raise Refused("Registration did not yield a verified account identity.")
        self.state["phases"]["api_registered_learners"] = 1
        self.save()

    def registration_proof(self, email):
        self.require_active()
        operation = "auth/registration-email"
        previous = self.state["journal"].get(operation, {})
        if previous.get("state") in ("pending", "done"):
            raise Refused("Registration email outcome/proof is not replayable; inspect retained journal or clean up the owned installation.")

        def read_messages(after=0):
            sink = self.owned("smtp", running=True)["Id"]
            program = ("import sys,urllib.request; data=sys.stdin.buffer.read(); "
                "r=urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8025/mailbox',data=data,"
                "headers={'Content-Type':'application/json'}),timeout=5); sys.stdout.buffer.write(r.read())")
            return json.loads(self.docker(["exec", "-i", sink, "python3", "-c", program],
                data=json.dumps({"email": email, "after": after}).encode(), label="Owned synthetic mailbox read"))

        before = read_messages()
        after = max((message["id"] for message in before), default=0)
        self.state["journal"][operation] = {"state": "pending", "method": "POST", "path": "/api/auth/registration-email-requests"}
        self.save()
        status, challenge, _ = self.request("POST", "/api/auth/registration-email-requests",
            body={"email": email}, authenticated=False)
        if status != 202 or not isinstance(challenge, dict) or not isinstance(challenge.get("challenge"), str):
            raise Refused("Registration email admission failed; journal retained and no unverified fallback.")
        # The private handle and OTP stay in this call's memory, never the durable journal.
        self.state["journal"][operation] = {"state": "done", "result": {"acknowledged": True}}
        self.save()
        received = []
        def receive_code():
            for message in reversed(read_messages(after)):
                found = re.search(r"code is: ([0-9]{6})", message.get("text", ""))
                if message["id"] > after and found:
                    received.append(found.group(1)); return True
            return False
        self.wait("Registration email", receive_code, timeout=30)
        return {"challenge": challenge["challenge"], "code": received[-1]}

    def require_safe_denial(self, method, path, expected, actor=None, **kwargs):
        status, body, headers = self.request(method, path, actor, **kwargs)
        if isinstance(body, bytes):
            def unique(pairs):
                result = {}
                for key, value in pairs:
                    if key in result:
                        raise ValueError()
                    result[key] = value
                return result

            def invalid_constant(_):
                raise ValueError()

            try:
                body = json.loads(body, object_pairs_hook=unique, parse_constant=invalid_constant)
            except (ValueError, UnicodeError):
                body = None
        reason, detail = {401: ("Unauthorized", "Authentication failed."),
                          403: ("Forbidden", "Access is denied.")}[expected]
        safe = {"type": "about:blank", "title": reason, "status": expected,
                "detail": detail, "instance": path.split("?", 1)[0]}
        # These Auth/security-filter denials have no validation extensions or
        # business payload. Match their actual CT18 safe ProblemDetail contract.
        normalized = {name.lower(): value for name, value in headers.items()}
        if (status != expected or body != safe
                or normalized.get("content-type", "").partition(";")[0].strip().lower() != "application/problem+json"
                or normalized.get("cache-control") != "no-store"
                or (expected == 401 and normalized.get("www-authenticate") != "Bearer")):
            raise Refused("Auth denial did not match the safe error contract; response withheld.")

    def refresh_cookie_jar(self, actor):
        return next(handler.cookiejar for handler in self.client(actor).handlers
                    if isinstance(handler, urllib.request.HTTPCookieProcessor))

    def verify_auth_boundaries(self, catalogue, learner, identity_course):
        """Non-destructive role/visibility checks and real browser-like refresh/logout."""
        locked = next(row for row in catalogue["accounts"] if row["account_status"] == "locked")
        self.require_safe_denial("POST", "/api/auth/login", 401, locked["key"], body={"email": locked["email"],
            "password": password(self.credentials["root"], locked["key"])}, authenticated=False)
        self.require_safe_denial("GET", "/api/admin/users?page=0&size=20", 403, learner)
        self.require_safe_denial("GET", "/api/instructor/courses?page=0&size=20", 403, learner)
        self.require_safe_denial("GET", "/api/me/courses", 401, authenticated=False)
        hidden = next(course for course in catalogue["courses"] if course["publication_status"] == "hidden")
        status, _, _ = self.request("GET", "/api/courses/" + uid(hidden["key"]), authenticated=False)
        if status != 404:
            raise Refused("Hidden showcase Course was not concealed.")
        status, _, _ = self.request("POST", "/api/auth/password-reset-requests", body={"email": "absent@example.test"}, authenticated=False)
        if status != 202:
            raise Refused("Inactive account recovery acknowledgement failed.")
        self.token(learner)
        jar = self.refresh_cookie_jar(learner)
        def refresh_value():
            cookies = [cookie for cookie in jar if cookie.name == "cm_refresh"]
            if len(cookies) != 1 or not re.fullmatch(r"[A-Za-z0-9_-]{43}", cookies[0].value):
                raise Refused("Loopback refresh credential was not captured; values withheld.")
            return cookies[0].value
        login_cookie = refresh_value()
        status, response, _ = self.request("POST", "/api/auth/refresh", learner, authenticated=False)
        if (status != 200 or not isinstance(response, dict)
                or not isinstance(response.get("accessToken"), str) or not response["accessToken"]
                or not isinstance(response.get("user"), dict)
                or response.get("user", {}).get("id") != uid(learner)
                or response.get("user", {}).get("role") != "Learner"):
            raise Refused("Refresh-session identity/credential failed; values withheld.")
        refreshed_bearer = response["accessToken"]
        self.tokens[learner] = (refreshed_bearer, time.monotonic())
        rotated_cookie = refresh_value()
        if rotated_cookie == login_cookie:
            raise Refused("Refresh did not replace the login cookie; values withheld.")
        identity_path = "/api/courses/" + uid(identity_course) + "/mastery-map"
        exact_bearer = {"Authorization": "Bearer " + refreshed_bearer}
        status, identity, _ = self.request("GET", identity_path, learner, authenticated=False, headers=exact_bearer)
        if (status != 200 or not isinstance(identity, dict) or identity.get("learnerId") != uid(learner)
                or identity.get("courseId") != uid(identity_course)):
            raise Refused("Refreshed bearer did not authorize the expected Learner readback; response withheld.")
        # Retain the rotated credential only in process memory. Logout deletion
        # and server revocation are independent assertions, not missing-cookie 401.
        ended_cookie = "cm_refresh=" + rotated_cookie
        status, _, _ = self.request("POST", "/api/auth/logout", learner, authenticated=False)
        if status != 204:
            raise Refused("Actual session logout failed.")
        if any(cookie.name == "cm_refresh" for cookie in jar):
            raise Refused("Logout did not clear the browser refresh cookie; values withheld.")
        self.require_safe_denial("POST", "/api/auth/refresh", 401, learner,
                                 authenticated=False, headers={"Cookie": ended_cookie})
        self.require_safe_denial("GET", identity_path, 401, learner, authenticated=False, headers=exact_bearer)
        self.tokens.pop(learner, None)
        self.state["phases"]["auth_boundaries"] = ("locked=401, admin=403, instructor=403, anonymous=401, "
            "hidden=404, recovery=202, refresh=200, refreshed-bearer-identity=true, cookie-rotated=true, logout=204, cookie-cleared=true, "
            "ended-refresh-credential=401, revoked=401, safe-errors=true")
        self.save()

    def verify_counts(self, catalogue, questions, resources):
        """Read actual rows in one snapshot; intended loop counts are not delivery evidence."""
        self.verify_targets()
        payload = build_payload(catalogue, questions, self.credentials["hashes"], self.credentials["deadlines"], resources)

        def ids(keys):
            identities = [uid(key) for key in keys]
            return "(" + ",".join("'" + value + "'::uuid" for value in identities) + ")" if identities else "(NULL::uuid)"

        course_ids = ids(course["key"] for course in catalogue["courses"])
        user_ids = ids(account["key"] for account in catalogue["accounts"])
        learner_ids = ids(account["key"] for account in catalogue["accounts"] if account["role"] == "learner")
        lesson_ids = ids(lesson["key"] for course in catalogue["courses"] for chapter in course["chapters"] for lesson in chapter["lessons"])
        quiz_ids = ids(quiz["key"] for course in catalogue["courses"] for quiz in course["quizzes"])
        assignment_ids = ids(assignment["key"] for course in catalogue["courses"] for assignment in course["assignments"])
        baseline_courses = "(" + ",".join("'" + value + "'::uuid" for value in [uid("course/intro", "interim-v1"),
            uid("course/practice", "interim-v1"), uid("course/draft", "interim-v1"), uid("course/python", "final-v1")]) + ")"
        baseline_users = "(" + ",".join("'" + uid("user/" + key, dataset) + "'::uuid" for key, (_, dataset) in BASELINES.items()) + ")"

        def ancestry(courses):
            chapters = "(SELECT id FROM public.chapters WHERE course_id IN " + courses + ")"
            lessons = "(SELECT id FROM public.lessons WHERE chapter_id IN " + chapters + ")"
            skills = "(SELECT id FROM public.skills WHERE course_id IN " + courses + ")"
            quizzes = "(SELECT id FROM public.quizzes WHERE course_id IN " + courses + ")"
            assignments = "(SELECT id FROM public.assignments WHERE course_id IN " + courses + ")"
            return {"courses": "id IN " + courses, "chapters": "course_id IN " + courses,
                "lessons": "chapter_id IN " + chapters, "learning_materials": "lesson_id IN " + lessons,
                "skills": "course_id IN " + courses, "skill_prerequisites": "course_id IN " + courses,
                "lesson_skills": "lesson_id IN " + lessons, "questions": "skill_id IN " + skills,
                "quizzes": "course_id IN " + courses, "quiz_questions": "quiz_id IN " + quizzes,
                "assignments": "course_id IN " + courses, "enrollments": "course_id IN " + courses,
                "attempts": "quiz_id IN " + quizzes, "submissions": "assignment_id IN " + assignments}

        expanded = ancestry(course_ids)
        expanded["users"] = "id IN " + user_ids
        baseline = ancestry(baseline_courses)
        baseline["users"] = "id IN " + baseline_users
        runtime = {"enrollments": ("enrollments", "user_id IN " + learner_ids + " AND course_id IN " + course_ids),
            "graded_quiz_attempts": ("attempts", "user_id IN " + learner_ids + " AND quiz_id IN " + quiz_ids + " AND submitted_at IS NOT NULL AND score_percentage IS NOT NULL"),
            "assignment_submissions": ("submissions", "user_id IN " + learner_ids + " AND assignment_id IN " + assignment_ids),
            "graded_submissions": ("submissions", "user_id IN " + learner_ids + " AND assignment_id IN " + assignment_ids + " AND graded_at IS NOT NULL"),
            "discussion_posts_and_replies": ("discussion_posts", "lesson_id IN " + lesson_ids + " AND author_id IN " + user_ids),
            "content_reports": ("content_reports", "reporter_id IN " + learner_ids + " AND (lesson_id IN " + lesson_ids + " OR discussion_post_id IN (SELECT id FROM public.discussion_posts WHERE lesson_id IN " + lesson_ids + "))")}
        dimensions = {
            "published_courses": ("courses", "id IN " + course_ids + " AND publication_status='published'"),
            "hidden_courses": ("courses", "id IN " + course_ids + " AND publication_status='hidden'"),
            "adaptive_enabled_courses": ("courses", "id IN " + course_ids + " AND adaptive_enabled AND publication_status='published'"),
            "nonadaptive_published_courses": ("courses", "id IN " + course_ids + " AND NOT adaptive_enabled AND publication_status='published'"),
            "published_lessons": ("lessons", "id IN " + lesson_ids + " AND publication_status='published'"),
            "text_materials": ("learning_materials", "lesson_id IN " + lesson_ids + " AND material_type='text'"),
            "pdf_materials": ("learning_materials", "lesson_id IN " + lesson_ids + " AND material_type='file'"),
            "video_materials": ("learning_materials", "lesson_id IN " + lesson_ids + " AND material_type='external_video'"),
            "learner_accounts": ("users", "id IN " + user_ids + " AND role='learner'"),
            "instructor_accounts": ("users", "id IN " + user_ids + " AND role='instructor'")}
        selected = []

        def group(name, entries):
            pairs = []
            for label, (table, where) in entries.items():
                pairs += ["'" + label + "'", "(SELECT count(*) FROM public." + table + " WHERE " + where + ")"]
            selected.extend(["'" + name + "'", "json_build_object(" + ",".join(pairs) + ")"])

        group("baseline", {table: (table, where) for table, where in baseline.items()})
        group("expanded", {table: (table, where) for table, where in expanded.items()})
        group("runtime", runtime)
        group("dimensions", dimensions)
        all_tables = [*payload, "enrollments", "attempts", "submissions", "discussion_posts", "content_reports", "notifications", "audit_logs"]
        group("resulting_totals", {table: (table, "true") for table in all_tables})
        checks = {}
        for table, rows in payload.items():
            identities = [row["id"] for row in rows]
            if table == "learning_materials":
                identities += [uid(lesson["key"] + "/material/" + resource_id)
                    for course in catalogue["courses"] for chapter in course["chapters"]
                    for lesson in chapter["lessons"] for resource_id in lesson.get("videos", [])]
            operand = "(" + ",".join("'" + value + "'::uuid" for value in identities) + ")" if identities else "(NULL::uuid)"
            checks[table] = (table, "id IN " + operand)
        group("relational_manifest_rows", checks)
        query = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT json_build_object(" + ",".join(selected) + "); COMMIT;\n"
        actual = json.loads(self.psql(query))
        for table, count in actual["relational_manifest_rows"].items():
            expected = len(payload[table])
            if table == "learning_materials":
                expected += sum(len(lesson.get("videos", [])) for course in catalogue["courses"]
                                for chapter in course["chapters"] for lesson in chapter["lessons"])
            if count != expected:
                raise Refused("Actual relational inventory count differs from manifest: " + table)
        floors = {"enrollments": 180, "graded_quiz_attempts": 150, "assignment_submissions": 30,
                  "discussion_posts_and_replies": 60, "content_reports": 10}
        for key, floor in floors.items():
            if actual["runtime"][key] < floor:
                raise Refused("Actual application-produced activity is below the SD05 floor: " + key)
        floors = {"published_courses": 20, "hidden_courses": 4, "adaptive_enabled_courses": 8,
            "nonadaptive_published_courses": 12, "published_lessons": 160, "text_materials": 160,
            "pdf_materials": 16, "video_materials": 24, "learner_accounts": 60, "instructor_accounts": 6}
        for key, floor in floors.items():
            if actual["dimensions"][key] < floor:
                raise Refused("Actual expanded dataset is below the SD05 floor: " + key)
        self.state["phases"]["actual_counts"] = actual
        self.save()

    def verify_baseline(self):
        self.verify_targets()
        expected = self.profile["counts"]
        pairs = []
        for table in expected:
            pairs.extend(["'" + table + "'", "(SELECT count(*) FROM public." + table + ")"])
        actual = json.loads(self.psql("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT json_build_object("
                                     + ",".join(pairs) + "); COMMIT;\n"))
        if actual != expected:
            raise Refused("Actual baseline counts differ from the selected profile; state retained.")
        actor = "baseline/instructor"
        self.get("/api/instructor/courses?page=0&size=20", actor)
        for key in self.profile["accounts"]:
            self.token("baseline/" + key)
        self.state["phases"]["actual_counts"] = actual
        self.save()

    def cleanup(self):
        self.identify_daemon()
        resources = self.state["resources"]
        # Retirement is durable before the first service stop or removal. A failed
        # or interrupted teardown must never leave the installation writable-ready.
        if self.state.get("status") != "cleaned":
            self.state["status"] = "retiring"
            self.save()
        unsettled, invalid, validated, unsettled_starts = [], [], set(), []
        # Ambiguous creations are never inspected by name, adopted or deleted.
        # Independently known writers can still be positively validated and stopped.
        for role, record in resources.items():
            if not record.get("id"):
                unsettled.append(role)
                continue
            if record.get("state") == "deleting":
                try:
                    probe = subprocess.run(["docker", "inspect", "--type", record["kind"], record["id"]],
                        env=self.docker_env(), stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30, check=False)
                except (subprocess.TimeoutExpired, OSError):
                    invalid.append(role)
                    continue
                network_absent = (record["kind"] == "network" and re.fullmatch(r"[0-9a-f]{64}", record["id"])
                    and probe.stderr.strip() == b"Error response from daemon: network "
                    + record["id"].encode("ascii") + b" not found")
                if probe.returncode and (b"No such object" in probe.stderr or b"No such container" in probe.stderr
                                         or b"No such network" in probe.stderr or network_absent):
                    # Acknowledged absence on the same pinned daemon settles this exact deletion.
                    record["state"] = "removed"
                    self.save()
                    continue
            if record.get("state") != "removed":
                if record["kind"] == "container" and record.get("start_state") not in ("not_submitted", "done"):
                    unsettled_starts.append(role)
                try:
                    self.owned(role)
                    validated.add(role)
                except Refused:
                    invalid.append(role)
        shutdown_failed = []
        for role in ("frontend", "backend", "initializer", "storage-verifier"):
            record = resources.get(role)
            if role in validated:
                try:
                    item = self.owned(role)
                    if item["State"]["Running"]:
                        self.docker(["stop", "--time", "30", record["id"]], timeout=60, label="Owned application shutdown")
                    if self.owned(role)["State"]["Running"]:
                        raise Refused("Owned writer did not quiesce.")
                except Refused:
                    # One failed shutdown must not prevent an independently
                    # validated writer from being quiesced. Removal still waits
                    # for every writer and every inventory entry to settle.
                    shutdown_failed.append(role)
        # A late ambiguous storage-verifier creation still blocks deletion, but
        # need not leave positively owned backing services running. First settle
        # the known application writers; never stop a mismatched backing service.
        writers_unresolved = shutdown_failed or unsettled_starts or any(
            role in unsettled or role in invalid for role in ("frontend", "backend", "initializer"))
        if not writers_unresolved:
            for role in ("smtp", "minio", "postgres"):
                if role in validated:
                    try:
                        item = self.owned(role)
                        if item["State"]["Running"]:
                            self.docker(["stop", "--time", "30", resources[role]["id"]],
                                        timeout=60, label="Owned backing service shutdown")
                        if self.owned(role)["State"]["Running"]:
                            raise Refused("Owned backing service did not quiesce.")
                    except Refused:
                        shutdown_failed.append(role)
        if unsettled or invalid or shutdown_failed or unsettled_starts:
            raise Refused("Installation retired; resource removal refused because creation, ownership, start outcome or writer shutdown "
                          "is unresolved. Reconcile and retry cleanup; no resources were adopted or removed.")
        # Every remaining inventory entry is positively owned before any removal.
        for role in ("frontend", "backend", "initializer", "storage-verifier", "smtp", "minio", "postgres"):
            record = resources.get(role)
            if not record or record.get("state") == "removed":
                continue
            item = self.owned(role)
            if item["State"]["Running"]:
                self.docker(["stop", "--time", "30", record["id"]], timeout=60)
            record["state"] = "deleting"
            self.save()
            self.docker(["rm", "-v", record["id"]], label="Owned container cleanup")
            record["state"] = "removed"
            self.save()
        if "network" in resources and resources["network"].get("state") != "removed":
            self.owned("network")
            resources["network"]["state"] = "deleting"
            self.save()
            self.docker(["network", "rm", resources["network"]["id"]], label="Owned network cleanup")
            resources["network"]["state"] = "removed"
        self.state["status"] = "cleaned"
        self.save()
        print("SD05 owned containers, anonymous volumes and network removed; private custody retained.")






def main(argv=None):
    parser = argparse.ArgumentParser(description="Owned disposable sample-data management; no external target override.")
    parser.add_argument("action", choices=("list", "validate", "provision", "status", "credential", "cleanup"))
    parser.add_argument("account", nargs="?")
    parser.add_argument("--profile", choices=("interim-v1", "final-v1", "expanded-v1"), default="expanded-v1")
    parser.add_argument("--state-dir", type=Path)
    args = parser.parse_args(argv)
    if args.action == "list":
        print(json.dumps([load_profile(name) for name in ("interim-v1", "final-v1", "expanded-v1")], indent=2))
        return
    # Pure admission precedes local custody, lock creation and daemon/API contact.
    data = validate_profile(args.profile) if args.action in ("validate", "provision") else None
    if args.action == "validate":
        print(json.dumps({"profile": args.profile, "status": "VALID", "seeds": len(data[0]["seeds"]),
                          "resources": len(data[3])}, indent=2))
        return
    default = DEFAULT_STATE if args.profile == "expanded-v1" else REPO.parent / ("codemastery-" + args.profile + "-state")
    state_dir = secure_directory(args.state_dir or default)
    with exclusive(state_dir):
        task = Provisioner(state_dir, args.profile, admitted_profile=data[0] if data else None)
        if args.action in ("provision", "credential"):
            task.require_active()
        if args.action == "credential":
            if task.credentials is None:
                raise Refused("No prepared local credentials exist.")
            mapping = task.credentials.get("accounts", {})
            account = args.account
            if account not in mapping:
                account = next((key for key, email in mapping.items() if email == args.account), None)
            if account is None:
                raise Refused("Choose a known account key or canonical email.")
            display_credential(mapping[account], password(task.credentials["root"], account))
            return
        if args.action == "status":
            if task.state is None:
                print("No owned stack has been provisioned.")
            else:
                print(json.dumps({"profile": args.profile, **{key: task.state.get(key)
                    for key in ("status", "run", "api", "frontend", "phases")}}, indent=2))
            return
        if args.action == "cleanup" and task.state is None:
            raise Refused("No recorded owned target exists; no daemon or resources were touched.")
        if args.action == "cleanup":
            task.identify_daemon()
            task.cleanup()
            return
        _, catalogue, questions, resources = data
        start = time.monotonic()
        # Reconcile a retained Admin probe on the existing stack before any
        # container can be restarted or its listener republished. Full target and
        # retained-input guards still precede restoration writes; their refusal
        # must not prevent containment of independently owned applications.
        preloaded = False
        try:
            task.identify_daemon()
            if args.profile == "expanded-v1" and task.admin_probe_unsettled():
                if any(record["kind"] == "container" and record.get("start_state") not in ("not_submitted", "done")
                       for record in task.state["resources"].values()):
                    raise Refused("Admin recovery retains an unsettled container start; reconcile manually.")
                task.load(catalogue, questions, resources)
                preloaded = True
        except (Refused, OSError, KeyboardInterrupt):
            if (task.state is not None and args.profile == "expanded-v1"
                    and task.state.get("status") != "retiring" and task.admin_probe_unsettled()):
                task.retire_admin_recovery()
            raise
        task.prepare_stack()
        if not preloaded:
            task.load(catalogue, questions, resources)
        if args.profile == "expanded-v1":
            task.activities(catalogue, questions, resources)
            task.verify_counts(catalogue, questions, resources)
        else:
            if args.profile == "final-v1":
                task.upload_baseline_pdf()
                task.verify_objects()
            task.verify_baseline()
        task.state["status"] = "ready"
        task.state["phases"]["duration_seconds"] = round(time.monotonic() - start, 3)
        task.save()
        print(json.dumps({"profile": args.profile, "status": "ready", "frontend": task.state["frontend"],
                          "api": task.state["api"], "phases": task.state["phases"]}, indent=2))


def cli():
    try:
        main()
    except (Refused, KeyboardInterrupt) as failure:
        print("Sample data: " + (str(failure) if isinstance(failure, Refused) else
              "Interrupted; resources and unknown mutation outcomes retained."), file=sys.stderr)
        return 2
    except Exception:
        print("Sample data failed; resources and private state retained. Sensitive diagnostics withheld.", file=sys.stderr)
        return 2
    return 0
