#!/usr/bin/env python3
"""CodeMastery SSH continuous deployment: the GitHub-runner side of the Deploy workflow (ADR017).

Subcommands (standard library only):

  authenticate  who dispatched this run (three GitHub views agree; pinned deployment authority;
                first attempt of deploy.yml on main) and the validated request
  approval      the protected `production` environment is real (required reviewer = the
                authority, no administrator bypass, main only) and this run was approved by it
  context       the non-secret deployment context passed to the VM (authority references)
  external      checks from outside the VM network: served certificate trust/hostname/expiry,
                HTTPS answer, and which TCP ports answer on the public address
  report        the job summary from the VM's JSON result and the external checks

The authority and its account ID come from infrastructure/release/release.py (the same
pinned Leader as the release admission); changing them is a reviewed code change.
"""
import argparse
import base64
from contextlib import contextmanager
import datetime
import hashlib
import ipaddress
import json
import math
import os
import re
import signal
import socket
import ssl
import subprocess
import sys
import time
import urllib.request

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "release"))
import release as rel  # noqa: E402

WORKFLOW_PATH = ".github/workflows/deploy.yml"
WORKFLOW_REF = rel.REPOSITORY + "/" + WORKFLOW_PATH + "@refs/heads/main"
ENVIRONMENT = "production"
DEPLOYMENT_AUTHORITY = dict(rel.ADMISSION_AUTHORITY)
OPERATIONS = ("plan", "prepare", "deploy", "verify", "resume")
SET_ID = re.compile(r"^CMRS-[0-9]{8}T[0-9]{6}Z-pre-update-[0-9a-f]{8}$")
HEX64 = re.compile(r"^[0-9a-f]{64}$")
PUBLIC_PORTS = (22, 80, 443, 5432, 8080, 9000, 9001)
ALLOWED_OPEN = (22, 443)
CLEANUP_RESERVE_SECONDS = 600
VM_NIC_ID = "/subscriptions/72a2b9e9-4347-4912-8c1e-7e927f79ef61/resourceGroups/rg-codemastery/providers/Microsoft.Network/networkInterfaces/vm-codemastery774"


def check_nsg(nsg, run_id, priority, source, destination, opened=False):
    """Refuse shared attachments/collisions; verify the exact rule after creation."""
    try:
        src, dst = ipaddress.IPv4Network(source, strict=True), ipaddress.IPv4Network(destination, strict=True)
        if src.prefixlen != 32 or not src.network_address.is_global or str(dst) != "172.16.0.4/32":
            refuse("the NSG gate needs a public runner /32 and the approved VM destination /32")
    except ValueError:
        refuse("malformed NSG gate IPv4 /32")
    if not isinstance(nsg, dict) or str(nsg.get("id", "")).lower() != VM_NIC_ID.rsplit("/providers/", 1)[0].lower() + "/providers/microsoft.network/networksecuritygroups/vm-codemastery-nsg":
        refuse("the NSG is not the approved CodeMastery NSG")
    nics = [str(x.get("id", "")).lower() for x in nsg.get("networkInterfaces") or []]
    if nics != [VM_NIC_ID.lower()] or nsg.get("subnets"):
        refuse("the NSG must be attached only to the approved VM NIC")
    if not rel.RUN_ID.fullmatch(str(run_id)) or type(priority) is not int or not 100 <= priority <= 4096:
        refuse("malformed NSG run or priority")
    name = "cm-deploy-run-" + str(run_id)
    rules = nsg.get("securityRules")
    if not isinstance(rules, list):
        refuse("NSG security rules are missing")
    own = [r for r in rules if r.get("name") == name]
    if any(r.get("priority") == priority and r.get("name") != name for r in rules):
        refuse("NSG_RULE_PRIORITY is occupied; do not overwrite another run or rule")
    if not opened:
        if own:
            refuse("this run already has an NSG rule; inspect and clean it before a new dispatch")
        return
    def prefix(rule, key):
        values = rule.get(key + "es") or []
        return values[0] if len(values) == 1 else rule.get(key) if not values else None
    if len(own) != 1:
        refuse("the temporary SSH rule was not read back exactly once")
    r = own[0]
    if (r.get("priority") != priority or str(r.get("direction", "")).lower() != "inbound"
            or str(r.get("access", "")).lower() != "allow" or str(r.get("protocol", "")).lower() != "tcp"
            or prefix(r, "sourceAddressPrefix") != source or prefix(r, "destinationAddressPrefix") != destination
            or r.get("sourcePortRange") != "*" or r.get("destinationPortRange") != "22"
            or r.get("sourcePortRanges") or r.get("destinationPortRanges")):
        refuse("temporary SSH rule readback differs from the authorized /32 TCP22 rule")


def check_nsg_removal(nsg, run_id, priority):
    """A name collision alone never authorizes deleting an existing rule."""
    rules = nsg.get("securityRules") if isinstance(nsg, dict) else None
    own = [r for r in rules or [] if r.get("name") == "cm-deploy-run-" + str(run_id)]
    if len(own) != 1 or own[0].get("description") != "CodeMastery Deploy run %s (temporary)" % run_id:
        refuse("the rule has no matching temporary-run ownership marker; inspect it manually")
    rule = own[0]
    sources = rule.get("sourceAddressPrefixes") or []
    source = sources[0] if len(sources) == 1 else rule.get("sourceAddressPrefix") if not sources else None
    check_nsg(nsg, run_id, priority, source, "172.16.0.4/32", opened=True)


def refuse(message):
    rel.refuse(message)


def is_authority(account):
    return isinstance(account, dict) and DEPLOYMENT_AUTHORITY.get(account.get("login")) == account.get("id") \
        and not isinstance(account.get("id"), bool)


def parse_request(inputs):
    if not isinstance(inputs, dict):
        refuse("the dispatch carries no inputs")
    op, version = inputs.get("operation"), inputs.get("version")
    rset, rsha = inputs.get("recovery_set") or "", inputs.get("recovery_manifest_sha256") or ""
    if op not in OPERATIONS:
        refuse("operation must be one of %s" % ", ".join(OPERATIONS))
    if op not in ("resume", "verify") and (not isinstance(version, str) or not rel.VERSION.match(version)):
        refuse("version must be a v<major>.<minor>.<patch>[-pre] release tag")
    if op in ("resume", "verify"):
        if version and (not isinstance(version, str) or not rel.VERSION.match(version)):
            refuse("an optional version must be a v<major>.<minor>.<patch>[-pre] release tag")
        version = version or ""
    if op == "deploy":
        if rset or rsha:
            if not SET_ID.match(rset) or not HEX64.match(rsha):
                refuse("recovery_set must be a pre-update set ID and recovery_manifest_sha256 its manifest SHA-256")
    elif rset or rsha:
        refuse("recovery_set and recovery_manifest_sha256 are inputs of the deploy operation only")
    return {"operation": op, "version": version, "recovery_set": rset, "recovery_manifest_sha256": rsha,
            "note": rel._text(inputs.get("note"), "note", 300)}


def authenticate(env, event, run_record):
    """The first attempt of a workflow_dispatch of deploy.yml on main, dispatched by the authority."""
    checks = (("GITHUB_REPOSITORY", rel.REPOSITORY), ("GITHUB_REPOSITORY_ID", rel.REPOSITORY_ID),
              ("GITHUB_EVENT_NAME", "workflow_dispatch"), ("GITHUB_REF", "refs/heads/main"),
              ("GITHUB_WORKFLOW_REF", WORKFLOW_REF), ("GITHUB_RUN_ATTEMPT", "1"))
    for key, want in checks:
        if (env or {}).get(key) != want:
            refuse("%s is %r, not %r: deployments run only as the first attempt of deploy.yml dispatched on main"
                   % (key, (env or {}).get(key), want))
    sha, rid = env.get("GITHUB_SHA") or "", env.get("GITHUB_RUN_ID") or ""
    if not rel.REVISION.match(sha) or not rel.RUN_ID.match(rid):
        refuse("the run's commit or ID is malformed")
    if not isinstance(event, dict) or event.get("ref") != "refs/heads/main" \
            or (event.get("repository") or {}).get("full_name") != rel.REPOSITORY \
            or str((event.get("repository") or {}).get("id")) != rel.REPOSITORY_ID:
        refuse("the event payload does not describe a dispatch on main of this repository")
    sender = rel._account(event.get("sender"), "the event sender")
    if not isinstance(run_record, dict):
        refuse("the run record is missing")
    actor = rel._account(run_record.get("actor"), "the run record's actor")
    triggering = rel._account(run_record.get("triggering_actor"), "the run record's triggering actor")
    repo = run_record.get("repository") or {}
    if run_record.get("id") != int(rid) or run_record.get("run_attempt") != 1 \
            or run_record.get("event") != "workflow_dispatch" or run_record.get("head_branch") != "main" \
            or run_record.get("head_sha") != sha or run_record.get("path") != WORKFLOW_PATH \
            or repo.get("full_name") != rel.REPOSITORY or str(repo.get("id")) != rel.REPOSITORY_ID:
        refuse("GitHub's run record does not match this run")
    logins = {env.get("GITHUB_ACTOR"), env.get("GITHUB_TRIGGERING_ACTOR"), sender["login"], actor["login"],
              triggering["login"]}
    ids = {str(env.get("GITHUB_ACTOR_ID")), str(sender["id"]), str(actor["id"]), str(triggering["id"])}
    if len(logins) != 1 or len(ids) != 1:
        refuse("the run's actor, triggering actor and event sender are not one account")
    if not is_authority(sender):
        refuse("only the deployment authority may dispatch a deployment; %s is not it" % sender["login"])
    return {"request": parse_request(event.get("inputs")), "dispatched_by": sender, "run_id": rid,
            "tooling_sha": sha, "run_url": rel.run_url(rid, 1).replace("/attempts/1", "")}


def check_environment(environment, branch_policies, approvals):
    """Same fail-closed reading as the release admission (ADR015 A1.4), for `production`."""
    if not isinstance(environment, dict) or environment.get("name") != ENVIRONMENT:
        refuse("the %s environment does not exist" % ENVIRONMENT)
    reviewer_ids = sorted({(r.get("reviewer") or {}).get("id")
                           for rule in environment.get("protection_rules") or [] if isinstance(rule, dict)
                           and rule.get("type") == "required_reviewers"
                           for r in rule.get("reviewers") or [] if isinstance(r, dict) and r.get("type") == "User"}
                          - {None})
    if not set(reviewer_ids) & set(DEPLOYMENT_AUTHORITY.values()):
        refuse("the %s environment does not require the deployment authority's review" % ENVIRONMENT)
    if environment.get("can_admins_bypass") is not False:
        refuse("administrators can bypass the %s environment's protection" % ENVIRONMENT)
    policy = environment.get("deployment_branch_policy")
    names = sorted((p.get("name"), p.get("type", "branch")) for p in (branch_policies or {}).get("branch_policies") or []
                   if isinstance(p, dict))
    if not isinstance(policy, dict) or policy.get("protected_branches") is not False \
            or policy.get("custom_branch_policies") is not True or names != [("main", "branch")]:
        refuse("the %s environment must accept deployments from the main branch only" % ENVIRONMENT)
    entries = [a for a in (approvals if isinstance(approvals, list) else [])
               if isinstance(a, dict) and any(isinstance(e, dict) and e.get("name") == ENVIRONMENT
                                              for e in a.get("environments") or [])]
    if any(a.get("state") != "approved" for a in entries):
        refuse("the run has a %s review that is not an approval" % ENVIRONMENT)
    approvers = [rel._account(a.get("user"), "the approving account") for a in entries]
    if not approvers:
        refuse("GitHub records no approval of this run in the %s environment" % ENVIRONMENT)
    if not all(is_authority(u) for u in approvers):
        refuse("the run was approved by an account that is not the deployment authority")
    return {"name": ENVIRONMENT, "id": environment.get("id"), "required_reviewer_ids": reviewer_ids,
            "approved_by": approvers[0]}


def build_context(dispatch, approval, exposure, packet_filter, external=None):
    """Non-secret references handed to deploy.sh; the VM validates their shape again."""
    for name, value in (("PUBLIC_EXPOSURE_AUTHORIZATION", exposure), ("PACKET_FILTER_VERIFICATION", packet_filter)):
        if not isinstance(value, str) or not value.strip() or "\n" in value or len(value) > 300:
            refuse("the production environment variable %s (a Leader record reference) is not set; the "
                   "deployment needs it and does not invent it" % name)
    who = approval["approved_by"]
    authorization = ("GitHub Deploy run %s: %s dispatched by %s (%d), approved in environment %s by %s (%d)"
                     % (dispatch["run_url"], dispatch["request"]["operation"], dispatch["dispatched_by"]["login"],
                        dispatch["dispatched_by"]["id"], ENVIRONMENT, who["login"], who["id"]))
    scan = ""
    if external:
        scan = "; outside scan by %s: open %s" % (dispatch["run_url"], ",".join(map(str, external.get("open_ports", []))))
    ctx = {"authorization": authorization, "public_exposure_authorization": exposure.strip(),
           "packet_filter_verification": (packet_filter.strip() + scan)[:500]}
    return ctx, base64.urlsafe_b64encode(json.dumps(ctx, sort_keys=True).encode("utf-8")).decode("ascii").rstrip("=")


def check_window(shutdown, operation, now=None):
    """Retain the existing shutdown policy and reserve the 120-minute job bound."""
    if not shutdown or operation not in ("prepare", "deploy"):
        return
    if not re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", shutdown):
        refuse("VM_SHUTDOWN_UTC must be HH:MM UTC")
    now = now or datetime.datetime.now(datetime.timezone.utc)
    hour, minute = map(int, shutdown.split(":"))
    end = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
    if end < now:
        end += datetime.timedelta(days=1)
    if (end - now).total_seconds() <= 120 * 60:
        refuse("VM shutdown is within the 120-minute job budget; choose an earlier maintenance window")


def acknowledgement(status, result):
    capture = result.get("capture")
    if not isinstance(capture, dict):
        refuse("prepare has no held recovery point")
    identity = (capture.get("set_id"), capture.get("manifest_sha256"))
    hold = status.get("hold") or {}
    if (hold.get("set_id"), hold.get("manifest_sha256")) != identity or hold.get("deployment_attempt"):
        refuse("the held point changed or deployment was attempted; do not continue automatically")
    points = [p for p in status.get("staged_sets") or [] if p.get("set_id") == identity[0]]
    if len(points) != 1 or points[0].get("manifest_sha256") != identity[1]:
        refuse("the staged point does not match prepare")
    point = points[0]
    level = point.get("acknowledged") or ""
    return {"set_id": identity[0], "manifest_sha256": identity[1], "level": level,
            "ready": point.get("restore_qualified") is True and level.endswith("+RESTORE_TESTED")}


def ack_wait_seconds(value):
    if type(value) not in (int, str) or not re.fullmatch(r"[1-9][0-9]{0,3}", str(value)) or not 1 <= int(value) <= 3600:
        refuse("RECOVERY_ACK_WAIT_SECONDS must be an integer in 1..3600")
    return int(value)


def receipt_cleanup_deadline(job_deadline):
    try:
        deadline = float(job_deadline)
    except (TypeError, ValueError):
        refuse("the deployment job needs its monotonic deadline")
    if not math.isfinite(deadline) or deadline <= 0:
        refuse("the deployment job needs a finite positive deadline")
    return deadline - CLEANUP_RESERVE_SECONDS


class OperationCancelled(BaseException):
    def __init__(self, signum):
        self.signum = signum


@contextmanager
def cancellation_signals(handler=None, restore=True):
    pending = []
    restoring = False
    owns_cancellation = handler is None

    def cancel(signum, _frame):
        if not pending:
            pending.append(signum)
        if not restoring:
            raise OperationCancelled(pending[0])

    handler = handler or cancel
    previous = {sig: signal.signal(sig, handler) for sig in (signal.SIGINT, signal.SIGTERM)}
    try:
        yield pending
    except OperationCancelled as exc:
        # SSH ownership may have latched the first signal in its inner handler.
        if owns_cancellation and not pending:
            pending.append(exc.signum)
        raise
    finally:
        restoring = True
        # Imported callers restore their handlers. The executable CLI retains
        # its latch through unmasking and diagnostics, including signals that
        # arrive after the pending-signal snapshot.
        previous_mask = signal.pthread_sigmask(signal.SIG_BLOCK, previous) if owns_cancellation else None
        try:
            if restore:
                for sig, old in previous.items():
                    signal.signal(sig, old)
            if owns_cancellation:
                for sig in signal.sigpending().intersection(set(previous) - previous_mask):
                    signum = signal.sigwait({sig})
                    if not pending:
                        pending.append(signum)
        finally:
            if owns_cancellation:
                signal.pthread_sigmask(signal.SIG_SETMASK, previous_mask)
        if owns_cancellation and pending:
            raise OperationCancelled(pending[0])


@contextmanager
def ssh_process(command, cancellation=None, **kwargs):
    """Own the group through cancellation, including signals arriving during spawn."""
    proc = None
    pending = cancellation if cancellation is not None else []
    cleaned = False

    def cancel(signum, _frame):
        # Never throw asynchronously: even entering finally must be safe from a
        # first or repeated signal. Keep the first cancellation through cleanup.
        if not pending:
            pending.append(signum)

    try:
        with cancellation_signals(cancel):
            try:
                proc = subprocess.Popen(command, start_new_session=True, **kwargs)
                if pending:
                    raise OperationCancelled(pending[0])
                yield proc, pending
            finally:
                if proc is not None:
                    try:
                        os.killpg(proc.pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                    proc.wait()
                    for stream in (proc.stdout, proc.stderr):
                        if stream is not None:
                            stream.close()
                cleaned = True
    finally:
        # Check after restoring handlers too: a signal at context exit is still
        # cancellation. Do not claim termination if cleanup itself failed.
        if pending and cleaned:
            raise OperationCancelled(pending[0])


def wait_ssh(proc, pending, timeout, capture=False):
    """Observe latched cancellation without interrupting process-group cleanup."""
    deadline = time.monotonic() + timeout
    while True:
        if pending:
            raise OperationCancelled(pending[0])
        remaining = max(0, deadline - time.monotonic())
        try:
            wait = proc.communicate if capture else proc.wait
            return wait(timeout=min(0.1, remaining))
        except subprocess.TimeoutExpired:
            if pending:
                raise OperationCancelled(pending[0])
            if time.monotonic() >= deadline:
                raise


def run_operation(command, job_deadline, cancellation=None):
    """Bound the complete runner operation, including Prepare, before gate cleanup."""
    deadline = receipt_cleanup_deadline(job_deadline)
    if deadline <= time.monotonic():
        refuse("insufficient job time for the operation and SSH gate cleanup; nothing was started")
    try:
        with ssh_process(command, cancellation=cancellation, stdin=subprocess.DEVNULL) as (proc, pending):
            return wait_ssh(proc, pending, max(0, deadline - time.monotonic()))
    except subprocess.TimeoutExpired:
        refuse("operation stopped to reserve SSH network-gate cleanup time; remote outcome is unknown. "
               "Inspect capture/hold/deployment state through the operator path; do not retry or resume automatically")


def read_recovery_status(timeout, cancellation=None):
    command = ["bash", os.path.join(os.path.dirname(__file__), "vm-transport.sh"), "ops", "status"]
    with ssh_process(command, cancellation=cancellation, stdout=subprocess.PIPE, stderr=subprocess.PIPE) as (proc, pending):
        stdout, _ = wait_ssh(proc, pending, timeout, capture=True)
    if proc.returncode:
        refuse("recovery status could not be authenticated; application remains held")
    return json.loads(stdout)


def wait_for_ack(result, seconds, read_status, clock=time.monotonic, sleep=time.sleep, job_deadline=None):
    seconds = ack_wait_seconds(seconds)
    now = clock()
    deadline = now + seconds
    cleanup_limited = False
    if job_deadline is not None:
        cleanup = receipt_cleanup_deadline(job_deadline)
        cleanup_limited = cleanup < deadline
        deadline = min(deadline, cleanup)
    result["recovery_receipt"] = {"ready": False}
    while now < deadline:
        try:
            receipt = acknowledgement(read_status(min(45, deadline - now)), result)
        except (rel.Refused, ValueError, subprocess.TimeoutExpired, OSError):
            result["recovery_receipt"] = {"ready": False}
            result["blockers"] = list(result.get("blockers") or []) + [
                "Recovery status is unavailable or invalid; application remains held. Inspect publisher and VM status."]
            return False
        now = clock()
        if now >= deadline:
            break
        result["recovery_receipt"] = receipt
        if receipt["ready"]:
            return True
        remaining = deadline - now
        sleep(min(5, remaining))
        now = clock()
    reason = ("Recovery receipt polling stopped to reserve SSH network-gate cleanup time."
              if cleanup_limited else "Recovery acknowledgement timed out.")
    result["blockers"] = list(result.get("blockers") or []) + [
        reason + " Application remains held. Inspect publisher or approve resume before any deployment attempt."]
    return False


def wait_for_receipt(path, seconds, job_deadline, cancellation=None):
    result = rel.load_json(path, "prepare result")
    if result.get("result") == "READY_FRESH":
        return 0
    ready = wait_for_ack(result, seconds, lambda timeout: read_recovery_status(timeout, cancellation),
                         job_deadline=job_deadline)
    rel.write_json(path, result)
    return 0 if ready else 3


def external_checks(origin, address, ports=PUBLIC_PORTS, timeout=8):
    """Evidence from outside the VM's network; it says nothing about features."""
    host = origin[len("https://"):]
    out = {"origin": origin, "address": address, "checked_at": rel.utc_now(), "problems": []}
    try:
        resolved = sorted({ai[4][0] for ai in socket.getaddrinfo(host, 443, socket.AF_INET)})
        out["dns_a"] = resolved
        if address not in resolved:
            out["problems"].append("%s does not resolve to %s" % (host, address))
    except OSError:
        out["problems"].append("%s does not resolve" % host)
    try:
        context = ssl.create_default_context()
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        with socket.create_connection((address, 443), timeout=timeout) as raw:
            with context.wrap_socket(raw, server_hostname=host) as conn:
                der = conn.getpeercert(binary_form=True)
                info = conn.getpeercert()
        not_after = datetime.datetime.strptime(info["notAfter"], "%b %d %H:%M:%S %Y %Z")
        days = (not_after - datetime.datetime.utcnow()).days
        out["tls"] = {"trusted": True, "sha256": hashlib.sha256(der).hexdigest(), "not_after": info["notAfter"],
                      "days_left": days, "san": [v for k, v in info.get("subjectAltName", ()) if k == "DNS"]}
        if days < 14:
            out["problems"].append("the served certificate expires in %d days" % days)
    except (OSError, ssl.SSLError, ValueError) as exc:
        out["tls"] = {"trusted": False, "error": exc.__class__.__name__}
        out["problems"].append("no trusted TLS for %s at %s" % (host, address))
    try:
        req = urllib.request.Request(origin + "/", method="GET", headers={"User-Agent": "codemastery-deploy-check"})
        with urllib.request.urlopen(req, timeout=timeout * 2) as resp:
            out["https_root_status"] = resp.status
            if resp.status != 200:
                out["problems"].append("GET / answered %d" % resp.status)
    except Exception as exc:  # noqa: BLE001 - any failure is a finding
        out["https_root_status"] = None
        out["problems"].append("GET / failed (%s)" % exc.__class__.__name__)
    open_ports = []
    for port in ports:
        try:
            with socket.create_connection((address, port), timeout=3):
                open_ports.append(port)
        except OSError:
            pass
    out["open_ports"] = open_ports
    unexpected = [p for p in open_ports if p not in ALLOWED_OPEN]
    if unexpected:
        out["problems"].append("unexpected public TCP ports answer: %s" % ", ".join(map(str, unexpected)))
    return out


def render_report(dispatch, result, external):
    req = dispatch["request"] if dispatch else {}
    lines = ["## CodeMastery deployment: %s %s" % (req.get("operation", "?"), req.get("version", "")), ""]
    res = (result or {}).get("result", "NO_RESULT")
    lines.append("**Result: `%s`**" % res)
    lines.append("")
    if dispatch:
        lines.append("- Dispatched by `%s`; run %s; deployment tooling `%s`" % (
            dispatch["dispatched_by"]["login"], dispatch["run_url"], dispatch["tooling_sha"]))
    if result:
        for key in ("version", "source_revision", "image_store", "existing_state"):
            if key in result:
                lines.append("- %s: `%s`" % (key.replace("_", " "), result[key]))
        comp = result.get("compatibility")
        if comp:
            lines.append("- Schema: `%s`, applied V%03d, pending %s, deploy.sh deferral rule `%s`" % (
                comp.get("state"), comp.get("applied") or 0, comp.get("pending"), comp.get("deferral_rule", "?")))
        if result.get("preflight"):
            lines.append("- deploy.sh preflight: `%s`" % result["preflight"])
        cap = result.get("capacity")
        if cap:
            lines.append("- Capacity: required %s bytes; %s" % (cap.get("required_bytes"), json.dumps(cap.get("disk"))))
        cap_set = result.get("capture")
        if isinstance(cap_set, dict):
            lines += ["", "### Pre-update recovery point (held)", "",
                      "- Set: `%s`" % cap_set.get("set_id"), "- Manifest SHA-256: `%s`" % cap_set.get("manifest_sha256"),
                      "- Cut: `%s`" % cap_set.get("t_cut"), "", result.get("next", "")]
        gate = result.get("recovery_gate")
        if gate:
            lines.append("- Recovery gate: point `%s`, acknowledged `%s`" % (
                gate.get("set_id"), (gate.get("ack") or {}).get("level")))
        ver = result.get("verification")
        if ver is None and result.get("operation") == "verify" and "infrastructure" in result:
            ver = result
        if ver:
            lines += ["", "### Verification (kept separate)", "",
                      "- Infrastructure: %d container checks, Flyway `%s`" % (
                          len(ver["infrastructure"].get("containers", {})), ver["infrastructure"].get("flyway")),
                      "- Runtime readiness: `%s`" % ver.get("readiness"),
                      "- Local TLS readback: `%s`" % (ver.get("tls") or {}).get("match"),
                      "- Feature behavior: `%s`" % ver.get("feature_behavior")]
        blockers = result.get("blockers") or []
        problems = (ver or {}).get("problems") or [] if ver else []
        if blockers or problems or result.get("reason"):
            lines += ["", "### Blockers and findings", ""]
            lines += ["- %s" % b for b in blockers + problems]
            if result.get("reason"):
                lines.append("- %s" % result["reason"])
        if result.get("log_tail"):
            lines += ["", "Private VM diagnostics are retained on the VM; inspect them through the operator channel."]
        if isinstance(cap_set, dict):
            receipt = result.get("recovery_receipt") or {}
            lines += ["", "### Next operation", "", "| Input | Value |", "| --- | --- |",
                      "| Workflow / branch | `Deploy` / `main` |", "| operation | `deploy` |",
                      "| version | `%s` |" % result.get("version"),
                      "| recovery_set | `%s` |" % cap_set.get("set_id"),
                      "| recovery_manifest_sha256 | `%s` |" % cap_set.get("manifest_sha256"),
                      "| Full independent restore acknowledgement | `%s` |" % receipt.get("ready", False),
                      "", "Approve deploy only after this exact point has a full qualified acknowledgement."]
    if external:
        lines += ["", "### External checks (from the GitHub runner)", "",
                  "- TLS: `%s`" % json.dumps(external.get("tls")), "- GET /: `%s`" % external.get("https_root_status"),
                  "- Public TCP ports answering: `%s` (allowed: 22 only while the run's SSH gate is open, 443)"
                  % external.get("open_ports")]
        lines += ["- finding: %s" % p for p in external.get("problems", [])]
    lines += ["", "Infrastructure health, runtime readiness and external HTTPS are reported separately; none of "
              "them is application feature verification."]
    return "\n".join(lines) + "\n"


def main(argv=None, *, restore_signals=True):
    p = argparse.ArgumentParser(prog="cd.py")
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("authenticate")
    s.add_argument("--event", required=True)
    s.add_argument("--run-record", required=True)
    s.add_argument("--output", required=True)
    s = sub.add_parser("approval")
    s.add_argument("--environment", required=True)
    s.add_argument("--branch-policies", required=True)
    s.add_argument("--approvals", required=True)
    s.add_argument("--output", required=True)
    s = sub.add_parser("context")
    s.add_argument("--dispatch", required=True)
    s.add_argument("--approval", required=True)
    s.add_argument("--external")
    s.add_argument("--output", required=True)
    s = sub.add_parser("external")
    s.add_argument("--origin", default="https://codemastery.app")
    s.add_argument("--address", default="20.205.56.236")
    s.add_argument("--output", required=True)
    s = sub.add_parser("report")
    s.add_argument("--dispatch")
    s.add_argument("--result")
    s.add_argument("--external")
    s = sub.add_parser("nsg-check")
    s.add_argument("--nsg", required=True)
    s.add_argument("--run", required=True)
    s.add_argument("--priority", required=True, type=int)
    s.add_argument("--source", required=True)
    s.add_argument("--destination", required=True)
    s.add_argument("--opened", action="store_true")
    s = sub.add_parser("nsg-close-check")
    s.add_argument("--nsg", required=True)
    s.add_argument("--run", required=True)
    s.add_argument("--priority", required=True, type=int)
    s = sub.add_parser("window")
    s.add_argument("--operation", required=True)
    s = sub.add_parser("wait-ack")
    s.add_argument("--result", required=True)
    s.add_argument("--seconds", required=True, type=int)
    s.add_argument("--job-deadline", type=float)
    s = sub.add_parser("run-operation")
    s.add_argument("--job-deadline", required=True, type=float)
    s.add_argument("--receipt-result")
    s.add_argument("--receipt-seconds")
    s.add_argument("command", nargs=argparse.REMAINDER)
    a = p.parse_args(argv)
    try:
        if a.cmd == "run-operation":
            command = a.command[1:] if a.command[:1] == ["--"] else a.command
            if not command:
                refuse("run-operation needs a command")
            with cancellation_signals(restore=restore_signals) as cancellation:
                if bool(a.receipt_result) != bool(a.receipt_seconds):
                    refuse("receipt polling needs both a result path and wait seconds")
                if a.receipt_seconds:
                    ack_wait_seconds(a.receipt_seconds)
                status = run_operation(command, a.job_deadline, cancellation)
                if status or not a.receipt_result:
                    return status
                return wait_for_receipt(a.receipt_result, a.receipt_seconds, a.job_deadline, cancellation)
        elif a.cmd == "window":
            receipt_wait = os.environ.get("RECOVERY_ACK_WAIT_SECONDS", "")
            if a.operation == "prepare" and receipt_wait:
                ack_wait_seconds(receipt_wait)
                if receipt_cleanup_deadline(os.environ.get("DEPLOYMENT_JOB_DEADLINE")) <= time.monotonic():
                    refuse("insufficient job time for receipt polling and SSH gate cleanup; do not prepare")
            check_window(os.environ.get("VM_SHUTDOWN_UTC", ""), a.operation)
            print("Maintenance window check passed.")
        elif a.cmd == "wait-ack":
            with cancellation_signals(restore=restore_signals) as cancellation:
                return wait_for_receipt(a.result, a.seconds, a.job_deadline, cancellation)
        elif a.cmd == "nsg-check":
            check_nsg(rel.load_json(a.nsg, "NSG"), a.run, a.priority, a.source, a.destination, a.opened)
            print("NSG scope and temporary-rule checks passed.")
        elif a.cmd == "nsg-close-check":
            check_nsg_removal(rel.load_json(a.nsg, "NSG"), a.run, a.priority)
            print("Temporary-run rule ownership and scope checks passed.")
        elif a.cmd == "authenticate":
            out = authenticate(rel.runner_env(), rel.load_json(a.event, "event"), rel.load_json(a.run_record, "run record"))
            rel.write_json(a.output, out)
            r = out["request"]
            print("Deployment request by %s: %s %s%s" % (out["dispatched_by"]["login"], r["operation"], r["version"],
                                                       " with recovery point %s" % r["recovery_set"]
                                                       if r["recovery_set"] else ""))
        elif a.cmd == "approval":
            out = check_environment(rel.load_json(a.environment, "environment"),
                                    rel.load_json(a.branch_policies, "branch policies"),
                                    rel.load_json(a.approvals, "approvals"))
            rel.write_json(a.output, out)
            print("Approved in the protected %s environment by %s." % (out["name"], out["approved_by"]["login"]))
        elif a.cmd == "context":
            ext = rel.load_json(a.external, "external checks") if a.external else None
            ctx, blob = build_context(rel.load_json(a.dispatch, "dispatch"), rel.load_json(a.approval, "approval"),
                                      os.environ.get("PUBLIC_EXPOSURE_AUTHORIZATION", ""),
                                      os.environ.get("PACKET_FILTER_VERIFICATION", ""), ext)
            rel.write_json(a.output, {"context": ctx, "encoded": blob})
        elif a.cmd == "external":
            out = external_checks(a.origin, a.address)
            rel.write_json(a.output, out)
            print(json.dumps(out, indent=2))
        elif a.cmd == "report":
            load = lambda path, what: rel.load_json(path, what) if path and os.path.exists(path) else None  # noqa
            dispatch, result, external = load(a.dispatch, "dispatch"), load(a.result, "result"), load(a.external, "external")
            sys.stdout.write(render_report(dispatch, result, external))
            if (dispatch or {}).get("request", {}).get("operation") in ("deploy", "verify") and \
                    (not external or external.get("problems")):
                return 1
    except OperationCancelled as exc:
        print("CANCELLED: runner SSH processes stopped; remote outcome is unknown. "
              "Inspect capture/hold/deployment state through the operator path; "
              "do not retry or resume automatically", file=sys.stderr)
        return 128 + exc.signum
    except rel.Refused as exc:
        print("REFUSED: %s" % exc, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    # This process exits next: retain the latching handlers through unmasking,
    # cancellation diagnostics and interpreter shutdown. Imported callers restore.
    sys.exit(main(restore_signals=False))
