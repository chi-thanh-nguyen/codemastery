import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { acquireCatalogueLock, learningRequestAccess, OwnedCourses, runWithCleanup } from './catalogue-isolation.mjs';

test('body, cleanup and reporting failures are retained, and lock release is still attempted', async () => {
    const original = new Error('original test failure'), cleanup = new Error('cleanup failure'), report = new Error('reporting failure');
    const order = [];
    await assert.rejects(runWithCleanup(
        async () => { order.push('body'); throw original; },
        async () => { order.push('cleanup'); throw cleanup; },
        async () => { order.push('report'); throw report; },
        async () => { order.push('release'); },
    ), error => {
        assert.ok(error instanceof AggregateError);
        assert.deepEqual(error.errors, [original, cleanup, report]);
        return true;
    });
    assert.deepEqual(order, ['body', 'cleanup', 'report', 'release']);
});

test('a single failure is rethrown unchanged, including a failed lock release', async () => {
    const original = new Error('original'), release = new Error('release');
    await assert.rejects(runWithCleanup(async () => { throw original; }, async () => {}), error => error === original);
    await assert.rejects(runWithCleanup(async () => {}, async () => { throw release; }), error => error === release);
});

const id = '12345678-1234-4234-8234-123456789abc';
const other = '12345678-1234-4234-8234-123456789def';
const course = `/api/courses/${id}`, lesson = `${course}/lessons/${other}`;

test('authorization oracle uses exact method/path contracts and rejects unknown Course operations', () => {
    const check = (method, path, access) => assert.equal(learningRequestAccess({ method, path }), access, `${method} ${path}`);
    for (const path of ['/api/courses', course]) check('GET', path, 'public');
    for (const method of ['GET', 'PUT', 'DELETE']) check(method, `${course}/membership`, 'private');
    for (const path of ['/api/me/courses', '/api/me/course-progress', '/api/me/resume',
        ...['progress', 'resume', 'adaptive-guidance', 'mastery-map'].map(suffix => `${course}/${suffix}`),
        lesson, `${lesson}/materials/${id}/file`]) check('GET', path, 'private');
    check('PUT', `${course}/resume`, 'private');
    check('PUT', `${lesson}/completion`, 'private');
    for (const path of ['/api/courses', course, `${course}/progress`, `${course}/future-operation`]) check('POST', path, null);
    check('GET', `${course}/future-operation`, null);
    check('GET', `${course}/progress/extra`, null);
    check('GET', '/api/courses/not-a-uuid', null);
});

function probe(path, mode) {
    return spawnSync(process.env.E2E_PYTHON || 'python3', ['-I', '-c', `
import fcntl, os, sys
fd = os.open(sys.argv[1], os.O_RDWR)
try:
    fcntl.flock(fd, (fcntl.LOCK_SH if sys.argv[2] == 'read' else fcntl.LOCK_EX) | fcntl.LOCK_NB)
except BlockingIOError:
    sys.exit(2)
`, path, mode], { timeout: 5000 }).status;
}

test('real kernel locks admit concurrent readers, exclude publishers and release without sleeps', { timeout: 10_000 }, async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cm-catalogue-lock-')), path = join(dir, 'catalogue.lock');
    const releases = [];
    try {
        const first = await acquireCatalogueLock(path, 'read'); releases.push(first);
        const second = await acquireCatalogueLock(path, 'read'); releases.push(second);
        assert.equal(probe(path, 'read'), 0);
        assert.equal(probe(path, 'write'), 2);
        await first();
        assert.equal(probe(path, 'write'), 2);
        const pendingWriter = acquireCatalogueLock(path, 'write');
        await second();
        const writer = await pendingWriter; releases.push(writer);
        assert.equal(probe(path, 'read'), 2);
        assert.equal(probe(path, 'write'), 2);
        await writer(); await writer();
        assert.equal(probe(path, 'write'), 0);
        await assert.rejects(acquireCatalogueLock(path, 'none'), /access mode/);
    } finally {
        for (const release of releases) await release();
        await rm(dir, { recursive: true });
    }
});

test('owned cleanup is repeatable, covers partial setup and never stops after one failure or exposes credentials', async () => {
    const owned = new OwnedCourses(), calls = [];
    const credential = { Authorization: 'Bearer synthetic-secret-must-not-be-reported' };
    owned.track(id, credential); // A later setup/publication failure must not lose this resource.
    owned.track(other, credential);
    let fail = true;
    const request = {
        async put(url, options) {
            calls.push({ url, options });
            if (fail && url.includes(id)) throw new Error(`transport log: ${credential.Authorization}`);
            return { status: () => 200 };
        },
        async get(url) {
            return url.includes('?') ? { status: () => 200, json: async () => ({ totalPages: 2, content: [] }) }
                : { status: () => 404 };
        },
    };
    const failures = await owned.cleanup(request, 'http://disposable.test');
    assert.equal(calls.length, 2);
    assert.equal(failures.length, 1);
    assert.ok(failures[0].includes(id));
    assert.ok(!JSON.stringify(failures).includes(credential.Authorization));
    fail = false;
    assert.deepEqual(await owned.cleanup(request, 'http://disposable.test'), []);
    assert.deepEqual(await owned.cleanup(request, 'http://disposable.test'), []);
    assert.equal(calls.length, 6);
    assert.ok(calls.every(call => call.options.data.publicationStatus === 'hidden'));
});

test('cleanup detects a Course still present on a later catalogue page', async () => {
    const owned = new OwnedCourses(); owned.track(id, {});
    const failures = await owned.cleanup({
        put: async () => ({ status: () => 200 }),
        get: async url => !url.includes('?') ? { status: () => 404 } : {
            status: () => 200, json: async () => ({ totalPages: 2, content: url.includes('page=1') ? [{ id }] : [] }),
        },
    }, 'http://disposable.test');
    assert.deepEqual(failures, [`Course ${id}: hidden Course remains in public catalogue`]);
});
