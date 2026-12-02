import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { acquireCatalogueLock, fixtureRelativePopulation, JOURNEY_TITLE_PREFIX, learningRequestAccess, OwnedCourses, runWithCleanup } from './catalogue-isolation.mjs';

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

const row = (n, title = `Course ${String(n).padStart(5, '0')}`) => ({
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, title,
});
const journey = (n, title = `L-N1 ${String(n).padStart(5, '0')}`) => row(n, JOURNEY_TITLE_PREFIX + title);
const pageOf = (rows, totalElements = rows.length, page = 0) => ({
    page, size: 100, totalElements, totalPages: Math.ceil(totalElements / 100), content: rows,
});
const response = body => ({ status: () => 200, json: async () => body });
function catalogue(pages, calls = []) {
    return { get: async (url, options) => {
        const page = Number(new URL(url).searchParams.get('page') ?? 0);
        calls.push(page);
        assert.ok(options.timeout > 0 && options.timeout <= 10_000);
        return response(pages(page));
    } };
}
function cleanupRequest(pages, { hide, detail = 404 } = {}) {
    return {
        put: hide ?? (async url => response({ id: new URL(url).pathname.split('/')[4], title: 'Owned Course' })),
        get: async url => new URL(url).search ? response(await pages(Number(new URL(url).searchParams.get('page') ?? 0)))
            : { status: () => detail },
    };
}
const population = request => fixtureRelativePopulation(request, 'http://disposable.test');
const cleanup = (owned, request) => owned.cleanup(request, 'http://disposable.test');

for (const count of [0, 1, 99, 100, 101, 201]) {
    test(`fixture-relative population scans a stable ${count}-Course catalogue exactly once`, async () => {
        const rows = Array.from({ length: count }, (_, n) => row(n)), calls = [];
        assert.equal(await population(catalogue(page => pageOf(rows.slice(page * 100, page * 100 + 100), count, page), calls)), count);
        assert.deepEqual(calls, Array.from({ length: Math.max(1, Math.ceil(count / 100)) }, (_, n) => n));
    });
}

test('growth between page reads is actually reached and cannot grow the scan budget', async () => {
    const rows = [...Array.from({ length: 100 }, (_, n) => row(n)), journey(100)];
    const calls = [];
    assert.equal(await population(catalogue(page => page === 0 ? pageOf(rows.slice(0, 100), 101)
        : pageOf([...rows.slice(100), ...Array.from({ length: 99 }, (_, n) => journey(101 + n))], 1000, 1), calls)), 100);
    assert.deepEqual(calls, [0, 1], 'the growth response was consumed; new journey-only pages need no scan');
});

test('journey insertion may interleave and repeat a boundary row without moving the stable prefix', async () => {
    const prefix = Array.from({ length: 99 }, (_, n) => row(n));
    const a = journey(100, 'L-N1 a'), b = journey(101, 'L-N1 b'), c = journey(102, 'L-N1 c');
    const calls = [];
    // b was the old first journey. Publishing a between reads shifts b onto page 1 again.
    assert.equal(await population(catalogue(page => page === 0 ? pageOf([...prefix, b], 101)
        : pageOf([b, c], 102, 1), calls)), 99);
    assert.deepEqual(calls, [0, 1]);
    // A distinct newly published journey can also precede the preceding page's last journey.
    assert.equal(await population(catalogue(page => page === 0 ? pageOf([...prefix, c], 101)
        : pageOf([b, c], 102, 1))), 99);
    assert.ok(a.title < b.title && b.title < c.title);
});

test('population rejects duplicates, omissions, invalid ordering and malformed responses', async () => {
    const valid = pageOf([row(1)]);
    const invalid = [null, {}, { ...valid, totalPages: undefined },
        ...[-1, 0.5, '1', Number.MAX_SAFE_INTEGER + 1, 0, 101].map(totalElements => ({ ...valid, totalElements })),
        ...[-1, 0.5, '1', Number.MAX_SAFE_INTEGER + 1, 0, 2].map(totalPages => ({ ...valid, totalPages })),
        { ...valid, page: 1 }, { ...valid, size: 20 }, { ...valid, content: null }, { ...valid, content: [] },
        { ...valid, content: [null] }, { ...valid, content: [{}] }, { ...valid, content: [{ id: 'bad', title: 'A' }] },
        { ...valid, content: [{ id }] }, pageOf([row(1), row(1)]),
        pageOf([row(2), row(1)]), pageOf([journey(1), row(2)]), pageOf([row(1, '~~~~ invalid non-journey')]),
    ];
    for (const value of invalid) await assert.rejects(population(catalogue(() => value)), undefined, JSON.stringify(value));
    const prefix = Array.from({ length: 100 }, (_, n) => row(n));
    await assert.rejects(population(catalogue(page => page === 0 ? pageOf(prefix, 101)
        : pageOf([row(99)], 101, 1))), /ordering|duplicate/);
    await assert.rejects(population(catalogue(page => page === 0 ? pageOf([...prefix.slice(0, 99), journey(100)], 101)
        : pageOf([journey(100)], 101, 1))), /ordering/, 'duplicate journey boundary without growth is invalid');
});

test('every observed population must be monotonic, including after an earlier increase', async () => {
    const first = Array.from({ length: 100 }, (_, n) => row(n));
    const suffix = Array.from({ length: 100 }, (_, n) => journey(100 + n));
    const calls = [];
    await assert.rejects(population(catalogue(page => page === 0 ? pageOf(first, 201)
        : page === 1 ? pageOf(suffix, 203, 1) : pageOf([journey(200), journey(201)], 202, 2), calls)), /population decreased/);
    assert.deepEqual(calls, [0, 1, 2]);
});

test('failed reads, timed-out reads and excessive pagination fail closed', async () => {
    await assert.rejects(population({ get: async () => ({ status: () => 503 }) }), /catalogue page returned 503/);
    await assert.rejects(population({ get: async (_, { timeout }) => { assert.ok(timeout <= 10_000); throw new Error('request timeout'); } }), /request timeout/);
    await assert.rejects(population(catalogue(() => pageOf(Array.from({ length: 100 }, (_, n) => row(n)), 100001))), /exceeds 1000/);
});

test('owned cleanup is repeatable, attempts remaining resources and never exposes transport credentials', async () => {
    const owned = new OwnedCourses(), calls = [];
    const credential = { Authorization: 'Bearer synthetic-secret-must-not-be-reported' };
    owned.track(id, credential); owned.track(other, credential);
    let fail = true;
    const request = cleanupRequest(() => pageOf([]), { hide: async (url, options) => {
        calls.push({ url, options });
        if (fail && url.includes(id)) throw new Error(credential.Authorization);
        return response({ id: new URL(url).pathname.split('/')[4], title: 'Owned Course' });
    } });
    const failures = await cleanup(owned, request);
    assert.equal(calls.length, 2); assert.equal(failures.length, 1);
    assert.ok(failures[0].includes(id)); assert.ok(!JSON.stringify(failures).includes(credential.Authorization));
    fail = false;
    assert.deepEqual(await cleanup(owned, request), []);
    assert.deepEqual(await cleanup(owned, request), []);
    assert.equal(calls.length, 6);
    assert.ok(calls.every(call => call.options.data.publicationStatus === 'hidden'));
});

test('cleanup verifies exclusion on a later page despite concealed public detail', async () => {
    const owned = new OwnedCourses(); owned.track(id.toUpperCase(), {});
    const rows = [...Array.from({ length: 100 }, (_, n) => row(n)), { id, title: 'Owned Course' }];
    const calls = [];
    const failures = await cleanup(owned, cleanupRequest(page => {
        calls.push(page); return pageOf(rows.slice(page * 100, page * 100 + 100), 101, page);
    }));
    assert.deepEqual(failures, [`Course ${id.toUpperCase()}: hidden Course remains in public catalogue`]);
    assert.deepEqual(calls, [0, 1, 0, 1], 'baseline and exclusion both reach the owned row');
});

test('cleanup accepts distinct journey growth and interleaving while preserving all non-journey identities', async () => {
    const owned = new OwnedCourses(); owned.track(id, {});
    const prefix = Array.from({ length: 99 }, (_, n) => row(n)), b = journey(100, 'L-N1 b'), c = journey(101, 'L-N1 c');
    let reads = 0;
    assert.deepEqual(await cleanup(owned, cleanupRequest(page => {
        reads++;
        return page === 0 ? pageOf([...prefix, b], 101) : pageOf(reads === 2 ? [c] : [b, c], reads === 2 ? 101 : 102, 1);
    })), []);
    assert.equal(reads, 4);
});

test('cleanup rejects non-journey growth, loss and equal-count identity replacement', async () => {
    for (const after of [[row(1), row(2)], [], [row(2)]]) {
        const owned = new OwnedCourses(); owned.track(id, {});
        let hidden = false;
        const failures = await cleanup(owned, cleanupRequest(() => pageOf(hidden ? after : [row(1)]), {
            hide: async () => { hidden = true; return response({ id, title: 'Owned Course' }); },
        }));
        assert.deepEqual(failures, [`Course ${id}: non-journey catalogue identities changed during cleanup`]);
    }
});

test('malformed baseline or later pages never prevent remaining hides or make cleanup successful', async () => {
    const owned = new OwnedCourses(); owned.track(id, {}); owned.track(other, {});
    let hides = 0;
    const failures = await cleanup(owned, cleanupRequest(() => ({}), {
        hide: async url => { hides++; return response({ id: new URL(url).pathname.split('/')[4], title: 'Owned Course' }); },
    }));
    assert.equal(hides, 2);
    assert.deepEqual(failures, ['Catalogue cleanup baseline could not be established',
        `Course ${id}: invalid catalogue pagination response`, `Course ${other}: invalid catalogue pagination response`]);
    for (const later of [{}, pageOf([], 101, 1), pageOf([row(100)], 101, 0)]) {
        const more = await cleanup(owned, cleanupRequest(page => page === 0
            ? pageOf(Array.from({ length: 100 }, (_, n) => row(n)), 101) : later));
        assert.equal(more.length, 3); assert.ok(more.slice(1).every(f => f.includes('invalid catalogue pagination response')));
    }
});

test('cleanup requires independent detail concealment and owned prefix membership', async () => {
    const owned = new OwnedCourses(); owned.track(id, {});
    assert.deepEqual(await cleanup(owned, cleanupRequest(() => pageOf([]), { detail: 200 })),
        [`Course ${id}: public detail returned 200, expected concealed 404`]);
    assert.deepEqual(await cleanup(owned, cleanupRequest(() => pageOf([]), { hide: async () => response({ id, title: journey(1).title }) })),
        [`Course ${id}: owned Course is not in the stable non-journey prefix`]);
});

// FE25-CRDELTA-01: exclusion is by identity, whatever title or classification a returned row carries.
test('cleanup rejects a hidden owned identity returned under a journey title, on any scanned page and in any letter case', async () => {
    const unrelated = Array.from({ length: 99 }, (_, n) => row(n));
    const owned = { id, title: 'Owned Course' };
    for (const [label, after] of [
        ['first page', page => page === 0 ? pageOf([...unrelated, { id: id.toUpperCase(), title: `${JOURNEY_TITLE_PREFIX}L-N1 0` }], 101)
            : pageOf([journey(100, 'L-N1 a')], 101, 1)],
        ['later page', page => page === 0 ? pageOf([...unrelated, journey(100, 'L-N1 a')], 101)
            : pageOf([{ id, title: `${JOURNEY_TITLE_PREFIX}L-N1 b` }], 101, 1)],
    ]) {
        const tracked = new OwnedCourses(); tracked.track(id, {});
        let hidden = false;
        const failures = await cleanup(tracked, cleanupRequest(page => hidden ? after(page)
            : page === 0 ? pageOf([...unrelated, owned], 101) : pageOf([journey(100, 'L-N1 a')], 101, 1), {
            hide: async () => { hidden = true; return response(owned); },
        }));
        assert.deepEqual(failures, [`Course ${id}: hidden Course remains in public catalogue`], label);
    }
});

test('cleanup keeps every owned Course it already hid excluded while hiding the next one', async () => {
    const unrelated = Array.from({ length: 98 }, (_, n) => row(n));
    const first = { id, title: 'Owned Course A' }, second = { id: other, title: 'Owned Course B' };
    // The first identity is tracked in upper case: the already-hidden check must normalize it too.
    const tracked = new OwnedCourses(); tracked.track(id.toUpperCase(), {}); tracked.track(other, {});
    const hidden = new Set();
    const failures = await cleanup(tracked, cleanupRequest(() => {
        if (hidden.has(other)) return pageOf([...unrelated, { id: id.toUpperCase(), title: `${JOURNEY_TITLE_PREFIX}L-N1 x` }]);
        return pageOf([...unrelated, ...[first, second].filter(course => !hidden.has(course.id))]);
    }, { hide: async url => {
        const owned = new URL(url).pathname.split('/')[4].toLowerCase(); hidden.add(owned);
        return response(owned === id ? first : second);
    } }));
    assert.deepEqual(failures, [`Course ${other}: hidden owned Course ${id} remains in public catalogue`]);
});

test('an identity repeated across pages after growth must keep its journey title', async () => {
    const unrelated = Array.from({ length: 99 }, (_, n) => row(n)), a = journey(100, 'L-N1 a'), b = journey(101, 'L-N1 b');
    // A non-journey identity reclassified as a journey row on a later page.
    await assert.rejects(population(catalogue(page => page === 0 ? pageOf([...unrelated, a], 101)
        : pageOf([{ id: unrelated[98].id, title: b.title }, journey(102, 'L-N1 c')], 102, 1))), /inconsistent catalogue identity/);
    // A journey identity repeated under another journey title.
    await assert.rejects(population(catalogue(page => page === 0 ? pageOf([...unrelated, a], 101)
        : pageOf([{ id: a.id, title: `${JOURNEY_TITLE_PREFIX}L-N1 a2` }, b], 102, 1))), /inconsistent catalogue identity/);
});

test('realistic multi-resource cleanup removes each owned prefix identity amid journey growth and interleaving', async () => {
    const unrelated = Array.from({ length: 98 }, (_, n) => row(n));
    const first = { id, title: 'Owned Course A' }, second = { id: other, title: 'Owned Course B' };
    const journeys = [journey(201, 'L-N1 b'), journey(202, 'L-N1 c')];
    const tracked = new OwnedCourses(); tracked.track(id, {}); tracked.track(other.toUpperCase(), {});
    const hidden = new Set(), calls = [];
    const failures = await cleanup(tracked, cleanupRequest(page => {
        calls.push(page);
        // Read 4 is page 1 of the first verification: a journey Course published meanwhile sorts before b,
        // so b is returned again at the page boundary, with the observed total grown from 101 to 102.
        if (calls.length === 4) journeys.unshift(journey(200, 'L-N1 a'));
        const rows = [...unrelated, ...[first, second].filter(course => !hidden.has(course.id)), ...journeys];
        return pageOf(rows.slice(page * 100, page * 100 + 100), rows.length, page);
    }, { hide: async url => {
        const owned = new URL(url).pathname.split('/')[4].toLowerCase(); hidden.add(owned);
        return response(owned === id ? first : second);
    } }));
    assert.deepEqual(failures, []);
    assert.deepEqual(calls, [0, 1, 0, 1, 0, 1], 'baseline, then one complete verification per owned Course');
});
