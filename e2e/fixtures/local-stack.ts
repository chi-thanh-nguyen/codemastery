import { registrationProof } from './mailbox.ts';
/**
 * Playwright global setup: a disposable, task-owned local stack for the E2E suite.
 *
 * - PostgreSQL and the backend run from images built from this checkout
 *   (`infrastructure/postgres`, `backend/`) on a private Docker network.
 * - The frontend is a production Vite build served by `vite preview` on 127.0.0.1.
 * - Credentials (database, JWT secret, test accounts) are random per run, are passed
 *   to Docker through the environment rather than the command line, and are never
 *   printed or written inside the repository.
 * - Ownership is recorded in the run inventory of fixtures/lifecycle.py before anything is
 *   created (ADR008 CT34-FIXTURES-2026-11-10-r2). The returned teardown, the coordinator's
 *   finalization and `npm run stack:down` all reconcile that inventory through
 *   fixtures/stack-recovery.mjs. Containers and networks carry the shared label, the run ID
 *   and the owning UID only to corroborate the recorded IDs; another run is never touched.
 *
 * Set E2E_BASE_URL (and E2E_API_URL when the API has another origin) to run against an
 * already running environment instead. That mode never writes fixtures and skips the
 * fixture-dependent tests; the Instructor check then needs E2E_USERNAME/E2E_PASSWORD
 * (the reserved names in .env.example) for an existing Instructor account.
 */
import { execFile, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { confirmRecordedWriter, processIdentity } from './host-identity.mjs';
import { addIntent, inventoryPath, markerFile, observe, setIntent, updateInventory } from './run-inventory.mjs';
import { STACK_LABEL, dockerIdentity, ownerLabel, reconcile, recordVolumeAssociation, runLabel } from './stack-recovery.mjs';

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..');
/** ADR013 §7.3 (CT19-FIXTURES r2) explicit E2E storage case values; not production values. */
export const E2E_STORAGE_BUCKET = 'codemastery-e2e';
export const E2E_MAX_UPLOAD_SIZE = '1MB';
export { STACK_LABEL };
/**
 * Labels that tie a resource to this run and to the OS account that owns it. The owning PID is
 * deliberately *not* a label: under CT34-FIXTURES-2026-11-10-r2 a PID (or a label alone) is not
 * ownership evidence, so ownership lives in the persistent inventory and these labels only
 * corroborate the immutable IDs recorded there.
 */
const runLabels = (runId: string) => ['--label', STACK_LABEL, '--label', runLabel(runId), '--label', ownerLabel()];

/**
 * The endpoint of the daemon this run pinned. Once set, every Docker call of this run is bound to it
 * through DOCKER_HOST (with DOCKER_CONTEXT cleared), so a `docker context use` elsewhere during the
 * run cannot send a build, a creation or an inspection to another daemon.
 */
let pinnedEndpoint: string | null = null;
let previewCa: string | undefined;
function dockerEnv(extra: Record<string, string> = {}) {
    const env: Record<string, string | undefined> = { ...process.env, ...extra };
    if (pinnedEndpoint) {
        env.DOCKER_HOST = pinnedEndpoint;
        delete env.DOCKER_CONTEXT;
    }
    return env;
}

async function docker(args: string[], env: Record<string, string> = {}, input?: string) {
    if (input === undefined) {
        const { stdout } = await run('docker', args, { env: dockerEnv(env), maxBuffer: 32 * 1024 * 1024 });
        return stdout.trim();
    }
    return new Promise<string>((done, fail) => {
        const child = spawn('docker', args, { env: dockerEnv(env), stdio: ['pipe', 'pipe', 'pipe'] });
        let out = '', err = '';
        child.stdout.on('data', (chunk) => { out += chunk; });
        child.stderr.on('data', (chunk) => { err += chunk; });
        child.on('close', (code) => (code === 0 ? done(out.trim()) : fail(new Error(`docker ${args[0]} failed (${code}): ${err.slice(0, 2000)}`))));
        child.stdin.end(input);
    });
}

function freePort() {
    return new Promise<number>((done, fail) => {
        const server = createServer();
        server.unref();
        server.on('error', fail);
        server.listen(0, '127.0.0.1', () => {
            const address = server.address();
            server.close(() => (typeof address === 'object' && address ? done(address.port) : fail(new Error('No free port'))));
        });
    });
}

/** A free loopback port other than `taken` (a port can be handed out twice in a row once its probe socket closes). */
async function freePortExcept(taken: number) {
    for (let attempt = 0; attempt < 10; attempt++) {
        const port = await freePort();
        if (port !== taken) return port;
    }
    throw new Error('Could not find two distinct free ports');
}

/**
 * Polls `probe` until it succeeds or `timeoutMs` passes. `stopIf` names a reason to give up at once (for example the
 * awaited process exited); it is checked before every probe and again after a successful one, so a success reported
 * while the awaited process was already gone does not count.
 */
export async function waitFor(what: string, probe: () => Promise<boolean>, timeoutMs: number,
    stopIf?: () => string | null | Promise<string | null>, intervalMs = 1000) {
    const deadline = Date.now() + timeoutMs;
    const check = async () => { const stop = await stopIf?.(); if (stop) throw new Error(`${what}: ${stop}`); };
    for (;;) {
        await check();
        let ready = false;
        try { ready = await probe(); } catch { /* not ready yet */ }
        if (ready) { await check(); return; }
        if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
        await new Promise((next) => setTimeout(next, intervalMs));
    }
}

/** Numeric phase timings only: never log operation results, inputs or errors. */
const TIMING_PHASES = ['backend-build', 'postgres-build', 'postgres-ready', 'minio-start', 'initializer-start',
    'storage-ready', 'frontend-build', 'preview-ready', 'backend-start', 'backend-ready', 'instructor-register',
    'catalogue-load', 'stack-teardown'] as const;
export async function timePhase<T>(phase: typeof TIMING_PHASES[number], operation: () => Promise<T>): Promise<T> {
    if (!TIMING_PHASES.includes(phase)) throw new Error('Unknown E2E timing phase');
    const start = performance.now();
    try { return await operation(); }
    finally { console.log(`[e2e-timing] ${phase}: ${Math.round(performance.now() - start)}ms`); }
}

/** The marker written into this run's temporary build; no other server on the port can answer with it. */
export const buildMarker = (token: string) => `<meta name="codemastery-e2e-build" content="${token}">`;
/** Marks the temporary build's index.html (outside the source tree) with this run's token. */
export async function markBuild(dist: string, token: string) {
    const file = join(dist, 'index.html'), html = await readFile(file, 'utf8');
    if (!html.includes('</head>')) throw new Error(`${file} has no </head> to carry the build marker`);
    await writeFile(file, html.replace('</head>', `${buildMarker(token)}</head>`));
}
/** True only when `url` answers with this run's marked build; HTTP 200 from any other server is not enough. */
export async function servesBuild(url: string, token: string, probeTimeoutMs = 5000) {
    if (previewCa && url.startsWith('https:')) {
        const result = await run('curl', ['--fail', '--silent', '--max-time', String(Math.ceil(probeTimeoutMs / 1000)), '--cacert', previewCa, url]);
        return result.stdout.includes(buildMarker(token));
    }
    const response = await fetch(url, { signal: AbortSignal.timeout(probeTimeoutMs) });
    return response.ok && (await response.text()).includes(buildMarker(token));
}
/** Waits until `child` (vite preview) serves the marked build; fails at once, with its stderr tail, if it exits. */
export async function waitForPreview(child: ChildProcess, url: string, token: string, stderrTail: () => string,
    { timeoutMs = 60_000, probeTimeoutMs = 5000, intervalMs = 1000 } = {}) {
    const tail = () => (stderrTail().trim() ? `: ${stderrTail().trim()}` : '');
    try {
        await waitFor('frontend preview', () => servesBuild(url, token, probeTimeoutMs), timeoutMs,
            () => (child.exitCode !== null || child.signalCode !== null ? `vite preview exited (${child.exitCode ?? child.signalCode})${tail()}` : null), intervalMs);
    } catch (error) {
        if ((error as Error).message.startsWith('Timed out')) throw new Error(`${(error as Error).message} (no response carried this run's build marker)${tail()}`, { cause: error });
        throw error;
    }
}

/** A bounded Docker CLI call for state and diagnostics: it never hangs and never throws. */
async function dockerQuery(args: string[], timeoutMs = 15_000) {
    try {
        const { stdout, stderr } = await run('docker', args, { env: dockerEnv(), timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 });
        return { ok: true, stdout: String(stdout), stderr: String(stderr) };
    } catch (error) {
        const failure = error as { stdout?: unknown; stderr?: unknown; message?: string };
        return { ok: false, stdout: String(failure.stdout ?? ''), stderr: String(failure.stderr || failure.message || 'docker failed') };
    }
}
const STATE_FORMAT = 'state={{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}} error={{json .State.Error}} started={{.State.StartedAt}} finished={{.State.FinishedAt}}';
/**
 * Why `container` is confirmed to have stopped, or null while it runs. A failed inspection is a confirmed stop only when
 * Docker reports the container missing; any other inspection error is treated as transient and polling continues.
 */
export async function containerExit(container: string): Promise<string | null> {
    const state = await dockerQuery(['inspect', '--type', 'container', '--format', STATE_FORMAT, container]);
    if (!state.ok) return /no such (object|container)/i.test(state.stderr) ? `container ${container} no longer exists` : null;
    const summary = state.stdout.trim();
    return summary.startsWith('state=running ') ? null : `the container stopped (${summary})`;
}
/** `text` with every secret of six or more characters replaced by `[redacted]`. */
function redact(text: string, secrets: readonly string[]) {
    return secrets.filter((secret) => secret.length >= 6).reduce((out, secret) => out.split(secret).join('[redacted]'), text);
}
/** Container state and the last `lines` log lines, with `secrets` redacted. Never throws; collection failures are reported inline. */
export async function containerDiagnostics(container: string, secrets: readonly string[], lines = 100) {
    const state = await dockerQuery(['inspect', '--type', 'container', '--format', STATE_FORMAT, container]);
    const logs = await dockerQuery(['logs', '--tail', String(lines), container]);
    const report = [
        `--- ${container} state: ${state.ok ? state.stdout.trim() : `unavailable (${state.stderr.trim().slice(0, 500)})`}`,
        logs.ok ? `--- last ${lines} log lines of ${container}:\n${`${logs.stdout}${logs.stderr}`.trimEnd().slice(-20_000)}` : `--- logs unavailable: ${logs.stderr.trim().slice(0, 500)}`,
    ].join('\n');
    return redact(report, secrets);
}
/** Build output lines kept when a build fails: the failing step's own output and the builder's summary of it. */
export const BUILD_FAILURE_LINES = 80;
/**
 * Builds `dir` as `tag` and returns the exact image ID the builder recorded in an ID file inside this run's
 * temporary directory `work`; the containers run that ID, never the tag. The build is not `--quiet`, which
 * discards a failing step's output and leaves only "exit code: 1"; BUILDKIT_PROGRESS=plain selects BuildKit's
 * line output (the legacy builder ignores it and prints step output anyway, and no builder-specific flag is
 * passed). On failure the error ends with the last build output lines, so a Maven Wrapper download error, a
 * dependency resolution error and a compile error can be told apart. No run secret reaches the build; the
 * report is still redacted.
 */
export async function buildImage(dir: string, tag: string, work: string, secrets: readonly string[] = []) {
    const idFile = join(work, `image-${randomBytes(6).toString('hex')}.id`);
    try {
        await run('docker', ['build', ...(dir === join(repo, 'backend') && process.env.CODEMASTERY_MAVEN_LAYER_CACHE
            ? ['--cache-from', `type=local,src=${process.env.CODEMASTERY_MAVEN_LAYER_CACHE}`] : []), '--iidfile', idFile, '--label', STACK_LABEL, '-t', tag, dir],
            { env: dockerEnv({ BUILDKIT_PROGRESS: 'plain' }), maxBuffer: 64 * 1024 * 1024 });
    } catch (error) {
        const failure = error as { stdout?: unknown; stderr?: unknown; code?: unknown; signal?: unknown };
        const lines = `${String(failure.stdout ?? '')}${String(failure.stderr ?? '')}`.trimEnd().split('\n');
        const kept = Math.min(lines.length, BUILD_FAILURE_LINES);
        throw new Error(redact(`docker build of ${dir} failed (${String(failure.code ?? failure.signal ?? 'no exit status')}); `
            + `last ${kept} of ${lines.length} output lines:\n${lines.slice(-kept).join('\n').slice(-20_000)}`, secrets));
    }
    const id = readFileSync(idFile, 'utf8').trim();
    if (!/^sha256:[0-9a-f]{64}$/.test(id)) throw new Error(`docker build of ${dir} recorded no valid image ID: ${JSON.stringify(id.slice(0, 100))}`);
    return id;
}
/**
 * Waits for the backend health endpoint, failing at once if the container stops. On any failure the container's state and
 * log tail are captured here, before the caller's teardown removes the container, and added to the original error.
 */
export async function waitForBackend(apiUrl: string, container: string, secrets: readonly string[], { timeoutMs = 180_000, intervalMs = 1000 } = {}) {
    try {
        await waitFor('backend health', async () => (await fetch(`${apiUrl}/actuator/health`, { signal: AbortSignal.timeout(5000) })).ok,
            timeoutMs, () => containerExit(container), intervalMs);
    } catch (error) {
        const diagnostics = await containerDiagnostics(container, secrets).catch((reason: unknown) => `--- diagnostics unavailable: ${String(reason)}`);
        throw new Error(`${(error as Error).message}\n${diagnostics}`, { cause: error });
    }
}

/** Wait for the one-shot initializer itself, not just a reachable S3 port. */
export async function waitForStorageInitializer(container: string, secrets: readonly string[],
    { timeoutMs = 150_000, intervalMs = 1000 } = {}) {
    const deadline = Date.now() + timeoutMs;
    try {
        for (;;) {
            if (Date.now() >= deadline) throw new Error('Timed out waiting for storage initialization');
            const result = await dockerQuery(['inspect', '--type', 'container', '--format', '{{json .State}}', container]);
            if (!result.ok) throw new Error('Storage initializer state could not be inspected');
            const state = JSON.parse(result.stdout);
            if (state.Status === 'exited') {
                if (state.ExitCode !== 0) throw new Error(`Storage initializer failed (exit ${state.ExitCode})`);
                return;
            }
            if (!['created', 'running'].includes(state.Status)) throw new Error('Storage initializer entered an unexpected state');
            if (Date.now() >= deadline) throw new Error('Timed out waiting for storage initialization');
            await new Promise((next) => setTimeout(next, intervalMs));
        }
    } catch (error) {
        throw new Error(`${(error as Error).message}\n${await containerDiagnostics(container, secrets)}`, { cause: error });
    }
}

async function api(base: string, path: string, body: unknown) {
    const response = await fetch(new URL(path, base), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!response.ok) throw new Error(`${path} returned HTTP ${response.status}`);
    return response.json() as Promise<Record<string, unknown>>;
}

/** The per-checkout layer-cache tag of one image, e.g. `codemastery-e2e/backend:co-16777230-4902041`. */
export function cacheTag(component: 'backend' | 'postgres' | 'smtp', lockKey = process.env.CODEMASTERY_E2E_LOCK_KEY ?? '') {
    if (!/^[0-9]+-[0-9]+$/.test(lockKey)) throw new Error('No lifecycle lock key: the per-checkout image cache tag cannot be named');
    return `codemastery-e2e/${component}:co-${lockKey}`;
}

/** The pinned Vite CLI of `frontend/`, from its manifest's `bin` field (its exports map does not expose the file). */
function resolveViteBin(frontend: string) {
    const manifest = createRequire(join(frontend, 'package.json')).resolve('vite/package.json');
    const bin = JSON.parse(readFileSync(manifest, 'utf8')).bin;
    return join(dirname(manifest), typeof bin === 'string' ? bin : bin.vite);
}

/**
 * Records a writer process *before* it is spawned (no PID yet), so a crash between the spawn and the
 * PID record leaves an unresolved writer that recovery preserves instead of an unknown one it misses.
 */
function intendProcess(inventoryFile: string, role: string, extra: Record<string, unknown> = {}) {
    updateInventory(inventoryFile, (record) => {
        record.processes[role] = { pid: null, birth: null, birthSource: null, role, state: 'starting', ...extra };
    });
}
/** Records the spawned process with its OS birth identity, or that it never started. */
function recordProcess(inventoryFile: string, role: string, child: ChildProcess) {
    const identity = child.pid ? processIdentity(child.pid) : { birth: null, source: 'no-pid', reliable: false };
    updateInventory(inventoryFile, (record) => {
        record.processes[role] = child.pid
            ? { ...record.processes[role], pid: child.pid, birth: identity.birth, birthSource: identity.source, state: 'live' }
            : { ...record.processes[role], state: 'exited', why: 'the process could not be started' };
    });
    return identity;
}

/** Spawns one process, records it in the inventory as a writer while it runs, and resolves with its stderr tail. */
async function runRecorded(inventoryFile: string, role: string, command: string, args: string[],
    options: { cwd: string; env?: Record<string, string | undefined> }) {
    intendProcess(inventoryFile, role);
    const child = spawn(command, args, { cwd: options.cwd, env: { ...process.env, ...options.env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let tail = '';
    child.stdout?.on('data', (chunk) => { tail = (tail + chunk).slice(-4000); });
    child.stderr?.on('data', (chunk) => { tail = (tail + chunk).slice(-4000); });
    recordProcess(inventoryFile, role, child);
    const code = await new Promise<number | null>((done) => child.once('close', (status) => done(status)));
    updateInventory(inventoryFile, (record) => {
        record.processes[role] = { ...record.processes[role], state: 'exited', why: `exited with ${code}` };
    });
    if (code !== 0) throw new Error(`${role} (${command}) exited with ${code}: ${tail.trim().slice(-2000)}`);
    return tail;
}

/**
 * Confirms that the coordinator has recorded *this* process as the run's runner (it writes the
 * runner's creation intent before the spawn and its PID and birth identity right after it) before
 * global setup changes anything. The runner never records itself: a process that is not the recorded
 * runner, whose coordinator is gone or whose generation was fenced out creates and writes nothing.
 */
export async function confirmRecordedRunner(inventoryFile: string, options: { timeoutMs?: number; intervalMs?: number } = {}) {
    try {
        return await confirmRecordedWriter(inventoryFile, 'runner', options);
    } catch (error) {
        throw new Error(String((error as Error).message).replace(/nothing was changed$/, 'nothing was created'), { cause: error });
    }
}

/** Explicit disposable-test switch only; production scheduler inputs remain operator-owned. */
export function quizExpiryCase(enabled = process.env.E2E_QUIZ_AUTO_SUBMIT_ENABLED ?? 'true') {
    if (enabled !== 'true' && enabled !== 'false') throw new Error('E2E_QUIZ_AUTO_SUBMIT_ENABLED must be true or false');
    return { APP_QUIZ_AUTO_SUBMIT_ENABLED: enabled, APP_QUIZ_AUTO_SUBMIT_DELAY_MS: '1000', APP_QUIZ_AUTO_SUBMIT_BATCH_SIZE: '2' };
}

export default async function globalSetup() {
    // Ownership was taken by fixtures/lifecycle.py before this runner was started; a run that is
    // not admitted has no inventory to write its resources into and must not create any.
    const inventoryFile = inventoryPath();
    if (!inventoryFile) {
        throw new Error('The E2E suite must be started through the lifecycle coordinator, which takes exclusive ownership '
            + 'of this checkout and its outputs before Playwright runs. Use `npm test` or `npm run test:chromium` from e2e/.');
    }
    const runId = process.env.CODEMASTERY_E2E_RUN_ID as string;
    await confirmRecordedRunner(inventoryFile);
    /** Reconciles this run through the shared r2 engine; incomplete recovery is never silent. */
    const teardown = async (reason: string, previewHandle?: ChildProcess) => {
        // The runner's own exit is not claimed here: the coordinator verifies it by birth identity
        // after this process ends, and only then can the run become complete.
        const outcome = await timePhase('stack-teardown', () => reconcile(inventoryFile, { reason, previewHandle }));
        if (!outcome.complete) {
            throw new Error(`The disposable E2E stack was not fully recovered (${reason}). Its inventory is retained and this `
                + 'checkout stays blocked until `npm run stack:down` completes; see the stack-down report above.');
        }
    };

    if (process.env.E2E_BASE_URL) {
        process.env.E2E_API_URL ??= process.env.E2E_BASE_URL;
        process.env.E2E_STACK = 'external';
        updateInventory(inventoryFile, (record) => {
            record.mode = 'external';
            observe(record, 'external target mode: this run owns no stack resource');
        });
        return () => teardown('external-mode teardown');
    }

    // The daemon this run will own resources on is pinned here — endpoint, context *and* daemon ID —
    // and re-verified before anything is removed, so context or daemon drift preserves resources.
    const daemon = dockerIdentity();
    if (!daemon.ok) throw new Error(`Docker cannot own this run's disposable stack: ${daemon.why}`);
    pinnedEndpoint = daemon.endpoint;
    const work = await mkdtemp(join(tmpdir(), 'codemastery-e2e-'));
    writeFileSync(markerFile(work), `${runId}\n`, { mode: 0o600 });
    const workInfo = lstatSync(work), parentInfo = lstatSync(dirname(work));
    updateInventory(inventoryFile, (record) => {
        record.mode = 'disposable';
        record.docker = { context: daemon.context, endpoint: daemon.endpoint, daemonId: daemon.daemonId };
        record.temp = { path: work, dev: workInfo.dev, ino: workInfo.ino, parent: { dev: parentInfo.dev, ino: parentInfo.ino }, marker: runId, state: 'created' };
        observe(record, `pinned docker daemon ${daemon.daemonId} on ${daemon.context}; temporary build recorded`);
    });

    /** Records a creation intent before the resource exists and returns its inventory ID. */
    const intend = (fields: Record<string, unknown>) => {
        let id = '';
        updateInventory(inventoryFile, (record) => { id = addIntent(record, fields); });
        return id;
    };
    /** Persists the observed identity of a created resource before the run continues. */
    const created = (id: string, dockerId: string, why: string) => {
        updateInventory(inventoryFile, (record) => { setIntent(record, id, { dockerId, state: 'created', why }); });
    };

    let preview: ChildProcess | undefined;
    try {
        // Shared by Compose rendering and backend launch: future CT38 consumers
        // require explicit values even when the disposable schedulers are disabled.
        const quizExpiryFixture = {
            ...quizExpiryCase(),
            APP_DEADLINE_REMINDER_ENABLED: 'false', APP_DEADLINE_REMINDER_DELAY_MS: '1000', APP_DEADLINE_REMINDER_LEAD_MINUTES: '90', APP_DEADLINE_REMINDER_BATCH_SIZE: '2',
        };
        const secrets = {
            POSTGRES_DB: 'codemastery_e2e', POSTGRES_USER: 'codemastery_e2e', POSTGRES_PASSWORD: randomBytes(24).toString('hex'),
            JWT_SECRET: randomBytes(32).toString('hex'), REGISTRATION_OTP_SECRET: randomBytes(32).toString('hex'),
            SMTP_USERNAME: 'synthetic', SMTP_PASSWORD: randomBytes(24).toString('hex'),
            MINIO_ROOT_USER: `e2e-root-${randomBytes(6).toString('hex')}`, MINIO_ROOT_PASSWORD: randomBytes(24).toString('hex'),
            STORAGE_ACCESS_KEY: `e2e-${randomBytes(6).toString('hex')}`, STORAGE_SECRET_KEY: randomBytes(24).toString('hex'),
        };
        // Containers run the exact image ID this run built (recorded by --iidfile); the tag is only a layer
        // cache. It is per checkout: runs of one checkout are serialized by the lifecycle lock, so the tag
        // never moves under a live run, while a concurrent run from another checkout uses its own tag.
        // (With a containerd image store, retagging a shared tag deletes the previously tagged image, so
        // a tag shared across checkouts could remove another run's exact image before it is started.)
        const runSecrets = Object.values(secrets);
        const backendImage = process.env.E2E_BACKEND_IMAGE
            ?? await timePhase('backend-build', () => buildImage(join(repo, 'backend'), cacheTag('backend'), work, runSecrets));
        const postgresImage = process.env.E2E_POSTGRES_IMAGE
            ?? await timePhase('postgres-build', () => buildImage(join(repo, 'infrastructure', 'postgres'), cacheTag('postgres'), work, runSecrets));

        const network = runId;
        const networkIntent = intend({ kind: 'network', name: network });
        await docker(['network', 'create', ...runLabels(runId), network]);
        created(networkIntent, await docker(['network', 'inspect', '--format', '{{.Id}}', network]), 'created by this run');

        const smtpImage = await buildImage(join(repo, 'infrastructure/testing/auth-email'), cacheTag('smtp'), work, runSecrets);
        const smtpName = `${runId}-smtp`;
        const smtpIntent = intend({ kind: 'container', name: smtpName, image: smtpImage, role: 'smtp', volumes: 'pending' });
        const smtpId = await docker(['run', '-d', '--name', smtpName, ...runLabels(runId), '--network', network,
            '--network-alias', 'smtp', '-p', '127.0.0.1::8025', '-e', 'SMTP_USERNAME', '-e', 'SMTP_PASSWORD', smtpImage], secrets);
        created(smtpIntent, smtpId, 'isolated TLS/AUTH SMTP sink started by this run');
        await recordAnonymousVolumes(inventoryFile, smtpIntent, smtpId, smtpName);
        const mailboxPort = await docker(['port', smtpId, '8025/tcp']);
        if (!/^127\.0\.0\.1:[0-9]+$/.test(mailboxPort)) throw new Error('Mailbox must bind only loopback');
        const mailboxUrl = `http://${mailboxPort}`;
        await waitFor('isolated SMTP', async () => {
            await docker(['exec', smtpId, 'python3', '-c', 'import urllib.request; urllib.request.urlopen("http://127.0.0.1:8025/certificate",timeout=3).read()']);
            return true;
        }, 30_000);
        const postgres = `${runId}-postgres`;
        // The container intent carries its volume association as pending until the container's own
        // mounts are recorded, so a crash in between leaves an association recovery must settle.
        const postgresIntent = intend({ kind: 'container', name: postgres, image: postgresImage, role: 'postgres', volumes: 'pending' });
        const postgresId = await docker(['run', '-d', '--name', postgres, ...runLabels(runId), '--network', network, '--network-alias', 'postgres',
            '-e', 'POSTGRES_DB', '-e', 'POSTGRES_USER', '-e', 'POSTGRES_PASSWORD', postgresImage], secrets);
        created(postgresIntent, postgresId, 'started by this run');
        // The anonymous data volume this image declares is discovered from the owned container's
        // mounts and recorded now, long before anything removes that container.
        await recordAnonymousVolumes(inventoryFile, postgresIntent, postgresId, postgres);
        await timePhase('postgres-ready', () => waitFor('PostgreSQL', async () => {
            await docker(['exec', postgres, 'pg_isready', '-q', '-U', secrets.POSTGRES_USER, '-d', secrets.POSTGRES_DB]);
            return true;
        }, 90_000));

        // Shared storage is part of every disposable stack. Reuse the reviewed local
        // Compose pins and bucket-scoped initializer, without its host ports or volumes.
        // Initialization runs once; its own `mc ready` is bounded at 120 seconds.
        const { stdout } = await run('docker', ['compose', '--env-file', '/dev/null', '-f', join(repo, 'infrastructure/docker-compose.yml'), 'config', '--format', 'json'], {
            env: dockerEnv({ ...quizExpiryFixture, ...secrets, DB_NAME: secrets.POSTGRES_DB, DB_USER: secrets.POSTGRES_USER, DB_PASSWORD: secrets.POSTGRES_PASSWORD }),
            timeout: 15_000, maxBuffer: 1024 * 1024,
        });
        const config = JSON.parse(stdout), storage = config.services.minio, initializer = config.services['minio-init'];
        for (const service of [storage, initializer]) {
            if (!/@sha256:[0-9a-f]{64}$/.test(service.image)) throw new Error('E2E storage requires digest-pinned images');
        }
        if (initializer.command.length !== 1 || initializer.entrypoint.join(' ') !== '/bin/sh -ec') {
            throw new Error('Unsupported storage initializer command');
        }
        const minio = `${runId}-minio`;
        const minioIntent = intend({ kind: 'container', name: minio, image: storage.image, role: 'minio', volumes: 'pending' });
        const minioId = await timePhase('minio-start', () => docker(['run', '-d', '--name', minio, ...runLabels(runId), '--network', network, '--network-alias', 'minio',
            '-e', 'MINIO_ROOT_USER', '-e', 'MINIO_ROOT_PASSWORD', storage.image, ...storage.command], secrets));
        created(minioIntent, minioId, 'run-owned private storage');
        await recordAnonymousVolumes(inventoryFile, minioIntent, minioId, minio);
        const init = `${runId}-minio-init`;
        const initIntent = intend({ kind: 'container', name: init, image: initializer.image, role: 'minio-init', volumes: 'pending' });
        const initId = await timePhase('initializer-start', () => docker(['run', '-d', '--name', init, ...runLabels(runId), '--network', network,
            '-e', 'MINIO_ROOT_USER', '-e', 'MINIO_ROOT_PASSWORD', '-e', 'STORAGE_ACCESS_KEY', '-e', 'STORAGE_SECRET_KEY',
            '-e', `STORAGE_BUCKET=${E2E_STORAGE_BUCKET}`, '-e', 'STORAGE_REGION=us-east-1', '--entrypoint', '/bin/sh', initializer.image,
            '-ec', initializer.command[0].replaceAll('$$', '$')], secrets));
        created(initIntent, initId, 'run-owned bucket and application identity initializer');
        await recordAnonymousVolumes(inventoryFile, initIntent, initId, init);
        await timePhase('storage-ready', () => waitForStorageInitializer(init, runSecrets));

        const emailHttps = process.env.E2E_EMAIL_HTTPS !== 'false';
        const backendPort = await freePort(), apiUrl = `http://127.0.0.1:${backendPort}`;
        // Production build pointed at this backend, marked with a per-run token in the temporary copy only.
        const frontend = join(repo, 'frontend'), dist = join(work, 'dist'), buildToken = randomBytes(16).toString('hex');
        // Vite is started from its resolved entry point rather than through `npx`, so the recorded PID
        // is the real build/preview process and not a wrapper that exits before its child.
        const viteBin = process.env.E2E_VITE_BIN ?? resolveViteBin(frontend);
        await timePhase('frontend-build', () => runRecorded(inventoryFile, 'builder', process.execPath,
            [viteBin, 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'],
            { cwd: frontend, env: { VITE_API_BASE_URL: emailHttps ? '/api' : apiUrl } }));
        await markBuild(dist, buildToken);

        // The frontend port is chosen immediately before the preview binds it. The backend needs that origin for CORS,
        // so it starts afterwards. Probing a port does not reserve it: readiness also requires this run's build marker,
        // so a collision fails instead of testing whatever server took the port.
        const frontendPort = await freePortExcept(backendPort), baseUrl = `${emailHttps ? 'https' : 'http'}://127.0.0.1:${frontendPort}`;
        if (emailHttps) {
            previewCa = join(work, 'frontend-cert.pem');
            await run('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=127.0.0.1',
                '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', join(work, 'frontend-key.pem'), '-out', previewCa]);
        }
        const control = join(process.env.CODEMASTERY_E2E_SOCKETS as string, `${runId}.sock`);
        intendProcess(inventoryFile, 'preview', { role: 'vite-preview', control });
        preview = spawn(process.execPath, [join(here, 'preview-server.mjs'), '--root', frontend, '--outDir', dist,
            '--host', '127.0.0.1', '--port', String(frontendPort), '--strictPort', '--control', control, '--run', runId,
            ...(emailHttps ? ['--tls-cert', previewCa!, '--tls-key', join(work, 'frontend-key.pem'), '--api-proxy', apiUrl] : [])],
        { cwd: frontend, stdio: ['ignore', 'ignore', 'pipe'] });
        let previewError = '';
        preview.stderr?.on('data', (chunk) => { previewError = (previewError + chunk).slice(-2000); });
        const previewIdentity = recordProcess(inventoryFile, 'preview', preview);
        updateInventory(inventoryFile, (record) => {
            observe(record, previewIdentity.reliable
                ? 'preview recorded with its OS birth identity and private control channel'
                : `preview birth identity is unavailable (${previewIdentity.source}): automatic recovery of this process is unsupported`);
        });
        await timePhase('preview-ready', () => waitForPreview(preview!, baseUrl, buildToken, () => previewError));

        const backend = `${runId}-backend`;
        const backendIntent = intend({ kind: 'container', name: backend, image: backendImage, role: 'backend', volumes: 'pending' });
        const emailFixture = { REGISTRATION_EMAIL_ENABLED: 'true', SMTP_HOST: 'smtp',
            SMTP_USERNAME: secrets.SMTP_USERNAME, SMTP_PASSWORD: secrets.SMTP_PASSWORD,
            REGISTRATION_OTP_SECRET: secrets.REGISTRATION_OTP_SECRET,
            PASSWORD_RESET_EMAIL_FROM: 'auth@example.test', PASSWORD_RESET_FRONTEND_ORIGIN: emailHttps ? baseUrl : `https://127.0.0.1:${frontendPort}`,
            AUTH_EMAIL_DAILY_LIMIT: '100000', AUTH_EMAIL_MONTHLY_LIMIT: '10000000',
            AUTH_EMAIL_RECOVERY_DAILY_RESERVE: '1000', AUTH_EMAIL_RECOVERY_MONTHLY_RESERVE: '10000' };
        const backendId = await timePhase('backend-start', () => docker(['run', '-d', '--name', backend, ...runLabels(runId), '--network', network, '-p', `127.0.0.1:${backendPort}:8080`,
            '-e', 'DB_HOST=postgres', '-e', 'DB_PORT=5432', '-e', 'DB_NAME', '-e', 'DB_USER', '-e', 'DB_PASSWORD', '-e', 'JWT_SECRET',
            '-e', 'STORAGE_ACCESS_KEY', '-e', 'STORAGE_SECRET_KEY', '-e', 'STORAGE_ENDPOINT=http://minio:9000',
            '-e', `STORAGE_BUCKET=${E2E_STORAGE_BUCKET}`, '-e', 'STORAGE_REGION=us-east-1', '-e', 'STORAGE_PATH_STYLE_ACCESS=true',
            '-e', `MAX_UPLOAD_SIZE=${E2E_MAX_UPLOAD_SIZE}`,
            // Explicit disposable test values for ADR007 CT38 quiz-expiry consumers (PR #296).
            ...Object.keys(quizExpiryFixture).flatMap((name) => ['-e', name]),
            ...Object.keys(emailFixture).flatMap(name => ['-e', name]),
            '-e', `CORS_ALLOWED_ORIGINS=${baseUrl}`, '-e', 'SERVER_PORT=8080', '--entrypoint', 'sh', backendImage, '-ec',
            'attempt=0; while [ ! -s /tmp/smtp.pem ]; do attempt=$((attempt+1)); [ "$attempt" -lt 300 ] || exit 1; sleep 0.1; done; rm -f /tmp/smtp.p12; keytool -importcert -noprompt -alias smtp -file /tmp/smtp.pem -keystore /tmp/smtp.p12 -storepass changeit >/dev/null 2>&1; exec java -Djavax.net.ssl.trustStore=/tmp/smtp.p12 -Djavax.net.ssl.trustStorePassword=changeit -jar /app/codemastery-backend.jar'],
        { ...quizExpiryFixture, ...emailFixture, DB_NAME: secrets.POSTGRES_DB, DB_USER: secrets.POSTGRES_USER, DB_PASSWORD: secrets.POSTGRES_PASSWORD, JWT_SECRET: secrets.JWT_SECRET,
            STORAGE_ACCESS_KEY: secrets.STORAGE_ACCESS_KEY, STORAGE_SECRET_KEY: secrets.STORAGE_SECRET_KEY }));
        created(backendIntent, backendId, 'started by this run');
        await recordAnonymousVolumes(inventoryFile, backendIntent, backendId, backend);
        const smtpCertificate = await docker(['exec', smtpId, 'python3', '-c',
            'import urllib.request,sys; sys.stdout.buffer.write(urllib.request.urlopen("http://127.0.0.1:8025/certificate",timeout=5).read())']);
        await docker(['exec', '-i', backendId, 'sh', '-c', 'cat > /tmp/smtp.pem'], {}, smtpCertificate);
        await timePhase('backend-ready', () => waitForBackend(apiUrl, backend, runSecrets));

        // Instructor account through the real registration API, then promoted in the disposable database only.
        const instructor = { email: `e2e-instructor-${randomUUID()}@example.test`, password: `E2e-${randomBytes(12).toString('hex')}!`, displayName: 'E2E Course Instructor' };
        await timePhase('instructor-register', () => registrationProof(apiUrl, instructor.email, mailboxUrl).then(proof => api(apiUrl, '/api/auth/register', { ...instructor, ...proof })));
        const psql = ['exec', '-i', '-e', 'PGPASSWORD', postgres, 'psql', '-v', 'ON_ERROR_STOP=1', '-qtA', '-U', secrets.POSTGRES_USER, '-d', secrets.POSTGRES_DB];
        const pg = { PGPASSWORD: secrets.POSTGRES_PASSWORD };
        const instructorId = await docker([...psql, '-v', `email=${instructor.email}`], pg,
            "UPDATE users SET role = 'instructor' WHERE email = :'email' RETURNING id;\n");
        if (!/^[0-9a-f-]{36}$/.test(instructorId)) throw new Error('Instructor promotion failed');
        await timePhase('catalogue-load', async () => docker([...psql, '-v', `instructor_id=${instructorId}`], pg, await readFile(join(here, 'catalogue-fixture.sql'), 'utf8')));
        // FE20/FE23 synthetic Administrator exists only in this lifecycle-owned disposable database.
        const administrator = { email: `e2e-admin-${randomUUID()}@example.test`, password: `E2e-${randomBytes(12).toString('hex')}!`, displayName: 'E2E User Administrator' };
        await api(apiUrl, '/api/auth/register', { ...administrator, ...await registrationProof(apiUrl, administrator.email, mailboxUrl) });
        const administratorId = await docker([...psql, '-v', `email=${administrator.email}`], pg,
            "UPDATE users SET role = 'admin' WHERE email = :'email' RETURNING id;\n");
        if (!/^[0-9a-f-]{36}$/.test(administratorId)) throw new Error('Administrator promotion failed');
        // The preview started before the backend wait: confirm it is still alive and still serving this run's build.
        await waitForPreview(preview, baseUrl, buildToken, () => previewError, { timeoutMs: 10_000 });

        Object.assign(process.env, {
            E2E_STACK: 'disposable', E2E_BASE_URL: baseUrl, E2E_API_URL: apiUrl, E2E_MAILBOX_URL: mailboxUrl,
            E2E_USERNAME: instructor.email, E2E_PASSWORD: instructor.password, E2E_FIXTURE: 'catalogue-fixture.sql',
            E2E_ADMIN_USERNAME: administrator.email, E2E_ADMIN_PASSWORD: administrator.password,
            E2E_MATERIAL_FILES: '1',
            E2E_CATALOGUE_LOCK: join(work, 'catalogue.lock'),
        });
        updateInventory(inventoryFile, (record) => observe(record, 'disposable stack ready; fixtures applied'));
        return () => teardown('playwright teardown', preview);
    } catch (error) {
        try {
            updateInventory(inventoryFile, (record) => observe(record, `setup failed: ${String((error as Error).message).slice(0, 200)}`));
        } catch (recordError) {
            // Best effort: the original setup error is what the caller must see (for example when this
            // runner no longer acts for its coordinator and may not write the record at all).
            console.error(`E2E setup failed and the failure could not be recorded: ${String(recordError)}`);
        }
        await teardown('setup failure', preview).catch((cleanupError: unknown) => {
            console.error(`E2E setup failed and cleanup did not complete: ${String(cleanupError)}`);
        });
        throw error;
    }
}

/**
 * Records the volumes a just-created container owns, before anything can remove it, and resolves the
 * container's pending volume association. A mount inspection that fails or cannot be parsed is an
 * error, never "no volumes": the association then stays pending for recovery to settle. Bind mounts
 * and pre-existing named volumes are recorded as preserved: they are not this run's.
 */
async function recordAnonymousVolumes(inventoryFile: string, intentId: string, containerId: string, name: string) {
    let mounts: unknown;
    let why = 'unparsable mount list';
    try {
        mounts = JSON.parse(await docker(['inspect', '--type', 'container', '--format', '{{json .Mounts}}', containerId]));
    } catch (error) {
        why = String((error as Error).message).trim().split('\n').pop() as string;
    }
    if (!Array.isArray(mounts)) throw new Error(`The mounts of ${name} could not be read; its volume association stays pending for recovery (${why})`);
    updateInventory(inventoryFile, (record) => {
        const intent = record.intents.find((entry: { id: string }) => entry.id === intentId);
        if (!intent) throw new Error(`The creation intent of ${name} is not recorded`);
        const added = recordVolumeAssociation(record, intent, mounts as Array<Record<string, string>>);
        observe(record, `recorded the volume association of ${name}: ${added.length
            ? added.map((volume) => `${volume.exclusive ? 'owned anonymous' : 'preserved foreign'} volume ${volume.dockerId}`).join(', ')
            : 'no volume'}`);
    });
}
