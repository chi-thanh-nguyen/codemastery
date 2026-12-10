// Regression tests for the persistent run inventory of ADR008 CT34-FIXTURES-2026-11-10-r2
// (Section 10.3): durable atomic replacement, the non-secret field bound, rejection of corrupted,
// oversized, foreign or unknown-schema records, and creation intents that stay pending — never
// "assumed absent" — when a crash lands between creating a resource and persisting its identity.
// No Docker, Vite or browser is touched. Coordinated-write cases own unique account-registry
// records and remove only their individually reserved records and locks afterwards.
import { reserveRegistryRecord } from './registry-test-helper.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { chmodSync, existsSync, linkSync, lstatSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os, { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    MAX_INTENTS, MAX_OBSERVATIONS, MAX_RECORD_BYTES, OwnershipLost, SCHEMA, UntrustedInventory,
    addIntent, admissionProblem, ownershipProblem, markerFile, observe, readInventory, readMarker, setIntent, updateInventory, writeInventory,
} from './run-inventory.mjs';

const scratch = (body) => {
    const dir = mkdtempSync(join(tmpdir(), 'codemastery-inventory-test-'));
    try {
        return body(dir, join(dir, 'run.json'));
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
};
const base = () => ({ schema: SCHEMA, contract: 'CT34-FIXTURES-2026-11-10-r2', runId: 'cm-e2e-test', state: 'active', ownerUid: process.getuid(), intents: [], processes: {}, observations: [],
    checkout: { path: '/nonexistent/checkout', dev: 1, ino: 2 }, outputs: [] });

describe('coordinated fixture allocation owns only its individually reserved paths', () => {
    test('a record collision preserves both owners and cleanup leaves the other record and lock untouched', () => scratch(() => {
        const own = reserveRegistryRecord();
        let other;
        try {
            other = reserveRegistryRecord();
            writeFileSync(own.file, 'own record'); writeFileSync(own.lock, 'own lock');
            writeFileSync(other.file, 'other record'); writeFileSync(other.lock, 'other lock');
            assert.throws(() => reserveRegistryRecord(own.checkout), { code: 'EEXIST' });
            assert.equal(readFileSync(own.file, 'utf8'), 'own record');
            assert.equal(readFileSync(own.lock, 'utf8'), 'own lock');
            own.dispose();
            assert.ok(!existsSync(own.file) && !existsSync(own.lock));
            assert.equal(readFileSync(other.file, 'utf8'), 'other record');
            assert.equal(readFileSync(other.lock, 'utf8'), 'other lock');
        } finally { own.dispose(); other?.dispose(); }
    }));
    test('a lock collision removes only the newly reserved record', () => scratch(() => {
        const own = reserveRegistryRecord();
        try {
            rmSync(own.file); writeFileSync(own.lock, 'pre-existing lock');
            assert.throws(() => reserveRegistryRecord(own.checkout), { code: 'EEXIST' });
            assert.ok(!existsSync(own.file), 'failed reservation cleans up its own new record');
            assert.equal(readFileSync(own.lock, 'utf8'), 'pre-existing lock');
        } finally { own.dispose(); }
    }));
    test('an overridden HOME still selects the effective OS account registry used by Python', () => scratch((dir) => {
        const previous = process.env.HOME;
        let own;
        try {
            process.env.HOME = dir;
            own = reserveRegistryRecord();
            const result = spawnSync(process.env.E2E_PYTHON || 'python3', ['-c', `
import importlib.util, sys
spec = importlib.util.spec_from_file_location('lifecycle', sys.argv[1])
lifecycle = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lifecycle)
print(lifecycle.Registry().record_file(sys.argv[2]))
`, fileURLToPath(new URL('./lifecycle.py', import.meta.url)), own.key], { encoding: 'utf8', timeout: 60_000 });
            assert.equal(result.status, 0, result.stderr);
            assert.equal(own.file, result.stdout.trim());
            assert.ok(!existsSync(join(dir, '.codemastery-e2e')), 'the HOME override is untouched');
        } finally {
            own?.dispose();
            if (previous === undefined) delete process.env.HOME; else process.env.HOME = previous;
        }
    }));
    test('a symlinked account home preserves Python path spelling and permits a real coordinated commit', (t) => scratch((dir) => {
        const home = join(dir, 'account-home');
        fs.mkdirSync(home, { mode: 0o700 });
        const alias = join(dir, 'account-alias');
        symlinkSync(home, alias);
        t.mock.method(os, 'userInfo', () => ({ homedir: alias }));
        const own = reserveRegistryRecord();
        try {
            const record = { ...base(), checkout: { path: own.checkout, dev: own.dev, ino: own.ino },
                lockKey: own.key, fence: 1, revision: 1 };
            writeInventory(own.file, record);
            assert.equal(own.file, join(alias, '.codemastery-e2e', 'runs', `${own.key}.json`));
            const committed = spawnSync(process.env.E2E_PYTHON || 'python3', ['-c', `
import importlib.util, json, sys, types
from unittest import mock
spec = importlib.util.spec_from_file_location('lifecycle', sys.argv[1])
lifecycle = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lifecycle)
with mock.patch.object(lifecycle.pwd, 'getpwuid', return_value=types.SimpleNamespace(pw_dir=sys.argv[2])):
    print(lifecycle.commit_record(sys.argv[3], 'cm-e2e-test', sys.argv[4], 1, 1, json.load(sys.stdin)))
`, fileURLToPath(new URL('./lifecycle.py', import.meta.url)), alias, own.file, own.key],
            { input: JSON.stringify(record), encoding: 'utf8', timeout: 60_000 });
            assert.equal(committed.status, 0, committed.stderr);
            assert.equal(readInventory(own.file).revision, 2, 'the production commit passed its canonical path guard');
        } finally { own.dispose(); }
    }));
    test('a killed fixture retains a distinguishable directory identity outside temporary checkout cleanup', (t) => scratch((dir) => {
        const home = join(dir, 'account'); fs.mkdirSync(home, { mode: 0o700 });
        const killed = spawnSync(process.execPath, ['--input-type=module', '-e', `
import fs from 'node:fs';
import os from 'node:os';
import { reserveRegistryRecord } from ${JSON.stringify(new URL('./registry-test-helper.mjs', import.meta.url).href)};
os.userInfo = () => ({ homedir: process.argv[1] });
const own = reserveRegistryRecord();
fs.writeFileSync(1, JSON.stringify(own));
process.kill(process.pid, 'SIGKILL');
`, home], { encoding: 'utf8', timeout: 60_000 });
        assert.equal(killed.signal, 'SIGKILL', killed.stderr);
        const own = JSON.parse(killed.stdout), registry = join(home, '.codemastery-e2e');
        assert.equal(own.file, join(registry, 'runs', `${own.key}.json`));
        assert.equal(own.lock, join(registry, 'runs', `.${own.key}.json.lock`));
        assert.ok(own.checkout.startsWith(join(realpathSync(registry), 'fixture-owner-')));
        const info = lstatSync(own.checkout);
        assert.equal(`${info.dev}-${info.ino}`, own.key, 'the inode cannot be recycled while this directory remains');
        const proof = JSON.parse(readFileSync(own.reservation, 'utf8'));
        expectReservation(proof, own);
        const afterReboot = { dev: info.dev + 1, ino: info.ino };
        assert.notEqual(`${afterReboot.dev}-${afterReboot.ino}`, proof.key, 'simulate device renumbering, not an actual reboot');
        const original = readFileSync(join(registry, 'runs', `${proof.key}.json`), 'utf8');
        assert.deepEqual(JSON.parse(original), proof, 'the persisted key still identifies the original reservation');
        assert.deepEqual(JSON.parse(readFileSync(own.lock, 'utf8')), proof);
        t.mock.method(os, 'userInfo', () => ({ homedir: home }));
        assert.throws(() => reserveRegistryRecord(own.checkout), { code: 'EEXIST' });
        assert.equal(readFileSync(own.file, 'utf8'), original, 'interrupted reservations are preserved, never reclaimed automatically');
        assert.ok(existsSync(own.lock));
        // The child is gone and created no processes/resources; scratch removes only this synthetic home.
    }));
    test('a partial reservation failure removes its record and held directory, preserving other state', (t) => scratch((dir) => {
        t.mock.method(os, 'userInfo', () => ({ homedir: dir }));
        const open = fs.openSync;
        t.mock.method(fs, 'openSync', (path, ...args) => {
            if (path.endsWith('.lock')) throw Object.assign(new Error('synthetic lock creation failure'), { code: 'EACCES' });
            return open(path, ...args);
        });
        assert.throws(() => reserveRegistryRecord(), { code: 'EACCES' });
        const registry = join(dir, '.codemastery-e2e');
        assert.deepEqual(readdirSync(registry), ['runs']);
        assert.deepEqual(readdirSync(join(registry, 'runs')), []);
    }));
    test('failed cleanup holds the directory identity until a successful retry', (t) => scratch((dir) => {
        t.mock.method(os, 'userInfo', () => ({ homedir: dir }));
        const own = reserveRegistryRecord(), remove = fs.rmSync;
        const failure = t.mock.method(fs, 'rmSync', (path, ...args) => {
            if (path === own.lock) throw Object.assign(new Error('synthetic cleanup failure'), { code: 'EACCES' });
            return remove(path, ...args);
        });
        assert.throws(() => own.dispose(), { code: 'EACCES' });
        assert.ok(existsSync(own.checkout) && existsSync(own.file) && existsSync(own.lock));
        failure.mock.restore();
        own.dispose(); own.dispose();
        assert.ok(!existsSync(own.checkout) && !existsSync(own.file) && !existsSync(own.lock));
    }));
    function expectReservation(proof, own) {
        assert.deepEqual(proof, { schema: 'codemastery-e2e-test-reservation/1', key: own.key, owner: basename(own.checkout) });
    }
    test('the original reservation identity is durably recorded before either registry entry is created', (t) => scratch((dir) => {
        t.mock.method(os, 'userInfo', () => ({ homedir: dir }));
        const registry = join(dir, '.codemastery-e2e'), opened = new Map(), synced = new Set();
        const open = fs.openSync, sync = fs.fsyncSync;
        t.mock.method(fs, 'openSync', (path, ...args) => {
            if (args[0] === 'wx' && path.startsWith(join(registry, 'runs') + '/')) {
                const owner = join(registry, readdirSync(registry).find(name => name.startsWith('fixture-owner-')));
                const marker = join(realpathSync(owner), 'reservation.json'), proof = JSON.parse(readFileSync(marker, 'utf8'));
                assert.equal(proof.owner, basename(owner));
                assert.ok(path === join(registry, 'runs', `${proof.key}.json`) || path === join(registry, 'runs', `.${proof.key}.json.lock`));
                for (const required of [marker, realpathSync(owner), registry]) assert.ok(synced.has(required), `${required} was flushed before reservation`);
            }
            const handle = open(path, ...args); opened.set(handle, path); return handle;
        });
        t.mock.method(fs, 'fsyncSync', handle => { sync(handle); synced.add(opened.get(handle)); });
        const own = reserveRegistryRecord();
        try {
            const info = lstatSync(own.reservation);
            assert.equal(info.mode & 0o777, 0o600); assert.equal(info.nlink, 1);
            const proof = JSON.parse(readFileSync(own.reservation, 'utf8')); expectReservation(proof, own);
            for (const file of [own.file, own.lock]) assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), proof);
        } finally { own.dispose(); }
        assert.deepEqual(readdirSync(registry), ['runs'], 'normal disposal removes its own marker last');
    }));
    test('a reservation-proof flush failure creates no record or lock', (t) => scratch((dir) => {
        t.mock.method(os, 'userInfo', () => ({ homedir: dir }));
        t.mock.method(fs, 'fsyncSync', () => { throw new Error('synthetic proof flush failure'); });
        assert.throws(() => reserveRegistryRecord(), /proof flush failure/);
        const registry = join(dir, '.codemastery-e2e');
        assert.deepEqual(readdirSync(registry), ['runs']);
        assert.deepEqual(readdirSync(join(registry, 'runs')), []);
    }));
});

describe('the run inventory is durable, bounded and non-secret', () => {
    test('writes a 0600 single-link record and reads it back', () => scratch((dir, file) => {
        writeInventory(file, base());
        const info = lstatSync(file);
        assert.equal(info.mode & 0o777, 0o600);
        assert.equal(info.nlink, 1);
        assert.equal(readInventory(file).runId, 'cm-e2e-test');
        assert.ok(readInventory(file).updatedAt, 'every write stamps updatedAt');
    }));

    test('replaces atomically in the same directory and leaves no temporary file behind', () => scratch((dir, file) => {
        writeInventory(file, base());
        for (let round = 0; round < 5; round++) updateInventory(file, (record) => observe(record, `round ${round}`));
        assert.deepEqual(readdirSync(dir), ['run.json'], 'no partial or temporary record remains');
        assert.equal(readInventory(file).observations.length, 5);
    }));

    test('an absent record is null; a corrupt one is untrusted and never silently replaced', () => scratch((dir, file) => {
        assert.equal(readInventory(file), null);
        writeFileSync(file, '{ this is not json', { mode: 0o600 });
        assert.throws(() => readInventory(file), (error) => error instanceof UntrustedInventory && /corrupt/.test(error.message));
        assert.throws(() => updateInventory(file, (record) => record), UntrustedInventory);
        assert.equal(readFileSync(file, 'utf8'), '{ this is not json', 'the evidence is preserved as written');
    }));

    test('rejects an unknown schema, a foreign owner, an oversized record and an over-bounded intent list', () => scratch((dir, file) => {
        writeFileSync(file, JSON.stringify({ schema: 'something-else' }), { mode: 0o600 });
        assert.throws(() => readInventory(file), /unknown schema/);
        writeFileSync(file, JSON.stringify({ ...base(), ownerUid: process.getuid() + 1000 }), { mode: 0o600 });
        assert.throws(() => readInventory(file), /belongs to uid/);
        writeFileSync(file, JSON.stringify({ ...base(), intents: Array.from({ length: MAX_INTENTS + 1 }, (_, at) => ({ id: `i${at}` })) }), { mode: 0o600 });
        assert.throws(() => readInventory(file), /intent bound/);
        const huge = { ...base(), observations: [('x').repeat(MAX_RECORD_BYTES)] };
        assert.throws(() => writeInventory(file, huge), /refusing to write/);
    }));

    test('rejects a record whose mode was widened, that gained a second link or that is reached through a symlink', () => scratch((dir, file) => {
        writeInventory(file, base());
        chmodSync(file, 0o644);
        assert.throws(() => readInventory(file), /has mode 644, not 600/);
        chmodSync(file, 0o600);
        assert.ok(readInventory(file));
        linkSync(file, join(dir, 'second-link.json'));
        assert.throws(() => readInventory(file), /not a single-link ordinary file/);
        rmSync(join(dir, 'second-link.json'));
        symlinkSync(file, join(dir, 'alias.json'));
        assert.throws(() => readInventory(join(dir, 'alias.json')), /a symlink is never followed/);
    }));

    test('rejects malformed fields before any of them can reach Docker, a signal or a path', () => scratch((dir, file) => {
        const write = (patch) => writeFileSync(file, JSON.stringify({ ...base(), ...patch }), { mode: 0o600 });
        for (const [patch, what] of [
            [{ runId: '../../etc' }, /run ID/],
            [{ state: 'done' }, /state/],
            [{ processes: { preview: { pid: -1 } } }, /process preview PID/],
            [{ processes: { preview: { pid: 5, control: 7 } } }, /control channel/],
            [{ intents: [{ id: 'i1', kind: 'image', dockerId: 'x' }] }, /intent kind/],
            [{ intents: [{ id: 'i1', kind: 'container', dockerId: '--all' }] }, /intent dockerId/],
            [{ intents: [{ id: 'i1', kind: 'volume', name: 'a/b' }] }, /intent name/],
            [{ docker: { endpoint: 5 } }, /docker identity/],
            [{ temp: { path: null } }, /temporary build/],
        ]) {
            write(patch);
            assert.throws(() => readInventory(file), what, JSON.stringify(patch));
        }
    }));

    test('bounds observations instead of growing without limit', () => scratch((dir, file) => {
        const record = base();
        for (let at = 0; at < MAX_OBSERVATIONS + 20; at++) observe(record, `note ${at}`);
        assert.equal(record.observations.length, MAX_OBSERVATIONS);
        assert.match(record.observations.at(-1), /note \d+$/);
        observe(record, 'y'.repeat(1000));
        assert.ok(record.observations.at(-1).length < 340, 'each observation is bounded');
    }));
});

describe('creation intents survive a crash between creation and identity persistence', () => {
    test('an intent is pending until its observed identity is persisted', () => scratch((dir, file) => {
        writeInventory(file, base());
        let id = '';
        // The intent is written before the resource is created...
        updateInventory(file, (record) => { id = addIntent(record, { kind: 'container', name: 'cm-e2e-x-postgres' }); });
        const crashed = readInventory(file);
        assert.equal(crashed.intents[0].state, 'pending');
        assert.equal(crashed.intents[0].dockerId, undefined, 'no identity is assumed before it is observed');
        // ...and only afterwards carries the identity Docker actually reported.
        updateInventory(file, (record) => setIntent(record, id, { dockerId: 'deadbeef', state: 'created' }));
        assert.equal(readInventory(file).intents[0].dockerId, 'deadbeef');
    }));

    test('refuses an unknown resource state and an unrecorded intent id', () => scratch((dir, file) => {
        const record = base();
        assert.throws(() => addIntent(record, { kind: 'network', name: 'n', state: 'vanished' }), /unknown resource state/);
        const id = addIntent(record, { kind: 'network', name: 'n' });
        assert.throws(() => setIntent(record, 'i99', { state: 'removed' }), /not recorded/);
        assert.throws(() => setIntent(record, id, { state: 'deleted-maybe' }), /unknown resource state/);
    }));

    test('refuses to record more than the intent bound', () => {
        const record = base();
        for (let at = 0; at < MAX_INTENTS; at++) addIntent(record, { kind: 'container', name: `c${at}` });
        assert.throws(() => addIntent(record, { kind: 'container', name: 'one-too-many' }), /already recorded/);
    });

    test('the run marker of a temporary build is read exactly, and a missing one is null', () => scratch((dir) => {
        assert.equal(readMarker(dir), null);
        writeFileSync(markerFile(dir), 'cm-e2e-abc\n', { mode: 0o600 });
        assert.equal(readMarker(dir), 'cm-e2e-abc');
    }));
});

describe('only the coordinator\'s current hand-down admits a process', () => {
    const handDown = (dir, file, patch = {}) => {
        writeInventory(file, { ...base(), runId: 'cm-e2e-adm', lockKey: '1-2', processes: { supervisor: { pid: 4242 } }, ...patch });
        return {
            CODEMASTERY_E2E_OWNERSHIP: '1-2:cm-e2e-adm', CODEMASTERY_E2E_RUN_ID: 'cm-e2e-adm', CODEMASTERY_E2E_LOCK_KEY: '1-2',
            CODEMASTERY_E2E_INVENTORY: file, CODEMASTERY_E2E_SUPERVISOR: '4242',
        };
    };
    test('the coordinator\'s child with the active record is admitted', () => scratch((dir, file) => {
        assert.equal(admissionProblem({ env: handDown(dir, file), ppid: 4242 }), null);
    }));
    test('exported variables in another process, a finished run or a mismatched token are refused', () => scratch((dir, file) => {
        const env = handDown(dir, file);
        assert.match(admissionProblem({ env, ppid: 1 }), /not started by the coordinator/);
        assert.match(admissionProblem({ env: { ...env, CODEMASTERY_E2E_OWNERSHIP: '1-2:cm-e2e-other' }, ppid: 4242 }), /token does not name/);
        assert.match(admissionProblem({ env: {}, ppid: 4242 }), /no lifecycle ownership/);
        handDown(dir, file, { state: 'complete' });
        assert.match(admissionProblem({ env, ppid: 4242 }), /the run is complete, not active/);
    }));
    test('once the coordinator has recorded the runner, only that process is admitted', () => scratch((dir, file) => {
        const env = handDown(dir, file, { processes: { supervisor: { pid: 4242 }, runner: { pid: 5150, state: 'live' } } });
        assert.equal(admissionProblem({ env, ppid: 4242, pid: 5150 }), null);
        assert.match(admissionProblem({ env, ppid: 4242, pid: 5151 }), /names runner 5150, not this process/);
        handDown(dir, file, { processes: { supervisor: { pid: 4242 }, runner: { pid: null, state: 'starting' } } });
        assert.equal(admissionProblem({ env, ppid: 4242, pid: 5151 }), null, 'while only the intent exists, the coordinator\'s child is admitted');
    }));

    test('a configuration of another checkout is refused even with a valid hand-down', () => scratch((dir, file) => {
        const env = handDown(dir, file);
        assert.match(admissionProblem({ env, ppid: 4242, checkoutDir: dir }), /belongs to another checkout/);
        const info = lstatSync(dir);
        const own = handDown(dir, file, { lockKey: `${info.dev}-${info.ino}` });
        own.CODEMASTERY_E2E_LOCK_KEY = `${info.dev}-${info.ino}`;
        own.CODEMASTERY_E2E_OWNERSHIP = `${info.dev}-${info.ino}:cm-e2e-adm`;
        assert.equal(admissionProblem({ env: own, ppid: 4242, checkoutDir: dir }), null);
    }));
});

describe('inventory mutations come only from a process acting for the lock holder\'s run', () => {
    const handDown = { CODEMASTERY_E2E_RUN_ID: 'cm-e2e-test', CODEMASTERY_E2E_LOCK_KEY: 'k1', CODEMASTERY_E2E_SUPERVISOR: '4242', CODEMASTERY_E2E_FENCE: '1' };
    test('the coordinator\'s child changes its own run\'s record', () => scratch(() => {
        const fixture = reserveRegistryRecord(), { file, key } = fixture;
        try {
            writeInventory(file, { ...base(), checkout: { path: fixture.checkout, dev: fixture.dev, ino: fixture.ino }, lockKey: key, fence: 1, revision: 1 });
            updateInventory(file, (record) => observe(record, 'allowed'),
                { env: { ...handDown, CODEMASTERY_E2E_LOCK_KEY: key }, ppid: 4242 });
            assert.match(readInventory(file).observations.at(-1), /allowed/);
        } finally {
            fixture.dispose();
        }
    }));
    test('an orphan whose coordinator died changes nothing', () => scratch((dir, file) => {
        writeInventory(file, { ...base(), lockKey: 'k1', fence: 1, revision: 1 });
        const before = readFileSync(file, 'utf8');
        assert.throws(() => updateInventory(file, (record) => observe(record, 'orphan'), { env: handDown, ppid: 1 }),
            (error) => error instanceof OwnershipLost && /coordinator 4242 .* is no longer this process' parent \(parent 1\)/.test(error.message));
        assert.equal(readFileSync(file, 'utf8'), before, 'the record is byte-identical');
    }));
    test('a later run\'s record at the same path is never changed by an earlier run\'s process', () => scratch((dir, file) => {
        writeInventory(file, { ...base(), runId: 'cm-e2e-later', lockKey: 'k1', fence: 1, revision: 1 });
        const before = readFileSync(file, 'utf8');
        assert.throws(() => updateInventory(file, (record) => observe(record, 'stale'), { env: handDown, ppid: 4242 }),
            /belongs to run cm-e2e-later, not to the handed-down run cm-e2e-test/);
        assert.equal(readFileSync(file, 'utf8'), before);
    }));
    test('a partial hand-down is refused; no hand-down at all is the uncoordinated unit-test path', () => {
        assert.match(ownershipProblem(base(), { env: { CODEMASTERY_E2E_RUN_ID: 'cm-e2e-test' }, ppid: 1 }), /hand-down is incomplete/);
        assert.equal(ownershipProblem(base(), { env: {}, ppid: 1 }), null);
    });
});
