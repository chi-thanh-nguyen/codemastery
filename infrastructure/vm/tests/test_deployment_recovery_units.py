#!/usr/bin/env python3
"""Unit tests for the ADR017 SSH deployment and recovery tooling (stdlib unittest).

Run from the repository root:  python3 -m unittest -v infrastructure/vm/tests/test_deployment_recovery_units.py
Cryptographic cases need OpenSSL 3 (`openssl` on Ubuntu, or CODEMASTERY_OPENSSL on macOS);
they are skipped, and say so, when only LibreSSL is available.
"""
import base64
import copy
from contextlib import ExitStack, contextmanager
from pathlib import Path
import datetime
import hashlib
import http.server
import io
import inspect
import json
import os
import re
import shlex
import shutil
import signal
import ssl
import subprocess
import sys
import tarfile
import tempfile
import textwrap
import threading
import time
import unittest
from unittest import mock
from types import SimpleNamespace

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "infrastructure", "vm", "host"))
sys.path.insert(0, os.path.join(ROOT, "infrastructure", "vm", "cd"))
import cd  # noqa: E402
import ops  # noqa: E402
import recovery  # noqa: E402
import authorize  # noqa: E402
import release as rel  # noqa: E402  (cd.py puts infrastructure/release on the path)

MIGRATIONS = os.path.join(ROOT, "backend", "src", "main", "resources", "db", "migration")
# Flyway checksums recorded by the deployed preview's flyway_schema_history (read-only VM
# inventory, 23 November 2026): the computation must reproduce Flyway exactly.
VM_HISTORY = [("001", "create auth schema", -1213883831), ("002", "create course learning schema", -1362911002),
              ("003", "create skill graph schema", -358699017), ("004", "create assessment schema", -535553374),
              ("005", "create mastery and recommendation schema", 597291802),
              ("006", "create interaction and audit schema", 1554721998)]
R4_SNIPPET = "SELECT CASE WHEN count(*) = ${version} - 1\n"
ROWS = [{"relation": "enrollments", "column": "last_visited_at", "version": 9}]
CURRENT_ROWS = ROWS + [
    {"relation": "notifications", "column": "destination_kind", "version": 10},
    {"relation": "notifications", "column": "destination_course_id", "version": 10},
    {"relation": "notifications", "column": "destination_resource_id", "version": 10},
    {"relation": "notifications", "column": "destination_quiz_id", "version": 11},
    {"relation": "notifications", "column": "notification_type", "version": 13},
]


def have_openssl3():
    try:
        recovery.openssl_bin()
        return True
    except recovery.RecoveryError:
        return False


OPENSSL3 = have_openssl3()


def history(n=6, **change):
    out = [{"version": v, "description": d, "checksum": c, "success": True} for v, d, c in VM_HISTORY[:n]]
    return out


def release_inventory():
    out = []
    for name in sorted(os.listdir(MIGRATIONS)):
        with open(os.path.join(MIGRATIONS, name), "rb") as f:
            out.append({"file": name, "sha256": hashlib.sha256(f.read()).hexdigest(),
                        "version": int(name[1:4])})
    return {"compatibility": {"migrations": {"inventory": out}}}


class FixtureResourceNames(unittest.TestCase):
    def test_use_the_decimal_checksum_field_for_docker_resource_names(self):
        for script, variable, prefix in (
            ("test-ssh-deployment-gates.sh", "name", "cm-sshgate-"),
            ("test-recovery-roundtrip.sh", "project", "cmrt"),
        ):
            with open(os.path.join(ROOT, "infrastructure", "vm", "tests", script)) as source:
                assignment = next(line for line in source if line.startswith(f"{variable}="))
            for checksum in ("0", "3012082", "4294967295"):
                with self.subTest(script=script, checksum=checksum):
                    result = subprocess.check_output(
                        ["bash", "-ec",
                         'checksum="$1"; cksum() { cat >/dev/null; printf "%s 16\\n" "$checksum"; }; '
                         + assignment + f'printf "%s" "${variable}"', "_", checksum],
                        text=True,
                    )
                    self.assertEqual(result, prefix + checksum)


class SshFixtureBuildDiagnostics(unittest.TestCase):
    def run_fixture(self, build_status, failure=""):
        with tempfile.TemporaryDirectory() as temp:
            calls = os.path.join(temp, "calls")
            stdin = os.path.join(temp, "Dockerfile")
            scratch = os.path.join(temp, "scratch")
            os.mkdir(scratch, 0o700)
            docker = os.path.join(temp, "docker")
            with open(docker, "w") as stub:
                stub.write(f"#!{sys.executable}\n" + '''
import json, os, sys
args = sys.argv[1:]
with open(os.environ["FIXTURE_CALLS"], "a") as log:
    log.write(json.dumps(args) + "\\n")
if args[0] == "build":
    with open(os.environ["FIXTURE_STDIN"], "w") as source:
        source.write(sys.stdin.read())
    print("build stdout witness")
    print("APT diagnostic witness", file=sys.stderr)
    sys.exit(int(os.environ["FIXTURE_BUILD_STATUS"]))
if args[0] == "run":
    sys.exit(23)  # Deliberate stop before contacting a Docker daemon.
if args[0] == "rm" or args[:2] == ["image", "rm"]:
    sys.exit(0)
sys.exit(97)  # Unexpected Docker operations must never silently succeed.
''')
            os.chmod(docker, 0o700)
            if failure in ("read_log", "remove_work"):
                command = "cat" if failure == "read_log" else "rm"
                with open(os.path.join(temp, command), "w") as stub:
                    stub.write("#!/bin/sh\nexit 74\n")
                os.chmod(os.path.join(temp, command), 0o700)
            script = "infrastructure/vm/tests/test-ssh-deployment-gates.sh"
            command = (["bash", "-c", 'exec 2>&-; exec bash "$1"', "_", script]
                       if failure == "closed_stderr" else ["bash", script])
            result = subprocess.run(
                command, cwd=ROOT, capture_output=True, text=True, timeout=10,
                env={**os.environ, "PATH": temp + os.pathsep + os.environ["PATH"],
                     "TMPDIR": scratch, "FIXTURE_CALLS": calls, "FIXTURE_STDIN": stdin,
                     "FIXTURE_BUILD_STATUS": str(build_status)},
            )
            with open(calls) as log:
                commands = [json.loads(line) for line in log]
            with open(stdin) as source:
                dockerfile = source.read()
            self.assertTrue(dockerfile.startswith("FROM ubuntu:24.04\nRUN "))
            self.assertTrue(dockerfile.endswith('CMD ["/usr/sbin/sshd", "-D", "-e"]\n'))
            image = commands[0][3]
            name = image.split(":", 1)[1]
            expected = [["build", "--progress=plain", "-t", image, "-"]]
            if build_status == 0:
                expected.append(["run", "-d", "--name", name, "-p", "127.0.0.1::2222", image,
                                 "sh", "-c", "ssh-keygen -A >/dev/null && exec /usr/sbin/sshd -D -e"])
            expected.extend([["rm", "-f", name], ["image", "rm", image]])
            self.assertEqual(commands, expected)
            if failure != "remove_work":
                self.assertEqual(os.listdir(scratch), [])
            return result

    def test_failed_build_keeps_diagnostics_and_status_and_never_starts_ssh(self):
        for status in (1, 42, 100, 125):
            with self.subTest(status=status):
                result = self.run_fixture(status)
                self.assertEqual(result.returncode, status)
                self.assertIn(f"SSH fixture image build failed (exit {status})", result.stderr)
                self.assertIn("build stdout witness", result.stderr)
                self.assertIn("APT diagnostic witness", result.stderr)

    def test_successful_build_stays_quiet_and_continues_to_container_start(self):
        result = self.run_fixture(0)
        self.assertEqual(result.returncode, 23)
        self.assertNotIn("build stdout witness", result.stdout + result.stderr)
        self.assertNotIn("APT diagnostic witness", result.stdout + result.stderr)

    def test_diagnostic_errors_preserve_build_status(self):
        for failure in ("read_log", "closed_stderr"):
            with self.subTest(failure=failure):
                self.assertEqual(self.run_fixture(42, failure).returncode, 42)

    def test_cleanup_error_preserves_existing_failure(self):
        self.assertEqual(self.run_fixture(42, "remove_work").returncode, 42)


class FlywayAndCompatibility(unittest.TestCase):
    def setUp(self):
        self.migrations = ops.release_migrations(release_inventory(), ROOT)

    def test_checksums_match_the_deployed_flyway_history(self):
        for (version, description, checksum), m in zip(VM_HISTORY, self.migrations):
            self.assertEqual(m["checksum"], checksum, m["file"])
            self.assertEqual(m["description"], description)

    def test_checksum_ignores_line_endings_and_bom(self):
        self.assertEqual(ops.flyway_checksum(b"a\nb\n"), ops.flyway_checksum(b"\xef\xbb\xbfa\r\nb"))
        self.assertNotEqual(ops.flyway_checksum(b"a\nb"), ops.flyway_checksum(b"a\nc"))

    def test_v006_to_current_with_prefix_rule_is_an_upgrade(self):
        r = ops.compatibility(history(), {"enrollments.last_visited_at": False}, self.migrations, "prefix", ROWS, True)
        self.assertEqual(r["state"], "UPGRADE", r)
        self.assertEqual(r["applied"], 6)
        self.assertEqual(r["pending"][0], 7)

    def test_v006_with_the_r4_exact_rule_is_blocked_before_any_change(self):
        r = ops.compatibility(history(), {"enrollments.last_visited_at": False}, self.migrations, "exact", ROWS, True)
        self.assertEqual(r["state"], "BLOCKED")
        self.assertIn("CT17-P6 r4", " ".join(r["blocked"]))

    def test_exact_rule_accepts_only_the_direct_predecessor(self):
        h = history(6) + [{"version": "%03d" % m["version"], "description": m["description"], "checksum": m["checksum"],
                           "success": True} for m in self.migrations[6:8]]
        r = ops.compatibility(h, {"enrollments.last_visited_at": False}, self.migrations, "exact", ROWS, True)
        self.assertEqual(r["state"], "UPGRADE", r)

    def test_checksum_mismatch_failed_and_gapped_history_are_blocked(self):
        h = history()
        h[2]["checksum"] += 1
        self.assertIn("checksum", " ".join(ops.compatibility(h, {}, self.migrations, "prefix", ROWS, True)["blocked"]))
        h = history()
        h[5]["success"] = False
        self.assertIn("failed", " ".join(ops.compatibility(h, {}, self.migrations, "prefix", ROWS, True)["blocked"]))
        h = history()
        del h[3]
        self.assertIn("prefix", " ".join(ops.compatibility(h, {}, self.migrations, "prefix", ROWS, True)["blocked"]))
        h = history()
        h[1]["description"] = "renamed"
        self.assertIn("description", " ".join(ops.compatibility(h, {}, self.migrations, "prefix", ROWS, True)["blocked"]))
        h = history() + [{"version": None, "description": "r", "checksum": 1, "success": True}]
        self.assertEqual(ops.compatibility(h, {}, self.migrations, "prefix", ROWS, True)["state"], "BLOCKED")

    def test_target_ahead_of_the_release_refuses_image_only_rollback(self):
        older = self.migrations[:6]
        full = [{"version": "%03d" % m["version"], "description": m["description"], "checksum": m["checksum"],
                 "success": True} for m in self.migrations]
        r = ops.compatibility(full, {"enrollments.last_visited_at": True}, older, "prefix", [], True)
        self.assertEqual(r["state"], "BLOCKED")
        self.assertIn("rollback", " ".join(r["blocked"]))

    def test_current_fresh_unknown_and_drift(self):
        full = [{"version": "%03d" % m["version"], "description": m["description"], "checksum": m["checksum"],
                 "success": True} for m in self.migrations]
        self.assertEqual(ops.compatibility(full, {"enrollments.last_visited_at": True}, self.migrations, "prefix", ROWS,
                                           True)["state"], "CURRENT")
        self.assertEqual(ops.compatibility(None, {}, self.migrations, "prefix", ROWS, False)["state"], "FRESH")
        self.assertEqual(ops.compatibility(None, {}, self.migrations, "prefix", ROWS, True)["state"], "BLOCKED")
        drift = ops.compatibility(history(), {"enrollments.last_visited_at": True}, self.migrations, "prefix", ROWS, True)
        self.assertIn("drift", " ".join(drift["blocked"]))
        unknown = ops.compatibility(history(), {"enrollments.last_visited_at": False}, self.migrations, "unknown", ROWS,
                                    True)
        self.assertEqual(unknown["state"], "BLOCKED")

    def test_deferral_rule_detection(self):
        with open(os.path.join(ROOT, "infrastructure", "vm", "deploy.sh")) as f:
            rule, rows = ops.deferral_rule(f.read())
        self.assertEqual(rule, "prefix")
        self.assertEqual(rows, CURRENT_ROWS)
        legacy = "RUNTIME_MIGRATION_ADDED_COLUMNS='\nenrollments              last_visited_at  9\n'\n" + R4_SNIPPET
        self.assertEqual(ops.deferral_rule(legacy), ("exact", ROWS))
        self.assertEqual(ops.deferral_rule("nothing here")[0], "none")

    def test_notification_cutover_prefixes_and_old_release_rollback(self):
        older = self.migrations[:9]
        for version in (9, 10, 11, 12, 13):
            with self.subTest(version=version):
                observed = [{"version": "%03d" % m["version"], "description": m["description"],
                             "checksum": m["checksum"], "success": True} for m in self.migrations[:version]]
                columns = {"%s.%s" % (row["relation"], row["column"]): row["version"] <= version
                           for row in CURRENT_ROWS}
                current = ops.compatibility(observed, columns, self.migrations, "prefix", CURRENT_ROWS, True)
                self.assertEqual(current["state"], "CURRENT" if version == len(self.migrations) else "UPGRADE", current)
                previous = ops.compatibility(observed, columns, older, "prefix", ROWS, True)
                self.assertEqual(previous["state"], "CURRENT" if version == 9 else "BLOCKED", previous)
                if version > 9:
                    self.assertIn("image-only rollback", " ".join(previous["blocked"]))

    def test_release_migrations_refuses_substituted_or_extra_files(self):
        inv = release_inventory()
        inv["compatibility"]["migrations"]["inventory"][0]["sha256"] = "0" * 64
        with self.assertRaises(recovery.RecoveryError):
            ops.release_migrations(inv, ROOT)
        inv = release_inventory()
        inv["compatibility"]["migrations"]["inventory"].pop()
        with self.assertRaises(recovery.RecoveryError):
            ops.release_migrations(inv, ROOT)


class Staging(unittest.TestCase):
    def test_stage_release_accepts_the_real_release_file_map(self):
        # release.py maps every package file except release.json and SHA256SUMS; staging
        # must accept such a package and still refuse a substituted file.
        with tempfile.TemporaryDirectory() as d, mock.patch.object(ops, "STATE", d):
            pkg = os.path.join(d, "incoming")
            os.mkdir(pkg)
            archive = "codemastery-release-v9.9.9-linux-amd64.tar"
            for name in ("expected-images.containerd.txt", "expected-images.graphdriver.txt", "admission.json",
                         "mc-source.tar.gz", archive):
                with open(os.path.join(pkg, name), "w") as f:
                    f.write(name)
            files = rel.file_map(pkg, {"release.json", "SHA256SUMS"})
            release = {"schema": "codemastery.release/v1", "version": "v9.9.9", "source_revision": "a" * 40,
                       "source_tree": "b" * 40, "files": files,
                       "archive": {"name": archive, "sha256": files[archive], "size": len(archive)}}
            with open(os.path.join(pkg, "release.json"), "w") as f:
                json.dump(release, f)
            with open(os.path.join(pkg, "SHA256SUMS"), "w") as f:
                f.write("0" * 64 + "  release.json\n")
            release_sha = ops.sha256(os.path.join(pkg, "release.json"))
            _, target = ops.stage_release("v9.9.9", release_sha, full=True)
            self.assertNotIn("SHA256SUMS", os.listdir(target))
            self.assertIn(archive, os.listdir(target))
            os.chmod(os.path.join(pkg, "admission.json"), 0o600)
            with open(os.path.join(pkg, "admission.json"), "w") as f:
                f.write("substituted")
            shutil.rmtree(target, ignore_errors=True)
            with self.assertRaises(recovery.RecoveryError):
                ops.stage_release("v9.9.9", release_sha, full=False)

    def test_running_ops_leaves_the_installed_tooling_tree_unchanged(self):
        # install-tooling re-verifies the installed tree's git tree ID on every operation.
        with tempfile.TemporaryDirectory() as d:
            host = os.path.join(d, "host")
            shutil.copytree(os.path.join(ROOT, "infrastructure", "vm", "host"), host,
                            ignore=shutil.ignore_patterns("__pycache__"))
            # Some interpreters (e.g. Apple's) default to not writing bytecode; force the default
            # of the VM's /usr/bin/python3 before ops.py runs.
            code = ("import runpy, sys; sys.dont_write_bytecode = False; sys.argv = [sys.argv[1], '--help']; "
                    "runpy.run_path(sys.argv[0], run_name='__main__')")
            subprocess.run([sys.executable, "-I", "-c", code, os.path.join(host, "ops.py")],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            self.assertEqual([], [r for r, dirs, _ in os.walk(host) if "__pycache__" in dirs])

    def test_relative_symlink_chain_cannot_escape_before_tree_check(self):
        a, b, c = tarfile.TarInfo("a"), tarfile.TarInfo("b"), tarfile.TarInfo("b/escaped")
        a.type, a.linkname = tarfile.SYMTYPE, "."
        b.type, b.linkname = tarfile.SYMTYPE, "a/.."
        c.size = 1
        with tempfile.TemporaryDirectory() as d:
            dest, archive = os.path.join(d, "tree"), os.path.join(d, "archive.tar")
            os.mkdir(dest)
            with open(archive, "wb") as f:
                f.write(self._tar([(a, None), (b, None), (c, b"x")]))
            with self.assertRaises(recovery.RecoveryError):
                ops.safe_extract(archive, dest)
            self.assertFalse(os.path.exists(os.path.join(d, "escaped")))

    def test_git_tree_matches_git_for_an_archive_of_head(self):
        try:
            head_tree = subprocess.run(["git", "-C", ROOT, "rev-parse", "HEAD^{tree}"], check=True,
                                       stdout=subprocess.PIPE).stdout.decode().strip()
            dirty = subprocess.run(["git", "-C", ROOT, "status", "--porcelain"], stdout=subprocess.PIPE).stdout
        except (OSError, subprocess.CalledProcessError):
            self.skipTest("no git checkout")
        with tempfile.TemporaryDirectory() as d:
            tar = os.path.join(d, "src.tar")
            subprocess.run(["git", "-C", ROOT, "archive", "--format=tar", "-o", tar, "HEAD"], check=True)
            dest = os.path.join(d, "x")
            os.mkdir(dest)
            ops.safe_extract(tar, dest)
            self.assertEqual(ops.git_tree(dest), head_tree)
            with open(os.path.join(dest, "README.md"), "a") as f:
                f.write("x")
            self.assertNotEqual(ops.git_tree(dest), head_tree)
        del dirty

    def _tar(self, members):
        buf = io.BytesIO()
        with tarfile.open(fileobj=buf, mode="w") as t:
            for info, data in members:
                t.addfile(info, io.BytesIO(data) if data is not None else None)
        return buf.getvalue()

    def test_safe_extract_refuses_unsafe_members(self):
        cases = []
        a = tarfile.TarInfo("../escape")
        a.size = 1
        cases.append([(a, b"x")])
        b = tarfile.TarInfo("link")
        b.type, b.linkname = tarfile.SYMTYPE, "/etc/passwd"
        cases.append([(b, None)])
        c = tarfile.TarInfo("dev")
        c.type = tarfile.CHRTYPE
        cases.append([(c, None)])
        d = tarfile.TarInfo("up")
        d.type, d.linkname = tarfile.SYMTYPE, "../../x"
        cases.append([(d, None)])
        for members in cases:
            with tempfile.TemporaryDirectory() as tmp:
                path = os.path.join(tmp, "t.tar")
                with open(path, "wb") as f:
                    f.write(self._tar(members))
                with self.assertRaises(recovery.RecoveryError):
                    ops.safe_extract(path, tmp)

    def test_context_roundtrip_and_refusals(self):
        dispatch = {"run_url": "https://github.com/x/y/actions/runs/1", "request": {"operation": "deploy"},
                    "dispatched_by": {"login": "chi-thanh-nguyen", "id": 212181152}}
        approval = {"approved_by": {"login": "chi-thanh-nguyen", "id": 212181152}}
        ctx, blob = cd.build_context(dispatch, approval, "LEADER-EXPOSURE-1", "NSG-RULESET-1", {"open_ports": [443]})
        self.assertEqual(ops.decode_context(blob), ctx)
        self.assertIn("open 443", ctx["packet_filter_verification"])
        with self.assertRaises(rel.Refused):
            cd.build_context(dispatch, approval, "", "NSG")
        bad = base64.urlsafe_b64encode(json.dumps(dict(ctx, authorization="a\nb")).encode()).decode()
        with self.assertRaises(recovery.RecoveryError):
            ops.decode_context(bad)


class TLSRenewalRegression(unittest.TestCase):
    def test_real_pair_replacement_and_partial_rename_rollback(self):
        for fail_chain_rename in (False, True):
            with self.subTest(fail_chain_rename=fail_chain_rename), tempfile.TemporaryDirectory() as d:
                cfg = {"acme_home": d, "origin": "https://codemastery.app", "stop_timeout": 1,
                       "wait_timeout": 1, "tls_backup_root": d, "tls_dir": d}
                for name, value in (("acme.sh", ""), ("fullchain.pem", "old-chain"), ("privkey.pem", "old-key"),
                                    ("issued-chain", "new-chain"), ("issued-key", "new-key")):
                    with open(os.path.join(d, name), "w") as f:
                        f.write(value)
                issued = Path(d, "issued")
                issued.mkdir(mode=0o700)
                recovery.write_private(str(issued / "fullchain.pem"), b"new-chain")
                recovery.write_private(str(issued / "privkey.pem"), b"new-key")
                copyfile, rename = shutil.copyfile, os.rename
                def copy(src, dst, **kw):
                    if src == "/etc/codemastery/renewal-staging/fullchain.pem": src = os.path.join(d, "issued-chain")
                    if src == "/etc/codemastery/renewal-staging/privkey.pem": src = os.path.join(d, "issued-key")
                    return copyfile(src, dst, **kw)
                def replace(src, dst):
                    if fail_chain_rename and src == os.path.join(d, "fullchain.pem.new"):
                        raise OSError("injected pair-replacement interruption")
                    return rename(src, dst)
                def leaf(path):
                    with open(path) as f: return {"sha256": f.read()}
                with mock.patch.multiple(ops, STATE=d, TLS_STAGING=str(issued), config=mock.Mock(return_value=cfg),
                                         tls_status=mock.Mock(return_value={"renewal_due": True, "installed": {"sha256": "old-chain"}})), \
                        mock.patch.object(ops, "Lock"), mock.patch.object(ops.recovery, "Docker") as docker, \
                        mock.patch.object(ops, "run"), mock.patch.object(ops.subprocess, "run") as acme, \
                        mock.patch.object(ops, "validate_pair"), mock.patch.object(ops.recovery, "_wait"), \
                        mock.patch.object(ops, "frontend_exec", return_value=(0, "")), \
                        mock.patch.object(ops, "served_certificate", side_effect=lambda *a: leaf(os.path.join(d, "fullchain.pem"))), \
                        mock.patch.object(ops, "file_leaf", side_effect=leaf), mock.patch.object(ops.os, "chown"), \
                        mock.patch.object(ops.shutil, "copyfile", side_effect=copy), \
                        mock.patch.object(ops.os, "rename", side_effect=replace), \
                        mock.patch.object(ops, "emit", side_effect=lambda x: x):
                    docker.return_value.project_containers.return_value = {"frontend": "fe"}
                    docker.return_value.state.return_value = {"Running": True}
                    acme.return_value.returncode = 0
                    if fail_chain_rename:
                        with self.assertRaises(recovery.RecoveryError):
                            ops.op_tls_renew(SimpleNamespace(staging=False, force=True))
                    else:
                        self.assertEqual(ops.op_tls_renew(SimpleNamespace(staging=False, force=False))["result"], "RENEWED")
                        argv = acme.call_args[0][0]
                        self.assertEqual(argv[argv.index("--renew"):], ["--renew", "-d", "codemastery.app", "--ecc",
                                                                       "--server", "letsencrypt", "--force"])
                for name, suffix in (("fullchain.pem", "chain"), ("privkey.pem", "key")):
                    with open(os.path.join(d, name)) as f:
                        self.assertEqual(f.read(), ("old-" if fail_chain_rename else "new-") + suffix)

    def test_staging_must_verify_restarted_frontend(self):
        with tempfile.TemporaryDirectory() as d:
            cfg = {"acme_home": d, "origin": "https://codemastery.app", "stop_timeout": 1,
                   "wait_timeout": 1, "tls_backup_root": d, "tls_dir": d}
            open(os.path.join(d, "acme.sh"), "w").close()
            with mock.patch.object(ops, "config", return_value=cfg), \
                    mock.patch.object(ops, "tls_status", return_value={"renewal_due": True}), \
                    mock.patch.object(ops, "Lock"), mock.patch.object(ops.recovery, "Docker") as docker, \
                    mock.patch.object(ops, "run"), mock.patch.object(ops.subprocess, "run") as acme, \
                    mock.patch.object(ops, "validate_pair"), mock.patch.object(ops, "emit"), \
                    mock.patch.object(ops.recovery, "_wait", side_effect=recovery.RecoveryError("frontend not healthy")):
                docker.return_value.project_containers.return_value = {"frontend": "fe"}
                docker.return_value.state.return_value = {"Running": True}
                acme.return_value.returncode = 0
                with self.assertRaises(recovery.RecoveryError):
                    ops.op_tls_renew(SimpleNamespace(staging=True, force=False))

    def test_staging_success_requires_health_nginx_and_served_readback(self):
        with tempfile.TemporaryDirectory() as d:
            cfg = {"acme_home": d, "origin": "https://codemastery.app", "stop_timeout": 1,
                   "wait_timeout": 1, "tls_backup_root": d, "tls_dir": d}
            open(os.path.join(d, "acme.sh"), "w").close()
            with mock.patch.object(ops, "config", return_value=cfg), \
                    mock.patch.object(ops, "tls_status", return_value={"renewal_due": True}), \
                    mock.patch.object(ops, "Lock"), mock.patch.object(ops.recovery, "Docker") as docker, \
                    mock.patch.object(ops, "run"), mock.patch.object(ops.subprocess, "run") as acme, \
                    mock.patch.object(ops, "validate_pair"), mock.patch.object(ops.recovery, "_wait") as health, \
                    mock.patch.object(ops, "frontend_exec", return_value=(0, "")) as nginx, \
                    mock.patch.object(ops, "served_certificate", return_value={"sha256": "old"}) as served, \
                    mock.patch.object(ops, "file_leaf", return_value={"sha256": "old"}), \
                    mock.patch.object(ops, "emit", side_effect=lambda x: x):
                docker.return_value.project_containers.return_value = {"frontend": "fe"}
                docker.return_value.state.return_value = {"Running": True}
                acme.return_value.returncode = 0
                result = ops.op_tls_renew(SimpleNamespace(staging=True, force=False))
                self.assertEqual(result["result"], "STAGING_CHALLENGE_PASS")
                health.assert_called_once()
                nginx.assert_called_once()
                served.assert_called_once()
                acme.return_value.returncode = 1
                with self.assertRaises(recovery.RecoveryError):
                    ops.op_tls_renew(SimpleNamespace(staging=True, force=False))
                self.assertEqual(health.call_count, 2)  # challenge failure still restores/verifies ingress
                def stop_unknown(argv, **kw):
                    if argv[1] == "stop":
                        raise recovery.RecoveryError("stop outcome unknown")
                    return SimpleNamespace(returncode=0)
                ops.run.side_effect = stop_unknown
                with self.assertRaises(recovery.RecoveryError):
                    ops.op_tls_renew(SimpleNamespace(staging=True, force=False))
                self.assertEqual(health.call_count, 3)  # even a failed stop may have stopped the ingress


class TLSPendingRenewal(unittest.TestCase):
    @contextmanager
    def renewal(self, directory):
        cfg = {"acme_home": directory, "origin": "https://codemastery.app", "stop_timeout": 1,
               "wait_timeout": 1, "tls_backup_root": directory, "tls_dir": directory}
        staging = Path(directory, "issued")
        staging.mkdir(mode=0o700)
        for name, data in (("acme.sh", b""), ("fullchain.pem", b"old-chain"), ("privkey.pem", b"old-key")):
            recovery.write_private(str(Path(directory, name)), data)
        for name, data in (("fullchain.pem", b"new-chain"), ("privkey.pem", b"new-key")):
            recovery.write_private(str(staging / name), data)
        real_copy = shutil.copyfile
        def copy(src, dst, **kwargs):
            if str(src).startswith("/etc/codemastery/renewal-staging/"):
                src = staging / Path(src).name
            return real_copy(src, dst, **kwargs)
        def leaf(path):
            return {"sha256": hashlib.sha256(Path(path).read_bytes()).hexdigest()}
        installed = leaf(Path(directory, "fullchain.pem"))
        with ExitStack() as stack:
            for name, value in (("config", mock.Mock(return_value=cfg)), ("STATE", directory),
                                ("RUN_DIR", directory), ("FREEZE", str(Path(directory, "freeze"))),
                                ("utc_now", mock.Mock(side_effect=[now() + datetime.timedelta(seconds=i) for i in range(100)])),
                                ("TLS_STAGING", str(staging)), ("tls_status", mock.Mock(return_value={
                                    "renewal_due": True, "installed": installed})),
                                ("run", mock.Mock()), ("validate_pair", mock.Mock()),
                                ("frontend_exec", mock.Mock(return_value=(0, ""))),
                                ("served_certificate", mock.Mock(side_effect=lambda *a: leaf(Path(directory, "fullchain.pem")))),
                                ("file_leaf", mock.Mock(side_effect=leaf)), ("emit", mock.Mock(side_effect=lambda x: x))):
                stack.enter_context(mock.patch.object(ops, name, value, create=True))
            stack.enter_context(mock.patch.object(ops.os, "chown"))
            stack.enter_context(mock.patch.object(ops.shutil, "copyfile", side_effect=copy))
            stack.enter_context(mock.patch.object(ops.recovery, "_wait"))
            docker = stack.enter_context(mock.patch.object(ops.recovery, "Docker"))
            docker.return_value.project_containers.return_value = {"frontend": "fe"}
            docker.return_value.state.return_value = {"Running": True}
            acme = stack.enter_context(mock.patch.object(ops.subprocess, "run"))
            acme.return_value.returncode = 0
            yield cfg, acme

    def test_readback_failure_retry_installs_prior_issuance_without_acme(self):
        with tempfile.TemporaryDirectory() as d, self.renewal(d) as (cfg, acme):
            ops.served_certificate.side_effect = [recovery.RecoveryError("new pair readback failed"),
                                                 {"sha256": ops.file_leaf(Path(d, "fullchain.pem"))["sha256"]}]
            args = SimpleNamespace(force=False, staging=False)
            with self.assertRaisesRegex(recovery.RecoveryError, "readback failed"):
                ops.op_tls_renew(args)
            self.assertEqual(Path(d, "fullchain.pem").read_bytes(), b"old-chain")
            self.assertEqual(Path(d, "privkey.pem").read_bytes(), b"old-key")
            ops.served_certificate.side_effect = lambda *a: ops.file_leaf(Path(d, "fullchain.pem"))
            self.assertEqual(ops.op_tls_renew(args)["result"], "RENEWED")
            self.assertEqual(acme.call_count, 1, "installation retry must not force another production issuance")
            self.assertEqual(Path(d, "fullchain.pem").read_bytes(), b"new-chain")
            self.assertEqual(Path(d, "privkey.pem").read_bytes(), b"new-key")
            self.assertFalse(Path(d, "tls", "pending.json").exists())
            for call in ops.validate_pair.call_args_list:
                self.assertFalse(Path(call.args[1]).exists(), "private snapshot must be removed")

    def make_pending(self, directory, cfg, source="validated-production-acme"):
        path = Path(directory, "tls", "pending.json")
        path.parent.mkdir(mode=0o700, exist_ok=True)
        rec = {"schema": "codemastery-tls-pending/v1", "origin": cfg["origin"], "source": source,
               "previous_leaf": hashlib.sha256(b"old-chain").hexdigest(),
               "issued_leaf": hashlib.sha256(b"new-chain").hexdigest(),
               "fullchain": base64.b64encode(b"new-chain").decode(),
               "private_key": base64.b64encode(b"new-key").decode()}
        recovery.write_private(str(path), recovery.dump_json(rec))
        return path, rec

    def test_invalid_pending_refuses_before_outage_or_issuance(self):
        for defect in ("origin", "source", "previous_leaf", "issued_leaf", "schema", "private_key",
                       "same_leaf", "mode", "parent_mode", "symlink", "hardlink", "fifo", "directory", "validation"):
            with self.subTest(defect=defect), tempfile.TemporaryDirectory() as d, self.renewal(d) as (cfg, acme):
                path, rec = self.make_pending(d, cfg)
                if defect in rec:
                    rec[defect] = "invalid"
                    recovery.write_private(str(path), recovery.dump_json(rec))
                elif defect == "same_leaf":
                    rec["issued_leaf"] = rec["previous_leaf"]
                    recovery.write_private(str(path), recovery.dump_json(rec))
                elif defect == "mode": path.chmod(0o644)
                elif defect == "parent_mode": path.parent.chmod(0o755)
                elif defect == "symlink":
                    path.rename(path.with_suffix(".real"))
                    path.symlink_to(path.with_suffix(".real"))
                elif defect == "hardlink": os.link(path, path.with_suffix(".link"))
                elif defect == "fifo":
                    path.unlink()
                    os.mkfifo(path, 0o600)
                elif defect == "directory":
                    path.unlink()
                    path.mkdir()
                elif defect == "validation": ops.validate_pair.side_effect = recovery.RecoveryError("invalid pair")
                before = len(os.listdir("/dev/fd"))
                with self.assertRaises(recovery.RecoveryError):
                    ops.op_tls_renew(SimpleNamespace(force=True, staging=False))
                self.assertEqual(len(os.listdir("/dev/fd")), before)
                ops.run.assert_not_called()
                acme.assert_not_called()
                self.assertEqual(Path(d, "fullchain.pem").read_bytes(), b"old-chain")
                self.assertEqual(Path(d, "privkey.pem").read_bytes(), b"old-key")

    def test_pending_retry_respects_freeze_lock_and_validates_private_snapshot(self):
        for freeze, lock_busy in ((True, False), (False, True), (False, False)):
            with self.subTest(freeze=freeze, lock_busy=lock_busy), tempfile.TemporaryDirectory() as d, \
                    self.renewal(d) as (cfg, acme):
                path, _ = self.make_pending(d, cfg)
                if freeze: Path(d, "freeze").touch()
                fd = os.open(Path(d, "operations.lock"), os.O_RDWR | os.O_CREAT, 0o600)
                try:
                    if lock_busy: ops.fcntl.flock(fd, ops.fcntl.LOCK_EX | ops.fcntl.LOCK_NB)
                    args = SimpleNamespace(force=True, staging=False)
                    if freeze or lock_busy:
                        with self.assertRaises(recovery.RecoveryError): ops.op_tls_renew(args)
                        ops.run.assert_not_called()
                        ops.validate_pair.assert_not_called()
                        self.assertTrue(path.exists())
                    else:
                        def validate(cfg, chain, key):
                            self.assertEqual(Path(chain).read_bytes(), b"new-chain")
                            self.assertEqual(Path(key).read_bytes(), b"new-key")
                            self.assertEqual(Path(key).stat().st_mode & 0o777, 0o600)
                            self.assertEqual(Path(key).parent.stat().st_mode & 0o777, 0o700)
                            # Neither the saved record nor acme.sh output can
                            # change the private pair used for installation.
                            path.write_text("{}")
                            Path(ops.TLS_STAGING, "privkey.pem").write_bytes(b"substituted-key")
                        ops.validate_pair.side_effect = validate
                        self.assertEqual(ops.op_tls_renew(args)["result"], "RENEWED")
                        self.assertEqual(Path(d, "privkey.pem").read_bytes(), b"new-key")
                    acme.assert_not_called()
                finally:
                    os.close(fd)

    def test_partial_installation_retry_keeps_one_issuance(self):
        with tempfile.TemporaryDirectory() as d, self.renewal(d) as (cfg, acme):
            real_rename = os.rename
            def rename(src, dst):
                if src == str(Path(d, "fullchain.pem.new")): raise OSError("injected chain rename failure")
                return real_rename(src, dst)
            with mock.patch.object(ops.os, "rename", side_effect=rename), self.assertRaises(recovery.RecoveryError):
                ops.op_tls_renew(SimpleNamespace(force=False, staging=False))
            self.assertEqual(Path(d, "privkey.pem").read_bytes(), b"old-key")
            self.assertTrue(Path(d, "tls", "pending.json").exists())
            self.assertFalse(Path(d, "fullchain.pem.new").exists())
            self.assertFalse(Path(d, "privkey.pem.new").exists())
            self.assertEqual(ops.op_tls_renew(SimpleNamespace(force=False, staging=False))["result"], "RENEWED")
            self.assertEqual(acme.call_count, 1)

    def test_unknown_acme_outcome_and_invalid_issued_pair_never_replay(self):
        for failure in ("exit", "timeout", "pair", "key_mode"):
            with self.subTest(failure=failure), tempfile.TemporaryDirectory() as d, self.renewal(d) as (cfg, acme):
                if failure == "exit": acme.return_value.returncode = 1
                if failure == "timeout": acme.side_effect = subprocess.TimeoutExpired("acme", 600)
                if failure == "pair": ops.validate_pair.side_effect = recovery.RecoveryError("untrusted pair")
                if failure == "key_mode": Path(ops.TLS_STAGING, "privkey.pem").chmod(0o644)
                with self.assertRaises(recovery.RecoveryError):
                    ops.op_tls_renew(SimpleNamespace(force=False, staging=False))
                count = acme.call_count
                self.assertEqual(count, 1)
                ops.run.reset_mock()
                with self.assertRaises(recovery.RecoveryError):
                    ops.op_tls_renew(SimpleNamespace(force=True, staging=False))
                self.assertEqual(acme.call_count, count)
                ops.run.assert_not_called()
                self.assertEqual(Path(d, "privkey.pem").read_bytes(), b"old-key")

    def test_interrupted_success_rechecks_pending_even_when_no_longer_due(self):
        with tempfile.TemporaryDirectory() as d, self.renewal(d) as (cfg, acme):
            path, rec = self.make_pending(d, cfg)
            recovery.write_private(str(Path(d, "fullchain.pem")), b"new-chain")
            recovery.write_private(str(Path(d, "privkey.pem")), b"new-key")
            ops.tls_status.return_value = {"renewal_due": False, "installed": {"sha256": rec["issued_leaf"]}}
            with mock.patch.object(ops.shutil, "copyfile", wraps=ops.shutil.copyfile) as copy:
                self.assertEqual(ops.op_tls_renew(SimpleNamespace(force=False, staging=False))["result"], "RENEWED")
                copy.assert_not_called()
            acme.assert_not_called()
            ops.run.assert_not_called()
            ops.frontend_exec.assert_called_once()
            ops.served_certificate.assert_called_once()
            self.assertFalse(path.exists())
            self.assertFalse(list(Path(d).glob("tls-*")))

    def test_installed_pending_failure_keeps_ingress_and_record_untouched(self):
        for defect in ("health", "nginx", "served", "key", "stopped", "sync"):
            with self.subTest(defect=defect), tempfile.TemporaryDirectory() as d, self.renewal(d) as (cfg, acme):
                path, rec = self.make_pending(d, cfg)
                recovery.write_private(str(Path(d, "fullchain.pem")), b"new-chain")
                recovery.write_private(str(Path(d, "privkey.pem")), b"bad-key" if defect == "key" else b"new-key")
                ops.tls_status.return_value = {"renewal_due": False, "installed": {"sha256": rec["issued_leaf"]}}
                if defect == "health": ops.recovery._wait.side_effect = recovery.RecoveryError("unhealthy")
                if defect == "nginx": ops.frontend_exec.return_value = (1, "")
                if defect == "served": ops.served_certificate.side_effect = lambda *a: {"sha256": rec["previous_leaf"]}
                if defect == "stopped": ops.recovery.Docker.return_value.state.return_value = {"Running": False}
                before = path.read_bytes()
                with mock.patch.object(ops, "sync_tls_path", wraps=ops.sync_tls_path) as sync:
                    if defect == "sync": sync.side_effect = OSError("injected completion sync failure")
                    with self.assertRaises(recovery.RecoveryError):
                        ops.op_tls_renew(SimpleNamespace(force=False, staging=False))
                self.assertEqual(path.read_bytes(), before)
                self.assertEqual(Path(d, "fullchain.pem").read_bytes(), b"new-chain")
                ops.run.assert_not_called()
                acme.assert_not_called()

    def test_unsafe_state_directory_refuses_before_outage_without_false_marker(self):
        for defect in ("0755", "0777", "foreign-owner", "unsafe-ancestor"):
            with self.subTest(defect=defect), tempfile.TemporaryDirectory() as d, self.renewal(d) as (cfg, acme):
                directory = Path(d, "tls")
                directory.mkdir(mode=int(defect, 8) if defect in ("0755", "0777") else 0o700)
                if defect == "unsafe-ancestor": Path(d).chmod(0o777)
                real_stat, inode = os.fstat, directory.stat().st_ino
                def fstat(fd):
                    value = real_stat(fd)
                    if defect == "foreign-owner" and value.st_ino == inode:
                        fields = list(value)
                        fields[4] = os.geteuid() + 1
                        return os.stat_result(fields)
                    return value
                with mock.patch.object(ops.os, "fstat", side_effect=fstat):
                    with self.assertRaises(recovery.RecoveryError):
                        ops.op_tls_renew(SimpleNamespace(force=False, staging=False))
                ops.run.assert_not_called()
                acme.assert_not_called()
                self.assertFalse((directory / "pending.json").exists())
                Path(d).chmod(0o700)
                directory.chmod(0o700)
                self.assertEqual(ops.op_tls_renew(SimpleNamespace(force=False, staging=False))["result"], "RENEWED")
                self.assertEqual(acme.call_count, 1)

    def test_pair_durability_precedes_pending_cleanup_and_sync_failure_keeps_retry(self):
        for fail in (None, "fullchain.pem.new", "privkey.pem.new", "directory"):
            with self.subTest(fail=fail), tempfile.TemporaryDirectory() as d, self.renewal(d) as (cfg, acme):
                events, injected = [], []
                real_sync, real_rename, real_unlink = os.fsync, os.rename, os.unlink
                def sync(fd):
                    current = os.fstat(fd)
                    for name in ("fullchain.pem.new", "privkey.pem.new", "directory"):
                        p = Path(d) if name == "directory" else Path(d, name)
                        if p.exists() and (p.stat().st_dev, p.stat().st_ino) == (current.st_dev, current.st_ino):
                            events.append(("sync", name))
                            if name == fail and not injected:
                                injected.append(name)
                                raise OSError("injected durability failure")
                    return real_sync(fd)
                def rename(src, dst):
                    events.append(("rename", Path(src).name))
                    return real_rename(src, dst)
                def unlink(path, **kwargs):
                    if str(path) == str(Path(d, "tls", "pending.json")): events.append(("unlink", "pending"))
                    return real_unlink(path, **kwargs)
                with mock.patch.object(ops.os, "fsync", side_effect=sync), \
                        mock.patch.object(ops.os, "rename", side_effect=rename), \
                        mock.patch.object(ops.os, "unlink", side_effect=unlink):
                    if fail:
                        with self.assertRaises(recovery.RecoveryError):
                            ops.op_tls_renew(SimpleNamespace(force=False, staging=False))
                        self.assertTrue(injected)
                        self.assertTrue(Path(d, "tls", "pending.json").exists())
                        self.assertEqual(Path(d, "fullchain.pem").read_bytes(), b"old-chain")
                        self.assertEqual(Path(d, "privkey.pem").read_bytes(), b"old-key")
                        self.assertNotIn(("unlink", "pending"), events)
                    else:
                        self.assertEqual(ops.op_tls_renew(SimpleNamespace(force=False, staging=False))["result"], "RENEWED")
                        for name in ("fullchain.pem.new", "privkey.pem.new"):
                            self.assertIn(("sync", name), events)
                            self.assertLess(events.index(("sync", name)), events.index(("rename", name)))
                        self.assertLess(events.index(("rename", "fullchain.pem.new")), events.index(("sync", "directory")))
                        self.assertLess(events.index(("sync", "directory")), events.index(("unlink", "pending")))

    def test_staging_cannot_consume_or_replace_production_pending_state(self):
        with tempfile.TemporaryDirectory() as d, self.renewal(d) as (cfg, acme):
            path, _ = self.make_pending(d, cfg)
            before = path.read_bytes()
            self.assertEqual(ops.op_tls_renew(SimpleNamespace(force=False, staging=True))["result"],
                             "STAGING_CHALLENGE_PASS")
            argv = acme.call_args.args[0]
            self.assertEqual(argv[argv.index("--server") + 1], "letsencrypt_test")
            home = argv[argv.index("--home") + 1]
            self.assertNotEqual(home, cfg["acme_home"])
            self.assertFalse(Path(home).exists())
            self.assertEqual(path.read_bytes(), before)
            self.assertEqual(Path(d, "privkey.pem").read_bytes(), b"old-key")



@unittest.skipUnless(OPENSSL3, "OpenSSL 3 is required for real pending-certificate validation")
class TLSPendingCrypto(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.home = tempfile.TemporaryDirectory()
        cls.directory = Path(cls.home.name)
        cls.binary = recovery.openssl_bin()[0]
        def openssl(*args):
            subprocess.run([cls.binary] + list(args), cwd=cls.directory, stdin=subprocess.DEVNULL,
                           stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
        openssl("req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256", "-nodes",
                "-keyout", "ca.key", "-out", "ca.pem", "-days", "365", "-subj", "/CN=Disposable TLS Test CA",
                "-addext", "basicConstraints=critical,CA:TRUE", "-addext", "keyUsage=critical,keyCertSign,cRLSign")
        cls.pairs = {}
        for name, host, days in (("valid", "codemastery.app", 90), ("wrong_host", "other.invalid", 90),
                                 ("near_expiry", "codemastery.app", 30)):
            openssl("req", "-new", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256", "-nodes",
                    "-keyout", name + ".key", "-out", name + ".csr", "-subj", "/CN=" + host,
                    "-addext", "subjectAltName=DNS:" + host, "-addext", "basicConstraints=critical,CA:FALSE",
                    "-addext", "keyUsage=critical,digitalSignature", "-addext", "extendedKeyUsage=serverAuth")
            openssl("x509", "-req", "-in", name + ".csr", "-CA", "ca.pem", "-CAkey", "ca.key",
                    "-set_serial", str(len(cls.pairs) + 2), "-days", str(days), "-copy_extensions", "copy",
                    "-out", name + ".pem")
            cls.pairs[name] = ((cls.directory / (name + ".pem")).read_bytes() +
                               (cls.directory / "ca.pem").read_bytes(), (cls.directory / (name + ".key")).read_bytes())
        openssl("req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256", "-nodes",
                "-keyout", "untrusted.key", "-out", "untrusted.pem", "-days", "90", "-subj", "/CN=codemastery.app",
                "-addext", "subjectAltName=DNS:codemastery.app")
        cls.pairs["untrusted"] = ((cls.directory / "untrusted.pem").read_bytes(),
                                  (cls.directory / "untrusted.key").read_bytes())

    @classmethod
    def tearDownClass(cls):
        cls.home.cleanup()

    @contextmanager
    def trust_fixture(self):
        real_run = ops.run
        def run(argv, **kwargs):
            argv = list(argv)
            if "-CAfile" in argv:
                argv[argv.index("-CAfile") + 1] = str(self.directory / "ca.pem")
            return real_run(argv, **kwargs)
        with mock.patch.object(ops, "run", side_effect=run):
            yield

    def test_pending_revalidates_real_key_hostname_trust_expiry_and_identity(self):
        for defect in (None, "wrong_host", "near_expiry", "untrusted", "wrong_key", "identity"):
            with self.subTest(defect=defect), tempfile.TemporaryDirectory() as d, self.trust_fixture():
                chain, key = self.pairs[defect if defect in self.pairs else "valid"]
                if defect == "wrong_key": key = self.pairs["wrong_host"][1]
                (Path(d) / "tls").mkdir(mode=0o700)
                work = Path(d, "snapshot")
                work.mkdir(mode=0o700)
                # Fingerprint the actual DER leaf; metadata alone cannot admit it.
                cert = Path(d, "leaf.pem")
                cert.write_bytes(chain)
                issued = ops.file_leaf(str(cert))["sha256"]
                rec = {"schema": "codemastery-tls-pending/v1", "origin": "https://codemastery.app",
                       "source": "validated-production-acme", "previous_leaf": "0" * 64,
                       "issued_leaf": "f" * 64 if defect == "identity" else issued,
                       "fullchain": base64.b64encode(chain).decode(), "private_key": base64.b64encode(key).decode()}
                recovery.write_private(str(Path(d, "tls", "pending.json")), recovery.dump_json(rec))
                with mock.patch.object(ops, "STATE", d):
                    invoke = lambda: ops.pending_tls_pair({"origin": rec["origin"]}, {"sha256": "0" * 64}, str(work))
                    if defect is None:
                        pair = invoke()
                        self.assertEqual(Path(pair[0]).read_bytes(), chain)
                        self.assertEqual(Path(pair[1]).read_bytes(), key)
                        self.assertEqual(Path(pair[1]).stat().st_mode & 0o777, 0o600)
                    else:
                        with self.assertRaises(recovery.RecoveryError): invoke()

    def test_real_tls_readback_of_validated_private_pair(self):
        import socket
        with tempfile.TemporaryDirectory() as d, self.trust_fixture():
            chain, key = self.pairs["valid"]
            pair = ops.tls_pair_snapshot({"origin": "https://codemastery.app"}, d, chain, key)
            server = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            server.load_cert_chain(*pair)
            client = ssl.create_default_context(cafile=str(self.directory / "ca.pem"))
            failures = []
            with socket.socket() as listener:
                listener.bind(("127.0.0.1", 0))
                listener.listen(1)
                listener.settimeout(5)
                def serve():
                    try:
                        with listener.accept()[0] as raw, server.wrap_socket(raw, server_side=True): pass
                    except BaseException as exc: failures.append(exc)
                thread = threading.Thread(target=serve, daemon=True)
                thread.start()
                try:
                    with mock.patch.object(ops.ssl, "create_default_context", return_value=client):
                        served = ops.served_certificate("127.0.0.1", "codemastery.app", port=listener.getsockname()[1])
                    self.assertEqual(served["sha256"], ops.file_leaf(pair[0])["sha256"])
                    self.assertIn("codemastery.app", served["san"])
                finally:
                    thread.join(6)
                self.assertFalse(thread.is_alive())
                self.assertEqual(failures, [])


class VerificationRegression(unittest.TestCase):
    def test_nsg_close_without_destination_removes_and_verifies_only_the_run_rule(self):
        with tempfile.TemporaryDirectory() as directory:
            scripts = {
                'curl': '#!/bin/sh\necho \'{"value":"synthetic-oidc"}\'\n',
                'az': '''#!/bin/sh
printf '%s\n' "$*" >> "$TEST_CALLS"
case "$*" in
  *"nsg show"*) cat "$TEST_NSG";;
  *"rule list"*)
    if [ -f "$TEST_REMOVED" ]; then echo '[{"name":"other-rule"}]';
    else echo '[{"name":"cm-deploy-run-77"},{"name":"other-rule"}]'; fi;;
  *"rule delete"*) touch "$TEST_REMOVED";;
esac
'''}
            for name, script in scripts.items():
                path = os.path.join(directory, name)
                with open(path, 'w') as handle: handle.write(script)
                os.chmod(path, 0o700)
            calls = os.path.join(directory, 'calls')
            nsg = {'id': cd.VM_NIC_ID.rsplit('/providers/', 1)[0] +
                         '/providers/Microsoft.Network/networkSecurityGroups/vm-codemastery-nsg',
                   'networkInterfaces': [{'id': cd.VM_NIC_ID}], 'subnets': [], 'securityRules': [{
                       'name': 'cm-deploy-run-77', 'priority': 100, 'direction': 'Inbound',
                       'access': 'Allow', 'protocol': 'Tcp', 'sourceAddressPrefix': '8.8.8.8/32',
                       'destinationAddressPrefix': '172.16.0.4/32', 'sourcePortRange': '*',
                       'destinationPortRange': '22', 'description': 'CodeMastery Deploy run 77 (temporary)'}]}
            nsg_path = os.path.join(directory, 'nsg.json')
            with open(nsg_path, 'w') as handle: json.dump(nsg, handle)
            env = dict(os.environ, PATH=directory + ':' + os.environ['PATH'],
                       RUNNER_TEMP=directory, AZURE_CLIENT_ID='synthetic', AZURE_TENANT_ID='synthetic',
                       AZURE_SUBSCRIPTION_ID='synthetic', NSG_RESOURCE_GROUP='fixture', NSG_NAME='fixture',
                       NSG_RULE_PRIORITY='100', GITHUB_RUN_ID='77',
                       ACTIONS_ID_TOKEN_REQUEST_URL='https://fixture.invalid/?x=1',
                       ACTIONS_ID_TOKEN_REQUEST_TOKEN='synthetic', TEST_CALLS=calls, TEST_NSG=nsg_path,
                       TEST_REMOVED=os.path.join(directory, 'removed'))
            env.pop('NSG_DESTINATION_PREFIX', None)
            command = ['bash', os.path.join(ROOT, 'infrastructure/vm/cd/nsg-gate.sh')]
            result = subprocess.run(command + ['close'], env=env, capture_output=True)
            self.assertEqual(0, result.returncode, result.stderr)
            with open(calls) as handle: recorded = handle.read().splitlines()
            self.assertEqual(2, sum('rule list' in line for line in recorded))
            self.assertEqual(['network nsg rule delete --resource-group fixture --nsg-name fixture '
                              '--name cm-deploy-run-77 --output none'],
                             [line for line in recorded if 'rule delete' in line])
            result = subprocess.run(command + ['open'], env=env, capture_output=True)
            self.assertEqual(2, result.returncode)
            self.assertIn(b'NSG_DESTINATION_PREFIX is not set', result.stderr)
            with open(calls) as handle: self.assertEqual(recorded, handle.read().splitlines())

    def test_nsg_collision_refusal_cannot_delete_a_foreign_same_named_rule(self):
        with tempfile.TemporaryDirectory() as directory:
            rule = {'name': 'cm-deploy-run-77', 'priority': 100, 'direction': 'Inbound',
                    'access': 'Allow', 'protocol': 'Tcp', 'sourceAddressPrefix': '8.8.8.8/32',
                    'destinationAddressPrefix': '172.16.0.4/32', 'sourcePortRange': '*',
                    'destinationPortRange': '22', 'description': 'Permanent operator access'}
            nsg = {'id': cd.VM_NIC_ID.rsplit('/providers/', 1)[0] +
                         '/providers/Microsoft.Network/networkSecurityGroups/vm-codemastery-nsg',
                   'networkInterfaces': [{'id': cd.VM_NIC_ID}], 'subnets': [], 'securityRules': [rule]}
            with open(os.path.join(directory, 'nsg.json'), 'w') as handle: json.dump(nsg, handle)
            with open(os.path.join(directory, 'rules.json'), 'w') as handle: json.dump([rule], handle)
            scripts = {
                'curl': '#!/bin/sh\ncase "$*" in *api.ipify.org*) echo 8.8.8.8;; '
                        '*) echo \'{"value":"synthetic-oidc"}\';; esac\n',
                'az': '#!/bin/sh\nprintf \'%s\\n\' "$*" >> "$TEST_CALLS"\ncase "$*" in\n'
                      '*"nsg show"*) cat "$TEST_NSG";;\n*"rule list"*) cat "$TEST_RULES";;\nesac\n'}
            for name, script in scripts.items():
                path = os.path.join(directory, name)
                with open(path, 'w') as handle: handle.write(script)
                os.chmod(path, 0o700)
            calls = os.path.join(directory, 'calls')
            env = dict(os.environ, PATH=directory + ':' + os.environ['PATH'], RUNNER_TEMP=directory,
                       AZURE_CLIENT_ID='synthetic', AZURE_TENANT_ID='synthetic', AZURE_SUBSCRIPTION_ID='synthetic',
                       NSG_RESOURCE_GROUP='fixture', NSG_NAME='fixture', NSG_RULE_PRIORITY='100',
                       NSG_DESTINATION_PREFIX='172.16.0.4/32', GITHUB_RUN_ID='77',
                       ACTIONS_ID_TOKEN_REQUEST_URL='https://fixture.invalid/?x=1',
                       ACTIONS_ID_TOKEN_REQUEST_TOKEN='synthetic', TEST_CALLS=calls,
                       TEST_NSG=os.path.join(directory, 'nsg.json'), TEST_RULES=os.path.join(directory, 'rules.json'))
            command = ['bash', os.path.join(ROOT, 'infrastructure/vm/cd/nsg-gate.sh')]
            opening = subprocess.run(command + ['open'], env=env, capture_output=True)
            self.assertEqual(2, opening.returncode)
            self.assertIn(b'already has an NSG rule', opening.stderr)
            closing = subprocess.run(command + ['close'], env=env, capture_output=True)
            self.assertEqual(2, closing.returncode)
            self.assertIn(b'ownership marker', closing.stderr)
            with open(calls) as handle: recorded = handle.read()
            self.assertNotIn('rule create', recorded)
            self.assertNotIn('rule delete', recorded)
            valid = copy.deepcopy(nsg)
            valid['securityRules'][0]['description'] = 'CodeMastery Deploy run 77 (temporary)'
            cd.check_nsg_removal(valid, '77', 100)
            for key, value in (('description', 'CodeMastery Deploy run 78 (temporary)'),
                               ('destinationPortRange', '443'), ('destinationAddressPrefix', '*'),
                               ('sourceAddressPrefix', '0.0.0.0/0'), ('priority', 101)):
                bad = copy.deepcopy(valid)
                bad['securityRules'][0][key] = value
                with self.subTest(key=key), self.assertRaises(rel.Refused):
                    cd.check_nsg_removal(bad, '77', 100)

    def test_nsg_cleanup_does_not_turn_lookup_failure_into_success(self):
        with tempfile.TemporaryDirectory() as d:
            for command, script in (("curl", '#!/bin/sh\necho \'{"value":"synthetic-oidc"}\'\n'),
                                    ("az", '#!/bin/sh\ncase "$*" in\n*"rule list"*) if [ "$TEST_LOOKUP_FAILURE" = yes ]; then exit 1; fi; echo "[]";;\nesac\n')):
                path = os.path.join(d, command)
                with open(path, "w") as f: f.write(script)
                os.chmod(path, 0o700)
            env = dict(os.environ, PATH=d + ":" + os.environ["PATH"], AZURE_CLIENT_ID="synthetic", AZURE_TENANT_ID="synthetic",
                       AZURE_SUBSCRIPTION_ID="synthetic", NSG_RESOURCE_GROUP="fixture", NSG_NAME="fixture",
                       NSG_RULE_PRIORITY="100", NSG_DESTINATION_PREFIX="172.16.0.4/32", GITHUB_RUN_ID="77", ACTIONS_ID_TOKEN_REQUEST_URL="https://fixture.invalid/?x=1",
                       ACTIONS_ID_TOKEN_REQUEST_TOKEN="synthetic", TEST_LOOKUP_FAILURE="yes")
            command = ["bash", os.path.join(ROOT, "infrastructure/vm/cd/nsg-gate.sh"), "close"]
            result = subprocess.run(command, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(b"cannot inspect", result.stderr)
            env["TEST_LOOKUP_FAILURE"] = "no"
            self.assertEqual(subprocess.run(command, env=env, stdout=subprocess.PIPE).returncode, 0)
            env["NSG_RULE_PRIORITY"] = "5000"
            self.assertNotEqual(subprocess.run(command, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE).returncode, 0)

    def verify(self, health, port="443", restart="unless-stopped"):
        with tempfile.TemporaryDirectory() as d:
            source = os.path.join(d, "a" * 40, "infrastructure", "vm")
            os.makedirs(source)
            open(os.path.join(source, "deploy.sh"), "w").close()
            def text(*args):
                template = args[2]
                return "sha256:" + "1" * 64 if template == "{{.Image}}" else \
                    restart if template == "{{.HostConfig.RestartPolicy.Name}}" else \
                    json.dumps({"8080/tcp": [{"HostPort": port}]})
            with mock.patch.object(ops, "SOURCE_ROOT", d), mock.patch.object(ops, "SERVICES", ("frontend",)), \
                    mock.patch.object(ops, "expected_images", return_value={"codemastery.invalid/frontend:release": "sha256:" + "1" * 64}), \
                    mock.patch.object(ops.recovery, "Docker") as docker, mock.patch.object(ops, "docker_text", side_effect=text), \
                    mock.patch.object(ops, "release_migrations", return_value=[]), mock.patch.object(ops, "target_schema", return_value=([], {}, True, {})), \
                    mock.patch.object(ops, "compatibility", return_value={"state": "CURRENT", "applied": 9}), \
                    mock.patch.object(ops, "frontend_exec", return_value=(0, health)), \
                    mock.patch.object(ops, "served_certificate", return_value={"sha256": "x", "san": ["codemastery.app"]}), \
                    mock.patch.object(ops, "file_leaf", return_value={"sha256": "x"}):
                docker.return_value.project_containers.return_value = {"frontend": "fe"}
                docker.return_value.state.return_value = {"Running": True, "Health": {"Status": "healthy"}}
                return ops.verify_state({"origin": "https://codemastery.app", "tls_dir": d}, {"source_revision": "a" * 40}, d, "graphdriver")

    def test_nested_component_up_does_not_override_overall_down(self):
        result = self.verify('{"status":"DOWN","components":{"db":{"status":"UP"}}}')
        self.assertEqual(result["readiness"], "NOT_UP")
        self.assertTrue(result["problems"])

    def test_wrong_host_port_and_restart_policy_refuse(self):
        result = self.verify('{"status":"UP"}', port="80", restart="always")
        self.assertTrue(any("host port 443" in p for p in result["problems"]))
        self.assertTrue(any("restart policy" in p for p in result["problems"]))
        self.assertEqual(self.verify('{"status":"UP"}')["problems"], [])

    def test_resume_after_any_deployment_attempt_refuses_before_start(self):
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "backup"))
            recovery.write_private(os.path.join(d, "backup", "hold.json"), recovery.dump_json(
                {"deployment_attempt": "now", "set_id": "CMRS-test", "held": {"backend": "be"}}))
            with mock.patch.object(ops, "STATE", d), mock.patch.object(ops, "Lock"), mock.patch.object(ops, "run") as run, \
                    mock.patch.object(ops, "docker_text", return_value="be"):
                with self.assertRaises(recovery.RecoveryError):
                    ops.op_resume(SimpleNamespace())
                run.assert_not_called()

    def test_failed_store_discovery_refuses(self):
        with mock.patch.object(ops, "docker_text", return_value=None), self.assertRaises(recovery.RecoveryError):
            ops.image_store()

    def test_workstation_lock_excludes_prune_and_second_publisher(self):
        with tempfile.TemporaryDirectory() as d:
            ws = recovery.Workstation(d)
            with recovery.WorkstationLock(ws):
                with self.assertRaises(recovery.RecoveryError):
                    with recovery.WorkstationLock(ws):
                        self.fail("second publisher entered")


@unittest.skipUnless(OPENSSL3, "OpenSSL 3 required for signed OIDC fixtures")
class OIDCAuthorization(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.directory = tempfile.TemporaryDirectory()
        cls.key = os.path.join(cls.directory.name, "issuer.key")
        cls.binary = recovery.openssl_bin()[0]
        subprocess.run([cls.binary, "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", cls.key],
                       stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
        modulus = subprocess.check_output([cls.binary, "rsa", "-in", cls.key, "-modulus", "-noout"],
                                          stdin=subprocess.DEVNULL).decode().strip().split("=")[1]
        cls.jwk = {"kid": "fixture", "kty": "RSA", "alg": "RS256", "use": "sig",
                   "n": cls.enc(bytes.fromhex(modulus)), "e": cls.enc(b"\x01\x00\x01")}

    @classmethod
    def tearDownClass(cls):
        cls.directory.cleanup()

    @staticmethod
    def enc(data):
        return base64.urlsafe_b64encode(data).decode().rstrip("=")

    def token(self, argv, **changes):
        claims = {"iss": authorize.ISSUER, "aud": authorize.audience(argv), "repository": authorize.REPOSITORY,
                  "repository_id": authorize.REPOSITORY_ID, "repository_owner_id": authorize.OWNER_ID,
                  "actor": "chi-thanh-nguyen", "actor_id": authorize.OWNER_ID, "environment": "production",
                  "event_name": "workflow_dispatch", "ref": "refs/heads/main", "ref_type": "branch",
                  "workflow_ref": authorize.WORKFLOW, "workflow_sha": "a" * 40, "sha": "a" * 40,
                  "run_attempt": "1", "runner_environment": "github-hosted", "run_id": "77",
                  "jti": "fixture-id", "iat": 1000, "nbf": 1000, "exp": 1300}
        claims.update(changes)
        message = self.enc(json.dumps({"alg": "RS256", "typ": "JWT", "kid": "fixture"}).encode()) + "." + \
            self.enc(json.dumps(claims).encode())
        signature = subprocess.check_output([self.binary, "dgst", "-sha256", "-sign", self.key], input=message.encode())
        return message + "." + self.enc(signature)

    def fetch(self, url):
        if url == authorize.ISSUER + "/.well-known/jwks":
            return {"keys": [self.jwk]}
        self.assertEqual(url, "https://api.github.com/repos/" + authorize.REPOSITORY + "/git/commits/" + "a" * 40)
        return {"sha": "a" * 40, "tree": {"sha": "b" * 40}}

    def test_signed_commands_and_exact_trusted_tooling_tree(self):
        for argv in (["status"], ["receive", "package.tar", "0" * 64, "10"],
                     ["install-tooling", "a" * 40, "b" * 40], ["deploy", "--context", "bound-reference"]):
            self.assertEqual(authorize.verify(self.token(argv), argv, self.fetch, 1100)["run_id"], "77")

    def test_rejects_forgery_changed_arguments_and_untrusted_tooling(self):
        argv = ["status"]
        token = self.token(argv)
        for value, args in ((token[:-30] + "A" * 30, argv), (token, ["install-tooling", "a" * 40, "b" * 40]),
                            ("eyJhbGciOiJub25lIn0.e30.eA", argv), ("", argv)):
            with self.assertRaises(authorize.Refused):
                authorize.verify(value, args, self.fetch, 1100)
        for args in (["install-tooling", "c" * 40, "b" * 40], ["install-tooling", "a" * 40, "c" * 40]):
            with self.assertRaises(authorize.Refused):
                authorize.verify(self.token(args), args, self.fetch, 1100)

    def test_wrong_run_repository_actor_environment_time_and_workflow_refuse(self):
        for changes in ({"exp": 1099}, {"nbf": 1101}, {"iat": 1101}, {"exp": 1800}, {"repository_id": "1"},
                        {"repository_owner_id": "1"}, {"actor_id": "1"}, {"actor": "someone"}, {"run_attempt": "2"},
                        {"event_name": "pull_request"}, {"environment": "other"}, {"ref": "refs/heads/feature"},
                        {"workflow_ref": "other"}, {"workflow_sha": "b" * 40}, {"runner_environment": "self-hosted"}):
            with self.subTest(changes=changes), self.assertRaises(authorize.Refused):
                authorize.verify(self.token(["status"], **changes), ["status"], self.fetch, 1100)

    def test_single_use_replay_barrier(self):
        with tempfile.TemporaryDirectory() as d:
            claims = authorize.verify(self.token(["status"]), ["status"], self.fetch, 1100)
            authorize.consume(claims, d)
            with self.assertRaises(authorize.Refused):
                authorize.consume(claims, d)


def env_ok(**over):
    env = {"GITHUB_REPOSITORY": rel.REPOSITORY, "GITHUB_REPOSITORY_ID": rel.REPOSITORY_ID,
           "GITHUB_EVENT_NAME": "workflow_dispatch", "GITHUB_REF": "refs/heads/main",
           "GITHUB_WORKFLOW_REF": cd.WORKFLOW_REF, "GITHUB_RUN_ATTEMPT": "1", "GITHUB_SHA": "a" * 40,
           "GITHUB_RUN_ID": "77", "GITHUB_ACTOR": "chi-thanh-nguyen", "GITHUB_ACTOR_ID": "212181152",
           "GITHUB_TRIGGERING_ACTOR": "chi-thanh-nguyen"}
    env.update(over)
    return env


LEADER = {"login": "chi-thanh-nguyen", "id": 212181152, "type": "User"}


def event_ok(**inputs):
    i = {"operation": "plan", "version": "v0.1.0-rc.1", "recovery_set": "", "recovery_manifest_sha256": "", "note": ""}
    i.update(inputs)
    return {"ref": "refs/heads/main", "repository": {"full_name": rel.REPOSITORY, "id": int(rel.REPOSITORY_ID)},
            "sender": dict(LEADER), "inputs": i}


def run_ok(**over):
    r = {"id": 77, "run_attempt": 1, "event": "workflow_dispatch", "head_branch": "main", "head_sha": "a" * 40,
         "path": cd.WORKFLOW_PATH, "repository": {"full_name": rel.REPOSITORY, "id": int(rel.REPOSITORY_ID)},
         "actor": dict(LEADER), "triggering_actor": dict(LEADER)}
    r.update(over)
    return r


class Authentication(unittest.TestCase):
    def test_valid_dispatch(self):
        out = cd.authenticate(env_ok(), event_ok(), run_ok())
        self.assertEqual(out["request"]["operation"], "plan")
        self.assertEqual(out["run_url"], "https://github.com/%s/actions/runs/77" % rel.REPOSITORY)
        current = cd.authenticate(env_ok(), event_ok(operation="verify", version=""), run_ok())
        self.assertEqual(current["request"]["version"], "")

    def test_refusals(self):
        other = {"login": "someone", "id": 5, "type": "User"}
        bad = [
            (env_ok(GITHUB_RUN_ATTEMPT="2"), event_ok(), run_ok()),
            (env_ok(GITHUB_WORKFLOW_REF=rel.WORKFLOW_REF), event_ok(), run_ok()),
            (env_ok(GITHUB_REF="refs/heads/feature"), event_ok(), run_ok()),
            (env_ok(GITHUB_EVENT_NAME="push"), event_ok(), run_ok()),
            (env_ok(GITHUB_ACTOR="someone", GITHUB_TRIGGERING_ACTOR="someone", GITHUB_ACTOR_ID="5"),
             dict(event_ok(), sender=other), run_ok(actor=other, triggering_actor=other)),
            (env_ok(), event_ok(), run_ok(triggering_actor=other)),
            (env_ok(), event_ok(), run_ok(path=".github/workflows/release.yml")),
            (env_ok(), event_ok(version="latest"), run_ok()),
            (env_ok(), event_ok(operation="destroy"), run_ok()),
            (env_ok(), event_ok(recovery_set="CMRS-20261123T000000Z-pre-update-0011aabb"), run_ok()),
            (env_ok(), event_ok(operation="deploy", recovery_set="x", recovery_manifest_sha256="0" * 64), run_ok()),
            (env_ok(), event_ok(operation="deploy", recovery_set="CMRS-20261123T000000Z-scheduled-0011aabb",
                                recovery_manifest_sha256="0" * 64), run_ok()),
            (env_ok(), event_ok(note="a\nb"), run_ok()),
        ]
        for env, event, run in bad:
            with self.assertRaises(rel.Refused):
                cd.authenticate(env, event, run)

    def test_deploy_request_with_recovery_point(self):
        out = cd.authenticate(env_ok(), event_ok(operation="deploy",
                                                 recovery_set="CMRS-20261123T000000Z-pre-update-0011aabb",
                                                 recovery_manifest_sha256="ab" * 32), run_ok())
        self.assertEqual(out["request"]["recovery_set"], "CMRS-20261123T000000Z-pre-update-0011aabb")


def environment_ok(**over):
    e = {"name": "production", "id": 1, "can_admins_bypass": False,
         "protection_rules": [{"type": "required_reviewers", "reviewers": [{"type": "User", "reviewer": LEADER}]}],
         "deployment_branch_policy": {"protected_branches": False, "custom_branch_policies": True}}
    e.update(over)
    return e


POLICIES = {"branch_policies": [{"name": "main", "type": "branch"}]}
APPROVED = [{"state": "approved", "user": LEADER, "environments": [{"name": "production"}], "comment": ""}]


class EnvironmentGate(unittest.TestCase):
    def test_valid(self):
        self.assertEqual(cd.check_environment(environment_ok(), POLICIES, APPROVED)["approved_by"]["login"],
                         "chi-thanh-nguyen")

    def test_fail_closed(self):
        other = {"login": "someone", "id": 5, "type": "User"}
        cases = [
            (None, POLICIES, APPROVED),
            (environment_ok(name="release-admission"), POLICIES, APPROVED),
            (environment_ok(protection_rules=[]), POLICIES, APPROVED),
            (environment_ok(can_admins_bypass=True), POLICIES, APPROVED),
            (environment_ok(deployment_branch_policy=None), POLICIES, APPROVED),
            (environment_ok(), {"branch_policies": [{"name": "*"}]}, APPROVED),
            (environment_ok(), POLICIES, []),
            (environment_ok(), POLICIES, [dict(APPROVED[0], user=other)]),
            (environment_ok(), POLICIES, [dict(APPROVED[0], state="rejected")]),
            (environment_ok(), POLICIES, [dict(APPROVED[0], environments=[{"name": "release-admission"}])]),
        ]
        for env, pol, appr in cases:
            with self.assertRaises(rel.Refused):
                cd.check_environment(env, pol, appr)

    def test_report_renders_without_secrets(self):
        text = cd.render_report(cd.authenticate(env_ok(), event_ok(), run_ok()),
                                {"result": "BLOCKED", "blockers": ["x"], "compatibility": {"state": "BLOCKED",
                                                                                          "applied": 6, "pending": [7]}},
                                {"tls": {"trusted": True}, "open_ports": [443], "problems": []})
        self.assertIn("BLOCKED", text)
        self.assertIn("feature verification", text)


def now():
    return datetime.datetime(2026, 11, 23, 12, 0, tzinfo=datetime.timezone.utc)


def pt(set_id_time, kind="scheduled"):
    ts = datetime.datetime.strptime(set_id_time, "%Y%m%dT%H%M%SZ").replace(tzinfo=datetime.timezone.utc)
    return {"set_id": "CMRS-%s-%s-00000000" % (set_id_time, kind), "t_cut": recovery.iso(ts), "kind": kind}


class ManualReadiness(unittest.TestCase):
    def test_mc_recovery_uses_the_initializer_shell_and_keeps_credentials_on_stdin(self):
        docker = mock.Mock()
        recovery.mc_read(docker, "captured-mc-image", "private-net", "http://minio:9000",
                         ("synthetic-user", "synthetic-password"), "ls", "cm")
        args, kwargs = docker.run.call_args
        self.assertEqual("/bin/bash", args[args.index("--entrypoint") + 1])
        self.assertNotIn("synthetic-password", " ".join(args))
        self.assertIn(b"synthetic-password", kwargs["data"])

    def test_cd_cli_does_not_dirty_a_clean_tooling_directory(self):
        with tempfile.TemporaryDirectory() as directory:
            for relative in ("infrastructure/vm/cd/cd.py", "infrastructure/release/release.py"):
                target = os.path.join(directory, relative)
                os.makedirs(os.path.dirname(target), exist_ok=True)
                shutil.copyfile(os.path.join(ROOT, relative), target)
            result = subprocess.run([sys.executable, os.path.join(directory, "infrastructure/vm/cd/cd.py"), "--help"],
                                    capture_output=True)
            self.assertEqual(0, result.returncode, result.stderr)
            self.assertFalse(any("__pycache__" in dirs for _, dirs, _ in os.walk(directory)))

    def test_verify_summary_retains_flat_vm_evidence(self):
        result = {"operation": "verify", "result": "VERIFIED", "version": "v1.0.0",
                  "infrastructure": {"containers": {"backend": {}}, "flyway": {"state": "CURRENT", "applied": 13}},
                  "readiness": "UP", "tls": {"match": True}, "feature_behavior": "NOT_VERIFIED", "problems": []}
        report = cd.render_report(None, result, None)
        for text in ("Runtime readiness: `UP`", "Local TLS readback: `True`", "CURRENT", "NOT_VERIFIED"):
            self.assertIn(text, report)
        result["log_tail"] = ["private-diagnostic-marker"]
        self.assertNotIn("private-diagnostic-marker", cd.render_report(None, result, None))

    def test_nsg_scope_collision_and_exact_readback(self):
        nsg = {"id": cd.VM_NIC_ID.rsplit('/providers/', 1)[0] + '/providers/Microsoft.Network/networkSecurityGroups/vm-codemastery-nsg',
               "networkInterfaces": [{"id": cd.VM_NIC_ID}], "subnets": [], "securityRules": []}
        args = ('77', 200, '8.8.8.8/32', '172.16.0.4/32')
        cd.check_nsg(nsg, *args)
        rule = {"name": "cm-deploy-run-77", "priority": 200, "direction": "Inbound", "access": "Allow", "protocol": "Tcp",
                "sourceAddressPrefix": '8.8.8.8/32', "destinationAddressPrefix": '172.16.0.4/32',
                "sourcePortRange": '*', "destinationPortRange": '22'}
        nsg['securityRules'] = [rule]
        with self.assertRaises(rel.Refused): cd.check_nsg(nsg, *args)
        cd.check_nsg(nsg, *args, opened=True)
        cases = [("sourceAddressPrefix", '0.0.0.0/0'), ("destinationAddressPrefix", '*'), ("destinationPortRange", '*'),
                 ("priority", 201), ("access", 'Deny'), ("protocol", '*')]
        for key, value in cases:
            bad = copy.deepcopy(nsg); bad['securityRules'][0][key] = value
            with self.subTest(key=key), self.assertRaises(rel.Refused): cd.check_nsg(bad, *args, opened=True)
        for change in ({'networkInterfaces': []}, {'networkInterfaces': [{'id': cd.VM_NIC_ID}, {'id': 'other'}]},
                       {'subnets': [{'id': 'shared'}]}, {'securityRules': [dict(rule, name='another-run')]}):
            bad = dict(nsg, **change)
            with self.assertRaises(rel.Refused): cd.check_nsg(bad, *args, opened=True)
        for source in ('999.1.1.1/32', '10.1.1.1/32', '8.8.8.8/24'):
            with self.assertRaises(rel.Refused): cd.check_nsg(nsg, '77', 200, source, '172.16.0.4/32', True)

    def test_host_shutdown_guard_blocks_missed_timer_and_operator_paths_before_lock(self):
        at = datetime.datetime(2026, 12, 5, 23, 50, tzinfo=datetime.timezone.utc)
        for operation in ("capture", "prepare", "deploy"):
            with self.assertRaises(recovery.RecoveryError):
                ops.check_shutdown_window({"shutdown_utc": "00:00"}, operation, at)
        ops.check_shutdown_window({"shutdown_utc": "00:00"}, "capture", at.replace(hour=21))
        for bad in (None, "", "24:00", "00:99", True):
            with self.assertRaises(recovery.RecoveryError):
                ops.check_shutdown_window({"shutdown_utc": bad}, "capture", at)
        with self.assertRaises(recovery.RecoveryError):
            ops.check_shutdown_window({}, "capture", at)
        for operation in (ops.op_capture, ops.op_prepare, ops.op_deploy):
            with mock.patch.object(ops, 'config', return_value={}), mock.patch.object(ops, 'Lock') as lock:
                with self.assertRaisesRegex(recovery.RecoveryError, 'shutdown_utc must be an explicit'):
                    operation(SimpleNamespace())
                lock.assert_not_called()
        for operation in (ops.op_capture, ops.op_prepare, ops.op_deploy):
            with mock.patch.object(ops, "config", return_value={}), \
                 mock.patch.object(ops, "check_shutdown_window", side_effect=recovery.RecoveryError("outside window")), \
                 mock.patch.object(ops, "Lock") as lock:
                with self.assertRaises(recovery.RecoveryError): operation(SimpleNamespace())
                lock.assert_not_called()

    def test_every_capture_slot_and_accuracy_margin_fit_the_host_shutdown_guard(self):
        timer = os.path.join(ROOT, "infrastructure/vm/host/systemd/codemastery-capture.timer")
        with open(timer) as handle: text = handle.read()
        slots = re.search(r"OnCalendar=\*-\*-\* ([0-9,]+):00:00 UTC", text).group(1)
        hours = [int(h) for h in slots.split(",")]
        self.assertEqual([8, 8, 8], [(hours[(i + 1) % 3] - h) % 24 for i, h in enumerate(hours)])
        self.assertIn("AccuracySec=1min", text)
        for hour in hours:
            for delay in (0, 60):
                now = datetime.datetime(2026, 12, 5, hour, tzinfo=datetime.timezone.utc) + datetime.timedelta(seconds=delay)
                ops.check_shutdown_window({"shutdown_utc": "00:00"}, "capture", now)

    def test_prepare_and_deploy_recheck_shutdown_after_slow_preflight_before_mutation(self):
        for operation in (ops.op_prepare, ops.op_deploy):
            with self.subTest(operation=operation.__name__), tempfile.TemporaryDirectory() as directory, ExitStack() as stack:
                cfg = {'shutdown_utc': '00:00', 'tar_mode': 'gnu-tar', 'stop_timeout': 30,
                       'env_file': '/private/runtime.env', 'origin': 'https://codemastery.app', 'wait_timeout': 60}
                clock = [datetime.datetime(2026, 12, 5, 21, 59, tzinfo=datetime.timezone.utc)]
                release_dir = os.path.join(directory, 'releases', 'v1.0.0')
                os.makedirs(release_dir)
                archive = os.path.join(release_dir, 'images.tar')
                with open(archive, 'wb') as handle: handle.write(b'synthetic archive')
                if operation == ops.op_deploy:
                    os.makedirs(os.path.join(directory, 'backup'))
                    with open(os.path.join(directory, 'backup', 'hold.json'), 'w') as handle:
                        json.dump({'postgres': 'fixture-postgres', 'restart_policies': {}}, handle)
                release = {'version': 'v1.0.0', 'source_revision': 'a' * 40,
                           'archive': {'name': 'images.tar', 'sha256': ops.sha256(archive)},
                           'candidate': {'run': {'url': 'https://github.com/fixture/actions/runs/1'}}}
                def slow_preflight(*args):
                    clock[0] = clock[0].replace(hour=22, minute=1)
                    return {'blockers': [], 'existing_state': True, 'preflight': 'PASS', 'image_store': 'graphdriver'}
                for name, value in (('STATE', directory), ('config', mock.Mock(return_value=cfg)),
                                    ('utc_now', mock.Mock(side_effect=lambda: clock[0])),
                                    ('new_log', mock.Mock(return_value=os.path.join(directory, 'operation.log'))),
                                    ('Lock', mock.MagicMock()), ('stage_release', mock.Mock(return_value=(release, release_dir))),
                                    ('read_release', mock.Mock(return_value=release)),
                                    ('install_source', mock.Mock(return_value=('/source', 'ready'))),
                                    ('evaluate', mock.Mock(side_effect=slow_preflight)),
                                    ('pg_container', mock.Mock(return_value=(None, {}))),
                                    ('recovery_gate', mock.Mock(return_value={'problems': [], 'set_id': 'fixture', 't_cut': 'fixture'})),
                                    ('expected_images', mock.Mock(return_value={})),
                                    ('decode_context', mock.Mock(return_value={k: 'authority' for k in
                                        ('authorization', 'public_exposure_authorization', 'packet_filter_verification')})),
                                    ('record', mock.Mock()), ('emit', mock.Mock())):
                    stack.enter_context(mock.patch.object(ops, name, value))
                capture = stack.enter_context(mock.patch.object(recovery, 'capture'))
                write = stack.enter_context(mock.patch.object(ops, 'write_private'))
                deploy = stack.enter_context(mock.patch.object(ops, 'run_logged'))
                fence = stack.enter_context(mock.patch.object(recovery, 'pg_fence',
                    side_effect=AssertionError('cutoff crossing reached database fence release')))
                policies = stack.enter_context(mock.patch.object(recovery, 'restore_policies'))
                args = SimpleNamespace(version='v1.0.0', release_json_sha256='ab' * 32, context='fixture',
                                       recovery_set='fixture', recovery_manifest_sha256='cd' * 32)
                with self.assertRaisesRegex(recovery.RecoveryError, 'needs more than two hours before the recorded VM shutdown'):
                    operation(args)
                capture.assert_not_called()
                write.assert_not_called()
                deploy.assert_not_called()
                fence.assert_not_called()
                policies.assert_not_called()

    def test_operation_budget_refuses_expired_or_invalid_deadlines_before_start(self):
        for deadline in (None, 'bad', float('nan'), float('inf'), 0, time.monotonic() + 599):
            with self.subTest(deadline=deadline), mock.patch.object(cd.subprocess, 'Popen') as start:
                with self.assertRaises(rel.Refused): cd.run_operation(['unused'], deadline)
                start.assert_not_called()

    def test_operation_budget_preserves_command_exit_status(self):
        for status in (0, 7):
            self.assertEqual(status, cd.run_operation([sys.executable, '-c', 'import sys; sys.exit(%d)' % status],
                                                    time.monotonic() + 610))

    def test_workflow_operation_budget_stops_slow_transport_or_prepare_and_allows_cleanup(self):
        with open(os.path.join(ROOT, '.github/workflows/deploy.yml')) as handle: workflow = handle.read()
        def step(name):
            section = workflow.split('      - name: ' + name + '\n', 1)[1].split('\n      - name:', 1)[0]
            if '        run: |\n' in section:
                return textwrap.dedent(section.split('        run: |\n', 1)[1])
            return section.split('        run: ', 1)[1].splitlines()[0]
        operation = step('Run the operation over SSH')
        cleanup = step('Close the temporary SSH network gate')
        self.assertIn("if: always() && vars.NSG_NAME != ''", workflow)
        self.assertLess(workflow.index('name: Close the temporary SSH network gate'),
                        workflow.index('name: Check the VM from outside (after)'))
        for slow in ('transport', 'prepare'):
            with self.subTest(slow=slow), tempfile.TemporaryDirectory() as directory:
                for relative in ('infrastructure/vm/cd/cd.py', 'infrastructure/release/release.py'):
                    target = os.path.join(directory, relative)
                    os.makedirs(os.path.dirname(target), exist_ok=True)
                    shutil.copyfile(os.path.join(ROOT, relative), target)
                # Synthetic SSH boundary only; the workflow body and watchdog are real.
                # The background child inherits output pipes, exposing incomplete group cleanup.
                slow_command = 'printf "started\\n" >> "$RUNNER_TEMP/started"\n' \
                               'printf "held" > "$RUNNER_TEMP/hold"\nsleep 3 & wait\n'
                scripts = {'vm-transport.sh': slow_command if slow == 'transport' else ':\n',
                           'deploy-release.sh': '[[ "$1" == --operation && "$2" == prepare ]] || exit 9\n' + slow_command,
                           'nsg-gate.sh': 'printf "closed" > "$RUNNER_TEMP/cleanup"\n'}
                for name, body in scripts.items():
                    with open(os.path.join(directory, 'infrastructure/vm/cd', name), 'w') as handle:
                        handle.write('#!/bin/bash\n' + body)
                with open(os.path.join(directory, 'dispatch.json'), 'w') as handle:
                    json.dump({'request': {'operation': 'prepare', 'version': 'v1.0.0',
                                          'recovery_set': '', 'recovery_manifest_sha256': ''}}, handle)
                env = dict(os.environ, RUNNER_TEMP=directory, RECOVERY_ACK_WAIT_SECONDS='1800',
                           DEPLOYMENT_JOB_DEADLINE=str(time.monotonic() + cd.CLEANUP_RESERVE_SECONDS + 0.6))
                start = time.monotonic()
                proc = subprocess.Popen(['bash', '-c', operation], cwd=directory, env=env,
                                        stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True)
                try:
                    stdout, stderr = proc.communicate(timeout=2)
                except subprocess.TimeoutExpired:
                    os.killpg(proc.pid, signal.SIGKILL)
                    proc.communicate()
                    self.fail('operation consumed the cleanup reserve before returning')
                self.assertEqual(2, proc.returncode, (stdout, stderr))
                self.assertIn(b'remote outcome is unknown', stderr)
                self.assertLess(time.monotonic() - start, 2)
                with open(os.path.join(directory, 'started')) as handle: self.assertEqual(['started'], handle.read().splitlines())
                # No mutation replay or automatic resume: the synthetic hold survives.
                with open(os.path.join(directory, 'hold')) as handle: self.assertEqual('held', handle.read())
                subprocess.run(['bash', '-e', '-c', cleanup], cwd=directory, env=env, check=True)
                with open(os.path.join(directory, 'cleanup')) as handle: self.assertEqual('closed', handle.read())

    def test_workflow_cancellation_reaps_ssh_groups_before_cleanup_without_replay(self):
        with open(os.path.join(ROOT, '.github/workflows/deploy.yml')) as handle: workflow = handle.read()
        def step(name):
            section = workflow.split('      - name: ' + name + '\n', 1)[1].split('\n      - name:', 1)[0]
            if '        run: |\n' in section:
                return textwrap.dedent(section.split('        run: |\n', 1)[1])
            return section.split('        run: ', 1)[1].splitlines()[0]
        for phase in ('transport', 'prepare', 'receipt'):
            for signum in (signal.SIGINT, signal.SIGTERM):
                with self.subTest(phase=phase, signum=signum), tempfile.TemporaryDirectory() as directory:
                    for relative in ('infrastructure/vm/cd/cd.py', 'infrastructure/release/release.py'):
                        target = os.path.join(directory, relative)
                        os.makedirs(os.path.dirname(target), exist_ok=True)
                        shutil.copyfile(os.path.join(ROOT, relative), target)
                    slow = ('echo "$$" > "$RUNNER_TEMP/active"\n'
                            'bash -c \'exec 9>"$RUNNER_TEMP/liveness"; printf ready >&9; sleep 20\' &\n'
                            'wait\nprintf late > "$RUNNER_TEMP/late"\n')
                    fifo = os.path.join(directory, 'liveness')
                    os.mkfifo(fifo)
                    alive = os.open(fifo, os.O_RDONLY | os.O_NONBLOCK)
                    result = {'capture': {'set_id': 'fixture', 'manifest_sha256': 'ab' * 32}}
                    scripts = {
                        'vm-transport.sh': ('if [[ "$1" == check ]]; then\n' +
                            (slow if phase == 'transport' else ':\n') + '\nelse\n' + slow + '\nfi\n'),
                        'deploy-release.sh': ('printf "prepare\\n" >> "$RUNNER_TEMP/calls"\n'
                            'printf held > "$RUNNER_TEMP/hold"\n' +
                            (slow if phase == 'prepare' else
                             'printf \'%s\' \'' + json.dumps(result) + '\' > "$RUNNER_TEMP/result.json"\n')),
                        'nsg-gate.sh': 'printf closed > "$RUNNER_TEMP/cleanup"\n'}
                    for name, body in scripts.items():
                        with open(os.path.join(directory, 'infrastructure/vm/cd', name), 'w') as handle:
                            handle.write('#!/bin/bash\n' + body)
                    with open(os.path.join(directory, 'dispatch.json'), 'w') as handle:
                        json.dump({'request': {'operation': 'prepare', 'version': 'v1.0.0',
                                              'recovery_set': '', 'recovery_manifest_sha256': ''}}, handle)
                    script = os.path.join(directory, 'step.sh')
                    with open(script, 'w') as handle: handle.write(step('Run the operation over SSH'))
                    env = dict(os.environ, RUNNER_TEMP=directory, RECOVERY_ACK_WAIT_SECONDS='1800',
                               DEPLOYMENT_JOB_DEADLINE=str(time.monotonic() + 7200))
                    proc = subprocess.Popen(['bash', '--noprofile', '--norc', '-e', '-o', 'pipefail', script],
                                            cwd=directory, env=env, stdout=subprocess.PIPE,
                                            stderr=subprocess.PIPE, start_new_session=True)
                    group = None
                    try:
                        active = os.path.join(directory, 'active')
                        until = time.monotonic() + 5
                        while not os.path.exists(active) and time.monotonic() < until:
                            time.sleep(0.01)
                        self.assertTrue(os.path.exists(active), 'synthetic SSH boundary was not reached')
                        with open(active) as handle: group = os.getpgid(int(handle.read()))
                        ready = b''
                        while not ready and time.monotonic() < until:
                            try: ready = os.read(alive, 5)
                            except BlockingIOError: pass
                            if not ready: time.sleep(0.01)
                        self.assertEqual(b'ready', ready, 'descendant did not open its liveness pipe')
                        os.kill(proc.pid, signum)  # The runner signals the entry PID, not its process group.
                        try:
                            stdout, stderr = proc.communicate(timeout=2)
                        except subprocess.TimeoutExpired:
                            self.fail('cancelled step left a driver/descendant holding its output pipes')
                        self.assertEqual(128 + signum, proc.returncode, (stdout, stderr))
                        self.assertIn(b'remote outcome is unknown', stderr)
                        self.assertIn(b'do not retry or resume automatically', stderr)
                        until = time.monotonic() + 2
                        while True:
                            try: remaining = os.read(alive, 1); break
                            except BlockingIOError:
                                if time.monotonic() >= until:
                                    self.fail('SSH descendant is still alive after cancellation')
                                time.sleep(0.01)
                        self.assertEqual(b'', remaining)
                        self.assertFalse(os.path.exists(os.path.join(directory, 'late')))
                        if phase != 'transport':
                            with open(os.path.join(directory, 'calls')) as handle:
                                self.assertEqual(['prepare'], handle.read().splitlines())
                            with open(os.path.join(directory, 'hold')) as handle:
                                self.assertEqual('held', handle.read())
                        else:
                            self.assertFalse(os.path.exists(os.path.join(directory, 'calls')))
                        # The separate liveness pipe also covers captured receipt-status output.
                        subprocess.run(['bash', '-e', '-c', step('Close the temporary SSH network gate')],
                                       cwd=directory, env=env, check=True)
                        with open(os.path.join(directory, 'cleanup')) as handle:
                            self.assertEqual('closed', handle.read())
                    finally:
                        for pid in (group, proc.pid if proc.poll() is None else None):
                            if pid is not None:
                                try: os.killpg(pid, signal.SIGKILL)
                                except ProcessLookupError: pass
                        proc.communicate()
                        os.close(alive)

    def test_cancellation_during_spawn_and_cleanup_still_reaps_the_group(self):
        previous = {sig: signal.getsignal(sig) for sig in (signal.SIGINT, signal.SIGTERM)}
        for signum in previous:
            with self.subTest(signum=signum):
                proc = mock.Mock(pid=12345, stdout=None, stderr=None)
                def start(*args, **kwargs):
                    signal.raise_signal(signum)
                    return proc
                def kill(*args):
                    signal.raise_signal(signal.SIGINT)
                    signal.raise_signal(signal.SIGTERM)
                with mock.patch.object(cd.subprocess, 'Popen', side_effect=start), \
                     mock.patch.object(cd.os, 'killpg', side_effect=kill) as terminate:
                    with self.assertRaises(cd.OperationCancelled):
                        cd.run_operation(['unused'], time.monotonic() + 7200)
                    terminate.assert_called_once_with(proc.pid, signal.SIGKILL)
                    proc.wait.assert_called_once_with()
                self.assertEqual(previous, {sig: signal.getsignal(sig) for sig in previous})

    def test_receipt_supervision_preserves_fresh_success_and_command_failure(self):
        with tempfile.TemporaryDirectory() as directory:
            path = os.path.join(directory, 'result.json')
            with open(path, 'w') as handle: json.dump({'result': 'READY_FRESH'}, handle)
            args = ['run-operation', '--job-deadline', str(time.monotonic() + 7200),
                    '--receipt-result', path, '--receipt-seconds', '1800', '--', 'unused']
            with mock.patch.object(cd, 'run_operation', return_value=0), \
                 mock.patch.object(cd, 'read_recovery_status') as status:
                self.assertEqual(0, cd.main(args))
                status.assert_not_called()
            with mock.patch.object(cd, 'run_operation', return_value=7), \
                 mock.patch.object(cd, 'wait_for_receipt') as receipt:
                self.assertEqual(7, cd.main(args))
                receipt.assert_not_called()

    def test_repeated_signal_at_cleanup_entry_cannot_skip_group_termination(self):
        source, first_line = inspect.getsourcelines(cd.ssh_process)
        cleanup_line = first_line + next(i for i, line in enumerate(source) if line.strip() == 'finally:') + 1
        for first, second in ((signal.SIGINT, signal.SIGTERM), (signal.SIGTERM, signal.SIGINT)):
            with self.subTest(first=first, second=second):
                proc = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(20)'],
                                        stdin=subprocess.DEVNULL, start_new_session=True)
                real_wait = proc.wait
                delivered = []
                def interrupt_wait(*args, **kwargs):
                    if kwargs and not delivered:
                        delivered.append(first)
                        signal.raise_signal(first)
                    return real_wait(*args, **kwargs)
                def trace(frame, event, arg):
                    if (event == 'line' and frame.f_code is cd.ssh_process.__wrapped__.__code__
                            and frame.f_lineno >= cleanup_line and delivered == [first]):
                        delivered.append(second)
                        signal.raise_signal(second)
                    return trace
                previous_trace = sys.gettrace()
                previous_handlers = {sig: signal.getsignal(sig) for sig in (first, second)}
                try:
                    with mock.patch.object(cd.subprocess, 'Popen', return_value=proc), \
                         mock.patch.object(proc, 'wait', side_effect=interrupt_wait), \
                         mock.patch.object(cd.os, 'killpg', wraps=os.killpg) as terminate, \
                         mock.patch('sys.stderr', new_callable=io.StringIO) as stderr:
                        sys.settrace(trace)
                        try:
                            rc = cd.main(['run-operation', '--job-deadline', str(time.monotonic() + 7200),
                                          '--', 'synthetic-ssh'])
                        finally:
                            sys.settrace(previous_trace)
                        self.assertEqual([first, second], delivered)
                        terminate.assert_called_once_with(proc.pid, signal.SIGKILL)
                        self.assertIsNotNone(proc.poll(), 'cleanup returned with the driver still alive')
                        self.assertEqual(128 + first, rc)
                        self.assertIn('remote outcome is unknown', stderr.getvalue())
                finally:
                    sys.settrace(previous_trace)
                    for sig, handler in previous_handlers.items(): signal.signal(sig, handler)
                    try: os.killpg(proc.pid, signal.SIGKILL)
                    except ProcessLookupError: pass
                    real_wait(timeout=2)

    def test_first_signal_during_successful_cleanup_prevents_phase_transition(self):
        capture = {'set_id': 'fixture', 'manifest_sha256': 'ab' * 32}
        status = {'hold': capture, 'staged_sets': [dict(capture, restore_qualified=True,
                                                      acknowledged='VERIFIED_INDEPENDENT+RESTORE_TESTED')]}
        for phase in ('operation', 'receipt'):
            for boundary in ('kill', 'wait', 'close', 'restore'):
                for signum in (signal.SIGINT, signal.SIGTERM):
                    with self.subTest(phase=phase, boundary=boundary, signum=signum), \
                         tempfile.TemporaryDirectory() as directory, ExitStack() as stack:
                        path = os.path.join(directory, 'result.json')
                        with open(path, 'w') as handle: json.dump({'capture': capture}, handle)
                        proc = mock.Mock(pid=12345, returncode=0)
                        proc.communicate.return_value = (json.dumps(status).encode(), b'')
                        delivered = []
                        cleaning = []
                        def cancel(at):
                            if at == boundary and not delivered:
                                delivered.append(signum)
                                signal.raise_signal(signum)
                        def wait(*args, **kwargs):
                            if not kwargs: cancel('wait')  # Reaping, after the successful command wait.
                            return 0
                        proc.wait.side_effect = wait
                        proc.stdout.close.side_effect = lambda: cancel('close')
                        real_signal = signal.signal
                        def install(sig, handler):
                            if cleaning: cancel('restore')
                            return real_signal(sig, handler)
                        def kill(*args):
                            cleaning.append(True)
                            cancel('kill')
                        stack.enter_context(mock.patch.object(cd.subprocess, 'Popen', return_value=proc))
                        terminate = stack.enter_context(mock.patch.object(cd.os, 'killpg',
                                                                          side_effect=kill))
                        stack.enter_context(mock.patch.object(cd.signal, 'signal', side_effect=install))
                        write = stack.enter_context(mock.patch.object(cd.rel, 'write_json'))
                        stderr = stack.enter_context(mock.patch('sys.stderr', new_callable=io.StringIO))
                        if phase == 'operation':
                            receipt = stack.enter_context(mock.patch.object(cd, 'wait_for_receipt', return_value=0))
                        else:
                            stack.enter_context(mock.patch.object(cd, 'run_operation', return_value=0))
                        rc = cd.main(['run-operation', '--job-deadline', str(time.monotonic() + 7200),
                                      '--receipt-result', path, '--receipt-seconds', '30', '--', 'synthetic-ssh'])
                        self.assertEqual([signum], delivered)
                        self.assertEqual(128 + signum, rc)
                        terminate.assert_called_once_with(proc.pid, signal.SIGKILL)
                        self.assertIn(mock.call(), proc.wait.call_args_list)
                        proc.stdout.close.assert_called_once_with()
                        proc.stderr.close.assert_called_once_with()
                        write.assert_not_called()
                        if phase == 'operation': receipt.assert_not_called()
                        self.assertIn('remote outcome is unknown', stderr.getvalue())
                        self.assertIn('do not retry or resume automatically', stderr.getvalue())

    def test_outer_handler_restoration_preserves_first_signal_and_restores_both_handlers(self):
        for phase in ('operation', 'receipt'):
            for first, second, placement in ((signal.SIGINT, signal.SIGTERM, 'before'),
                                              (signal.SIGTERM, signal.SIGINT, 'before'),
                                              (signal.SIGINT, signal.SIGTERM, 'after'),
                                              (signal.SIGTERM, signal.SIGINT, 'after')):
                with self.subTest(phase=phase, first=first, second=second, placement=placement), \
                     tempfile.TemporaryDirectory() as directory:
                    proc = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(20)'],
                                            start_new_session=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
                    real_wait, real_communicate, real_signal = proc.wait, proc.communicate, signal.signal
                    original = {sig: signal.getsignal(sig) for sig in (signal.SIGINT, signal.SIGTERM)}
                    previous_mask = signal.pthread_sigmask(signal.SIG_BLOCK, [])
                    installed, delivered, escaped = [], [], []
                    # A negative control must fail safely if a restored SIG_DFL
                    # slot receives the signal; never terminate the test runner.
                    for sig in original:
                        real_signal(sig, lambda signum, _frame: escaped.append(signum))
                    previous = {sig: signal.getsignal(sig) for sig in original}
                    def install(sig, handler):
                        installed.append(sig)
                        # Calls 5/6 restore the inner handlers. Calls 7/8 are the
                        # outer CLI restoration, which the existing oracle missed.
                        target = 8 if second == signal.SIGTERM else 7
                        inject = len(installed) == target
                        if inject and placement == 'before':
                            delivered.append(second)
                            signal.raise_signal(second)
                        old = real_signal(sig, handler)
                        if inject and placement == 'after':
                            delivered.append(second)
                            signal.raise_signal(second)
                        return old
                    def waiting(*args, **kwargs):
                        if kwargs and not delivered:
                            delivered.append(first)
                            signal.raise_signal(first)
                        return real_wait(*args, **kwargs)
                    def communicating(*args, **kwargs):
                        if not delivered:
                            delivered.append(first)
                            signal.raise_signal(first)
                        return real_communicate(*args, **kwargs)
                    try:
                        with mock.patch.object(cd.subprocess, 'Popen', return_value=proc), \
                             mock.patch.object(proc, 'wait', side_effect=waiting), \
                             mock.patch.object(proc, 'communicate', side_effect=communicating), \
                             mock.patch.object(cd.signal, 'signal', side_effect=install), \
                             mock.patch.object(cd.os, 'killpg', wraps=os.killpg) as terminate, \
                             mock.patch('sys.stderr', new_callable=io.StringIO):
                            if phase == 'operation':
                                args = ['run-operation', '--job-deadline', str(time.monotonic() + 7200),
                                        '--', 'synthetic-ssh']
                            else:
                                path = os.path.join(directory, 'result.json')
                                with open(path, 'w') as handle:
                                    json.dump({'capture': {'set_id': 'fixture', 'manifest_sha256': 'ab' * 32}}, handle)
                                args = ['wait-ack', '--result', path, '--seconds', '30']
                            self.assertEqual(128 + first, cd.main(args))
                        self.assertEqual([first, second], delivered)
                        terminate.assert_called_once_with(proc.pid, signal.SIGKILL)
                        self.assertIsNotNone(proc.poll())
                        self.assertTrue(proc.stdout.closed and proc.stderr.closed)
                        self.assertEqual(previous, {sig: signal.getsignal(sig) for sig in previous})
                        self.assertEqual([], escaped)
                        self.assertEqual(previous_mask, signal.pthread_sigmask(signal.SIG_BLOCK, []))
                    finally:
                        for sig, handler in original.items(): real_signal(sig, handler)
                        if proc.poll() is None: os.killpg(proc.pid, signal.SIGKILL)
                        real_wait(timeout=2)

    def test_status_capture_survives_cancellation_poll_intervals(self):
        popen = subprocess.Popen
        payload = json.dumps({'hold': {'set_id': 'fixture'}})
        script = ('import sys,time; sys.stdout.write(sys.argv[1][:10]); sys.stdout.flush(); '
                  'time.sleep(0.25); sys.stdout.write(sys.argv[1][10:]); sys.stderr.write("x" * 100000)')
        def status_process(command, **kwargs):
            return popen([sys.executable, '-c', script, payload], **kwargs)
        with mock.patch.object(cd.subprocess, 'Popen', side_effect=status_process):
            self.assertEqual(json.loads(payload), cd.read_recovery_status(2))

    def test_cli_keeps_first_cancellation_after_pending_check_and_during_reporting(self):
        script = textwrap.dedent('''
            import atexit, json, os, runpy, signal, subprocess, sys, time
            path, first, second, stage, marker = sys.argv[1:]
            first, second = int(first), int(second)
            created, delivered = [], []
            real_popen, real_pending = subprocess.Popen, signal.sigpending
            def spawn(*args, **kwargs):
                proc = real_popen(*args, **kwargs)
                created.append(proc)
                delivered.append(first)
                signal.raise_signal(first)
                return proc
            def pending():
                result = real_pending()
                if stage == 'post-pending' and delivered == [first]:
                    delivered.append(second)
                    signal.raise_signal(second)
                return result
            original_stderr = sys.stderr
            class Reporting:
                def write(self, value):
                    if stage == 'report' and 'CANCELLED:' in value and delivered == [first]:
                        delivered.append(second)
                        signal.raise_signal(second)
                    return original_stderr.write(value)
                def flush(self): original_stderr.flush()
            def finish():
                with open(marker, 'w') as handle:
                    json.dump({'delivered': delivered, 'reaped': all(p.poll() is not None for p in created),
                               'created': len(created)}, handle)
            atexit.register(finish)
            subprocess.Popen, signal.sigpending, sys.stderr = spawn, pending, Reporting()
            sys.argv = [path, 'run-operation', '--job-deadline', str(time.monotonic() + 7200),
                        '--', sys.executable, '-c', 'import time; time.sleep(20)']
            runpy.run_path(path, run_name='__main__')
        ''')
        for first, second in ((signal.SIGINT, signal.SIGTERM), (signal.SIGTERM, signal.SIGINT)):
            for stage in ('post-pending', 'report'):
                with self.subTest(first=first, second=second, stage=stage), tempfile.TemporaryDirectory() as directory:
                    marker = os.path.join(directory, 'result.json')
                    result = subprocess.run([sys.executable, '-c', script, cd.__file__, str(first), str(second),
                                             stage, marker], capture_output=True, timeout=5)
                    self.assertEqual(128 + first, result.returncode, result.stderr)
                    self.assertIn(b'remote outcome is unknown', result.stderr)
                    self.assertIn(b'do not retry or resume automatically', result.stderr)
                    with open(marker) as handle: evidence = json.load(handle)
                    self.assertEqual({'delivered': [first, second], 'reaped': True, 'created': 1}, evidence)

    def test_shutdown_window_preserves_existing_cost_policy(self):
        at = datetime.datetime(2026, 12, 5, 22, 0, tzinfo=datetime.timezone.utc)
        with self.assertRaises(rel.Refused): cd.check_window('00:00', 'prepare', at)
        cd.check_window('00:00', 'prepare', at - datetime.timedelta(seconds=1))
        cd.check_window('00:00', 'verify', at)
        with self.assertRaises(rel.Refused): cd.check_window('24:00', 'deploy', at)
        with self.assertRaises(rel.Refused): cd.check_window('22:00', 'deploy', at)

    def test_invalid_receipt_wait_is_refused_before_prepare_can_reach_the_vm(self):
        for value in ("0", "3601", "bad", "-1", "1.5", " 1800", "+1800"):
            with self.subTest(value=value), mock.patch.dict(os.environ, {"RECOVERY_ACK_WAIT_SECONDS": value}), \
                 mock.patch.object(cd, "check_window") as window, mock.patch("sys.stderr", new_callable=io.StringIO):
                self.assertEqual(2, cd.main(["window", "--operation", "prepare"]))
                window.assert_not_called()
        for value in (1, 3600, "1800"):
            self.assertEqual(int(value), cd.ack_wait_seconds(value))
        with self.assertRaises(rel.Refused): cd.ack_wait_seconds(True)
        for deadline in (None, 'bad', 'nan', 'inf', '0', '1'):
            env = {'RECOVERY_ACK_WAIT_SECONDS': '1800'}
            if deadline is not None: env['DEPLOYMENT_JOB_DEADLINE'] = deadline
            with self.subTest(deadline=deadline), mock.patch.dict(os.environ, env, clear=True), \
                 mock.patch.object(cd, 'check_window') as window, mock.patch('sys.stderr', new_callable=io.StringIO):
                self.assertEqual(2, cd.main(['window', '--operation', 'prepare']))
                window.assert_not_called()

    def test_timer_enable_replaces_bootstrap_schedule_and_restarts_active_timer(self):
        unit = "codemastery-capture.timer"
        with tempfile.TemporaryDirectory() as directory, mock.patch.object(ops, "SYSTEMD_DIR", directory), \
             mock.patch.object(ops, "config", return_value={"shutdown_utc": "00:00"}), \
             mock.patch.object(ops, "run") as run, mock.patch("sys.stdout", new_callable=io.StringIO):
            with open(os.path.join(directory, unit), "w") as handle:
                handle.write("OnCalendar=*-*-* 00,08,16:00:00 UTC\n")
            ops.op_timers(SimpleNamespace(action="enable", unit=unit))
            with open(os.path.join(directory, unit)) as handle:
                self.assertIn("05,13,21:00:00 UTC", handle.read())
            self.assertTrue(os.path.isfile(os.path.join(directory, "codemastery-capture.service")))
            self.assertFalse(os.path.exists(os.path.join(directory, "codemastery-tls-renew.timer")))
            self.assertEqual([mock.call(["systemctl", "daemon-reload"]),
                              mock.call(["systemctl", "enable", unit]),
                              mock.call(["systemctl", "restart", unit])], run.call_args_list)
        for cfg in ({}, {"shutdown_utc": "24:00"}):
            with mock.patch.object(ops, "config", return_value=cfg), mock.patch.object(ops, "run") as run, \
                 mock.patch.object(ops, "write_private") as write:
                with self.assertRaises(recovery.RecoveryError):
                    ops.op_timers(SimpleNamespace(action="enable", unit=unit))
                run.assert_not_called()
                write.assert_not_called()

    def test_ack_wait_never_treats_pg_only_or_suffix_as_full_restore(self):
        capture = {'set_id': 'CMRS-20261205T100000Z-pre-update-0011aabb', 'manifest_sha256': 'ab' * 32}
        result = {'capture': capture}
        status = {'hold': dict(capture), 'staged_sets': [dict(capture, acknowledged='VERIFIED_INDEPENDENT+PG_RESTORE_TESTED', restore_qualified=False)]}
        self.assertFalse(cd.acknowledgement(status, result)['ready'])
        status['staged_sets'][0]['acknowledged'] = 'VERIFIED_INDEPENDENT+RESTORE_TESTED'
        self.assertFalse(cd.acknowledgement(status, result)['ready'])
        status['staged_sets'][0]['restore_qualified'] = True
        self.assertTrue(cd.acknowledgement(status, result)['ready'])
        bad = copy.deepcopy(status); bad['hold']['deployment_attempt'] = 'attempted'
        with self.assertRaises(rel.Refused): cd.acknowledgement(bad, result)
        bad = copy.deepcopy(status); bad['staged_sets'][0]['manifest_sha256'] = 'cd' * 32
        with self.assertRaises(rel.Refused): cd.acknowledgement(bad, result)
        status['staged_sets'][0]['restore_qualified'] = False
        ticks = iter([0, 1, 2])
        self.assertFalse(cd.wait_for_ack(result, 2, lambda _: status, clock=lambda: next(ticks), sleep=lambda _: None))
        self.assertIn('remains held', result['blockers'][0].lower())

    def test_receipt_poll_reserves_cleanup_after_a_slow_prepare(self):
        capture = {'set_id': 'CMRS-20261205T100000Z-pre-update-0011aabb', 'manifest_sha256': 'ab' * 32}
        status = {'hold': dict(capture), 'staged_sets': [dict(capture, restore_qualified=False)]}
        for start in (6500, 6700):
            clock = [float(start)]
            reads = []
            def read_status(timeout):
                reads.append(timeout)
                self.assertLessEqual(clock[0] + timeout, 6600)
                return status
            result = {'capture': copy.deepcopy(capture)}
            self.assertFalse(cd.wait_for_ack(result, 1800, read_status, clock=lambda: clock[0],
                sleep=lambda seconds: clock.__setitem__(0, clock[0] + seconds), job_deadline=7200))
            self.assertEqual(float(max(start, 6600)), clock[0])
            self.assertEqual(start < 6600, bool(reads))
            self.assertEqual(capture, result['capture'])
            self.assertFalse(result['recovery_receipt']['ready'])
            self.assertIn('cleanup', result['blockers'][0])

    def test_receipt_poll_accepts_full_ack_only_before_the_remaining_deadline(self):
        capture = {'set_id': 'CMRS-20261205T100000Z-pre-update-0011aabb', 'manifest_sha256': 'ab' * 32}
        status = {'hold': dict(capture), 'staged_sets': [dict(capture, restore_qualified=True,
            acknowledged='VERIFIED_INDEPENDENT_AZURE+RESTORE_TESTED')]}
        result = {'capture': capture}
        read = mock.Mock(return_value=status)
        self.assertTrue(cd.wait_for_ack(result, 1800, read, clock=lambda: 6599, job_deadline=7200))
        read.assert_called_once_with(1)
        clock = [6599.0]
        def late_status(timeout):
            clock[0] += 2
            return status
        result = {'capture': capture}
        self.assertFalse(cd.wait_for_ack(result, 1800, late_status, clock=lambda: clock[0], job_deadline=7200))
        self.assertFalse(result['recovery_receipt']['ready'])

    def test_receipt_status_timeout_retains_hold_without_claiming_ack(self):
        capture = {'set_id': 'CMRS-20261205T100000Z-pre-update-0011aabb', 'manifest_sha256': 'ab' * 32}
        clock = [6500.0]
        def timeout(seconds):
            clock[0] += seconds
            raise subprocess.TimeoutExpired('read-only status', seconds)
        result = {'capture': capture}
        self.assertFalse(cd.wait_for_ack(result, 1800, timeout, clock=lambda: clock[0], job_deadline=7200))
        self.assertLessEqual(clock[0], 6600)
        self.assertEqual(capture, result['capture'])
        self.assertFalse(result['recovery_receipt']['ready'])

    def test_status_timeout_also_terminates_descendants_holding_output_pipes(self):
        popen = subprocess.Popen
        def slow_transport(command, **kwargs):
            return popen(['/bin/sh', '-c', 'sleep 3 & wait'], **kwargs)
        start = time.monotonic()
        with mock.patch.object(cd.subprocess, 'Popen', side_effect=slow_transport):
            with self.assertRaises(subprocess.TimeoutExpired): cd.read_recovery_status(0.1)
        self.assertLess(time.monotonic() - start, 2)

    def test_attested_upload_input_is_checked_before_staging_mutations(self):
        args = ops.preflight_args({'env_file': '/private/runtime.env', 'origin': 'https://codemastery.app'}, '/source',
                                  {'compatibility': {'upload_max_bytes': 20971520}})
        self.assertEqual(args[-2:], ['--expected-upload-size-bytes', '20971520'])
        for value in (True, 0, -1, 2147483648, '20971520'):
            with self.assertRaises(recovery.RecoveryError):
                ops.preflight_args({'env_file': '/env', 'origin': 'https://codemastery.app'}, '/src',
                                   {'compatibility': {'upload_max_bytes': value}})

    def test_deploy_pins_revalidated_execution_config_before_releasing_the_hold(self):
        custody_cases = ('symlink', 'unsafe-mode', 'hardlink', 'unsafe-directory', 'fifo')
        for change in ('before-snapshot', 'after-snapshot') + custody_cases:
            with self.subTest(change=change), tempfile.TemporaryDirectory() as directory, ExitStack() as stack:
                env_path = os.path.join(directory, 'runtime.env')
                original = b'MAX_UPLOAD_SIZE=20971520\n'
                with open(env_path, 'wb') as handle: handle.write(original)
                os.chmod(env_path, 0o600)
                cfg = {'shutdown_utc': '00:00', 'env_file': env_path, 'origin': 'https://codemastery.app',
                       'wait_timeout': 60, 'stop_timeout': 30}
                release_dir = os.path.join(directory, 'releases', 'v1.0.0')
                os.makedirs(release_dir)
                archive = os.path.join(release_dir, 'images.tar')
                with open(archive, 'wb') as handle: handle.write(b'synthetic archive')
                os.makedirs(os.path.join(directory, 'backup'))
                os.makedirs(os.path.join(directory, 'deployments'))
                hold = os.path.join(directory, 'backup', 'hold.json')
                with open(hold, 'w') as handle:
                    json.dump({'postgres': 'fixture-postgres', 'restart_policies': {}}, handle)
                release = {'version': 'v1.0.0', 'source_revision': 'a' * 40,
                           'archive': {'name': 'images.tar', 'sha256': ops.sha256(archive)},
                           'compatibility': {'upload_max_bytes': 20971520},
                           'candidate': {'run': {'url': 'https://fixture.invalid/run/1'}}}
                def evaluate(*args):
                    if change == 'before-snapshot':
                        with open(env_path, 'wb') as handle: handle.write(b'MAX_UPLOAD_SIZE=1\n')
                    elif change == 'symlink':
                        alternate = os.path.join(directory, 'alternate.env')
                        with open(alternate, 'wb') as handle: handle.write(original)
                        os.chmod(alternate, 0o600)
                        os.unlink(env_path)
                        os.symlink(alternate, env_path)
                    elif change == 'unsafe-mode':
                        os.chmod(env_path, 0o644)
                    elif change == 'hardlink':
                        os.link(env_path, os.path.join(directory, 'second-link.env'))
                    elif change == 'unsafe-directory':
                        os.chmod(directory, 0o755)
                    elif change == 'fifo':
                        os.unlink(env_path)
                        os.mkfifo(env_path, 0o600)
                    return {'blockers': [], 'existing_state': True, 'preflight': 'PASS', 'image_store': 'graphdriver'}
                executions, snapshots = [], []
                def execute(argv, log_path, **kwargs):
                    self.assertIn('--expected-upload-size-bytes', argv)
                    self.assertEqual('20971520', argv[argv.index('--expected-upload-size-bytes') + 1])
                    path = argv[argv.index('--env-file') + 1]
                    self.assertNotEqual(env_path, path)
                    with open(path, 'rb') as handle: content = handle.read()
                    self.assertEqual(0o600, os.stat(path).st_mode & 0o777)
                    self.assertEqual(0o700, os.stat(os.path.dirname(path)).st_mode & 0o777)
                    if argv[2] == 'preflight':
                        snapshots.append(path)
                        with open(hold) as handle: self.assertNotIn('deployment_attempt', json.load(handle))
                        if change == 'after-snapshot':
                            with open(env_path, 'wb') as handle: handle.write(b'MAX_UPLOAD_SIZE=1\n')
                        return 0 if content == original else 2
                    self.assertEqual('all', argv[2])
                    self.assertEqual(snapshots, [path])
                    self.assertEqual(original, content)
                    with open(hold) as handle: self.assertIn('deployment_attempt', json.load(handle))
                    executions.append(argv)
                    return 0
                for name, value in (('STATE', directory), ('RUN_DIR', directory),
                                    ('config', mock.Mock(return_value=cfg)), ('Lock', mock.MagicMock()),
                                    ('utc_now', mock.Mock(return_value=datetime.datetime(2026, 12, 5, 12, tzinfo=datetime.timezone.utc))),
                                    ('new_log', mock.Mock(return_value=os.path.join(directory, 'operation.log'))),
                                    ('read_release', mock.Mock(return_value=release)),
                                    ('install_source', mock.Mock(return_value=('/source', 'ready'))),
                                    ('evaluate', mock.Mock(side_effect=evaluate)),
                                    ('pg_container', mock.Mock(return_value=(None, {}))),
                                    ('recovery_gate', mock.Mock(return_value={'problems': [], 'set_id': 'fixture', 't_cut': 'fixture'})),
                                    ('expected_images', mock.Mock(return_value={})),
                                    ('decode_context', mock.Mock(return_value={k: 'authority' for k in
                                        ('authorization', 'public_exposure_authorization', 'packet_filter_verification')})),
                                    ('run_logged', mock.Mock(side_effect=execute)),
                                    ('verify_state', mock.Mock(return_value={'problems': []})),
                                    ('record', mock.Mock()), ('emit', mock.Mock(return_value=0))):
                    stack.enter_context(mock.patch.object(ops, name, value))
                fence = stack.enter_context(mock.patch.object(recovery, 'pg_fence'))
                policies = stack.enter_context(mock.patch.object(recovery, 'restore_policies'))
                args = SimpleNamespace(version='v1.0.0', release_json_sha256='ab' * 32, context='fixture',
                                       recovery_set='fixture', recovery_manifest_sha256='cd' * 32)
                if change != 'after-snapshot':
                    error = 'runtime environment custody' if change in custody_cases else 'execution configuration preflight failed'
                    with self.assertRaisesRegex(recovery.RecoveryError, error):
                        ops.op_deploy(args)
                    fence.assert_not_called()
                    policies.assert_not_called()
                    with open(hold) as handle: self.assertNotIn('deployment_attempt', json.load(handle))
                    self.assertFalse(executions)
                else:
                    self.assertEqual(0, ops.op_deploy(args))
                    fence.assert_called_once()
                    policies.assert_called_once()
                    self.assertEqual(1, len(executions))
                self.assertEqual(0 if change in custody_cases else 1, len(snapshots))
                for path in snapshots: self.assertFalse(os.path.exists(path))
                self.assertFalse(any(name.startswith('deploy-env-') for name in os.listdir(directory)))

    def test_runtime_copy_uses_the_validated_descriptor_and_refuses_foreign_ownership(self):
        with tempfile.TemporaryDirectory() as directory:
            path = os.path.join(directory, 'runtime.env')
            alternate = os.path.join(directory, 'alternate.env')
            for name, content in ((path, b'validated bytes'), (alternate, b'substituted bytes')):
                with open(name, 'wb') as handle: handle.write(content)
                os.chmod(name, 0o600)
            real_open = os.open
            def replace_after_open(name, flags, **kwargs):
                descriptor = real_open(name, flags, **kwargs)
                if name == 'runtime.env':
                    os.rename(path, os.path.join(directory, 'held.env'))
                    os.symlink(alternate, path)
                return descriptor
            with mock.patch.object(ops.os, 'open', side_effect=replace_after_open):
                self.assertEqual(b'validated bytes', ops.read_private_environment(path))
            real_fstat = os.fstat
            def foreign_owner(descriptor):
                current = real_fstat(descriptor)
                if ops.stat.S_ISREG(current.st_mode):
                    return SimpleNamespace(st_mode=current.st_mode, st_uid=os.geteuid() + 1, st_nlink=1)
                return current
            with mock.patch.object(ops.os, 'fstat', side_effect=foreign_owner):
                with self.assertRaisesRegex(recovery.RecoveryError, 'runtime environment custody'):
                    ops.read_private_environment(alternate)


class WorkstationHandoff(unittest.TestCase):
    def test_cache_archive_headers_reject_traversal_links_and_pax_paths(self):
        for name in ("../escape", "/absolute", "blobs/sha256/../escape", "blobs\\sha256\\escape", "extra"):
            with self.subTest(name=name), self.assertRaises(recovery.RecoveryError):
                recovery.cache_archive_member(tarfile.TarInfo(name))
        for kind in (tarfile.SYMTYPE, tarfile.LNKTYPE, tarfile.CHRTYPE):
            member = tarfile.TarInfo("index.json")
            member.type = kind
            with self.subTest(kind=kind), self.assertRaises(recovery.RecoveryError):
                recovery.cache_archive_member(member)
        member = tarfile.TarInfo("blobs/sha256/" + "a" * 64)
        member.size = 42
        member.pax_headers = {"path": "../escape", "linkpath": "/absolute"}
        header = recovery.cache_archive_member(member)
        self.assertEqual(header.name, member.name)
        self.assertEqual(header.size, 42)
        self.assertEqual(header.pax_headers, {})

    def test_captured_selector_tracks_each_authenticated_point(self):
        ws = mock.Mock()
        cfg = {"restore_test": {"postgres_image": "captured", "minio_escrow": "/private/escrow",
                                "helper_image": "helper"}}
        restore = recovery.publisher_restore(ws, cfg)
        with mock.patch.object(recovery, "restore_test", return_value={"postgres": "PASS"}) as run:
            for digest in ("sha256:" + "a" * 64, "sha256:" + "b" * 64):
                manifest = {"postgres": {"container_image": digest}}
                restore("point", manifest)
                run.assert_called_with("point", manifest, ws, digest, minio_escrow="/private/escrow",
                                       helper_image="helper")
            for bad in (None, "postgres:latest", "sha256:" + "a" * 63):
                with self.subTest(image=bad), self.assertRaises(recovery.RecoveryError):
                    restore("point", {"postgres": {"container_image": bad}})
            self.assertEqual(run.call_count, 2)

    def test_legacy_selector_and_disabled_restore_are_preserved(self):
        self.assertIsNone(recovery.publisher_restore(mock.Mock(), {}))
        with mock.patch.object(recovery, "restore_test") as run:
            recovery.publisher_restore(None, {"restore_test": {"postgres_image": "pinned"}})("point", {})
            self.assertEqual(run.call_args.args[3], "pinned")

    def test_offline_vm_still_reports_age_without_publication(self):
        ws = mock.Mock()
        ws.config.return_value = {"vm": {}, "producer_key_sha256": "a" * 64}
        age = {"independent": {"state": "WARNING"}, "azure": {"state": "BREACH"}}
        with mock.patch.object(recovery, "Workstation", return_value=ws), \
                mock.patch.object(recovery, "Remote") as remote, \
                mock.patch.object(recovery, "workstation_status", return_value=age), \
                mock.patch.object(recovery, "publish_set") as publish, \
                mock.patch("sys.stdout", new_callable=io.StringIO) as output:
            remote.return_value.ops.side_effect = recovery.RecoveryError("VM offline")
            self.assertEqual(recovery.cmd_publish(SimpleNamespace(home="home", set=None, allow_older=False)), 1)
            report = json.loads(output.getvalue())
            self.assertEqual(report["status"], age)
            self.assertEqual(report["published"], [])
            publish.assert_not_called()

    def test_missing_requested_set_and_cloud_breach_refuse_success(self):
        ws = mock.Mock()
        ws.config.return_value = {"vm": {}, "producer_key_sha256": "a" * 64}
        for requested, cloud in (("absent", "OK"), (None, "BREACH")):
            with self.subTest(requested=requested, cloud=cloud), \
                    mock.patch.object(recovery, "Workstation", return_value=ws), \
                    mock.patch.object(recovery, "Remote") as remote, \
                    mock.patch.object(recovery, "workstation_status", return_value={
                        "independent": {"state": "OK"}, "azure": {"state": cloud}}), \
                    mock.patch("sys.stdout", new_callable=io.StringIO):
                remote.return_value.ops.return_value = b"[]"
                self.assertEqual(recovery.cmd_publish(SimpleNamespace(home="home", set=requested,
                                                                      allow_older=False)), 1)

    def cache_fixture(self, directory, store, reject=None, collision=False):
        from infrastructure.release.tests.test_release import build_archive
        original = "codemastery.invalid/postgres:release"
        archive = os.path.join(directory, "images.tar")
        build_archive(archive, [(original, "retained-image")])
        identity = rel.archive_identities(archive, [original])[original]
        manifest = {"tooling": {"sha": "a" * 40}, "version": "v0.1.0-rc.3",
                    "archive": {"name": "images.tar", "sha256": recovery.sha256_file(archive)},
                    "images": {"postgres": dict(identity, release_ref=original)}}
        recovery.write_private(os.path.join(directory, "release.json"), recovery.dump_json(manifest))
        commands, states = [], {original: "sha256:" + "c" * 64}
        cache_ref = "codemastery-recovery.invalid/postgres:" + recovery.sha256_file(os.path.join(directory, "release.json"))
        self.assertEqual(rel.normalize_reference(cache_ref)[0], cache_ref.rsplit(":", 1)[0])
        if collision:
            states[cache_ref] = "sha256:" + "d" * 64
        docker = mock.Mock()
        def command(argv, what):
            commands.append(what)
            if reject == what:
                raise recovery.RecoveryError("injected refusal")
            if what == "tooling revision": return ("a" * 40).encode()
            if what == "tooling root": return ROOT.encode()
            if what == "renamed archive identity verification":
                return json.dumps(rel.archive_identities(argv[4], argv[6::2])).encode()
            return b""
        def run(*argv, **kw):
            if argv[0] == "info":
                return json.dumps([["driver-type", "io.containerd.snapshotter.v1"]] if store == "containerd" else [])
            if argv[0] == "image": return states.get(argv[-1])
            if argv[0] == "load":
                identities = rel.archive_identities(argv[-1], [cache_ref])
                states.update({ref: data[store] for ref, data in identities.items()})
                states.update({data[store]: data[store] for data in identities.values()})
                return "loaded"
            self.fail("unexpected Docker operation: " + repr(argv))
        docker.run.side_effect = run
        docker.inspect.side_effect = lambda ref, template: states[ref]
        return docker, command, commands, states, original, identity

    def test_cache_preserves_old_tags_and_both_image_store_identities(self):
        for store in ("containerd", "graphdriver"):
            with self.subTest(store=store), tempfile.TemporaryDirectory() as d:
                docker, command, commands, states, original, identity = self.cache_fixture(d, store)
                with mock.patch.object(recovery, "release_command", side_effect=command):
                    result = recovery.cache_release_images(d, ROOT, ROOT, "v0.1.0-rc.3", docker)
                self.assertEqual(result["result"], "CACHED")
                self.assertEqual(states[original], "sha256:" + "c" * 64)
                self.assertEqual(list(result["images"].values()), [identity[store]])
                self.assertEqual(commands[0], "release manifest attestation")
                self.assertLess(commands.index("online release package verification"),
                                commands.index("renamed archive identity verification"))

    def test_cache_never_loads_on_failed_auth_verifier_identity_or_collision(self):
        for reject, collision in (("release manifest attestation", False),
                                  ("online release package verification", False),
                                  ("renamed archive identity verification", False), (None, True)):
            with self.subTest(reject=reject, collision=collision), tempfile.TemporaryDirectory() as d:
                docker, command, commands, states, original, identity = self.cache_fixture(d, "containerd", reject,
                                                                                          collision)
                with mock.patch.object(recovery, "release_command", side_effect=command), \
                        self.assertRaises(recovery.RecoveryError):
                    recovery.cache_release_images(d, ROOT, ROOT, "v0.1.0-rc.3", docker)
                self.assertFalse(any(c.args[0] == "load" for c in docker.run.call_args_list))
                if reject == "release manifest attestation":
                    self.assertEqual(commands, ["release manifest attestation"])

    def test_cache_refuses_wrong_tooling_dirty_checkout_or_changed_identity(self):
        for stage in ("tooling revision", "tooling root", "tooling cleanliness", "renamed archive identity verification"):
            with self.subTest(stage=stage), tempfile.TemporaryDirectory() as d:
                docker, command, commands, states, original, identity = self.cache_fixture(d, "containerd")
                def changed(argv, what):
                    result = command(argv, what)
                    if what != stage: return result
                    if stage == "tooling revision": return ("b" * 40).encode()
                    if stage == "tooling root": return os.path.dirname(ROOT).encode()
                    if stage == "tooling cleanliness": return b" M infrastructure/release/verify-release.sh\n"
                    identities = json.loads(result)
                    next(iter(identities.values()))["containerd"] = "sha256:" + "f" * 64
                    return json.dumps(identities).encode()
                with mock.patch.object(recovery, "release_command", side_effect=changed), \
                        self.assertRaises(recovery.RecoveryError):
                    recovery.cache_release_images(d, ROOT, ROOT, "v0.1.0-rc.3", docker)
                self.assertFalse(any(c.args[0] == "load" for c in docker.run.call_args_list))
                if stage != "renamed archive identity verification":
                    self.assertNotIn("online release package verification", commands)


class OperationalReviewRegression(unittest.TestCase):
    def test_cross_store_mismatch_refuses_before_loading(self):
        for store, target in (("containerd", "graphdriver"), ("graphdriver", "containerd")):
            with self.subTest(store=store), tempfile.TemporaryDirectory() as d:
                docker, command, commands, states, original, identity = WorkstationHandoff().cache_fixture(d, store)
                with mock.patch.object(recovery, "release_command", side_effect=command), \
                        self.assertRaisesRegex(recovery.RecoveryError, "exact image IDs"):
                    recovery.cache_release_images(d, ROOT, ROOT, "v0.1.0-rc.3", docker, recovery_store=target)
                self.assertFalse(any(c.args[0] == "load" for c in docker.run.call_args_list))
                self.assertEqual(states[original], "sha256:" + "c" * 64)

    def test_cache_bad_archive_never_reaches_docker_load(self):
        for kind in ("duplicate", "traversal", "absolute", "symlink", "pax", "extra"):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as d:
                docker, command, commands, states, original, identity = WorkstationHandoff().cache_fixture(d, "containerd")
                archive = os.path.join(d, "images.tar")
                with tarfile.open(archive) as src:
                    index = src.extractfile("index.json").read()
                name = {"duplicate": "index.json", "traversal": "../escape", "absolute": "/escape",
                        "symlink": "oci-layout", "pax": "oci-layout", "extra": "unexpected.json"}[kind]
                header = tarfile.TarInfo(name)
                data = index if kind == "duplicate" else b"{}"
                header.size = len(data)
                if kind == "symlink":
                    header.type, header.linkname, header.size = tarfile.SYMTYPE, "/escape", 0
                if kind == "pax": header.pax_headers = {"path": "../escape"}
                with tarfile.open(archive, "a") as dst:
                    dst.addfile(header, None if kind == "symlink" else io.BytesIO(data))
                path = Path(d, "release.json")
                manifest = json.loads(path.read_text())
                manifest["archive"]["sha256"] = recovery.sha256_file(archive)
                path.write_bytes(recovery.dump_json(manifest))
                def checked(argv, what):
                    try: return command(argv, what)
                    except rel.Refused as exc: raise recovery.RecoveryError(str(exc)) from exc
                with mock.patch.object(recovery, "release_command", side_effect=checked), \
                        self.assertRaises(recovery.RecoveryError):
                    recovery.cache_release_images(d, ROOT, ROOT, "v0.1.0-rc.3", docker)
                self.assertFalse(any(c.args[0] == "load" for c in docker.run.call_args_list))

    def test_current_vm_images_require_exact_resolution_before_prepare(self):
        with tempfile.TemporaryDirectory() as d:
            plan = {"containers": {service: {"image": "sha256:" + char * 64}
                                   for service, char in (("postgres", "a"), ("minio", "b"), ("minio-init", "c"))}}
            path = os.path.join(d, "plan.json")
            for bad in (None, "missing", "alias", "mutable", "absent_service"):
                trial = copy.deepcopy(plan)
                if bad == "mutable": trial["containers"]["postgres"]["image"] = "postgres:latest"
                if bad == "absent_service": del trial["containers"]["minio-init"]
                recovery.write_private(path, recovery.dump_json(trial))
                def image(*argv, **kw):
                    if bad == "missing": return None
                    if bad == "alias": return "sha256:" + "f" * 64
                    return argv[-1]
                with self.subTest(bad=bad), mock.patch.object(recovery, "Docker") as docker, \
                        mock.patch("sys.stdout", new_callable=io.StringIO) as out:
                    docker.return_value.run.side_effect = image
                    if bad is None:
                        self.assertEqual(recovery.cmd_check_images(SimpleNamespace(plan=path)), 0)
                        self.assertEqual(json.loads(out.getvalue())["result"], "AVAILABLE")
                    else:
                        with self.assertRaises(recovery.RecoveryError):
                            recovery.cmd_check_images(SimpleNamespace(plan=path))
                    self.assertTrue(all(c.args[:4] == ("image", "inspect", "--format", "{{.Id}}")
                                        for c in docker.return_value.run.call_args_list))

    def test_cache_snapshot_refuses_links_directories_and_special_files(self):
        for kind in ("symlink", "directory", "fifo"):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as d:
                package = os.path.join(d, "package")
                os.mkdir(package)
                path = os.path.join(package, "entry")
                if kind == "symlink": os.symlink("../target", path)
                elif kind == "directory": os.mkdir(path)
                else: os.mkfifo(path)
                with mock.patch.object(recovery, "release_command") as command, \
                        self.assertRaises(recovery.RecoveryError):
                    recovery.cache_release_images(package, ROOT, ROOT, "v0.1.0-rc.3")
                command.assert_not_called()

    def test_cache_snapshot_refusals_close_input_descriptors(self):
        for kind in ("directory", "fifo", "symlink"):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as d:
                path = os.path.join(d, "entry")
                if kind == "directory": os.mkdir(path)
                elif kind == "fifo": os.mkfifo(path)
                else: os.symlink("missing", path)
                before = len(os.listdir("/dev/fd"))
                for _ in range(3):
                    with self.assertRaises(recovery.RecoveryError):
                        recovery.cache_release_images(d, ROOT, ROOT, "v0.1.0-rc.3")
                self.assertEqual(len(os.listdir("/dev/fd")), before)

    def test_cache_verifiers_use_one_private_package_and_cleanup_after_refusal(self):
        for failure in (False, True):
            with self.subTest(failure=failure), tempfile.TemporaryDirectory() as d:
                docker, command, commands, states, original, identity = WorkstationHandoff().cache_fixture(d, "containerd")
                seen = []
                def verify(argv, what):
                    if what == "release manifest attestation":
                        seen.append(os.path.dirname(argv[3]))
                        self.assertNotEqual(seen[0], d)
                        self.assertEqual(os.stat(seen[0]).st_mode & 0o777, 0o700)
                        self.assertEqual(os.stat(argv[3]).st_mode & 0o777, 0o600)
                        # A later substitution of the caller's manifest cannot
                        # select different tooling or images for this operation.
                        Path(d, "release.json").write_text("{}")
                    if what == "online release package verification":
                        self.assertEqual(argv[2], seen[0])
                        self.assertEqual(json.loads(Path(argv[2], "release.json").read_text())["version"], "v0.1.0-rc.3")
                        if failure: raise recovery.RecoveryError("injected verifier refusal")
                    return command(argv, what)
                with mock.patch.object(recovery, "release_command", side_effect=verify):
                    if failure:
                        with self.assertRaises(recovery.RecoveryError):
                            recovery.cache_release_images(d, ROOT, ROOT, "v0.1.0-rc.3", docker)
                    else:
                        self.assertEqual(recovery.cache_release_images(d, ROOT, ROOT, "v0.1.0-rc.3", docker)["result"], "CACHED")
                self.assertFalse(os.path.exists(seen[0]))
                if failure: self.assertFalse(any(c.args[0] == "load" for c in docker.run.call_args_list))

    def test_unavailable_azure_reports_local_age_and_never_acknowledges(self):
        for error in (recovery.RecoveryError("Entra unavailable"), OSError("token tool unavailable")):
            with self.subTest(error=type(error).__name__), tempfile.TemporaryDirectory() as d:
                ws = recovery.Workstation(d)
                cfg = {"vm": {}, "producer_key_sha256": "a" * 64, "azure": {"account": "configured"}}
                with mock.patch.object(recovery, "Workstation", return_value=ws), \
                        mock.patch.object(ws, "config", return_value=cfg), \
                        mock.patch.object(recovery, "Remote") as remote, \
                        mock.patch.object(recovery, "Blob", side_effect=error), \
                        mock.patch.object(recovery, "publish_set") as publish, \
                        mock.patch("sys.stdout", new_callable=io.StringIO) as out:
                    remote.return_value.ops.return_value = b"[]"
                    self.assertEqual(recovery.cmd_publish(SimpleNamespace(home=d, set=None, allow_older=False)), 1)
                    self.assertEqual(json.loads(out.getvalue())["status"]["azure"]["state"], "MISSING")
                    publish.assert_not_called()
                    self.assertEqual(remote.return_value.ops.call_args_list, [mock.call("recovery-list")])

    def test_age_states_do_not_depend_on_azure_connectivity(self):
        complete = {k: "PASS" for k in ("postgres", "minio_boot", "minio_objects", "minio_iam")}
        for hours, expected in ((None, "MISSING"), (-1, "CLOCK_ERROR"), (0, "OK"), (16, "WARNING"),
                                (24, "WARNING"), (25, "BREACH")):
            with self.subTest(hours=hours), tempfile.TemporaryDirectory() as d:
                ws = recovery.Workstation(d)
                if hours is not None:
                    cut = now() - datetime.timedelta(hours=hours)
                    entry = dict(pt(cut.strftime("%Y%m%dT%H%M%SZ")), schema=recovery.LEDGER_SCHEMA,
                                 independent="VERIFIED", azure="PUBLISHED", restore_test=complete)
                    os.makedirs(ws.path("sets", entry["set_id"]))
                    ws.append_ledger(entry)
                result = recovery.workstation_status(ws, now=now(), azure_configured=True)
                self.assertEqual({value["state"] for value in result.values()}, {expected})
                if hours is None:
                    self.assertEqual(recovery.workstation_status(ws, now=now())["azure"]["state"], "NOT_CONFIGURED")

    def test_exact_tls_due_boundary(self):
        for seconds in (30 * 86400 + 23 * 3600, 30 * 86400 + 1, 30 * 86400, 30 * 86400 - 1):
            with self.subTest(seconds=seconds), tempfile.TemporaryDirectory() as d:
                leaf = {"sha256": "a", "not_after": recovery.iso(now() + datetime.timedelta(seconds=seconds)),
                        "days_left": seconds // 86400}
                cfg = {"origin": "https://codemastery.app", "tls_dir": d, "acme_home": d}
                with mock.patch.object(ops, "file_leaf", return_value=leaf), \
                        mock.patch.object(ops, "served_certificate", return_value=leaf), \
                        mock.patch.object(ops, "utc_now", return_value=now()), \
                        mock.patch.object(ops, "state", side_effect=lambda *parts: os.path.join(d, *parts)):
                    self.assertEqual(ops.tls_status(cfg)["renewal_due"], seconds <= 30 * 86400)

    def test_tls_eligibility_is_checked_after_lock_admission(self):
        for transition in ("renewed", "frozen"):
            with self.subTest(transition=transition), tempfile.TemporaryDirectory() as d:
                open(os.path.join(d, "acme.sh"), "w").close()
                cfg = {"origin": "https://codemastery.app", "acme_home": d}
                status = {"renewal_due": True, "installed": {"days_left": 1}}
                frozen = [False]
                def admit():
                    if transition == "renewed":
                        status.update(renewal_due=False, installed={"days_left": 90})
                    else:
                        frozen[0] = True
                with mock.patch.object(ops, "config", return_value=cfg), \
                        mock.patch.object(ops, "tls_status", side_effect=lambda cfg: dict(status)), \
                        mock.patch.object(ops, "Lock") as lock, \
                        mock.patch.object(ops.os.path, "exists", side_effect=lambda p: frozen[0]), \
                        mock.patch.object(ops.recovery, "Docker") as docker, \
                        mock.patch.object(ops, "emit", side_effect=lambda value: value):
                    lock.return_value.__enter__.side_effect = admit
                    docker.return_value.project_containers.side_effect = AssertionError("ingress accessed on stale eligibility")
                    if transition == "frozen":
                        with self.assertRaisesRegex(recovery.RecoveryError, "freeze"):
                            ops.op_tls_renew(SimpleNamespace(force=False, staging=False))
                    else:
                        self.assertEqual(ops.op_tls_renew(SimpleNamespace(force=False, staging=False))["result"], "NOT_DUE")
                    docker.assert_not_called()

    def test_configured_azure_missing_is_reported_offline_without_connecting(self):
        with tempfile.TemporaryDirectory() as d:
            ws = recovery.Workstation(d)
            cfg = {"vm": {}, "producer_key_sha256": "a" * 64,
                   "azure": {"account": "configured", "container": "recovery"}}
            with mock.patch.object(recovery, "Workstation", return_value=ws), \
                    mock.patch.object(ws, "config", return_value=cfg), \
                    mock.patch.object(recovery, "Remote") as remote, \
                    mock.patch.object(recovery, "Blob") as blob, \
                    mock.patch("sys.stdout", new_callable=io.StringIO) as out:
                remote.return_value.ops.side_effect = recovery.RecoveryError("VM offline")
                self.assertEqual(recovery.cmd_publish(SimpleNamespace(home=d, set=None, allow_older=False)), 1)
                self.assertEqual(json.loads(out.getvalue())["status"]["azure"]["state"], "MISSING")
                blob.assert_not_called()

    def test_status_exit_includes_configured_cloud_breach(self):
        with tempfile.TemporaryDirectory() as d:
            ws = recovery.Workstation(d)
            cfg = {"vm": {}, "producer_key_sha256": "a" * 64,
                   "azure": {"account": "configured", "container": "recovery"}}
            complete = {k: "PASS" for k in ("postgres", "minio_boot", "minio_objects", "minio_iam")}
            for hours, cloud in ((1, "NOT_CONFIGURED"), (25, "PUBLISHED")):
                cut = now() - datetime.timedelta(hours=hours)
                entry = dict(pt(cut.strftime("%Y%m%dT%H%M%SZ")), schema=recovery.LEDGER_SCHEMA, independent="VERIFIED", azure=cloud,
                             restore_test=complete)
                os.makedirs(ws.path("sets", entry["set_id"]))
                ws.append_ledger(entry)
            with mock.patch.object(recovery, "Workstation", return_value=ws), \
                    mock.patch.object(ws, "config", return_value=cfg), \
                    mock.patch.object(recovery, "utc_now", return_value=now()), \
                    mock.patch.object(recovery, "Blob") as blob, \
                    mock.patch("sys.stdout", new_callable=io.StringIO) as out:
                self.assertEqual(recovery.cmd_status(SimpleNamespace(home=d)), 1)
                status = json.loads(out.getvalue())
                self.assertEqual(status["independent"]["state"], "OK")
                self.assertEqual(status["azure"]["state"], "BREACH")
                blob.assert_not_called()

    def test_cache_loads_verified_snapshot_when_input_archive_changes(self):
        fixture = WorkstationHandoff()
        with tempfile.TemporaryDirectory() as d:
            docker, command, commands, states, original, identity = fixture.cache_fixture(d, "containerd")
            archive = os.path.join(d, "images.tar")
            original_run = docker.run.side_effect
            def run(*argv, **kwargs):
                if argv[0] == "info":
                    # Replace only a layer. The identity-only verifier follows the
                    # index/config but cannot authenticate all layer payloads.
                    with tarfile.open(archive) as src:
                        entries = [(m, src.extractfile(m).read()) for m in src]
                    with tarfile.open(archive, "w") as dst:
                        for member, data in entries:
                            if data == b"retained-image":
                                data = b"tampered-layer"
                                member.size = len(data)
                            dst.addfile(member, io.BytesIO(data))
                if argv[0] == "load":
                    with tarfile.open(argv[-1]) as src:
                        payloads = [src.extractfile(m).read() for m in src if m.isfile()]
                    self.assertIn(b"retained-image", payloads)
                    self.assertNotIn(b"tampered-layer", payloads)
                return original_run(*argv, **kwargs)
            docker.run.side_effect = run
            with mock.patch.object(recovery, "release_command", side_effect=command):
                recovery.cache_release_images(d, ROOT, ROOT, "v0.1.0-rc.3", docker)


class Retention(unittest.TestCase):
    def test_three_intraday_seven_daily_four_weekly_and_holds(self):
        points = []
        for day in range(0, 40):
            for hour in (0, 8, 16):
                ts = now() - datetime.timedelta(days=day, hours=12 - hour if hour < 12 else 0)
                points.append(pt(ts.strftime("%Y%m%dT%H%M%SZ")))
        points.append(pt("20261001T050000Z", "pre-update"))
        keep = recovery.retention_keep(points, now())
        newest = sorted(points, key=lambda p: p["t_cut"])
        for p in newest[-3:]:
            self.assertIn(p["set_id"], keep)
        days = {p["t_cut"][:10] for p in points if p["set_id"] in keep}
        for back in range(7):
            self.assertIn((now() - datetime.timedelta(days=back)).strftime("%Y-%m-%d"), days)
        self.assertIn("CMRS-20261001T050000Z-pre-update-00000000", keep)
        self.assertLessEqual(len(keep), 3 + 7 + 4 + 1)
        released = recovery.retention_keep(points, now(), holds=["CMRS-20261001T050000Z-pre-update-00000000"])
        self.assertNotIn("CMRS-20261001T050000Z-pre-update-00000000", released)

    def test_a_single_old_point_is_never_aged_out(self):
        only = [pt("20260101T000000Z")]
        self.assertEqual(recovery.retention_keep(only, now()), {only[0]["set_id"]})

    def test_point_age_thresholds(self):
        self.assertEqual(recovery.point_age_status(None, now())[0], "MISSING")
        self.assertEqual(recovery.point_age_status(now() - datetime.timedelta(hours=15), now())[0], "OK")
        self.assertEqual(recovery.point_age_status(now() - datetime.timedelta(hours=16), now())[0], "WARNING")
        self.assertEqual(recovery.point_age_status(now() - datetime.timedelta(hours=24, minutes=1), now())[0], "BREACH")
        self.assertEqual(recovery.point_age_status(now() + datetime.timedelta(seconds=1), now())[0], "CLOCK_ERROR")
        with tempfile.TemporaryDirectory() as d:
            ws = recovery.Workstation(d)
            good = dict(pt("20260101T000000Z"), schema=recovery.LEDGER_SCHEMA, independent="VERIFIED",
                        azure="NOT_CONFIGURED", manifest_sha256="0" * 64,
                        restore_test={k: "PASS" for k in ("postgres", "minio_boot", "minio_objects", "minio_iam")})
            entries = [good] + [dict(pt("20261123T%02d0000Z" % hour), schema=recovery.LEDGER_SCHEMA,
                                    independent="VERIFIED", azure="NOT_CONFIGURED", manifest_sha256="1" * 64,
                                    restore_test={"postgres": "PASS", "minio_boot": "NOT_RUN"}) for hour in (1, 2, 3)]
            for e in entries:
                os.makedirs(ws.path("sets", e["set_id"]))
                ws.append_ledger(e)
            status = recovery.workstation_status(ws, now=now())
            self.assertEqual(status["independent"]["newest_cut"], good["t_cut"])
            self.assertEqual(status["independent"]["state"], "BREACH")
            with mock.patch.object(recovery, "Workstation", return_value=ws), \
                    mock.patch.object(ws, "config", return_value={"producer_key_sha256": "0" * 64}), \
                    mock.patch.object(ws, "decrypt_args", return_value=None), \
                    mock.patch.object(recovery, "verify_set"), mock.patch("sys.stdout", new_callable=io.StringIO) as output:
                recovery.cmd_prune(SimpleNamespace(home=d, release=[], confirm=False))
            plan = json.loads(output.getvalue())
            self.assertIn(good["set_id"], plan["keep"])
            self.assertEqual(plan["delete"], [])


def synthetic_manifest(components):
    return {
        "schema": recovery.SCHEMA, "set_id": "CMRS-20261123T100000Z-pre-update-0a1b2c3d", "kind": "pre-update",
        "t_cut": "2026-11-23T10:00:01Z", "times": {"capture_started_at": "2026-11-23T09:59:58Z",
                                                  "writers_stopped_at": "2026-11-23T10:00:00Z",
                                                  "capture_finished_at": "2026-11-23T10:00:30Z"},
        "host": {}, "deployment": {}, "tools": {},
        "volumes": [{"name": "a", "created": "x", "driver": "local"}, {"name": "b", "created": "y", "driver": "local"}],
        "postgres": {"flyway_history": [], "row_counts": {}}, "minio": {}, "components": components,
        "custody": {"recipient_key_sha256": "0" * 64, "producer_key_sha256": "0" * 64, "signing": recovery.SIGNING},
        "writer_exclusion": {}, "qualification": "CAPTURED_UNPUBLISHED", "external_dependencies": {}}


def comp(name, data=b"x"):
    return {"name": name, "format": "CMREC1", "encryption": recovery.ENCRYPTION, "payload_length": 1,
            "payload_sha256": hashlib.sha256(data).hexdigest(), "ciphertext_length": 2, "ciphertext_sha256": "1" * 64}


class ManifestValidation(unittest.TestCase):
    def test_valid_and_mutations(self):
        good = synthetic_manifest([comp(n) for n in recovery.COMPONENTS])
        recovery.validate_manifest(copy.deepcopy(good))
        mutations = [
            lambda m: m.update(extra=1),
            lambda m: m.update(schema="other/v1"),
            lambda m: m.update(set_id="CMRS-../../x"),
            lambda m: m.update(kind="scheduled"),
            lambda m: m.update(t_cut="2026-11-23T09:00:00Z"),
            lambda m: m["components"].reverse(),
            lambda m: m["components"].pop(),
            lambda m: m["components"].append(comp("evil.sh")),
            lambda m: m["components"][0].update(name="../postgres.dump.cms"),
            lambda m: m["components"][0].update(payload_length=-1),
            lambda m: m["components"][0].update(ciphertext_sha256="XYZ"),
            lambda m: m["components"][0].update(encryption="aes-256-cbc"),
            lambda m: m["custody"].update(signing="rsa-pkcs1"),
            lambda m: m.update(qualification="QUALIFIED"),
        ]
        for mutate in mutations:
            m = copy.deepcopy(good)
            mutate(m)
            with self.assertRaises(recovery.RecoveryError):
                recovery.validate_manifest(m)

    def test_duplicate_keys_are_refused(self):
        with self.assertRaises(recovery.RecoveryError):
            recovery.load_json_bytes(b'{"a": 1, "a": 2}', "x")


@unittest.skipUnless(OPENSSL3, "OpenSSL 3 not available (set CODEMASTERY_OPENSSL); crypto cases not run")
class Crypto(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp()
        o = recovery.openssl_bin()[0]
        cls.passphrase = b"synthetic-test-passphrase"
        for name in ("rcpt", "other"):
            plain = os.path.join(cls.dir, name + ".plain")
            subprocess.run(stdin=subprocess.DEVNULL, args=[o, "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:3072", "-out", plain],
                           check=True)
            subprocess.run(stdin=subprocess.DEVNULL, args=[o, "req", "-x509", "-new", "-key", plain, "-subj", "/CN=" + name, "-days", "2",
                            "-out", os.path.join(cls.dir, name + ".crt")], check=True, stdout=subprocess.DEVNULL)
            subprocess.run(stdin=subprocess.DEVNULL, args=[o, "pkcs8", "-topk8", "-v2", "aes-256-cbc", "-v2prf", "hmacWithSHA256", "-iter", "1000",
                            "-passout", "pass:" + cls.passphrase.decode(), "-in", plain,
                            "-out", os.path.join(cls.dir, name + ".key")], check=True)
            os.unlink(plain)
        for name in ("producer", "intruder"):
            subprocess.run(stdin=subprocess.DEVNULL, args=[o, "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:3072", "-out",
                            os.path.join(cls.dir, name + ".key")], check=True)
            subprocess.run(stdin=subprocess.DEVNULL, args=[o, "pkey", "-in", os.path.join(cls.dir, name + ".key"), "-pubout", "-out",
                            os.path.join(cls.dir, name + ".pub")], check=True)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.dir)

    def p(self, name):
        return os.path.join(self.dir, name)

    def test_trust_producer_installs_only_the_bytes_whose_fingerprint_was_checked(self):
        with tempfile.TemporaryDirectory() as d:
            source = os.path.join(d, 'input.pem')
            trusted = Path(self.p('producer.pub')).read_bytes()
            replacement = Path(self.p('intruder.pub')).read_bytes()
            Path(source).write_bytes(trusted)
            expected = recovery.public_key_fingerprint(source)
            real_run = recovery._run

            def replace_after_validation(*args, **kwargs):
                result = real_run(*args, **kwargs)
                if kwargs.get('what') == 'public key fingerprint':
                    Path(source).write_bytes(replacement)
                return result

            with mock.patch.object(recovery, '_run', side_effect=replace_after_validation):
                target = recovery.trust_producer(os.path.join(d, 'workstation'), source, expected)
            self.assertEqual(Path(source).read_bytes(), replacement, 'the input changed at the validation boundary')
            self.assertEqual(Path(target).read_bytes(), trusted)
            self.assertEqual(recovery.public_key_fingerprint(target), expected)

    def test_trust_producer_rejects_a_wrong_pin_and_preserves_an_existing_different_key(self):
        with tempfile.TemporaryDirectory() as d:
            home = os.path.join(d, 'workstation')
            target = os.path.join(home, 'trust', 'producer.pub.pem')
            expected = recovery.public_key_fingerprint(self.p('producer.pub'))
            with self.assertRaisesRegex(recovery.RecoveryError, 'fingerprint you confirmed'):
                recovery.trust_producer(home, self.p('intruder.pub'), expected)
            self.assertFalse(os.path.exists(target))
            recovery.write_private(target, Path(self.p('intruder.pub')).read_bytes(), 0o644)
            with self.assertRaisesRegex(recovery.RecoveryError, 'another producer key'):
                recovery.trust_producer(home, self.p('producer.pub'), expected)
            self.assertEqual(Path(target).read_bytes(), Path(self.p('intruder.pub')).read_bytes())

    def test_public_certificate_download_accepts_https_and_refuses_a_cleartext_redirect(self):
        with tempfile.TemporaryDirectory() as d:
            requests = []

            class Handler(http.server.BaseHTTPRequestHandler):
                def log_message(self, *args):
                    pass

                def do_GET(self):
                    requests.append(self.path)
                    if self.path == '/downgrade':
                        self.send_response(302)
                        self.send_header('Location', 'http://127.0.0.1:%d/plaintext' % plain.server_port)
                        self.end_headers()
                    else:
                        self.send_response(200)
                        self.end_headers()
                        self.wfile.write(b'public certificate fixture')

            plain = http.server.HTTPServer(('127.0.0.1', 0), Handler)
            thread = threading.Thread(target=plain.serve_forever, daemon=True)
            thread.start()
            secure = FakeBlobServer(d)
            secure.httpd.RequestHandlerClass = Handler
            try:
                script = Path(ROOT, 'infrastructure/vm/tests/test-java-truststore.sh').read_text()
                command = shlex.split(next(line.strip() for line in script.splitlines()
                                          if line.strip().startswith('curl ')))
                url_index = next(i for i, arg in enumerate(command) if arg.startswith('https://'))
                command[1:1] = ['-q', '--noproxy', '*', '--cacert', secure.cert]
                url_index += 5
                command[-1] = os.path.join(d, 'downloaded')
                for path in ('/secure', '/downgrade'):
                    command[url_index] = 'https://127.0.0.1:%d%s' % (secure.httpd.server_port, path)
                    result = subprocess.run(command, capture_output=True, text=True, timeout=10)
                    if path == '/secure':
                        self.assertEqual(result.returncode, 0, result.stderr)
                        self.assertEqual(Path(command[-1]).read_bytes(), b'public certificate fixture')
                    else:
                        self.assertNotEqual(result.returncode, 0, 'the HTTPS-to-HTTP downgrade must fail')
                self.assertEqual(requests, ['/secure', '/downgrade'], 'no request reaches the HTTP target')
            finally:
                secure.stop()
                secure.thread.join(timeout=5)
                plain.shutdown()
                plain.server_close()
                thread.join(timeout=5)

    def test_pg_only_restore_cannot_be_acknowledged_as_full_restore(self):
        with tempfile.TemporaryDirectory() as d:
            vm, home = os.path.join(d, "vm"), os.path.join(d, "ws")
            sid = "CMRS-20261123T100000Z-pre-update-0a1b2c3d"
            self.build_set(os.path.join(vm, "sets", sid))
            for sub in ("keys", "sets", "ledger", "trust", "incoming"):
                os.makedirs(os.path.join(home, sub))
            shutil.copy(self.p("rcpt.key"), os.path.join(home, "keys", "recipient.encrypted.pem"))
            shutil.copy(self.p("rcpt.crt"), os.path.join(home, "keys", "recipient.crt"))
            shutil.copy(self.p("producer.pub"), os.path.join(home, "trust", "producer.pub.pem"))
            ws = recovery.Workstation(home)
            ws.passphrase = lambda: self.passphrase
            class Remote:
                def fetch(self, set_id, name, dest):
                    shutil.copyfile(recovery.staged_file(set_id, name, vm), dest)
                def ops(self, *a): return b"{}"
            cfg = {"vm": {}, "producer_key_sha256": recovery.public_key_fingerprint(self.p("producer.pub"))}
            record = recovery.publish_set(ws, cfg, Remote(), recovery.list_staged(vm)[0],
                                          restore=lambda *a: {"postgres": "PASS", "minio_boot": "NOT_RUN"}, log=lambda *a: None)
            self.assertNotIn("+RESTORE_TESTED", record["level"])
            self.assertEqual(record["level"], "VERIFIED_INDEPENDENT+PG_RESTORE_TESTED")
            complete = {k: "PASS" for k in ("postgres", "minio_boot", "minio_objects", "minio_iam")}
            entry = recovery.list_staged(vm)[0]
            recovery.publish_set(ws, cfg, Remote(), entry, restore=lambda *a: complete, log=lambda *a: None)
            class Blob:
                def __init__(self): self.files = {}
                def create(self, name, path):
                    with open(path, "rb") as f: self.files[name] = f.read()
                def sha256(self, name):
                    data = self.files[name]
                    return len(data), hashlib.sha256(data).hexdigest()
            copied = recovery.publish_set(ws, cfg, Remote(), entry, blob=Blob(), log=lambda *a: None)
            self.assertEqual(copied["level"], "VERIFIED_INDEPENDENT_AZURE+RESTORE_TESTED")
            self.assertEqual(recovery.workstation_status(ws)["independent"]["points"], 1)
            with mock.patch.object(recovery, "utc_now", return_value=datetime.datetime(2020, 1, 1, tzinfo=datetime.timezone.utc)):
                with self.assertRaisesRegex(recovery.RecoveryError, "future"):
                    recovery.publish_set(ws, cfg, Remote(), entry)

    def encrypt(self, data, out):
        src = out + ".plain"
        with open(src, "wb") as f:
            f.write(data)
        try:
            return recovery.encrypt_stream(["cat", src], self.p("rcpt.crt"), out, "test")
        finally:
            os.unlink(src)

    def test_roundtrip_empty_binary_and_large(self):
        for label, data in (("empty", b""), ("binary", bytes(range(256)) * 50), ("large", os.urandom(3 << 20))):
            out = self.p("c-%s.cms" % label)
            meta = self.encrypt(data, out)
            self.assertEqual(meta["payload_length"], len(data))
            self.assertGreater(meta["ciphertext_length"], 0)
            length, digest = recovery.decrypt_stream(out, self.p("rcpt.key"), self.passphrase, self.p("rcpt.crt"))
            self.assertEqual((length, digest), (len(data), hashlib.sha256(data).hexdigest()))

    def test_wrong_key_corruption_truncation_and_wrong_passphrase_fail(self):
        out = self.p("c-neg.cms")
        self.encrypt(b"secret payload" * 1000, out)
        with self.assertRaises(recovery.RecoveryError):
            recovery.decrypt_stream(out, self.p("other.key"), self.passphrase, self.p("other.crt"))
        with self.assertRaises(recovery.RecoveryError):
            recovery.decrypt_stream(out, self.p("rcpt.key"), b"wrong", self.p("rcpt.crt"))
        with open(out, "rb") as f:
            data = bytearray(f.read())
        data[len(data) // 2] ^= 1
        corrupt = self.p("c-corrupt.cms")
        with open(corrupt, "wb") as f:
            f.write(bytes(data))
        with self.assertRaises(recovery.RecoveryError):
            recovery.decrypt_stream(corrupt, self.p("rcpt.key"), self.passphrase, self.p("rcpt.crt"))
        trunc = self.p("c-trunc.cms")
        with open(trunc, "wb") as f:
            f.write(bytes(data[:-40]))
        with self.assertRaises(recovery.RecoveryError):
            recovery.decrypt_stream(trunc, self.p("rcpt.key"), self.passphrase, self.p("rcpt.crt"))

    def test_failed_producer_yields_no_component(self):
        out = self.p("c-fail.cms")
        with self.assertRaises(recovery.RecoveryError):
            recovery.encrypt_stream([sys.executable, "-c", "import sys; sys.stdout.write('partial'); sys.exit(3)"],
                                    self.p("rcpt.crt"), out, "test")
        self.assertFalse(os.path.exists(out))

    def build_set(self, root):
        os.makedirs(root)
        comps = []
        for name, data in zip(recovery.COMPONENTS, (b"PGDMP-synthetic", b"tar-synthetic" * 10)):
            meta = self.encrypt(data, os.path.join(root, name))
            comps.append(dict(meta, name=name, format="CMREC1", encryption=recovery.ENCRYPTION))
        m = synthetic_manifest(comps)
        m["custody"]["recipient_key_sha256"] = recovery.certificate_key_fingerprint(self.p("rcpt.crt"))
        m["custody"]["producer_key_sha256"] = recovery.public_key_fingerprint(self.p("producer.pub"))
        recovery.write_private(os.path.join(root, recovery.MANIFEST), recovery.dump_json(m))
        recovery.sign_file(os.path.join(root, recovery.MANIFEST), self.p("producer.key"),
                           os.path.join(root, recovery.SIGNATURE))
        return m

    def test_verify_set_and_every_substitution(self):
        fp = recovery.public_key_fingerprint(self.p("producer.pub"))
        decrypt = (self.p("rcpt.key"), self.passphrase, self.p("rcpt.crt"))
        base = self.p("set-base")
        self.build_set(base)
        recovery.verify_set(base, self.p("producer.pub"), fp, decrypt=decrypt,
                            expected_manifest_sha256=recovery.set_manifest_sha256(base))

        def variant(name, change):
            d = self.p(name)
            shutil.copytree(base, d)
            change(d)
            return d
        flip = lambda f: (lambda d: open(os.path.join(d, f), "r+b").write(b"\x00"))  # noqa: E731
        cases = {
            "corrupt-component": flip(recovery.COMPONENTS[1]),
            "truncated": lambda d: open(os.path.join(d, recovery.COMPONENTS[0]), "r+b").truncate(10),
            "forged-manifest": lambda d: open(os.path.join(d, recovery.MANIFEST), "a").write(" "),
            "missing-component": lambda d: os.unlink(os.path.join(d, recovery.COMPONENTS[0])),
            "extra-file": lambda d: open(os.path.join(d, "run.sh"), "w").write("x"),
            "symlink": lambda d: (os.unlink(os.path.join(d, recovery.SIGNATURE)),
                                  os.symlink("/etc/hostname", os.path.join(d, recovery.SIGNATURE))),
            "resigned-by-intruder": lambda d: recovery.sign_file(os.path.join(d, recovery.MANIFEST),
                                                                 self.p("intruder.key"),
                                                                 os.path.join(d, recovery.SIGNATURE)),
        }
        for name, change in cases.items():
            d = variant(name, change)
            with self.assertRaises(recovery.RecoveryError, msg=name):
                recovery.verify_set(d, self.p("producer.pub"), fp, decrypt=decrypt)
        # A substituted trust key does not have the pinned fingerprint.
        with self.assertRaises(recovery.RecoveryError):
            recovery.verify_set(base, self.p("intruder.pub"), fp)
        # The manifest named by the operator must be the one present.
        with self.assertRaises(recovery.RecoveryError):
            recovery.verify_set(base, self.p("producer.pub"), fp, expected_manifest_sha256="0" * 64)

    def test_staged_listing_ack_and_prune(self):
        root = self.p("vm-backup")
        sets = os.path.join(root, "sets")
        os.makedirs(sets)
        ids = ["CMRS-20261123T000000Z-scheduled-00000001", "CMRS-20261123T080000Z-scheduled-00000002",
               "CMRS-20261123T160000Z-scheduled-00000003"]
        for i in ids:
            self.build_set(os.path.join(sets, i))
        os.makedirs(os.path.join(sets, "CMRS-x.partial"))
        staged = recovery.list_staged(root)
        self.assertEqual([s["set_id"] for s in staged], ids)
        self.assertTrue(all(s["complete"] for s in staged))
        with self.assertRaises(recovery.RecoveryError):
            recovery.acknowledge(ids[0], "0" * 64, "VERIFIED_INDEPENDENT", "op", root)
        with self.assertRaises(recovery.RecoveryError):
            recovery.acknowledge(ids[0], staged[0]["manifest_sha256"], "TRUST_ME", "op", root)
        with self.assertRaises(recovery.RecoveryError):
            recovery.acknowledge(ids[0], staged[0]["manifest_sha256"], "VERIFIED_INDEPENDENT+RESTORE_TESTED", "op", root,
                                 {"postgres": "PASS", "minio_boot": "NOT_RUN"})
        recovery.acknowledge(ids[0], staged[0]["manifest_sha256"], "VERIFIED_INDEPENDENT+RESTORE_TESTED", "op", root,
                             {k: "PASS" for k in ("postgres", "minio_boot", "minio_objects", "minio_iam")})
        recovery.acknowledge(ids[1], staged[1]["manifest_sha256"], "VERIFIED_INDEPENDENT", "op", root)
        removed = recovery.prune_staged(root, log=lambda m: None)
        self.assertEqual(removed, [ids[0]])
        self.assertTrue(os.path.isdir(os.path.join(sets, ids[1])))     # newest acknowledged stays
        self.assertTrue(os.path.isdir(os.path.join(sets, ids[2])))     # unacknowledged stays
        self.assertTrue(os.path.exists(os.path.join(sets, "CMRS-x.partial")))
        with self.assertRaises(recovery.RecoveryError):
            recovery.staged_file(ids[1], "../../etc/passwd", root)

    @mock.patch.object(recovery, "utc_now", return_value=datetime.datetime(2026, 11, 24, tzinfo=datetime.timezone.utc))
    def test_publish_to_independent_custody_and_blob_with_faults(self, _clock):
        vm = self.p("pub-vm")
        set_id = "CMRS-20261123T100000Z-pre-update-0a1b2c3d"
        self.build_set(os.path.join(vm, "sets", set_id))
        home = self.p("pub-home")
        for sub in ("keys", "sets", "ledger", "trust", "incoming"):
            os.makedirs(os.path.join(home, sub))
        shutil.copy(self.p("rcpt.key"), os.path.join(home, "keys", "recipient.encrypted.pem"))
        shutil.copy(self.p("rcpt.crt"), os.path.join(home, "keys", "recipient.crt"))
        shutil.copy(self.p("producer.pub"), os.path.join(home, "trust", "producer.pub.pem"))
        cfg = {"vm": {}, "producer_key_sha256": recovery.public_key_fingerprint(self.p("producer.pub"))}
        acks = []

        class FakeRemote(object):
            def fetch(self, sid, name, dest):
                shutil.copyfile(recovery.staged_file(sid, name, vm), dest)

            def ops(self, *args, **kw):
                acks.append(args)
                return b"{}"
        ws = recovery.Workstation(home)
        ws.passphrase = lambda: self.passphrase      # in memory; the Keychain is not used in tests
        entry = [e for e in recovery.list_staged(vm) if e["set_id"] == set_id][0]
        server = FakeBlobServer(self.dir)
        try:
            blob = server.client()
            rec = recovery.publish_set(ws, cfg, FakeRemote(), entry, blob=blob, log=lambda m: None)
            self.assertEqual(rec["level"], "VERIFIED_INDEPENDENT_AZURE")
            self.assertEqual(acks[-1][:2], ("recovery-ack", set_id))
            self.assertTrue(os.path.isdir(os.path.join(home, "sets", set_id)))
            self.assertEqual(sorted(n.split("/")[-1] for n in server.store if n.startswith("sets/" + set_id)),
                             sorted(recovery.SET_FILES + (recovery.COMPLETE_MARKER,)))
            self.assertEqual(server.order[-1], "sets/%s/%s" % (set_id, recovery.COMPLETE_MARKER))
            # Republishing the same set is a no-op; a substituted manifest under the same ID is refused.
            self.assertEqual(recovery.publish_set(ws, cfg, FakeRemote(), entry, blob=blob)["set_id"], set_id)
            with self.assertRaises(recovery.RecoveryError):
                recovery.publish_set(ws, cfg, FakeRemote(), dict(entry, manifest_sha256="0" * 64), blob=blob)
            # An existing blob is never replaced (If-None-Match: *), and the ledger does not advance.
            second = "CMRS-20261123T180000Z-pre-update-0a1b2c3e"
            self.build_set(os.path.join(vm, "sets", second))
            m = json.load(open(os.path.join(vm, "sets", second, recovery.MANIFEST)))
            m["set_id"], m["t_cut"] = second, "2026-11-23T18:00:01Z"
            m["times"] = {"capture_started_at": "2026-11-23T17:59:58Z", "writers_stopped_at": "2026-11-23T18:00:00Z",
                          "capture_finished_at": "2026-11-23T18:00:30Z"}
            recovery.write_private(os.path.join(vm, "sets", second, recovery.MANIFEST), recovery.dump_json(m))
            recovery.sign_file(os.path.join(vm, "sets", second, recovery.MANIFEST), self.p("producer.key"),
                               os.path.join(vm, "sets", second, recovery.SIGNATURE))
            entry2 = [e for e in recovery.list_staged(vm) if e["set_id"] == second][0]
            server.store["sets/%s/%s" % (second, recovery.MANIFEST)] = b"pre-existing"
            with self.assertRaises(recovery.RecoveryError):
                recovery.publish_set(ws, cfg, FakeRemote(), entry2, blob=blob)
            self.assertEqual(len(ws.ledger()), 1)
            del server.store["sets/%s/%s" % (second, recovery.MANIFEST)]
            shutil.rmtree(os.path.join(home, "sets", second), ignore_errors=True)
            # Readback that differs (corrupting store) is refused before the marker and ledger.
            server.corrupt_reads = True
            with self.assertRaises(recovery.RecoveryError):
                recovery.publish_set(ws, cfg, FakeRemote(), entry2, blob=blob)
            self.assertNotIn("sets/%s/%s" % (second, recovery.COMPLETE_MARKER), server.store)
            self.assertEqual(len(ws.ledger()), 1)
            server.corrupt_reads = False
            # Retry the interrupted publication using identical already-created
            # bytes. Neither cloud objects nor the independent copy are replaced.
            second_record = recovery.publish_set(ws, cfg, FakeRemote(), entry2, blob=blob,
                                                 restore=lambda d, m: {"postgres": "PASS", "minio_boot": "NOT_RUN"})
            self.assertEqual(second_record["level"], "VERIFIED_INDEPENDENT_AZURE+PG_RESTORE_TESTED")
            self.assertFalse(recovery.restore_qualified(second_record["restore_test"]))
            # The ledger may have committed before an SSH acknowledgement failed.
            # A retry authenticates existing copies and sends the receipt again.
            count = len(acks)
            recovery.publish_set(ws, cfg, FakeRemote(), entry2, blob=blob)
            self.assertEqual(len(acks), count + 1)
            self.assertEqual(len(ws.ledger()), 2)
            # A signed producer with a bad clock cannot publish a future cut.
            future = "CMRS-20501123T180000Z-pre-update-0a1b2c3e"
            shutil.copytree(os.path.join(vm, "sets", second), os.path.join(vm, "sets", future))
            m = json.load(open(os.path.join(vm, "sets", future, recovery.MANIFEST)))
            m["set_id"], m["t_cut"] = future, "2050-11-23T18:00:01Z"
            m["times"] = {"writers_stopped_at": "2050-11-23T18:00:00Z", "capture_finished_at": "2050-11-23T18:00:30Z"}
            recovery.write_private(os.path.join(vm, "sets", future, recovery.MANIFEST), recovery.dump_json(m))
            recovery.sign_file(os.path.join(vm, "sets", future, recovery.MANIFEST), self.p("producer.key"),
                               os.path.join(vm, "sets", future, recovery.SIGNATURE))
            entry_future = [e for e in recovery.list_staged(vm) if e["set_id"] == future][0]
            with self.assertRaisesRegex(recovery.RecoveryError, "future"):
                recovery.publish_set(ws, cfg, FakeRemote(), entry_future, blob=blob)
            self.assertEqual(len(ws.ledger()), 2)
            # An older cut than the ledger's newest is refused as rollback/replay.
            older = "CMRS-20261123T050000Z-pre-update-0a1b2c3f"
            shutil.copytree(os.path.join(vm, "sets", set_id), os.path.join(vm, "sets", older))
            m = json.load(open(os.path.join(vm, "sets", older, recovery.MANIFEST)))
            m["set_id"], m["t_cut"] = older, "2026-11-23T05:00:01Z"
            m["times"] = {"capture_started_at": "2026-11-23T04:59:58Z", "writers_stopped_at": "2026-11-23T05:00:00Z",
                          "capture_finished_at": "2026-11-23T05:00:30Z"}
            recovery.write_private(os.path.join(vm, "sets", older, recovery.MANIFEST), recovery.dump_json(m))
            recovery.sign_file(os.path.join(vm, "sets", older, recovery.MANIFEST), self.p("producer.key"),
                               os.path.join(vm, "sets", older, recovery.SIGNATURE))
            entry3 = [e for e in recovery.list_staged(vm) if e["set_id"] == older][0]
            with self.assertRaises(recovery.RecoveryError):
                recovery.publish_set(ws, cfg, FakeRemote(), entry3, blob=None)
        finally:
            server.stop()


class FakeBlobServer(object):
    """A local HTTPS Blob endpoint with conditional create, for protocol fault injection."""

    def __init__(self, directory):
        o = recovery.openssl_bin()[0]
        self.cert, self.key = os.path.join(directory, "blob.crt"), os.path.join(directory, "blob.key")
        subprocess.run(stdin=subprocess.DEVNULL, args=[o, "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", self.key, "-out", self.cert,
                        "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1", "-days", "2"],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.store, self.order, self.corrupt_reads = {}, [], False
        outer = self

        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def name(self):
                return self.path.split("?")[0].split("/", 2)[2]

            def do_PUT(self):
                if self.headers.get("Authorization") != "Bearer synthetic-token":
                    self.send_response(403)
                    self.end_headers()
                    return
                body = self.rfile.read(int(self.headers["Content-Length"]))
                n = self.name()
                if self.headers.get("If-None-Match") == "*" and n in outer.store:
                    self.send_response(409)
                    self.end_headers()
                    return
                outer.store[n] = body
                outer.order.append(n)
                self.send_response(201)
                self.end_headers()

            def do_GET(self):
                n = self.name()
                if n not in outer.store:
                    self.send_response(404)
                    self.end_headers()
                    return
                data = outer.store[n] + (b"!" if outer.corrupt_reads else b"")
                self.send_response(200)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def do_HEAD(self):
                self.send_response(200 if self.name() in outer.store else 404)
                self.end_headers()

        self.httpd = http.server.HTTPServer(("127.0.0.1", 0), Handler)
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.minimum_version = ssl.TLSVersion.TLSv1_2
        ctx.load_cert_chain(self.cert, self.key)
        self.httpd.socket = ctx.wrap_socket(self.httpd.socket, server_side=True)
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def client(self):
        return recovery.Blob({"account": "cmtest", "container": "recovery",
                              "endpoint": "https://127.0.0.1:%d" % self.httpd.server_address[1],
                              "ca_file": self.cert, "token_command": "%s -c \"print('synthetic-token')\"" % sys.executable})

    def stop(self):
        self.httpd.shutdown()
        self.httpd.server_close()


if __name__ == "__main__":
    unittest.main()
