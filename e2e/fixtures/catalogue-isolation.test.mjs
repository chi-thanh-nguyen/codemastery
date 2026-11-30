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
            return url.includes('?') ? { status: () => 200, json: async () => cataloguePage() }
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
            status: () => 200, json: async () => url.includes('page=1') ? cataloguePage([id.toUpperCase()], 101, 1)
                : cataloguePage(Array(100).fill(other), 101),
        },
    }, 'http://disposable.test');
    assert.deepEqual(failures, [`Course ${id}: hidden Course remains in public catalogue`]);
});

function cataloguePage(ids = [], totalElements = ids.length, page = 0) {
    return { page, size: 100, totalElements, totalPages: Math.ceil(totalElements / 100), content: ids.map(id => ({ id })) };
}

test('cleanup accepts a valid multi-page catalogue only after checking every page', async () => {
    const owned = new OwnedCourses(); owned.track(id, {});
    const pages = [];
    const failures = await owned.cleanup({
        put: async () => ({ status: () => 200 }),
        get: async url => {
            if (!url.includes('?')) return { status: () => 404 };
            const page = Number(new URL(url).searchParams.get('page') ?? 0);
            pages.push(page);
            return { status: () => 200, json: async () => cataloguePage(Array(page === 0 ? 100 : 1).fill(other), 101, page) };
        },
    }, 'http://disposable.test');
    assert.deepEqual(failures, []);
    assert.deepEqual(pages, [0, 1]);
});

test('cleanup refuses malformed catalogue pages instead of skipping exclusion checks', async () => {
    const valid = cataloguePage([id]);
    const missingPages = { ...valid }; delete missingPages.totalPages;
    const malformed = [
        null, {}, missingPages,
        ...[-1, 0.5, '1', Number.MAX_SAFE_INTEGER + 1, 0, 2].map(totalPages => ({ ...valid, totalPages })),
        ...[-1, 0.5, '1', Number.MAX_SAFE_INTEGER + 1, 0, 101].map(totalElements => ({ ...valid, totalElements })),
        { ...valid, page: 1 }, { ...valid, size: 20 }, { ...valid, content: null },
        { ...valid, content: [] }, { ...valid, content: [null] }, { ...valid, content: [{}] },
        { ...valid, content: [{ id: 'not-a-uuid' }] },
    ];
    for (const response of malformed) {
        const owned = new OwnedCourses(); owned.track(id, {});
        const failures = await owned.cleanup({
            put: async () => ({ status: () => 200 }),
            get: async url => !url.includes('?') ? { status: () => 404 }
                : { status: () => 200, json: async () => response },
        }, 'http://disposable.test');
        assert.deepEqual(failures, [`Course ${id}: invalid catalogue pagination response`], JSON.stringify(response));
    }
});

test('cleanup validates later pages and continues with remaining owned Courses', async () => {
    for (const later of [
        {}, cataloguePage([], 101, 1), cataloguePage([other], 101, 0),
    ]) {
        const owned = new OwnedCourses(); owned.track(id, {}); owned.track(other, {});
        let hides = 0;
        const failures = await owned.cleanup({
            put: async () => { hides++; return { status: () => 200 }; },
            get: async url => !url.includes('?') ? { status: () => 404 } : {
                status: () => 200, json: async () => url.includes('page=1') ? later
                    : cataloguePage(Array(100).fill('00000000-0000-4000-8000-000000000001'), 101),
            },
        }, 'http://disposable.test');
        assert.equal(hides, 2);
        assert.equal(failures.length, 2);
        assert.ok(failures.every(failure => /invalid catalogue pagination response/.test(failure)));
    }
});

test('cleanup tolerates journey Courses appended during paging but refuses a shrinking catalogue', async () => {
    const decreased = [`Course ${id}: catalogue population decreased during cleanup`];
    for (const [later, expected] of [
        [cataloguePage([other, other], 102, 1), []],
        [cataloguePage([], 100, 1), decreased],
        [cataloguePage([], 99, 1), decreased],
    ]) {
        const owned = new OwnedCourses(); owned.track(id, {});
        const failures = await owned.cleanup({
            put: async () => ({ status: () => 200 }),
            get: async url => !url.includes('?') ? { status: () => 404 } : {
                status: () => 200, json: async () => url.includes('page=1') ? later : cataloguePage(Array(100).fill(other), 101),
            },
        }, 'http://disposable.test');
        assert.deepEqual(failures, expected, JSON.stringify(later));
    }
});

function titledPage(titles, totalElements = titles.length, page = 0) {
    return { page, size: 100, totalElements, totalPages: Math.ceil(totalElements / 100),
        content: titles.map((title, n) => ({ id: `00000000-0000-4000-8000-${String(page * 100 + n).padStart(12, '0')}`, title })) };
}
const pagedCatalogue = (pages, calls = []) => ({
    get: async url => {
        const page = Number(new URL(url).searchParams.get('page'));
        calls.push(url);
        return { status: () => 200, json: async () => pages(page) };
    },
});

test('fixture-relative population ignores journey Courses on every page and keeps exact non-journey counts', async () => {
    const journey = `${JOURNEY_TITLE_PREFIX}L-N1 x`;
    assert.equal(await fixtureRelativePopulation(pagedCatalogue(() => titledPage(['Course 02', 'W', journey, journey])), 'http://disposable.test'), 2);
    const calls = [];
    assert.equal(await fixtureRelativePopulation(pagedCatalogue(page => page === 0
        ? titledPage([...Array(99).fill('Course'), journey], 150) : titledPage(Array(50).fill(journey), 150, 1), calls), 'http://disposable.test'), 99);
    assert.deepEqual(calls.map(url => new URL(url).search), ['?size=100&page=0', '?size=100&page=1']);
    // A journey Course published between page reads appends a page; the count is unchanged.
    assert.equal(await fixtureRelativePopulation(pagedCatalogue(page => page === 0
        ? titledPage(Array(100).fill('Course'), 100) : titledPage([journey], 101, 1)), 'http://disposable.test'), 100);
    assert.equal(await fixtureRelativePopulation(pagedCatalogue(() => titledPage([])), 'http://disposable.test'), 0);
});

test('fixture-relative population refuses unsound ordering, malformed pages and failed reads', async () => {
    const journey = `${JOURNEY_TITLE_PREFIX}L-N2 y`;
    await assert.rejects(fixtureRelativePopulation(pagedCatalogue(() => titledPage(['Course 02', journey, 'Late title'])), 'http://disposable.test'),
        /non-journey Course sorts after a journey Course/);
    await assert.rejects(fixtureRelativePopulation(pagedCatalogue(() => ({ ...titledPage(['A']), content: [{ id }] })), 'http://disposable.test'),
        /invalid catalogue pagination response/);
    await assert.rejects(fixtureRelativePopulation(pagedCatalogue(() => ({ ...titledPage(['A']), totalElements: 2 })), 'http://disposable.test'),
        /invalid catalogue pagination response/);
    await assert.rejects(fixtureRelativePopulation({ get: async () => ({ status: () => 503 }) }, 'http://disposable.test'), /catalogue page returned 503/);
});
