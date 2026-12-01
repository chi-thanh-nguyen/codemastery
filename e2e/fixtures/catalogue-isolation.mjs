import { spawn } from 'node:child_process';
import { once } from 'node:events';

/** Attempt every cleanup step, retaining the original failure and later failures. */
export async function runWithCleanup(body, ...cleanup) {
    const failures = [];
    for (const step of [body, ...cleanup]) {
        try { await step(); }
        catch (error) { failures.push(error); }
    }
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) throw new AggregateError(failures, 'Catalogue scope failed; original and cleanup errors are retained');
}

const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const course = `/api/courses/${uuid}`;
const lesson = `${course}/lessons/${uuid}`;
/** Effective CT03/CT16 operations, never a catch-all "/api/courses is public". */
export function learningRequestAccess({ method, path }) {
    if (method === 'GET' && (path === '/api/courses' || new RegExp(`^${course}$`, 'i').test(path))) return 'public';
    if (['GET', 'PUT', 'DELETE'].includes(method) && new RegExp(`^${course}/membership$`, 'i').test(path)
        || method === 'GET' && ['/api/me/courses', '/api/me/course-progress', '/api/me/resume'].includes(path)
        || method === 'GET' && new RegExp(`^${course}/(?:progress|resume|mastery-map|adaptive-guidance)$`, 'i').test(path)
        || method === 'PUT' && new RegExp(`^${course}/resume$`, 'i').test(path)
        || method === 'GET' && new RegExp(`^${lesson}(?:/materials/${uuid}/file)?$`, 'i').test(path)
        || method === 'PUT' && new RegExp(`^${lesson}/completion$`, 'i').test(path)) return 'private';
    return null;
}

/**
 * CT34 §4 permits explicit serialization of shared catalogue access. Readers may
 * overlap; a publisher excludes readers and other publishers until its cleanup
 * finishes. The file lives in the run-owned temporary directory, on the same
 * qualified local filesystem as the stack. No polling or browser sleeps.
 *
 * The child stays in the lifecycle runner's process group. Closing the worker's
 * pipe (including worker death) releases the kernel lock; no stale lock takeover.
 */
export async function acquireCatalogueLock(path, mode) {
    if (!path || !['read', 'write'].includes(mode)) throw new Error('A disposable catalogue lock and access mode are required');
    const child = spawn(process.env.E2E_PYTHON || 'python3', ['-I', '-u', '-c', `
import fcntl, os, sys
fd = os.open(sys.argv[1], os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
try:
    fcntl.flock(fd, fcntl.LOCK_SH if sys.argv[2] == 'read' else fcntl.LOCK_EX)
    print('acquired', flush=True)
    sys.stdin.buffer.read()
finally:
    os.close(fd)
`, path, mode], { stdio: ['pipe', 'pipe', 'pipe'] });
    let diagnostics = '';
    child.stderr.on('data', chunk => { diagnostics = (diagnostics + chunk).slice(-2000); });
    // Register before readiness so even an immediate exit is observed.
    const exited = once(child, 'exit');
    child.stdin.on('error', () => {}); // Exit/early pipe closure is reported below.
    try {
        await new Promise((resolve, reject) => {
            child.once('error', reject);
            child.once('exit', code => reject(new Error(`Catalogue lock exited before acquisition (${code}): ${diagnostics}`)));
            child.stdout.once('data', chunk => String(chunk).trim() === 'acquired'
                ? resolve() : reject(new Error('Invalid catalogue lock handshake')));
        });
    } catch (error) {
        child.stdin.end();
        // A failed spawn rejects exited as well; do not leave an unhandled rejection.
        await exited.catch(() => {});
        throw error;
    }
    let released = false;
    return async () => {
        if (released) return;
        released = true;
        child.stdin.end();
        const [code, signal] = await exited;
        if (code !== 0) throw new Error(`Catalogue lock failed (${code ?? signal}): ${diagnostics}`);
    };
}

/** Track immediately after creation, before any fallible content/publication work. */
class CleanupAssertionError extends Error {}

/** A malformed page cannot establish that an owned Course is absent. */
function cataloguePage(value, page) {
    if (!value || typeof value !== 'object' || value.page !== page || value.size !== 100
        || !Number.isSafeInteger(value.totalElements) || value.totalElements < 0
        || !Number.isSafeInteger(value.totalPages) || value.totalPages < 0
        || value.totalPages !== Math.ceil(value.totalElements / 100)
        || !Array.isArray(value.content)
        || value.content.length !== Math.min(100, Math.max(0, value.totalElements - page * 100))
        || value.content.some(course => !course || typeof course.id !== 'string'
            || !new RegExp(`^${uuid}$`, 'i').test(course.id))) {
        throw new CleanupAssertionError('invalid catalogue pagination response');
    }
    return value;
}

/** ADR013 §7.2 (CT19-FIXTURES r2): every CT19/CT35 journey Course title starts with this prefix. */
export const JOURNEY_TITLE_PREFIX = '~E2E Journey ';

/** PostgreSQL's UTF-8 COLLATE "C", then UUID order (not localeCompare). */
const compare = (a, b) => Buffer.compare(Buffer.from(a.title), Buffer.from(b.title))
    || a.id.toLowerCase().localeCompare(b.id.toLowerCase(), 'en');
const isJourney = course => course.title.startsWith(JOURNEY_TITLE_PREFIX);

/**
 * Inspect only the initially observed pages: publications may insert anywhere in the journey
 * suffix, but cannot move the stable non-journey prefix. Newly added suffix pages are irrelevant
 * to that prefix. Bound even malformed/adversarial populations and every read's timeout.
 * Journey duplicates across page boundaries are possible ONLY when the population grew there, and a
 * repeated identity keeps its journey title. Returns the stable prefix (identity → title) and every
 * identity in the scanned rows, whatever their title. Under the exclusive-writer invariant every
 * non-journey row lies in a fixed prefix position inside the initial page range; a journey row shifted
 * past that range by concurrent publications is outside this bounded scan.
 */
async function catalogueSnapshot(request, api) {
    const prefix = new Map(), seen = new Map();
    let pages = 1, previousTotal = null, last = null, journey = false;
    const deadline = Date.now() + 30_000;
    for (let page = 0; page < pages; page++) {
        const remaining = deadline - Date.now();
        if (remaining <= 0) throw new CleanupAssertionError('catalogue scan exceeded its time budget');
        const response = await request.get(new URL(`/api/courses?size=100&page=${page}`, api).href,
            { timeout: Math.min(10_000, remaining) });
        if (response.status() !== 200) throw new CleanupAssertionError(`catalogue page returned ${response.status()}`);
        const result = cataloguePage(await response.json(), page);
        if (page === 0) {
            if (result.totalPages > 1000) throw new CleanupAssertionError('catalogue scan exceeds 1000 initial pages');
            pages = result.totalPages;
        }
        if (previousTotal !== null && result.totalElements < previousTotal)
            throw new CleanupAssertionError('catalogue population decreased during scan');
        const grew = previousTotal !== null && result.totalElements > previousTotal;
        const pageIds = new Set();
        let previous = null;
        for (const course of result.content) {
            const key = course.id.toLowerCase();
            if (typeof course.title !== 'string' || pageIds.has(key))
                throw new CleanupAssertionError('invalid catalogue pagination response');
            pageIds.add(key);
            if (previous && compare(previous, course) >= 0)
                throw new CleanupAssertionError('invalid catalogue title/identity ordering');
            if (last && compare(last, course) >= 0 && !(grew && isJourney(last) && isJourney(course)))
                throw new CleanupAssertionError('invalid catalogue page boundary ordering');
            const earlier = seen.get(key);
            // The boundary rule above admits a repeat only for journey rows after growth; it keeps its title.
            if (earlier !== undefined && earlier !== course.title)
                throw new CleanupAssertionError('inconsistent catalogue identity across pages');
            seen.set(key, course.title);
            if (isJourney(course)) journey = true;
            else {
                if (journey || Buffer.compare(Buffer.from(course.title), Buffer.from(JOURNEY_TITLE_PREFIX)) >= 0)
                    throw new CleanupAssertionError('a non-journey Course sorts after a journey Course; the fixture-relative population is undefined');
                prefix.set(key, course.title);
            }
            previous = course;
            last = course;
        }
        previousTotal = result.totalElements;
    }
    return { prefix, identities: new Set(seen.keys()) };
}

/** Exact population of the stable non-journey prefix; journey suffix order is not an invariant. */
export async function fixtureRelativePopulation(request, api) {
    return (await catalogueSnapshot(request, api)).prefix.size;
}

export class OwnedCourses {
    #courses = new Map();
    get size() { return this.#courses.size; }
    track(id, headers) {
        if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Invalid test-owned Course identity');
        this.#courses.set(id, headers);
    }
    async cleanup(request, api) {
        const failures = [];
        // Capture identities before hiding, so equal counts cannot conceal a replacement, growth
        // or loss of unrelated non-journey records. A failed baseline never prevents any hide.
        let expected = null;
        const hiddenIds = new Set();
        if (this.#courses.size) {
            try { expected = (await catalogueSnapshot(request, api)).prefix; }
            catch { failures.push('Catalogue cleanup baseline could not be established'); }
        }
        for (const [id, headers] of this.#courses) {
            try {
                const hidden = await request.put(new URL(`/api/instructor/courses/${id}/publication`, api).href,
                    { headers, data: { publicationStatus: 'hidden' }, timeout: 10_000 });
                if (hidden.status() !== 200) throw new CleanupAssertionError(`hide returned ${hidden.status()}`);
                // Owned writers must stay in the stable prefix, including on repeat cleanup.
                const course = await hidden.json();
                if (course.id?.toLowerCase() !== id.toLowerCase() || typeof course.title !== 'string'
                    || isJourney(course) || Buffer.compare(Buffer.from(course.title), Buffer.from(JOURNEY_TITLE_PREFIX)) >= 0)
                    throw new CleanupAssertionError('owned Course is not in the stable non-journey prefix');
                expected?.delete(id.toLowerCase());
                hiddenIds.add(id.toLowerCase());
                const publicRead = await request.get(new URL(`/api/courses/${id}`, api).href, { timeout: 10_000 });
                if (publicRead.status() !== 404) throw new CleanupAssertionError(`public detail returned ${publicRead.status()}, expected concealed 404`);
                // Concealed detail alone does not prove exclusion. Every Course this cleanup hid stays excluded
                // by identity in every scanned row, whatever its title; then validate the stable prefix.
                const { prefix: actual, identities } = await catalogueSnapshot(request, api);
                if (identities.has(id.toLowerCase())) throw new CleanupAssertionError('hidden Course remains in public catalogue');
                const remaining = [...hiddenIds].filter(key => identities.has(key));
                if (remaining.length) throw new CleanupAssertionError(`hidden owned Course ${remaining.join(', ')} remains in public catalogue`);
                if (expected && (actual.size !== expected.size || [...actual].some(([key, title]) => expected.get(key) !== title)))
                    throw new CleanupAssertionError('non-journey catalogue identities changed during cleanup');
            } catch (error) {
                // Continue with every owned resource, and never include credential values.
                failures.push(`Course ${id}: ${error instanceof CleanupAssertionError ? error.message : 'cleanup request failed (transport or response)'}`);
            }
        }
        return failures;
    }
}
