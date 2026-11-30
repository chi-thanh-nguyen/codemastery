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

/**
 * Published catalogue population without journey Courses. Journey Courses are published concurrently
 * and never hidden (ADR013 §7.2), so exact catalogue invariants hold only for the remaining Courses.
 * Under `COLLATE "C"` every journey title sorts after every other title, so journey publications
 * append and never move another Course between pages; a non-journey title after a journey title
 * would break that premise and is refused rather than miscounted.
 */
export async function fixtureRelativePopulation(request, api) {
    let count = 0, journey = false;
    for (let page = 0, totalPages = 1; page < totalPages; page++) {
        const response = await request.get(new URL(`/api/courses?size=100&page=${page}`, api).href, { timeout: 10_000 });
        if (response.status() !== 200) throw new Error(`catalogue page returned ${response.status()}`);
        const result = cataloguePage(await response.json(), page);
        totalPages = result.totalPages;
        for (const course of result.content) {
            if (typeof course.title !== 'string') throw new Error('invalid catalogue pagination response');
            if (course.title.startsWith(JOURNEY_TITLE_PREFIX)) journey = true;
            else if (journey) throw new Error('a non-journey Course sorts after a journey Course; the fixture-relative population is undefined');
            else count++;
        }
    }
    return count;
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
        for (const [id, headers] of this.#courses) {
            try {
                const hidden = await request.put(new URL(`/api/instructor/courses/${id}/publication`, api).href,
                    { headers, data: { publicationStatus: 'hidden' }, timeout: 10_000 });
                if (hidden.status() !== 200) throw new CleanupAssertionError(`hide returned ${hidden.status()}`);
                const publicRead = await request.get(new URL(`/api/courses/${id}`, api).href, { timeout: 10_000 });
                if (publicRead.status() !== 404) throw new CleanupAssertionError(`public detail returned ${publicRead.status()}, expected concealed 404`);
                // Concealed public detail alone does not prove catalogue exclusion.
                const catalogue = await request.get(new URL('/api/courses?size=100', api).href, { timeout: 10_000 });
                if (catalogue.status() !== 200) throw new CleanupAssertionError(`catalogue returned ${catalogue.status()}`);
                const first = cataloguePage(await catalogue.json(), 0);
                for (let page = 0; page < first.totalPages; page++) {
                    let result = first;
                    if (page > 0) {
                        const response = await request.get(new URL(`/api/courses?size=100&page=${page}`, api).href, { timeout: 10_000 });
                        if (response.status() !== 200) throw new CleanupAssertionError(`catalogue page returned ${response.status()}`);
                        result = cataloguePage(await response.json(), page);
                        // Writers are exclusive, so only CT19/CT35 journey Courses (never hidden, sorted after every
                        // other title) may be published meanwhile; they append and cannot move an owned Course.
                        if (result.totalElements < first.totalElements) throw new CleanupAssertionError('catalogue population decreased during cleanup');
                    }
                    if (result.content.some(course => course.id.toLowerCase() === id.toLowerCase())) throw new CleanupAssertionError('hidden Course remains in public catalogue');
                }
            } catch (error) {
                // Continue with every owned resource, and never include credential values.
                failures.push(`Course ${id}: ${error instanceof CleanupAssertionError ? error.message : 'cleanup request failed (transport or response)'}`);
            }
        }
        return failures;
    }
}
