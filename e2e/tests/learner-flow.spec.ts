import { mailbox } from '../fixtures/mailbox';
/**
 * Group A authentication, learner and Administrator reporting journeys through the real frontend, REST API and PostgreSQL.
 * Runs against the disposable stack from fixtures/local-stack.ts (or E2E_BASE_URL).
 * No request is mocked. The session-ordering tests (ADR014 §§15–16) only delay one real
 * refresh request until a chosen moment; its request and response are never altered.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { request as playwrightRequest } from '@playwright/test';
import type { APIRequestContext, APIResponse, Page, Response } from '@playwright/test';
import { accountMenuName, expect, expectLearningAuthorization, expectNoPageOverflow, fixture, gotoAfterRestore, journeyTitle, newAccount, registerThroughApi, signIn, signOut, target, test, watchAuthorization } from '../fixtures/auth-fixture';
import type { Account } from '../fixtures/auth-fixture';

const desktop = (name: string) => name.endsWith('-desktop');
/** ADR014 cookie name: `__Host-` over HTTPS, the HTTP loopback development name otherwise. */
const refreshCookie = () => new URL(target.base).protocol === 'https:' ? '__Host-cm_refresh' : 'cm_refresh';

/**
 * Exact instant of an OpenAPI date-time (RFC 3339 §5.6). Calendar and clock ranges are checked before any
 * conversion, because Date.parse normalizes values such as T24:00 or Nov 31. The server emits java.time.Instant
 * (UTC, microseconds), which never carries a leap second, so second 60 is rejected. Fractions compare exactly.
 */
function rfc3339Instant(value: unknown): { seconds: number; fraction: string } {
    const match = typeof value === 'string'
        ? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(?:Z|([+-])(\d{2}):(\d{2}))$/i.exec(value) : null;
    if (!match) throw new Error(`not an RFC 3339 date-time: ${String(value)}`);
    const [year, month, day, hour, minute, second, offsetHour, offsetMinute] = [1, 2, 3, 4, 5, 6, 9, 10].map(group => Number(match[group] ?? 0));
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
    if (!days || day < 1 || day > days || hour > 23 || minute > 59 || second > 59 || offsetHour > 23 || offsetMinute > 59)
        throw new Error(`invalid RFC 3339 calendar or clock value: ${value}`);
    const utc = new Date(0);
    utc.setUTCFullYear(year, month - 1, day);
    utc.setUTCHours(hour, minute, second, 0);
    return { seconds: utc.getTime() / 1000 - (match[8] === '-' ? -1 : 1) * (offsetHour * 3600 + offsetMinute * 60), fraction: match[7] ?? '' };
}

/** Sign of a − b for two RFC 3339 instants, without millisecond truncation. */
function compareInstants(a: unknown, b: unknown) {
    const [x, y] = [rfc3339Instant(a), rfc3339Instant(b)];
    const width = Math.max(x.fraction.length, y.fraction.length);
    const [p, q] = [x.fraction.padEnd(width, '0'), y.fraction.padEnd(width, '0')];
    return Math.sign(x.seconds - y.seconds) || (p < q ? -1 : p > q ? 1 : 0);
}

test.describe('catalogue and course detail (anonymous)', () => {
    test.skip(!target.fixture, 'Needs the deterministic catalogue fixture of the disposable stack.');

    test('lists only published courses, searches on submit, filters prerequisites and pages', { tag: '@catalogue-reader' }, async ({ page }) => {
        const auth = watchAuthorization(page);
        await page.goto('/courses');
        await expect(page.getByRole('heading', { level: 1, name: 'Course catalogue' })).toBeVisible();
        const list = page.getByRole('list', { name: 'Published courses' });
        // CT19 r2 (ADR013 §7.2): page 1 is exactly the first twenty fixture Courses in title order; journey Courses
        // published by parallel tests sort after every fixture title, so only the total is fixture-relative.
        await expect(list.getByRole('listitem')).toHaveCount(20);
        await expect(list.getByRole('heading')).toHaveText(fixture.firstPageTitles);
        const count = page.getByText(/^\d+ courses$/);
        await expect(count).toBeVisible();
        const total = Number((await count.textContent())!.split(' ')[0]);
        expect(total, 'the catalogue holds at least the fixture Courses').toBeGreaterThanOrEqual(fixture.publishedCount);
        await expect(page.getByText(`Showing 1–20 of ${total} published courses`, { exact: true })).toBeVisible();
        await expect(page.getByText('E2E Hidden Course')).toHaveCount(0);

        await page.getByRole('button', { name: 'Go to page 2' }).click();
        await expect(list.getByRole('heading').first()).toHaveText(fixture.longTitle);
        const range = page.getByRole('status').filter({ hasText: /^Showing 21/ });
        await expect(range).toHaveText(/^Showing 21(?:–\d+)? of \d+ published courses$/);
        // One response renders the page-2 items and its range. A journey Course published since page 1 can only
        // raise the total (FE25 decision D-02), so page 2 is checked against its own total, never below page 1's.
        const [, last = '21', pageTotal] = /^Showing 21(?:–(\d+))? of (\d+) /.exec((await range.textContent())!)!;
        await expect(count).toHaveText(`${pageTotal} courses`);
        const items = await list.getByRole('listitem').count();
        expect(Number(pageTotal)).toBeGreaterThanOrEqual(total);
        expect(items).toBe(Math.min(20, Number(pageTotal) - 20));
        expect(Number(last)).toBe(20 + items);
        await expect(page.getByText(fixture.primaryTitle, { exact: true })).toHaveCount(0);
        await expect(page.getByText('E2E Hidden Course')).toHaveCount(0);
        await expectNoPageOverflow(page);

        // Search applies only when submitted.
        const search = page.getByRole('searchbox', { name: 'Search courses' });
        await search.fill('foundations');
        await expect(list.getByRole('listitem')).toHaveCount(items);
        await page.getByRole('button', { name: 'Search', exact: true }).click();
        await expect(list.getByRole('heading')).toHaveText([fixture.primaryTitle]);
        await expect(page.getByText('1 course', { exact: true })).toBeVisible();

        // The prerequisite filter applies on selection, combined with the submitted search.
        await page.getByRole('button', { name: 'No prerequisites' }).click();
        await expect(page.getByRole('heading', { name: 'No courses match these filters' })).toBeVisible();
        await page.getByRole('button', { name: 'Clear filters' }).click();
        await expect(search).toHaveValue('');
        await expect(list.getByRole('listitem')).toHaveCount(20);
        await page.getByRole('button', { name: 'Prerequisites described' }).click();
        await expect(list.getByRole('listitem')).toHaveCount(1);
        await expect(list.getByRole('heading')).toHaveText([fixture.primaryTitle]);
        await expect(page.getByRole('button', { name: 'Prerequisites described' })).toHaveAttribute('aria-pressed', 'true');

        expect(auth.length).toBeGreaterThan(0);
        expect(auth.every((entry) => !entry.bearer), 'public catalogue requests carry no bearer credential').toBe(true);
    });

    test('shows published syllabus only, facts and a sign-in action; hidden and unknown courses are unavailable', async ({ page }) => {
        await page.goto('/courses');
        await page.getByRole('link', { name: fixture.primaryTitle }).click();
        await expect(page).toHaveURL(new RegExp(`/courses/${fixture.primary}$`));
        await expect(page.getByRole('heading', { level: 1, name: fixture.primaryTitle })).toBeFocused();
        await expect(page.getByText('Instructor · E2E Course Instructor')).toBeVisible();
        const facts = page.getByRole('region', { name: 'Course facts' });
        await expect(facts.getByText('Comfortable with basic arithmetic.')).toBeVisible();
        await expect(facts.getByText('2 chapters · 2 lessons')).toBeVisible();

        const first = page.getByRole('button', { name: /Chapter 1: Getting Started/ });
        const second = page.getByRole('button', { name: /Chapter 2: Making Decisions/ });
        await expect(first).toHaveAttribute('aria-expanded', 'true');
        await expect(second).toHaveAttribute('aria-expanded', 'false');
        await expect(page.getByText('1. What a Program Is')).toBeVisible();
        await second.focus();
        await page.keyboard.press('Enter');
        await expect(second).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByText('1. If Statements')).toBeVisible();
        await page.keyboard.press('Space');
        await expect(second).toHaveAttribute('aria-expanded', 'false');
        await expect(page.getByText(/Draft Lesson Hidden From Learners|Hidden Chapter Lesson|Unreleased Chapter/)).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Sign in to enroll' })).toBeVisible();
        await expectNoPageOverflow(page);

        await page.getByRole('link', { name: 'Catalogue' }).first().click();
        await expect(page).toHaveURL(/\/courses$/);

        for (const id of [fixture.hidden, 'abcdefab-cdef-4abc-8def-abcdefabcdef']) {
            await page.goto(`/courses/${id}`);
            await expect(page.getByRole('heading', { level: 1, name: 'Course not available' })).toBeVisible();
            await expect(page.getByText("This course doesn't exist or isn't published.")).toBeVisible();
        }
    });

    test('keeps 100-character titles and 500-character descriptions inside their tiles', { tag: '@catalogue-reader' }, async ({ page }) => {
        await page.goto('/courses');
        const longDescription = page.getByText(fixture.longDescription.slice(0, 40), { exact: false });
        await expect(longDescription).toBeVisible();
        await page.getByRole('button', { name: 'Go to page 2' }).click();
        const title = page.getByRole('heading', { name: fixture.longTitle });
        await expect(title).toBeVisible();
        const geometry = await title.evaluate((element) => {
            const rect = element.getBoundingClientRect(), tile = element.closest('article')!.getBoundingClientRect();
            return { left: rect.left, right: rect.right, tileLeft: tile.left, tileRight: tile.right, scroll: element.scrollWidth, client: element.clientWidth };
        });
        expect(geometry.left).toBeGreaterThanOrEqual(geometry.tileLeft);
        expect(geometry.right).toBeLessThanOrEqual(geometry.tileRight);
        expect(geometry.scroll).toBeLessThanOrEqual(geometry.client + 1);
        await expectNoPageOverflow(page);
    });
});

test.describe('public landing and Learner start', () => {
    test('serves the landing page at / with public navigation and only the anonymous session check', async ({ page }) => {
        const api = watchAuthorization(page);
        await page.goto('/');
        await expect(page.getByRole('heading', { level: 1, name: 'Learn programming at the pace of what you actually know.' })).toBeVisible();
        const header = page.getByRole('banner');
        const nav = header.getByRole('navigation', { name: 'Main navigation' });
        // D21-4 omits duplicate Catalogue navigation; Theme and authentication stay together.
        // Create account leaves the header below 600 px.
        const width = page.viewportSize()?.width ?? 1280;
        await expect(nav).toHaveCount(0);
        if (width < 600) await expect(header.getByRole('link', { name: 'Create account' })).toHaveCount(0);
        else await expect(header.getByRole('link', { name: 'Create account' })).toHaveAttribute('href', '/register');
        await expect(header.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
        await expect(header.getByRole('button', { name: /^Theme: / })).toBeVisible();
        await expect(page.getByRole('main').getByRole('link', { name: 'Browse courses' })).toHaveAttribute('href', '/courses');
        const hero = page.getByRole('region', { name: 'Learn programming at the pace of what you actually know.', exact: true });
        if (width < 600) await expect(hero.getByRole('link', { name: 'Create account' })).toHaveAttribute('href', '/register');
        else await expect(hero.getByRole('link', { name: 'Create account' })).toHaveCount(0);
        await expect(hero.getByRole('heading', { name: 'Mastery Map', exact: true })).toBeVisible();
        await expect(hero.getByText('Illustration · not learner data', { exact: true })).toHaveCount(0);
        await expect(hero.getByText('Mastery follows submitted quiz evidence, not lesson completion.', { exact: true })).toHaveCount(0);
        await expect(hero.getByText(/^Illustrative quiz journey · \d+ of \d+$/)).toHaveCount(0);
        const skills = width < 600 ? hero.getByRole('list', { name: 'Example skills (illustration, not learner data)', exact: true }) : hero.locator('.react-flow__nodes');
        await expect(skills.getByText('Conditionals', { exact: true })).toBeVisible();
        if (width < 600) await expect(hero.getByRole('list', { name: 'Example skills (illustration, not learner data)', exact: true }).getByRole('listitem')).toHaveCount(6);
        else await expect(hero.locator('.react-flow__node button')).toHaveCount(6);
        await expectNoPageOverflow(page);
        // ADR014: the only request is one bearer-less session check against the (absent) refresh cookie.
        expect(api).toEqual([{ method: 'POST', path: '/api/auth/refresh', bearer: false }]);
        await page.getByRole('link', { name: 'Browse courses' }).click();
        await expect(page).toHaveURL(/\/courses$/);
        await expect(page.getByRole('link', { name: 'CodeMastery home' })).toHaveAttribute('href', '/');
    });

    test('a Learner gets Home with real active memberships; the logo leads there', async ({ page, learner }) => {
        test.skip(!target.fixture, 'Needs the deterministic catalogue fixture of the disposable stack.');
        await signIn(page, learner); // lands on /home
        await expect(page.getByRole('link', { name: 'CodeMastery home' })).toHaveAttribute('href', '/home');
        // From another page the logo returns to Home and route focus moves to its heading.
        await page.getByRole('link', { name: 'Browse the catalogue' }).click();
        await expect(page).toHaveURL(/\/courses$/);
        // Observe both independent Home reads from this navigation, without replacing backend responses.
        const resumeRead = page.waitForResponse(response => response.request().method() === 'GET'
            && new URL(response.url()).pathname === '/api/me/resume');
        const recommendationsRead = page.waitForResponse(response => response.request().method() === 'GET'
            && new URL(response.url()).pathname === '/api/me/recommendations');
        await page.getByRole('link', { name: 'CodeMastery home' }).click();
        await expect(page).toHaveURL(/\/home$/);
        await expect(page.getByRole('heading', { level: 1, name: `Welcome back, ${learner.displayName}` })).toBeFocused();
        await expect(page.getByRole('heading', { name: "You haven't joined a course yet" })).toBeVisible();
        const [resumeResponse, recommendationsResponse] = await Promise.all([resumeRead, recommendationsRead]);
        expect(resumeResponse.status()).toBe(200);
        expect(await resumeResponse.json()).toEqual({ position: null });
        expect(recommendationsResponse.status()).toBe(200);
        expect(await recommendationsResponse.json()).toMatchObject({ content: [], totalElements: 0 });
        // CT22 null resume hides Continue only after settlement; CT33 successful empty keeps Up next.
        await expect(page.getByRole('heading', { name: 'Continue learning', exact: true })).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Up next', exact: true })).toBeVisible();
        await expect(page.getByText('No current recommendations.', { exact: true })).toBeVisible();
        await page.getByRole('link', { name: 'Browse the catalogue' }).click();
        await page.getByRole('link', { name: fixture.primaryTitle }).click();
        await page.getByRole('button', { name: 'Enroll in course' }).click();
        await expect(page.getByText('Membership: Active')).toBeVisible();
        const progressRead = page.waitForResponse(response => response.request().method() === 'GET'
            && new URL(response.url()).pathname === '/api/me/course-progress');
        await page.getByRole('link', { name: 'CodeMastery home' }).click();
        const progressResponse = await progressRead;
        expect(progressResponse.status()).toBe(200);
        expect(await progressResponse.json()).toMatchObject({ content: [expect.objectContaining({
            courseId: fixture.primary, totalLessons: 2, completedLessons: 0, progressPercentage: 0,
            nextLessonId: fixture.primaryFirstLesson, nextLessonTitle: 'What a Program Is',
        })] });
        const list = page.getByRole('list', { name: 'Your active courses' });
        const course = list.getByRole('listitem').filter({ has: page.getByRole('link', { name: fixture.primaryTitle, exact: true }) });
        await expect(course).toHaveCount(1);
        await expect(course.getByRole('link', { name: fixture.primaryTitle, exact: true })).toHaveAttribute('href', `/courses/${fixture.primary}`);
        // FE33 replaces the loading-time instructor detail with authoritative progress and a canonical action.
        const progress = course.getByRole('progressbar', { name: `${fixture.primaryTitle} progress`, exact: true });
        await expect(progress).toHaveAttribute('aria-valuenow', '0');
        await expect(progress).toHaveAttribute('aria-valuetext', '0 of 2 lessons · 0%');
        await expect(course.getByText('0 of 2 lessons', { exact: true })).toBeVisible();
        await expect(course.getByText('0%', { exact: true })).toBeVisible();
        await expect(course.getByRole('link', { name: `Next lesson in ${fixture.primaryTitle}: What a Program Is`, exact: true }))
            .toHaveAttribute('href', `/courses/${fixture.primary}/lessons/${fixture.primaryFirstLesson}`);
        await expectNoPageOverflow(page);
        await course.getByRole('link', { name: fixture.primaryTitle, exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`/courses/${fixture.primary}$`));
        await expect(page.getByText('Membership: Active')).toBeVisible();
    });

    test('says the session ended once when the refresh credential is refused', async ({ page, context, learner }) => {
        await page.clock.install();
        await signIn(page, learner);
        // ADR014: without a usable refresh cookie, renewal before the 15-minute expiry is refused.
        await context.clearCookies();
        await page.getByRole('button', { name: accountMenuName(learner) }).click();
        await page.getByRole('menuitem', { name: 'Profile' }).click();
        await expect(page).toHaveURL(/\/profile$/);
        await page.clock.fastForward('15:05');
        await expect(page).toHaveURL(/\/login$/);
        await expect(page.getByRole('status').filter({ hasText: 'Your session ended. Sign in again to continue.' })).toBeVisible();
        // Shown once: leaving and returning to Sign in does not repeat it.
        await page.getByRole('link', { name: 'CodeMastery home', exact: true }).click();
        await expect(page).toHaveURL(new RegExp('/$'));
        await page.getByRole('link', { name: 'Sign in', exact: true }).first().click();
        await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
        await expect(page.getByText('Your session ended')).toHaveCount(0);
        // A fresh server token remains usable after the device clock has advanced.
        await page.locator('#login-email').fill(learner.email);
        await page.locator('#login-password').fill(learner.password);
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await expect(page).toHaveURL(/\/profile$/);
    });
});

test.describe('accounts and sessions', () => {
    test('registers through the form, then signs in; the access token stays in memory and reload restores the session', async ({ page, context }) => {
        const account = newAccount('Registrant');
        await gotoAfterRestore(page, '/register');
        await expect(page.getByRole('heading', { level: 1, name: 'Create account' })).toBeVisible();
        await page.locator('#register-displayName').fill(account.displayName);
        await page.locator('#register-email').fill(account.email);
        await page.locator('#register-password').fill('short');
        await expect(page.getByRole('list', { name: 'Password rules' })).toBeVisible();
        await page.locator('#register-confirm').fill('short');
        await page.getByRole('button', { name: 'Send verification code', exact: true }).click();
        await expect(page).toHaveURL(/\/register$/);
        await expect(page.locator('#register-password')).toHaveAttribute('aria-invalid', 'true');

        await page.locator('#register-password').fill(account.password);
        await page.locator('#register-confirm').fill(account.password);
        await page.getByRole('button', { name: 'Send verification code', exact: true }).click();
        const codeMail = await mailbox(account.email, 'Verify your CodeMastery email');
        const code = codeMail.text.match(/code is: ([0-9]{6})/)?.[1];
        if (!code) throw new Error('Verification code missing from isolated mailbox');
        await page.locator('#register-code').fill(code);
        await page.getByRole('button', { name: 'Verify and create account', exact: true }).click();
        await expect(page.getByText('Account created. Sign in to continue.')).toBeVisible();

        // The same email cannot be registered twice; the API answers without creating a second account.
        const duplicate = await page.request.post(new URL('/api/auth/register', target.api).href, { data: { ...account, challenge: 'A'.repeat(43), code: '123456' } });
        expect(duplicate.status()).toBe(400);

        await signIn(page, account);
        const stored = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length, cookie: document.cookie }));
        expect(stored).toEqual({ local: 0, session: 0, cookie: '' });
        // ADR014: the only cookie is the HttpOnly, SameSite=Strict refresh cookie; scripts cannot read it.
        const cookies = await context.cookies();
        expect(cookies.map((cookie) => cookie.name)).toEqual([refreshCookie()]);
        expect(cookies[0]).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/' });
        // Reloading Learner home restores the session from the refresh cookie; nothing is stored by the page.
        await page.reload();
        await expect(page).toHaveURL(/\/home$/);
        await expect(page.getByRole('button', { name: accountMenuName(account) })).toBeVisible();
        expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
    });

    test('a second tab adopts the session and signing out in one tab signs out both', async ({ page, context, learner }) => {
        await signIn(page, learner);
        const other = await context.newPage();
        await other.goto('/profile');
        await expect(other.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
        await expect(other.locator('main dl')).toContainText(learner.displayName);
        await signOut(page, learner);
        // The other tab follows the sign-out without a reload, and the cookie is gone for both.
        await expect(other).toHaveURL(/\/login$/);
        await expect.poll(async () => (await context.cookies()).length).toBe(0);
        await other.reload();
        await expect(other).toHaveURL(/\/login$/);
        await other.close();
    });

    test('renews the access token before it expires without a reload or a new sign-in', async ({ page, learner }) => {
        await page.clock.install();
        await signIn(page, learner);
        const renewed = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/auth/refresh');
        await page.clock.fastForward('14:05');
        expect((await renewed).status()).toBe(200);
        // Learner home's private request now uses the renewed bearer; the server checks real time.
        await page.getByRole('link', { name: 'Browse the catalogue' }).click();
        await expect(page).toHaveURL(/\/courses$/);
        const membership = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/me/courses');
        await page.getByRole('link', { name: 'CodeMastery home' }).click();
        expect((await membership).status()).toBe(200);
        await expect(page.getByRole('heading', { name: "You haven't joined a course yet" })).toBeVisible();
        await expect(page.getByRole('button', { name: accountMenuName(learner) })).toBeVisible();
    });

    test('a cross-site page cannot refresh or end the session (Origin guard, SameSite=Strict)', async ({ page, context, learner }) => {
        test.skip(new URL(target.base).hostname !== '127.0.0.1', 'Needs the loopback stack: localhost is a different site there.');
        await signIn(page, learner);
        // http://localhost is another site than http://127.0.0.1, on the same loopback network.
        const attacker = await context.newPage(), answers: { path: string; status: number }[] = [];
        attacker.on('response', (response) => {
            const url = new URL(response.url());
            if (url.pathname.startsWith('/api/auth/')) answers.push({ path: url.pathname, status: response.status() });
        });
        const other = new URL(target.base); other.hostname = 'localhost';
        await attacker.goto(new URL('/courses', other).href);
        for (const operation of ['refresh', 'logout']) {
            await attacker.evaluate(async (url) => { await fetch(url, { method: 'POST', credentials: 'include', mode: 'no-cors' }).catch(() => undefined); },
                new URL(`/api/auth/${operation}`, target.browserApi).href);
        }
        await expect.poll(() => ['/api/auth/refresh', '/api/auth/logout'].every((path) => answers.some((answer) => answer.path === path))).toBe(true);
        expect(answers.every((answer) => answer.status === 403), JSON.stringify(answers)).toBe(true);
        await attacker.close();
        // The session survived: a reload still restores it.
        await page.reload();
        await expect(page.getByRole('button', { name: accountMenuName(learner) })).toBeVisible();
    });

    /** Holds the next real refresh request of `target` until `release()`; nothing is altered. */
    async function holdNextRefresh(target: import('@playwright/test').Page) {
        let release!: () => void, intercepted!: () => void;
        const gate = new Promise<void>((done) => { release = done; });
        const seen = new Promise<void>((done) => { intercepted = done; });
        await target.route((url) => url.pathname === '/api/auth/refresh', async (route) => { intercepted(); await gate; await route.continue(); }, { times: 1 });
        return { seen, release: () => release() };
    }

    test('F04: a sign-out in another tab wins over that tab\'s pending session restore', async ({ page, context, learner }) => {
        await signIn(page, learner);
        const other = await context.newPage();
        const held = await holdNextRefresh(other);
        await other.goto('/profile');
        await held.seen;
        await expect(other.getByText('Restoring your session…')).toBeVisible();
        // The sign-out broadcasts at once; its server request waits for the Web Lock the restore holds.
        await signOut(page, learner);
        const late = other.waitForResponse((response) => new URL(response.url()).pathname === '/api/auth/refresh');
        held.release();
        expect((await late).status()).toBe(200);
        await expect(other).toHaveURL(/\/login$/);
        await expect(other.locator('main dl')).toHaveCount(0);
        await expect(other.getByRole('button', { name: accountMenuName(learner) })).toHaveCount(0);
        // Server side: the sign-out then revoked the session and deleted the cookie.
        await expect.poll(async () => (await context.cookies()).length).toBe(0);
        const status = await other.evaluate(async (url) => (await fetch(url, { method: 'POST', credentials: 'include' })).status,
            new URL('/api/auth/refresh', target.browserApi).href);
        expect(status).toBe(401);
        await other.close();
    });

    test('F05: an explicit sign-in queued behind a pending restore is sent and installs the chosen account', async ({ page, learner, request }) => {
        const chosen = newAccount('Chosen');
        await registerThroughApi(request, chosen);
        await signIn(page, learner);
        expect(await page.evaluate(() => typeof navigator.locks?.request)).toBe('function');
        const logins: string[] = [];
        page.on('request', (sent) => { if (new URL(sent.url()).pathname === '/api/auth/login') logins.push(sent.method()); });
        const held = await holdNextRefresh(page);
        await page.goto('/login');
        await held.seen;
        await page.locator('#login-email').fill(chosen.email);
        await page.locator('#login-password').fill(chosen.password);
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await expect(page.getByRole('status').filter({ hasText: 'Signing in…' })).toBeVisible();
        expect(logins).toEqual([]);
        held.release();
        await expect(page).toHaveURL(/\/home$/);
        await expect(page.getByRole('button', { name: accountMenuName(chosen) })).toBeVisible();
        await expect(page.getByRole('button', { name: accountMenuName(learner) })).toHaveCount(0);
        expect(logins).toEqual(['POST']);
    });

    test('N02: a delayed renewal returning another session does not cancel an explicit sign-in queued behind it', async ({ page, learner, request }) => {
        const chosen = newAccount('Chosen');
        await registerThroughApi(request, chosen);
        await page.clock.install();
        await signIn(page, learner);
        expect(await page.evaluate(() => typeof navigator.locks?.request)).toBe('function');
        // A second real sign-in through this context's API client replaces the shared cookie with a
        // new session (no broadcast), so the tab's next renewal genuinely returns another sid.
        const replaced = await page.request.post(new URL('/api/auth/login', target.browserApi).href,
            { headers: { Origin: new URL(target.base).origin }, data: { email: learner.email, password: learner.password } });
        expect(replaced.status()).toBe(200);
        const logins: string[] = [];
        page.on('request', (sent) => { if (new URL(sent.url()).pathname === '/api/auth/login') logins.push(sent.method()); });
        const held = await holdNextRefresh(page);
        await page.clock.fastForward('14:05');
        await held.seen;
        await page.evaluate(() => { history.pushState(null, '', '/login'); dispatchEvent(new PopStateEvent('popstate')); });
        await page.locator('#login-email').fill(chosen.email);
        await page.locator('#login-password').fill(chosen.password);
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await expect(page.getByRole('status').filter({ hasText: 'Signing in…' })).toBeVisible();
        expect(logins).toEqual([]);
        const renewed = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/auth/refresh');
        held.release();
        expect((await renewed).status()).toBe(200);
        await expect(page).toHaveURL(/\/home$/);
        await expect(page.getByRole('button', { name: accountMenuName(chosen) })).toBeVisible();
        await expect(page.getByRole('button', { name: accountMenuName(learner) })).toHaveCount(0);
        expect(logins).toEqual(['POST']);
    });

    /** Resolves with the Authorization header of the next real `/api/me/courses` request; compared in memory, never logged. */
    function nextMembershipBearer(target: import('@playwright/test').Page) {
        return target.waitForRequest((sent) => new URL(sent.url()).pathname === '/api/me/courses').then((sent) => sent.headers().authorization ?? '');
    }
    const showHome = (target: import('@playwright/test').Page) => target.evaluate(() => { history.pushState(null, '', '/home'); dispatchEvent(new PopStateEvent('popstate')); });

    for (const outcome of ['abandoned', 'refused'] as const) {
        test(`A01: a delayed renewal superseded by an explicit sign-in that is ${outcome} still renews the session from the cookie`, async ({ page, learner }) => {
            await page.clock.install();
            await signIn(page, learner);
            expect(await page.evaluate(() => typeof navigator.locks?.request)).toBe('function');
            const logins: number[] = [], refreshes: number[] = [], issued: Promise<string>[] = [];
            page.on('response', (answer) => {
                const pathname = new URL(answer.url()).pathname;
                if (pathname === '/api/auth/login') logins.push(answer.status());
                if (pathname === '/api/auth/refresh') {
                    refreshes.push(answer.status());
                    issued.push(answer.json().then((body: { accessToken?: string }) => body.accessToken ?? '', () => ''));
                }
            });
            const held = await holdNextRefresh(page);
            await page.clock.fastForward('14:05');
            await held.seen;
            await page.evaluate(() => { history.pushState(null, '', '/login'); dispatchEvent(new PopStateEvent('popstate')); });
            await page.locator('#login-email').fill(learner.email);
            await page.locator('#login-password').fill(outcome === 'refused' ? `${learner.password}-wrong` : learner.password);
            await page.getByRole('button', { name: 'Sign in', exact: true }).click();
            await expect(page.getByRole('status').filter({ hasText: 'Signing in…' })).toBeVisible();
            // The sign-in waits for the Web Lock the held renewal owns. 'abandoned': the user leaves
            // the sign-in page, which cancels it (the old code then lost the renewal it superseded).
            if (outcome === 'abandoned') await showHome(page);
            held.release();
            await expect.poll(() => refreshes).toEqual([200, 200]);
            expect(logins).toEqual(outcome === 'refused' ? [401] : []);
            if (outcome === 'refused') await expect(page.getByRole('alert')).toBeVisible();
            // The recovered session is usable with the bearer issued by the recovery refresh. (Bearers
            // are not compared with the sign-in's: two JWTs issued within one second are identical.)
            await page.evaluate(() => { history.pushState(null, '', '/courses'); dispatchEvent(new PopStateEvent('popstate')); });
            const after = nextMembershipBearer(page);
            const membership = page.waitForResponse((answer) => new URL(answer.url()).pathname === '/api/me/courses');
            await showHome(page);
            expect((await membership).status()).toBe(200);
            const recovered = await issued[1];
            expect(recovered.length > 0, 'the recovery refresh issued an access token').toBe(true);
            expect(await after === `Bearer ${recovered}`, 'the bearer is the one the recovery refresh issued').toBe(true);
            await expect(page.getByRole('button', { name: accountMenuName(learner) })).toBeVisible();
        });
    }

    test('sign-in failure diagnostics carry no credential or session material', async ({ page, context, learner }, testInfo) => {
        test.skip(!desktop(testInfo.project.name), 'The diagnostics do not depend on the viewport; the desktop projects cover each engine.');
        // A real sign-in that succeeds (access token issued, refresh cookie set), checked against the wrong start
        // page, so signIn() fails after the most sensitive traffic and adds its diagnostics. Values are compared in
        // memory and only booleans are asserted, so a failure here never prints them.
        const issued = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/auth/login')
            .then(async (response) => ({ status: response.status(), token: ((await response.json()) as { accessToken?: string }).accessToken ?? '' }));
        const failure = await signIn(page, learner, 'courses').then(() => null, (error: unknown) => error);
        const login = await issued, cookies = (await context.cookies()).map((cookie) => cookie.value);
        expect(failure instanceof Error, 'signIn() fails on the wrong start page').toBe(true);
        const message = (failure as Error).message;
        expect(message.includes('Sign-in diagnostics (page: /home;'), 'the diagnostics name the page reached').toBe(true);
        expect(/\+\d+ms POST \/api\/auth\/login 200/.test(message), 'the diagnostics list the sign-in request').toBe(true);
        expect(login.status === 200 && login.token.length > 0 && cookies.length > 0, 'a token and a cookie were issued').toBe(true);
        const leaked = [learner.password, learner.email, login.token, ...cookies].filter((value) => message.includes(value));
        expect(leaked.length, 'the diagnostics contain a password, email, token or cookie value').toBe(0);
        expect(/Bearer|eyJ/.test(message), 'the diagnostics contain bearer or JWT-shaped text').toBe(false);
    });

    test('rejects wrong credentials with a safe message and keeps the form', async ({ page, learner }) => {
        await gotoAfterRestore(page, '/login');
        await page.locator('#login-email').fill(learner.email);
        await page.locator('#login-password').fill(`${learner.password}x`);
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await expect(page.getByRole('alert')).toBeVisible();
        await expect(page).toHaveURL(/\/login$/);
        await expect(page.locator('#login-email')).toHaveValue(learner.email);
    });

    test('shows the profile snapshot, signs out and guards private routes again', async ({ page, context, learner }) => {
        await signIn(page, learner);
        await page.getByRole('button', { name: accountMenuName(learner) }).click();
        await page.getByRole('menuitem', { name: 'Profile' }).click();
        await expect(page).toHaveURL(/\/profile$/);
        await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeFocused();
        const terms = await page.locator('main dl dt').allTextContents();
        expect(terms).toEqual(['Display name', 'Role', 'User ID']);
        await expect(page.locator('main dl')).toContainText(learner.displayName);
        await expect(page.locator('main dl')).toContainText('Learner');

        await signOut(page, learner);
        await expect(page.getByText('Your session ended')).toHaveCount(0);
        // ADR014: sign-out revoked the server session and deleted the refresh cookie, so a reload stays signed out.
        await expect.poll(async () => (await context.cookies()).length).toBe(0);
        for (const path of ['/my-courses', '/profile']) {
            await page.goto(path);
            await expect(page).toHaveURL(/\/login$/);
            await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
        }
    });

    test('an Instructor sees access denied for My courses and the API refuses membership changes', async ({ page }) => {
        const instructor = target.instructor;
        test.skip(!instructor, 'Needs an Instructor account (created by the disposable stack).');
        await signIn(page, instructor!, 'teach');
        await expect(page.getByRole('heading', { level: 1, name: 'Teaching' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'My courses' })).toHaveCount(0);
        // In-app history navigation keeps the in-memory session (a typed URL would reload and restore it from the cookie).
        await page.evaluate(() => { history.pushState(null, '', '/my-courses'); dispatchEvent(new PopStateEvent('popstate')); });
        await expect(page.getByRole('heading', { level: 1, name: "You don't have access to this page" })).toBeVisible();
        await expect(page.getByText("You're signed in as an Instructor. This page is for learners.")).toBeVisible();

        // Backend authorization is independent of the hidden link and the route guard.
        const login = await page.request.post(new URL('/api/auth/login', target.browserApi).href, { data: { email: instructor!.email, password: instructor!.password } });
        const token = (await login.json()).accessToken as string;
        const denied = await page.request.put(new URL(`/api/courses/${fixture.primary}/membership`, target.api).href, { headers: { Authorization: `Bearer ${token}` } });
        expect(denied.status()).toBe(403);
    });

    test('unknown routes show the not-found state with a way back', async ({ page }) => {
        await page.goto('/no-such-page');
        await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
        await page.getByRole('link', { name: 'Browse courses' }).click();
        await expect(page).toHaveURL(/\/courses$/);
    });
});

test.describe('membership', () => {
    test.skip(!target.fixture, 'Needs the deterministic catalogue fixture of the disposable stack.');

    test('enrolls from course detail, leaves from the My courses tile menu and re-enrolls', async ({ page, learner }, testInfo) => {
        const auth = watchAuthorization(page);
        // Stay inside the app after signing in, so every request below belongs to one in-memory session.
        await signIn(page, learner);
        // Sign-in lands on Learner home; the catalogue is one in-app link away.
        await page.getByRole('link', { name: 'Browse the catalogue' }).click();
        await expect(page).toHaveURL(/\/courses$/);
        await page.getByRole('link', { name: fixture.primaryTitle }).click();
        await expect(page).toHaveURL(new RegExp(`/courses/${fixture.primary}$`));
        await expect(page.getByText('Membership: Not enrolled')).toBeVisible();
        await page.getByRole('button', { name: 'Enroll in course' }).click();
        await expect(page.getByText('Membership: Active')).toBeVisible();

        await page.getByRole('link', { name: 'My courses' }).last().click();
        await expect(page).toHaveURL(/\/my-courses$/);
        await expect(page.getByRole('heading', { level: 1, name: 'My courses' })).toBeFocused();
        const courses = page.getByRole('list', { name: 'Your courses' });
        await expect(courses.getByRole('heading', { name: fixture.primaryTitle })).toBeVisible();
        await expect(courses.getByText('Membership: Active')).toBeVisible();

        const menu = page.getByRole('button', { name: `More actions for ${fixture.primaryTitle}` });
        await menu.click();
        await expect(page.getByRole('menuitem', { name: 'View course details' })).toBeVisible();
        await page.getByRole('menuitem', { name: 'Leave course' }).click();
        const dialog = page.getByRole('dialog', { name: 'Leave course?' });
        await expect(dialog).toContainText('Your learning history will be preserved. You can re-enroll while the course is published.');
        await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
        if (testInfo.project.name.endsWith('-mobile')) {
            const box = await dialog.boundingBox(), viewport = page.viewportSize()!;
            expect(box!.width).toBeGreaterThanOrEqual(viewport.width - 1);
        }
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await expect(menu).toBeFocused();
        await menu.click();
        await page.getByRole('menuitem', { name: 'Leave course' }).click();
        await page.getByRole('dialog', { name: 'Leave course?' }).getByRole('button', { name: 'Leave course' }).click();
        await expect(page.getByRole('status').filter({ hasText: `You left ${fixture.primaryTitle}.` })).toBeVisible();
        await expect(page.getByRole('heading', { name: "You haven't joined a course yet" })).toBeVisible();

        await page.getByRole('button', { name: 'Left', exact: true }).click();
        await expect(courses.getByText('Membership: Left')).toBeVisible();
        const leftLink = courses.getByRole('link', { name: fixture.primaryTitle });
        await expect(leftLink).toHaveAttribute('href', `/courses/${fixture.primary}`);
        await leftLink.click();
        await expect(page).toHaveURL(new RegExp(`/courses/${fixture.primary}$`));
        await expect(page.getByText('Membership: Left')).toBeVisible();
        await page.getByRole('link', { name: 'My courses' }).last().click();
        await page.getByRole('button', { name: 'Left', exact: true }).click();
        await page.getByRole('button', { name: `More actions for ${fixture.primaryTitle}` }).click();
        await page.getByRole('menuitem', { name: 'Re-enroll' }).click();
        await expect(page.getByRole('status').filter({ hasText: `You re-enrolled in ${fixture.primaryTitle}.` })).toBeVisible();
        await page.getByRole('button', { name: 'Joined', exact: true }).click();
        await expect(courses.getByText('Membership: Active')).toBeVisible();
        await expectNoPageOverflow(page);

        const joinedLink = courses.getByRole('link', { name: fixture.primaryTitle });
        await expect(joinedLink).toHaveAttribute('href', `/courses/${fixture.primary}/learn`);
        await joinedLink.click();
        await expect(page).toHaveURL(new RegExp(`/courses/${fixture.primary}/learn$`));
        await expect(page.getByRole('heading', { level: 1, name: fixture.primaryTitle })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Start course', exact: true })).toBeVisible();
        await expect(page.getByText('0 of 2 lessons · 0%', { exact: true })).toBeVisible();
        await page.getByRole('link', { name: 'My courses' }).last().click();
        await menu.click();
        await expect(page.getByRole('menuitem', { name: 'View course details' })).toHaveAttribute('href', `/courses/${fixture.primary}`);
        await page.getByRole('menuitem', { name: 'View course details' }).click();
        await expect(page).toHaveURL(new RegExp(`/courses/${fixture.primary}$`));
        await expect(page.getByText('Membership: Active')).toBeVisible();
        await page.getByRole('button', { name: 'Course actions', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Leave course', exact: true }).click();
        await page.getByRole('dialog', { name: 'Leave course?' }).getByRole('button', { name: 'Leave course' }).click();
        await expect(page.getByText('Membership: Left')).toBeVisible();
        await page.getByRole('button', { name: 'Re-enroll' }).click();
        await expect(page.getByText('Membership: Active')).toBeVisible();

        await testInfo.attach('learning-authorization', { body: JSON.stringify(auth), contentType: 'application/json' });
        expectLearningAuthorization(auth, [
            { method: 'GET', path: '/api/courses' },
            { method: 'GET', path: `/api/courses/${fixture.primary}` },
            { method: 'GET', path: `/api/courses/${fixture.primary}/membership` },
            { method: 'PUT', path: `/api/courses/${fixture.primary}/membership` },
            { method: 'DELETE', path: `/api/courses/${fixture.primary}/membership` },
            { method: 'GET', path: '/api/me/courses' },
            { method: 'GET', path: '/api/me/course-progress' },
            { method: 'GET', path: `/api/courses/${fixture.primary}/progress` },
            { method: 'GET', path: `/api/courses/${fixture.primary}/resume` },
            { method: 'GET', path: `/api/courses/${fixture.primary}/mastery-map` },
            { method: 'GET', path: `/api/courses/${fixture.primary}/adaptive-guidance` },
        ]);
    });

    test('My courses navigation, mobile drawer and keyboard skip link', async ({ page, learner }, testInfo) => {
        await signIn(page, learner);
        if (desktop(testInfo.project.name)) {
            const nav = page.getByRole('navigation', { name: 'Main navigation' });
            await expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
            await nav.getByRole('link', { name: 'My courses' }).click();
            await expect(nav.getByRole('link', { name: 'My courses' })).toHaveAttribute('aria-current', 'page');
        } else {
            const toggle = page.getByRole('button', { name: 'Toggle navigation' });
            await toggle.click();
            const drawer = page.getByRole('dialog');
            await expect(drawer.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
            await page.keyboard.press('Escape');
            await expect(toggle).toBeFocused();
            await toggle.click();
            await page.getByRole('dialog').getByRole('link', { name: 'My courses' }).click();
        }
        await expect(page).toHaveURL(/\/my-courses$/);
        await expect(page.getByRole('heading', { level: 1, name: 'My courses' })).toBeVisible();
        await expectNoPageOverflow(page);
        // WebKit does not move Tab focus to links by default (a macOS setting), so the skip link is checked in Chromium and Firefox.
        if (desktop(testInfo.project.name) && testInfo.project.name !== 'webkit-desktop') {
            const skip = page.getByRole('link', { name: 'Skip to main content' });
            const first = await page.evaluate(() => document.querySelector('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])')?.textContent);
            expect(first, 'the skip link is the first tab stop').toBe('Skip to main content');
            await skip.focus();
            const box = await skip.boundingBox();
            expect(box && box.y >= 0 && box.width > 0, 'the focused skip link is visible').toBe(true);
            await page.keyboard.press('Enter');
            await expect(page.locator('#main-content')).toBeFocused();
        }
    });
});

test.describe('REST contract smoke (API only)', () => {
    test('validates search input, page bounds and malformed identifiers without changing data', { tag: '@catalogue-reader' }, async ({ request }, testInfo) => {
        test.skip(testInfo.project.name !== 'chromium-desktop', 'API-only checks run once.');
        const api = (path: string) => new URL(path, target.api).href;
        const bad = await request.get(api('/api/courses?q=a%00b'));
        expect(bad.status()).toBe(400);
        expect(bad.headers()['content-type']).toMatch(/^application\/problem\+json/);
        for (const value of ['a%00b', '東京']) expect((await request.get(api(`/api/courses?q=${encodeURIComponent(value)}`))).status()).toBe(200);

        const spec = await readFile(fileURLToPath(new URL('../../docs/api/openapi.yaml', import.meta.url)), 'utf8');
        expect(spec).toContain('x-max-utf16-code-units');
        for (const [count, status] of [[50, 200], [51, 400]] as const) expect((await request.get(api(`/api/courses?q=${encodeURIComponent('😀'.repeat(count))}`))).status()).toBe(status);

        const account = newAccount('Probe');
        await registerThroughApi(request, account);
        const login = await request.post(api('/api/auth/login'), { data: { email: account.email, password: account.password } });
        expect(login.status()).toBe(200);
        const headers = { Authorization: `Bearer ${(await login.json()).accessToken}` };
        const malformed = api('/api/courses/0-0-4000-8000-2/membership');
        expect((await request.get(malformed)).status()).toBe(401);
        for (const method of ['GET', 'PUT', 'DELETE']) expect((await request.fetch(malformed, { method, headers })).status()).toBe(400);
        if (target.fixture) {
            const canonical = await request.get(api(`/api/courses/${fixture.primary}/membership`), { headers });
            expect(canonical.status()).toBe(200);
            expect((await canonical.json()).status).toBe('none');
            expect((await request.get(api(`/api/courses/${fixture.hidden}`))).status()).toBe(404);
            const far = await request.get(api('/api/courses?page=107374183&size=20'));
            expect(far.status()).toBe(200);
            // CT19 r2 (ADR013 §7.2/§18 R06): exact page, size and empty content; the totals come from this one snapshot.
            const snapshot = await far.json();
            expect(snapshot).toEqual({ content: [], page: 107374183, size: 20, totalElements: expect.any(Number), totalPages: expect.any(Number) });
            expect(snapshot.totalElements).toBeGreaterThanOrEqual(fixture.publishedCount);
            expect(snapshot.totalPages).toBe(Math.ceil(snapshot.totalElements / 20));
        }
    });
});

test.describe('instructor course, skill graph and assessment authoring', () => {
    test('authors a hidden course with content, skill mapping, question bank, quiz and assignment', async ({ page }, info) => {
        const instructor = target.instructor;
        test.skip(!instructor, 'Needs an Instructor account (created by the disposable stack).');
        test.setTimeout(90_000);
        const tag = randomUUID().slice(0, 8);
        const courseTitle = `E2E Authoring ${tag}`;
        const preference = info.project.name.startsWith('webkit') ? info.project.name.includes('mobile') ? 'system' : 'dark' : 'light';
        await page.addInitScript(value => localStorage.setItem('codemastery.theme', value), preference);
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.setViewportSize(info.project.name.includes('mobile') ? { width: 390, height: 844 } : { width: 1280, height: 720 });
        const formColumn = async (label: string) => {
            const header = page.locator('main header').first(); await expect(header).toBeVisible();
            const measure = () => page.evaluate(() => {
                const el = document.querySelector('main header'), main = document.querySelector('main'); if (!el || !main) return null;
                const r = el.getBoundingClientRect(), m = main.getBoundingClientRect();
                return { width: r.width, left: r.left - m.left, right: m.right - r.right, gap: el.nextElementSibling!.getBoundingClientRect().top - r.bottom,
                    fieldsInside: [...document.querySelectorAll('main input, main textarea')].every(field => { const f = field.getBoundingClientRect(); return f.width === 0 || f.left >= r.left && f.right <= r.right + 0.5; }) };
            });
            await expect.poll(async () => {
                const m = await measure();
                return !!m && Math.abs(m.width - Math.min(720, page.viewportSize()!.width - 32)) <= 0.5
                    && Math.abs(m.gap - 32) <= 0.5 && m.fieldsInside;
            }, { message: `${label} keeps its Form width and 32px header gap within subpixel rounding` }).toBe(true);
            const m = (await measure())!; expect(Math.abs(m.left - m.right), `${label} is centred`).toBeLessThanOrEqual(1);
            if (label === 'quiz' || label === 'assignment') {
                const primary = page.getByRole('button', { name: label === 'quiz' ? 'Create quiz' : 'Create assignment', exact: true });
                const reachable = () => primary.evaluate(el => { const r = el.getBoundingClientRect(); return { inside: r.top >= 0 && r.bottom <= innerHeight, hit: el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) }; });
                await expect.poll(reachable).toEqual({ inside: true, hit: true });
                await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
                await expect.poll(reachable).toEqual({ inside: true, hit: true });
                await page.evaluate(() => scrollTo(0, 0));
                if (label === 'quiz') {
                    await page.getByRole('textbox', { name: 'Quiz title', exact: true }).focus();
                    await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
                    const minutes = page.getByRole('textbox', { name: 'Minutes', exact: true });
                    await expect(minutes).toBeFocused();
                    const clear = () => minutes.evaluate(el => { const r = el.closest('.MuiInputBase-root')!.getBoundingClientRect(), b = document.querySelector('[aria-label="Save quiz"]')!.getBoundingClientRect(); return r.bottom + 4 <= b.top; });
                    await expect.poll(clear).toBe(true);
                    const initial = page.viewportSize()!;
                    await page.setViewportSize(initial.width === 390 ? { width: 1280, height: 720 } : { width: 390, height: 844 });
                    await expect(minutes).toBeFocused(); await expect.poll(clear).toBe(true);
                    await page.setViewportSize(initial); await expect(minutes).toBeFocused(); await expect.poll(clear).toBe(true);
                    await page.evaluate(() => scrollTo(0, 0));
                }
                await expect(page.locator('html')).toHaveAttribute('data-color-scheme', preference === 'light' ? 'light' : 'dark');
                if (preference === 'system') {
                    await page.emulateMedia({ colorScheme: 'light' });
                    await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'light');
                    await expect.poll(reachable).toEqual({ inside: true, hit: true });
                    await page.emulateMedia({ colorScheme: 'dark' });
                    await expect(page.locator('html')).toHaveAttribute('data-color-scheme', 'dark');
                }
            }
            await page.screenshot({ path: info.outputPath(`form-${label}.png`) });
        };

        await signIn(page, instructor!, 'teach');
        await expect(page.getByRole('heading', { level: 1, name: 'Teaching' })).toBeVisible();
        await page.getByRole('link', { name: 'Create course' }).first().click();
        await expect(page).toHaveURL(/\/teach\/courses\/new$/);
        await page.getByRole('textbox', { name: 'Course title' }).fill(courseTitle);
        await formColumn('create-course');
        await page.getByRole('textbox', { name: 'Description' }).fill('End-to-end authoring verification course.');
        await page.getByRole('button', { name: 'Create course' }).click();
        await expect(page).toHaveURL(/\/teach\/courses\/[0-9a-f-]{36}$/i);
        await expect(page.getByRole('heading', { level: 1, name: courseTitle })).toBeVisible();
        await expectNoPageOverflow(page);

        // Content tab: add a chapter and a hidden lesson (keeps the course hidden so public catalogue counts stay invariant).
        await page.getByRole('button', { name: 'Add chapter' }).first().click();
        const chapterDialog = page.getByRole('dialog', { name: 'Add chapter' });
        await chapterDialog.getByRole('textbox', { name: 'Chapter title' }).fill('Variables & State');
        await chapterDialog.getByRole('button', { name: 'Add chapter' }).click();
        await expect(page.getByRole('heading', { name: 'Chapter 1: Variables & State' })).toBeVisible();

        await page.getByRole('button', { name: 'Add lesson' }).click();
        const lessonDialog = page.getByRole('dialog', { name: 'Add lesson' });
        await lessonDialog.getByRole('textbox', { name: 'Lesson title' }).fill('Intro to Variables');
        await lessonDialog.getByRole('button', { name: 'Add lesson' }).click();
        await expect(page.getByText('Intro to Variables')).toBeVisible();
        const coursePath = new URL(page.url()).pathname;
        await page.getByRole('navigation', { name: 'Course editor sections', exact: true }).getByRole('link', { name: 'Settings', exact: true }).click();
        const settings = page.getByRole('heading', { name: 'Settings', exact: true }); await expect(settings).toBeVisible();
        const settingsGeometry = await settings.evaluate(el => { const r = el.parentElement!.getBoundingClientRect(), h = document.querySelector('main header')!.getBoundingClientRect(); return { width: r.width, left: r.left - h.left }; });
        expect(settingsGeometry.width).toBe(Math.min(720, page.viewportSize()!.width - 32)); expect(Math.abs(settingsGeometry.left)).toBeLessThanOrEqual(1);
        await page.screenshot({ path: info.outputPath('form-settings.png') });
        await page.goto(coursePath);
        await page.getByRole('listitem').filter({ hasText: 'Intro to Variables' }).getByRole('link', { name: 'Edit', exact: true }).click();
        await page.getByRole('textbox', { name: 'Lesson title', exact: true }).waitFor(); await formColumn('lesson');
        await page.goto(coursePath);

        // Skills tab: create a skill and map it to the lesson.
        await page.getByRole('navigation', { name: 'Course editor sections', exact: true }).getByRole('link', { name: 'Skills', exact: true }).click();
        await expect(page).toHaveURL(/\/skills$/);
        await page.getByRole('button', { name: 'Add skill' }).first().click();
        await page.getByRole('textbox', { name: 'Skill name' }).fill('Variable Binding');
        await page.locator('form').getByRole('button', { name: 'Add skill' }).click();
        await expect(page.getByRole('status').filter({ hasText: 'Skill added.' })).toBeVisible();
        // The receipt precedes mutation/re-read settlement; tab changes remain blocked until then.
        await expect(page.locator('form').getByRole('button', { name: 'Save skill', exact: true })).toBeEnabled();

        await page.getByRole('button', { name: 'Lesson mapping', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Lesson mapping', exact: true })).toHaveAttribute('aria-pressed', 'true');
        await page.getByRole('button', { name: 'Add skill' }).click();
        await page.getByRole('menuitem', { name: 'Variable Binding' }).click();
        await expect(page.getByRole('button', { name: 'Remove Variable Binding from Intro to Variables' })).toBeVisible();
        await expectNoPageOverflow(page);

        // Assessments tab -> Questions view: create a single-choice question tagged with the new skill.
        await page.getByRole('navigation', { name: 'Course editor sections', exact: true }).getByRole('link', { name: 'Assessments', exact: true }).click();
        await expect(page).toHaveURL(/\/assessments$/);
        await page.getByRole('button', { name: 'New question' }).click();
        const sheet = page.getByRole('dialog', { name: 'New question' });
        await sheet.getByRole('textbox', { name: 'Question' }).fill('What does let x = 2 bind?');
        await sheet.getByLabel('Option 1', { exact: true }).fill('A mutable binding to 2');
        await sheet.getByLabel('Option 2', { exact: true }).fill('A type alias');
        await sheet.getByRole('radio', { name: 'Option 1 is correct' }).check();
        await sheet.getByRole('combobox', { name: /^Skill/ }).click();
        await page.getByRole('option', { name: /Variable Binding/ }).click();
        await sheet.getByRole('combobox', { name: /^Difficulty/ }).click();
        await page.getByRole('option', { name: 'Medium' }).click();
        await sheet.getByRole('button', { name: 'Save question' }).click();
        await expect(page.getByRole('status').filter({ hasText: 'Question saved.' })).toBeVisible();
        await expect(page.getByText('What does let x = 2 bind?')).toBeVisible();
        await expectNoPageOverflow(page);

        // Assessments tab -> Quizzes view: create, publish, hide and delete a quiz.
        await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
        await expect(page).toHaveURL(/\/assessments\?view=quizzes$/);
        await page.getByRole('link', { name: 'New quiz' }).click();
        await expect(page).toHaveURL(/\/quizzes\/new$/);
        await page.getByRole('textbox', { name: 'Quiz title' }).fill('Variables Check');
        await formColumn('quiz');
        await page.getByRole('combobox', { name: /^Quiz kind/ }).click();
        await page.getByRole('option', { name: 'Practice' }).click();
        await page.getByRole('textbox', { name: 'Minutes' }).fill('5');
        await page.getByRole('textbox', { name: 'Seconds' }).fill('0');
        await page.getByRole('button', { name: 'Add questions' }).click();
        const picker = page.getByRole('dialog', { name: 'Add questions' });
        await picker.getByRole('checkbox').check();
        await picker.getByRole('button', { name: 'Add questions' }).click();
        await expect(page.getByText('All questions are Medium. Learners can be recommended this quiz as Medium practice.')).toBeVisible();
        await page.getByRole('button', { name: 'Create quiz' }).click();
        await expect(page).toHaveURL(/\/quizzes\/[0-9a-f-]{36}$/i);
        await expect(page.getByRole('status').filter({ hasText: 'Quiz created. It stays hidden until you publish it.' })).toBeVisible();
        await expectNoPageOverflow(page);

        await page.getByRole('button', { name: 'Publish quiz' }).click();
        await page.getByRole('dialog', { name: 'Publish quiz?' }).getByRole('button', { name: 'Publish quiz' }).click();
        await expect(page.getByRole('status').filter({ hasText: 'Quiz published.' })).toBeVisible();

        await page.getByRole('button', { name: 'Hide quiz' }).click();
        await page.getByRole('dialog', { name: 'Hide quiz?' }).getByRole('button', { name: 'Hide quiz' }).click();
        await expect(page.getByRole('status').filter({ hasText: 'Quiz hidden.' })).toBeVisible();

        await page.getByRole('button', { name: 'Delete quiz' }).click();
        await page.getByRole('dialog', { name: 'Delete this quiz?' }).getByRole('button', { name: 'Delete quiz' }).click();
        await expect(page).toHaveURL(/\/assessments\?view=quizzes$/);
        await expect(page.getByRole('status').filter({ hasText: 'Quiz deleted.' })).toBeVisible();

        // Assessments tab -> Assignments view: create, publish, hide and verify row in list.
        await page.getByRole('button', { name: 'Assignments', exact: true }).click();
        await expect(page).toHaveURL(/\/assessments\?view=assignments$/);
        await page.getByRole('link', { name: 'New assignment' }).click();
        await expect(page).toHaveURL(/\/assignments\/new$/);
        await page.getByRole('textbox', { name: 'Assignment title' }).fill('Lab 1: Variables');
        await formColumn('assignment');
        await page.getByRole('textbox', { name: 'Instructions' }).fill('Submit a ZIP archive with your solution.');
        await page.getByLabel(/^Deadline/).fill('2026-12-15T18:00');
        await page.getByRole('combobox', { name: /^Related lesson/ }).click();
        await page.getByRole('option', { name: 'Intro to Variables (hidden)' }).click();
        await page.getByRole('button', { name: 'Create assignment' }).click();
        await expect(page).toHaveURL(/\/assignments\/[0-9a-f-]{36}$/i);
        const createdAssignmentPath = new URL(page.url()).pathname;
        await expect(page.getByRole('status').filter({ hasText: 'Assignment created. It stays hidden until you publish it.' })).toBeVisible();
        await expectNoPageOverflow(page);

        await page.getByRole('button', { name: 'Publish assignment' }).click();
        await page.getByRole('dialog', { name: 'Publish assignment?' }).getByRole('button', { name: 'Publish assignment' }).click();
        await expect(page.getByRole('status').filter({ hasText: 'Assignment published.' })).toBeVisible();

        await page.getByRole('button', { name: 'Hide assignment' }).click();
        await page.getByRole('dialog', { name: 'Hide assignment?' }).getByRole('button', { name: 'Hide assignment' }).click();
        await expect(page.getByRole('status').filter({ hasText: 'Assignment hidden.' })).toBeVisible();

        await page.getByRole('link', { name: 'Back to assignments' }).click();
        await expect(page).toHaveURL(/\/assessments\?view=assignments$/);
        await expect(page.getByText('Lab 1: Variables', { exact: true })).toBeVisible();
        const openAssignment = page.getByRole('link', { name: 'Open assignment: Lab 1: Variables', exact: true });
        await expect(openAssignment).toBeVisible();
        await expect(openAssignment).toHaveAttribute('href', createdAssignmentPath);
        await expect(page.getByText('Intro to Variables (hidden)')).toBeVisible();
        await expectNoPageOverflow(page);
    });
});

/**
 * CT19 new cases L-N1–L-N4 (ADR013 §§7.1–7.3, CT19-CASES/FIXTURES-2026-11-15-r2). Every case builds its own
 * `~E2E Journey ` Course through the run Instructor's REST operations, so cases are independent of each other, of
 * execution order and of the number of journey Courses. The Learner acts only through the production frontend;
 * the Instructor acts only through REST, as CT19 selects. Nothing is intercepted or mocked.
 */
test.describe('selected learner journeys (CT19 L-N1–L-N4)', () => {
    test.skip(!target.fixture, 'Creates Courses, submissions and posts only in this run’s disposable stack.');

    const api = (path: string) => new URL(`/api${path}`, target.api).href;
    type Headers = { Authorization: string };
    interface JourneyLesson { id: string; title: string }

    /** Bearer headers from a separate request context, so no refresh cookie reaches the test's own `request`. */
    async function apiSession(account: Account): Promise<{ headers: Headers; userId: string }> {
        const client = await playwrightRequest.newContext();
        try {
            const response = await client.post(api('/auth/login'), { data: { email: account.email, password: account.password } });
            expect(response.status(), 'API sign-in').toBe(200);
            const body = await response.json();
            return { headers: { Authorization: `Bearer ${body.accessToken}` }, userId: body.user.id };
        } finally { await client.dispose(); }
    }

    async function created(response: APIResponse, what: string) {
        expect(response.status(), what).toBe(201);
        return response.json();
    }

    /** A published journey Course whose lessons are all published, in the given canonical order (one chapter). */
    async function journeyCourse(request: APIRequestContext, teacher: Headers, caseId: string, lessonTitles: string[]) {
        const title = journeyTitle(caseId);
        const course = await created(await request.post(api('/instructor/courses'), { headers: teacher,
            data: { title, description: `CT19 ${caseId} journey course built for one test.`, prerequisiteDescription: null } }), 'journey Course');
        expect(course.title).toBe(title);
        const owner = `/instructor/courses/${course.id}`;
        const chapter = await created(await request.post(api(`${owner}/chapters`), { headers: teacher, data: { title: `${caseId} chapter` } }), 'chapter');
        const lessons: JourneyLesson[] = [];
        for (const lessonTitle of lessonTitles) {
            const lesson = await created(await request.post(api(`${owner}/chapters/${chapter.id}/lessons`), { headers: teacher,
                data: { title: lessonTitle, contentMarkdown: `## ${lessonTitle}\n\nRead this lesson, then continue.` } }), 'lesson');
            expect((await request.put(api(`${owner}/lessons/${lesson.id}/publication`), { headers: teacher, data: { publicationStatus: 'published' } })).status()).toBe(200);
            lessons.push({ id: lesson.id, title: lessonTitle });
        }
        return { id: course.id as string, title, owner, lessons };
    }

    async function publish(request: APIRequestContext, teacher: Headers, course: { owner: string }) {
        expect((await request.put(api(`${course.owner}/publication`), { headers: teacher, data: { publicationStatus: 'published' } })).status(), 'Course publication').toBe(200);
    }

    async function join(request: APIRequestContext, learner: Headers, courseId: string) {
        expect((await request.put(api(`/courses/${courseId}/membership`), { headers: learner })).status(), 'membership').toBe(200);
    }

    /** Interaction's derived notification ID (NotificationService.derivedId: UUID.nameUUIDFromBytes, MD5, version 3). */
    function notificationId(purpose: string, ...parts: string[]) {
        const digest = createHash('md5').update(['codemastery/notification/' + purpose, ...parts].join('/'), 'utf8').digest();
        digest[6] = (digest[6] & 0x0f) | 0x30; digest[8] = (digest[8] & 0x3f) | 0x80;
        const hex = digest.toString('hex');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }

    /**
     * Waits (bounded, without sleeps) until the Learner's notification list holds exactly the expected row,
     * identified by the event-derived ID, then shows it through the production bell and Notifications page.
     */
    async function expectNotification(page: Page, request: APIRequestContext, learner: Headers, id: string, message: string) {
        await expect.poll(async () => {
            const response = await request.get(api('/me/notifications?unreadOnly=false&page=0&size=100'), { headers: learner });
            expect(response.status()).toBe(200);
            return (await response.json()).content.filter((row: { id: string }) => row.id === id);
        }, { message: 'the event-derived notification is persisted', timeout: 15_000 })
            .toEqual([expect.objectContaining({ id, message, read: false })]);
        // A fresh account joined after publication: this is its only notification, so the bell counts exactly one.
        const all = await (await request.get(api('/me/notifications?unreadOnly=false&page=0&size=100'), { headers: learner })).json();
        expect(all.content.map((row: { id: string }) => row.id), 'no unrelated notification can satisfy the oracle').toEqual([id]);
        await page.reload();
        const bell = page.getByRole('link', { name: 'Notifications, 1 unread', exact: true });
        await expect(bell).toBeVisible();
        await bell.click();
        await expect(page).toHaveURL(/\/notifications$/);
        await expect(page.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible();
        const results = page.getByRole('region', { name: 'Notifications' });
        await expect(results.getByRole('listitem')).toHaveCount(1);
        await expect(results.getByRole('listitem').getByText(message, { exact: true })).toBeVisible();
        const row = results.getByRole('listitem');
        await expect(row.getByRole('heading', { level: 3 })).toHaveAccessibleName(/, Unread$/);
        await expect(row.locator('[data-notification-read="false"]')).toHaveCount(1);
        await expect(row.locator('[data-notification-unread]')).toBeVisible();
        await expect(row.getByRole('button', { name: 'Mark as read', exact: true })).toBeVisible();
    }

    const visitOf = (courseId: string) => (response: Response) =>
        response.request().method() === 'PUT' && new URL(response.url()).pathname === `/api/courses/${courseId}/resume`;

    test('L-N1 US-04: an enrolled Learner completes a Lesson, sees the progress percentage change, and Resume opens the last visited Lesson', async ({ page, request, learner }) => {
        test.setTimeout(150_000);
        const teacher = (await apiSession(target.instructor!)).headers, own = (await apiSession(learner)).headers;
        const course = await journeyCourse(request, teacher, 'L-N1', ['Values and names', 'Choosing a branch', 'Repeating work', 'Collecting results']);
        await publish(request, teacher, course);
        const [first, second, third] = course.lessons;
        const lessonPath = (lesson: JourneyLesson) => new RegExp(`/courses/${course.id}/lessons/${lesson.id}$`);

        // Enrolment through the production Course Detail.
        await signIn(page, learner);
        await page.goto(`/courses/${course.id}`);
        await expect(page.getByRole('heading', { level: 1, name: course.title })).toBeVisible();
        await expect(page.getByText('Membership: Not enrolled')).toBeVisible();
        await page.getByRole('button', { name: 'Enroll in course' }).click();
        await expect(page.getByText('Membership: Active')).toBeVisible();
        expect((await (await request.get(api(`/courses/${course.id}/membership`), { headers: own })).json()).status).toBe('active');

        await page.goto(`/courses/${course.id}/learn`);
        await expect(page.getByRole('heading', { level: 1, name: course.title })).toBeVisible();
        await expect(page.getByText('0 of 4 lessons · 0%', { exact: true })).toBeVisible();

        // Start opens the first Lesson; opening it is a genuine visit.
        const firstVisit = page.waitForResponse(visitOf(course.id));
        await page.getByRole('link', { name: 'Start course', exact: true }).click();
        const firstVisitResponse = await firstVisit;
        expect(firstVisitResponse.status()).toBe(200);
        expect(firstVisitResponse.request().postDataJSON()).toEqual({ lessonId: first.id });
        await expect(page).toHaveURL(lessonPath(first));
        await expect(page.getByRole('heading', { level: 1, name: first.title })).toBeVisible();

        const completion = page.waitForResponse(response => response.request().method() === 'PUT'
            && new URL(response.url()).pathname === `/api/courses/${course.id}/lessons/${first.id}/completion`);
        await page.getByRole('button', { name: 'Mark as complete', exact: true }).click();
        expect((await completion).status()).toBe(200);
        await expect(page.getByText('Lesson completed', { exact: true })).toBeVisible();

        // The persisted progress, not page state: 1 of 4 is 25 %, and the canonical next Lesson is the second.
        const progress = await (await request.get(api(`/courses/${course.id}/progress`), { headers: own })).json();
        expect(progress).toMatchObject({ courseId: course.id, completedLessons: 1, totalLessons: 4, progressPercentage: 25, isComplete: false, nextLessonId: second.id });
        expect(progress.lessons.filter((lesson: { completed: boolean }) => lesson.completed).map((lesson: { lessonId: string }) => lesson.lessonId)).toEqual([first.id]);

        await page.goto(`/courses/${course.id}/learn`);
        await expect(page.getByText('1 of 4 lessons · 25%', { exact: true })).toBeVisible();

        // Visit the third Lesson (not the canonical next) from the Course Workspace path.
        const thirdVisit = page.waitForResponse(visitOf(course.id));
        await page.getByRole('link', { name: third.title, exact: true }).click();
        const thirdVisitResponse = await thirdVisit;
        expect(thirdVisitResponse.status()).toBe(200);
        expect(thirdVisitResponse.request().postDataJSON()).toEqual({ lessonId: third.id });
        await expect(page).toHaveURL(lessonPath(third));
        await expect(page.getByRole('heading', { level: 1, name: third.title })).toBeVisible();
        expect(await (await request.get(api(`/courses/${course.id}/resume`), { headers: own })).json())
            .toEqual({ courseId: course.id, resumeLessonId: third.id, nextLessonId: second.id });

        // Resume follows the last visit: neither the first Lesson (earlier visit) nor the second (canonical next).
        await page.goto(`/courses/${course.id}/learn`);
        await expect(page.getByText('1 of 4 lessons · 25%', { exact: true })).toBeVisible();
        await expect(page.getByText('Lesson 3 · Where you left off', { exact: true })).toBeVisible();
        await page.getByRole('link', { name: 'Resume', exact: true }).click();
        await expect(page).toHaveURL(lessonPath(third));
        await expect(page.getByRole('heading', { level: 1, name: third.title })).toBeVisible();
        await expectNoPageOverflow(page);
    });

    test('L-N2 US-05: a Learner takes a timed Quiz, answers, submits, sees per-question correctness and finds the attempt in history', async ({ page, request, learner }) => {
        test.setTimeout(150_000);
        const teacher = (await apiSession(target.instructor!)).headers, own = (await apiSession(learner)).headers;
        const course = await journeyCourse(request, teacher, 'L-N2', ['Comparisons and loops']);
        const tag = randomUUID().slice(0, 8);
        const skill = await created(await request.post(api(`/courses/${course.id}/skills`), { headers: teacher, data: { name: `Boolean logic ${tag}`, description: null } }), 'skill');
        // Discriminating plan: three correct answers and one partially correct multiple choice (75 %), with options
        // that are unique across questions, so a wrong question/answer mapping or grading changes the result.
        const plan = [
            { prompt: `L-N2 ${tag}: Which value is a boolean?`, kind: 'single_choice', options: ['true (Q1)', '"true" text (Q1)', '1.0 (Q1)'], correctOptions: [true, false, false], choose: ['true (Q1)'], correct: true },
            { prompt: `L-N2 ${tag}: Which operators compare two values?`, kind: 'multiple_choice', options: ['== (Q2)', '!= (Q2)', '= (Q2)'], correctOptions: [true, true, false], choose: ['== (Q2)'], correct: false },
            { prompt: `L-N2 ${tag}: A while loop can run zero times.`, kind: 'true_false', options: ['True', 'False'], correctOptions: [true, false], choose: ['True'], correct: true },
            { prompt: `L-N2 ${tag}: Which keyword starts a Python function?`, kind: 'single_choice', options: ['def (Q4)', 'function (Q4)'], correctOptions: [true, false], choose: ['def (Q4)'], correct: true },
        ];
        const questionIds: string[] = [];
        for (const item of plan) {
            const question = await created(await request.post(api(`/courses/${course.id}/questions`), { headers: teacher,
                data: { skillId: skill.id, prompt: item.prompt, kind: item.kind, difficulty: 'easy', options: item.options, correctOptions: item.correctOptions } }), 'question');
            questionIds.push(question.id);
        }
        const timeLimitSeconds = 600;
        const quiz = await created(await request.post(api(`/courses/${course.id}/quizzes`), { headers: teacher,
            data: { title: `L-N2 timed quiz ${tag}`, kind: 'practice', timeLimitSeconds, questionIds } }), 'quiz');
        expect((await request.put(api(`/courses/${course.id}/quizzes/${quiz.id}/publication`), { headers: teacher, data: { publicationStatus: 'published' } })).status()).toBe(200);
        await publish(request, teacher, course);
        await join(request, own, course.id);
        const quizApi = `/courses/${course.id}/quizzes/${quiz.id}`;

        await signIn(page, learner);
        await page.goto(`/courses/${course.id}/learn`);
        await page.getByRole('link', { name: 'Assessments', exact: true }).click();
        await page.getByRole('button', { name: 'Quizzes', exact: true }).click();
        await expect(page.getByText(quiz.title, { exact: true })).toBeVisible();
        await page.getByRole('link', { name: 'Open', exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`/courses/${course.id}/quizzes/${quiz.id}$`));

        const started = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === `/api${quizApi}/attempts`);
        await page.getByRole('button', { name: 'Start quiz', exact: true }).click();
        const startResponse = await started;
        expect(startResponse.status()).toBe(201);
        const attempt = await startResponse.json();
        expect(attempt).toMatchObject({ quizId: quiz.id, courseId: course.id, attemptNumber: 1, status: 'active' });
        expect(Date.parse(attempt.expiresAt) - Date.parse(attempt.startedAt), 'the server timer is the Quiz limit').toBe(timeLimitSeconds * 1000);
        expect(attempt.questions.map((question: { questionId: string }) => question.questionId).sort()).toEqual([...questionIds].sort());
        await expect(page).toHaveURL(new RegExp(`/courses/${course.id}/quizzes/${quiz.id}/attempt\\?attemptId=${attempt.attemptId}$`));
        const timer = page.getByRole('timer');
        await expect(timer).toHaveAccessibleName(/^Time left \d{2}:\d{2}$/);
        const remaining = async () => {
            const [minutes, seconds] = (await timer.textContent())!.split(':').map(Number);
            const expected = Math.max(0, Math.ceil((Date.parse(attempt.expiresAt) - await page.evaluate(() => Date.now())) / 1000));
            return Math.abs(minutes * 60 + seconds - expected);
        };
        await expect.poll(remaining, { message: 'timer is bound to this attempt deadline' }).toBeLessThanOrEqual(2);
        // A fixed 10:00 or a fresh duration on each render must fail, even on a fast run.
        await page.clock.install();
        await page.clock.fastForward(90_000);
        await expect.poll(remaining, { message: 'timer follows the deadline as browser time advances' }).toBeLessThanOrEqual(2);
        const [minutes, seconds] = (await timer.textContent())!.split(':').map(Number);
        expect(minutes * 60 + seconds).toBeLessThanOrEqual(timeLimitSeconds - 89);

        // Answer in the attempt's own order, identifying each displayed question by its prompt.
        const ordered = [...attempt.questions].sort((a: { position: number }, b: { position: number }) => a.position - b.position);
        for (const [index, question] of ordered.entries()) {
            const item = plan[questionIds.indexOf(question.questionId)];
            expect(question, 'question identity binds its prompt, kind and options').toMatchObject({
                prompt: item.prompt, kind: item.kind, options: item.options, position: index + 1,
            });
            const fieldset = page.locator('fieldset');
            await expect(fieldset.locator('legend')).toContainText(item.prompt);
            for (const option of item.choose) {
                const saved = page.waitForResponse(response => response.request().method() === 'PUT' && new URL(response.url()).pathname === `/api${quizApi}/attempts/${attempt.attemptId}/answers`);
                await fieldset.getByRole(item.kind === 'multiple_choice' ? 'checkbox' : 'radio', { name: option, exact: true }).check();
                expect((await saved).status()).toBe(200);
            }
            await expect(page.getByText('All answers saved', { exact: true }).first()).toBeVisible();
            if (index < ordered.length - 1) await page.getByRole('button', { name: 'Next', exact: true }).click();
        }
        const persisted = await (await request.get(api(`${quizApi}/attempts/${attempt.attemptId}`), { headers: own })).json();
        expect(persisted).toMatchObject({ attemptId: attempt.attemptId, quizId: quiz.id, courseId: course.id, status: 'active' });
        expect(persisted.questions.map((question: { questionId: string; prompt: string; selectedOptions: boolean[] }) => ({
            questionId: question.questionId, prompt: question.prompt, selectedOptions: question.selectedOptions,
        }))).toEqual(plan.map((item, index) => ({ questionId: questionIds[index], prompt: item.prompt,
            selectedOptions: item.options.map(option => item.choose.includes(option)),
        })));

        const submitted = page.waitForResponse(response => response.request().method() === 'POST'
            && new URL(response.url()).pathname === `/api${quizApi}/attempts/${attempt.attemptId}/submission`);
        await page.getByRole('button', { name: 'Submit quiz', exact: true }).first().click();
        await page.getByRole('dialog', { name: 'Submit quiz?' }).getByRole('button', { name: 'Submit quiz', exact: true }).click();
        expect((await submitted).status()).toBe(200);
        const resultPath = new RegExp(`/courses/${course.id}/attempts/${attempt.attemptId}\\?quizId=${quiz.id}$`);
        await expect(page).toHaveURL(resultPath);

        const expectResult = async () => {
            await expect(page.getByRole('heading', { name: 'Question review', exact: true })).toBeVisible();
            await expect(page.getByText('3/4', { exact: true })).toBeVisible();
            await expect(page.getByText('75%', { exact: true })).toBeVisible();
            const review = page.getByRole('region', { name: 'Question review' });
            await expect(review.getByRole('listitem')).toHaveCount(plan.length);
            for (const item of plan) {
                const row = review.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3, name: item.prompt, exact: true }) });
                await expect(row).toHaveCount(1);
                await expect(row.getByText(item.correct ? 'Correct' : 'Incorrect', { exact: true })).toBeVisible();
                await expect(row.getByText(item.correct ? 'Incorrect' : 'Correct', { exact: true })).toHaveCount(0);
                await expect(row).toContainText(`Your answer: ${item.choose.join(', ')}`);
            }
        };
        await expectResult();
        const result = await (await request.get(api(`${quizApi}/attempts/${attempt.attemptId}/result`), { headers: own })).json();
        expect(result).toMatchObject({ attemptId: attempt.attemptId, quizId: quiz.id, courseId: course.id, attemptNumber: 1,
            startedAt: attempt.startedAt, expiresAt: attempt.expiresAt, status: 'submitted', scorePercentage: 75 });
        // The complete closed B3AttemptResult answer records, in captured position order (CT04).
        expect(result.answers).toEqual(plan.map((item, index) => ({ questionId: questionIds[index], position: index + 1,
            prompt: item.prompt, kind: item.kind, options: item.options, correct: item.correct,
            selectedOptions: item.options.map(option => item.choose.includes(option)),
        })));

        await page.getByRole('link', { name: 'Attempt history', exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`/courses/${course.id}/quizzes/${quiz.id}/history$`));
        await expect(page.getByRole('heading', { level: 1, name: 'Attempt history' })).toBeVisible();
        // A table row on wide screens, a stacked list item on phones; either way exactly this one submitted attempt.
        const entries = page.getByRole('row').filter({ hasText: /^Attempt \d+/ }).or(page.getByRole('listitem').filter({ hasText: /^Attempt \d+/ }));
        await expect(entries).toHaveCount(1);
        await expect(entries).toContainText('Attempt 1');
        await expect(entries.getByText('75%', { exact: true })).toBeVisible();
        await expect(entries.getByRole('link', { name: 'View result', exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'View result', exact: true })).toHaveCount(1);
        const history = await (await request.get(api(`${quizApi}/attempts`), { headers: own })).json();
        expect(history.content).toEqual([expect.objectContaining({ attemptId: attempt.attemptId, attemptNumber: 1, status: 'submitted', scorePercentage: 75 })]);
        await page.getByRole('link', { name: 'View result', exact: true }).click();
        await expect(page).toHaveURL(resultPath);
        await expectResult();
        await expectNoPageOverflow(page);
    });

    test('L-N3 US-08/US-13: a Learner submits a PDF before the deadline; the Instructor downloads and grades it through REST; the Learner sees grade, feedback and the notification', async ({ page, request, learner }) => {
        test.setTimeout(150_000);
        const teacher = (await apiSession(target.instructor!)).headers, member = await apiSession(learner), own = member.headers;
        const course = await journeyCourse(request, teacher, 'L-N3', ['Report writing']);
        const tag = randomUUID().slice(0, 8);
        // Explicit case value relative to the test clock: two days ahead, at a whole minute.
        const deadlineAt = new Date(Math.floor((Date.now() + 2 * 86_400_000) / 60_000) * 60_000).toISOString();
        const assignment = await created(await request.post(api(`/courses/${course.id}/assignments`), { headers: teacher,
            data: { title: `L-N3 report ${tag}`, instructions: 'Upload your report as a **PDF** before the deadline.', deadlineAt, lessonId: null } }), 'assignment');
        const owned = `/courses/${course.id}/owned-assignments/${assignment.id}`;
        expect((await request.put(api(`${owned}/publication`), { headers: teacher, data: { publicationStatus: 'published' } })).status()).toBe(200);
        await publish(request, teacher, course);
        await join(request, own, course.id);

        // Generated in memory (CT19): a small, structurally valid PDF with per-test content.
        const pdf = journeyPdf(tag);
        expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
        const filename = `l-n3-report-${tag}.pdf`;

        await signIn(page, learner);
        await page.goto(`/courses/${course.id}/learn`);
        await page.getByRole('link', { name: 'Assessments', exact: true }).click();
        await page.getByRole('link', { name: `Open assignment ${assignment.title}`, exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`/courses/${course.id}/assignments/${assignment.id}$`));
        await expect(page.getByRole('heading', { level: 1, name: assignment.title })).toBeVisible();
        const upload = page.waitForResponse(response => response.request().method() === 'PUT'
            && new URL(response.url()).pathname === `/api/courses/${course.id}/assignments/${assignment.id}/submission`);
        await page.locator('input[type=file]').setInputFiles({ name: filename, mimeType: 'application/pdf', buffer: pdf });
        expect((await upload).status()).toBe(201);
        await expect(page.getByText(filename, { exact: true })).toBeVisible();

        // The submission belongs to this Learner and this Assignment, before the deadline.
        const mine = await (await request.get(api(`/courses/${course.id}/assignments/${assignment.id}`), { headers: own })).json();
        expect(mine.submission.originalFilename).toBe(filename);
        const listed = await request.get(api(`${owned}/submissions`), { headers: teacher });
        expect(listed.status()).toBe(200);
        const rows = (await listed.json()).content;
        expect(rows).toEqual([expect.objectContaining({ assignmentId: assignment.id, learnerId: member.userId, learnerDisplayName: learner.displayName, originalFilename: filename, graded: false })]);
        const submission = rows[0];
        expect(Date.parse(submission.submittedAt)).toBeLessThan(Date.parse(deadlineAt));

        // Real storage round trip: the Instructor's protected download returns exactly the uploaded bytes.
        const download = await request.get(api(`${owned}/submissions/${submission.id}/file`), { headers: teacher });
        expect(download.status()).toBe(200);
        expect(Buffer.compare(await download.body(), pdf), 'downloaded bytes equal the generated PDF').toBe(0);

        const feedback = `Clear structure and sources. ${tag}`;
        const graded = await request.put(api(`${owned}/submissions/${submission.id}/grade`), { headers: teacher,
            data: { gradePercentage: 86, feedback, submittedAt: submission.submittedAt } });
        expect(graded.status()).toBe(200);
        const grade = await graded.json();
        expect(grade).toMatchObject({ id: submission.id, learnerId: member.userId, graded: true, gradePercentage: 86, feedback });
        expect(grade.gradedAt).toEqual(expect.any(String));

        await page.reload();
        await expect(page.getByRole('heading', { level: 1, name: assignment.title })).toBeVisible();
        await expect(page.getByText('86 / 100', { exact: true })).toBeVisible();
        await expect(page.getByText(feedback, { exact: true })).toBeVisible();
        await expect(page.getByText(filename, { exact: true })).toBeVisible();

        // CT27: SubmissionService → AssignmentGradedEvent → AFTER_COMMIT subscriber → notification (ID from submission and grade time).
        await expectNotification(page, request, own, notificationId('assignment-graded', submission.id, grade.gradedAt),
            `Your submission for "${assignment.title}" in "${course.title}" has been graded.`);
    });

    test('L-N4 US-09: a Learner asks on a Lesson, sees the Instructor’s REST reply and its notification, then reports the reply and gets a receipt', async ({ page, request, learner }) => {
        test.setTimeout(150_000);
        const teacher = (await apiSession(target.instructor!)).headers, own = (await apiSession(learner)).headers;
        const tag = randomUUID().slice(0, 8);
        const course = await journeyCourse(request, teacher, 'L-N4', [`Discussion practice ${tag}`]);
        const [lesson] = course.lessons;
        await publish(request, teacher, course);
        await join(request, own, course.id);
        const discussion = `/api/lessons/${lesson.id}/discussion`;

        await signIn(page, learner);
        await page.goto(`/courses/${course.id}/learn`);
        await page.getByRole('link', { name: lesson.title, exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`/courses/${course.id}/lessons/${lesson.id}$`));
        await expect(page.getByRole('heading', { level: 1, name: lesson.title })).toBeVisible();
        const section = page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: 'Questions', exact: true }) });
        await expect(section).toHaveCount(1);

        const question = `Why does the loop in this lesson stop early? ${tag}`;
        await section.getByRole('textbox', { name: 'Ask a question' }).fill(question);
        const posted = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === discussion);
        await section.getByRole('button', { name: 'Post question', exact: true }).click();
        const postResponse = await posted;
        expect(postResponse.status()).toBe(201);
        const asked = await postResponse.json();
        expect(asked).toMatchObject({ lessonId: lesson.id, content: question, mine: true });
        expect(asked.parentPostId ?? null, 'a question has no parent').toBeNull();
        // The question's own thread item (a reply's nested item never contains the question text).
        const thread = section.getByRole('listitem').filter({ has: page.getByText(question, { exact: true }) });
        await expect(thread).toHaveCount(1);

        // The run's Instructor replies to exactly this question through REST.
        const answer = `It stops when the condition becomes false. ${tag}`;
        const reply = await created(await request.post(new URL(discussion, target.api).href, { headers: teacher, data: { content: answer, parentPostId: asked.id } }), 'reply');
        expect(reply).toMatchObject({ lessonId: lesson.id, content: answer, parentPostId: asked.id, authorRole: 'Instructor' });

        await section.getByRole('button', { name: 'Refresh questions', exact: true }).click();
        const replies = thread.getByRole('list', { name: 'Replies' });
        await expect(replies.getByRole('listitem')).toHaveCount(1);
        await expect(replies.getByText(answer, { exact: true })).toBeVisible();
        await expect(replies.getByText('Instructor', { exact: true })).toBeVisible();

        // Report the Instructor's reply (the intended post) through the production dialog and receive the receipt.
        await replies.getByRole('button', { name: `More actions for ${target.instructor!.displayName}'s post`, exact: true }).click();
        await page.getByRole('menuitem', { name: 'Report post', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Report post' });
        await dialog.getByRole('textbox', { name: 'Reason' }).fill(`Contains a wrong claim. ${tag}`);
        const reported = page.waitForResponse(response => response.request().method() === 'POST'
            && new URL(response.url()).pathname === `${discussion}/${reply.id}/reports`);
        await dialog.getByRole('button', { name: 'Report', exact: true }).click();
        const reportResponse = await reported;
        expect(reportResponse.status()).toBe(201);
        expect(reportResponse.request().postDataJSON()).toEqual({ reason: `Contains a wrong claim. ${tag}` });
        const receipt = await reportResponse.json();
        expect(receipt).toEqual({ id: expect.stringMatching(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i),
            status: 'open', createdAt: expect.any(String) });
        // A valid RFC 3339 instant (OpenAPI date-time) from the server clock, not before the reported reply was created.
        expect(compareInstants(receipt.createdAt, reply.createdAt), 'the receipt is created for this report, after the reply').toBeGreaterThanOrEqual(0);
        // UUIDs are case-insensitive: the same post identity in another letter case is still a post.
        expect([asked.id, reply.id].map((postId: string) => postId.toLowerCase()), 'the receipt identifies the report, not a post')
            .not.toContain(receipt.id.toLowerCase());
        await expect(dialog).toHaveCount(0);
        await expect(page.getByRole('status').filter({ hasText: 'Thanks. An administrator will review this report.' })).toBeVisible();

        // CT30 reply notification for the asking Learner (ID derived from the reply).
        await expectNotification(page, request, own, notificationId('discussion-reply', reply.id),
            `New reply to your question in "${lesson.title}".`);
    });
});

/** A minimal one-page PDF with font resources, valid content syntax and correct cross-reference offsets. */
function journeyPdf(tag: string) {
    const payload = Buffer.from(`BT /F1 12 Tf 72 720 Td (CodeMastery L-N3 ${tag}) Tj ET\n% ${randomBytes(256).toString('hex')}\n`, 'latin1');
    const parts: Buffer[] = [Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
    const offsets: number[] = [];
    const add = (body: Buffer | string) => {
        offsets.push(parts.reduce((size, part) => size + part.length, 0));
        parts.push(typeof body === 'string' ? Buffer.from(body, 'latin1') : body);
    };
    add('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    add('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    add('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>\nendobj\n');
    add(Buffer.concat([Buffer.from(`4 0 obj\n<< /Length ${payload.length} >>\nstream\n`, 'latin1'), payload, Buffer.from('\nendstream\nendobj\n', 'latin1')]));
    add('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
    const xref = parts.reduce((size, part) => size + part.length, 0);
    parts.push(Buffer.from(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`
        + `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'latin1'));
    return Buffer.concat(parts);
}

// FE23: real frontend/HTTP/PostgreSQL; no intercepted or fabricated producer responses.
test('FE23 reporting integrates production routes, CT13, CT31 and CT12 with PostgreSQL', { tag: '@catalogue-writer' }, async ({ page, request, catalogue }) => {
    test.skip(!target.fixture, 'Requires the synthetic reporting Administrator in this run’s disposable database.');
    test.setTimeout(120_000);
    const admin = { email: process.env.E2E_ADMIN_USERNAME!, password: process.env.E2E_ADMIN_PASSWORD!, displayName: 'E2E User Administrator' };
    const url = (path: string) => new URL('/api' + path, target.api).href;
    const login = async (account: Account) => {
        const isolated = await playwrightRequest.newContext();
        try {
            const response = await isolated.post(url('/auth/login'), { data: { email: account.email, password: account.password } });
            expect(response.status()).toBe(200); return await response.json();
        } finally { await isolated.dispose(); }
    };
    const identity = await login(admin), headers = { Authorization: `Bearer ${identity.accessToken}` };
    const learner = newAccount('FE23Learner'); await registerThroughApi(request, learner);
    const learnerIdentity = await login(learner), learnerHeaders = { Authorization: `Bearer ${learnerIdentity.accessToken}` };
    for (const path of ['/admin/metrics/courses', `/admin/metrics/courses/${fixture.hidden}`, '/admin/audit-logs', '/admin/users'])
        expect((await request.get(url(path), { headers: learnerHeaders })).status()).toBe(403);
    const instructor = await login(target.instructor!), teacher = { Authorization: `Bearer ${instructor.accessToken}` };
    // This catalogue writer owns/cleans a stable-prefix population. journeyTitle() is
    // reserved for the excluded CT19/CT35 suffix and cannot supply this witness.
    const publishOwned = async (title: string) => {
        const created = await request.post(url('/instructor/courses'), { headers: teacher, data: { title, description: 'Owned reporting journey.', prerequisiteDescription: null } });
        expect(created.status()).toBe(201); const id = (await created.json()).id; catalogue.track(id, teacher);
        expect((await request.put(url(`/instructor/courses/${id}/publication`), { headers: teacher, data: { publicationStatus: 'published' } })).status()).toBe(200);
        await catalogue.recordPopulation();
        return id;
    };
    const courseTitle = `FE23 reporting ${randomUUID()}`, courseId = await publishOwned(courseTitle);
    // Two additional legitimate Courses move the hidden fixture off its original
    // first page. Never depend on a fixed global population or delete others' data.
    for (let i = 0; i < 2; i++) await publishOwned(`Course FE23 pagination ${i} ${randomUUID()}`);
    expect((await request.put(url(`/courses/${courseId}/membership`), { headers: learnerHeaders })).status()).toBe(200);
    const skill = await request.post(url(`/courses/${courseId}/skills`), { headers: teacher, data: { name: 'FE23 evidence skill', description: 'Synthetic reporting integration skill.' } });
    expect(skill.status()).toBe(201);
    const detail = await request.get(url(`/admin/metrics/courses/${courseId}`), { headers });
    expect(detail.status()).toBe(200); expect(await detail.json()).toMatchObject({ joinedLearners: 1, completedLearners: 0, completionRatePercent: 0, averageQuizScore: null, masteryDistribution: [{ skillName: 'FE23 evidence skill', unknown: 1, learning: 0, mastered: 0, weak: 0 }] });
    for (let i = 0; i < 21; i++) {
        const response = await request.put(url(`/admin/users/${learnerIdentity.user.id}/account-status`), { headers, data: { accountStatus: i % 2 === 0 ? 'locked' : 'active' } });
        expect(response.status()).toBe(200); expect((await response.json()).changed).toBe(true);
    }
    // Ground the calendar bounds in the producer's writes, including a run spanning UTC midnight.
    const auditEvidence = await request.get(url('/admin/audit-logs'), { headers, params: {
        actorId: identity.user.id, targetType: 'user', targetReference: learnerIdentity.user.id, size: 100,
    } });
    expect(auditEvidence.status()).toBe(200);
    const written = (await auditEvidence.json()).content as { occurredAt: string }[];
    expect(written).toHaveLength(21);
    const days = written.map(row => new Date(row.occurredAt).toISOString().slice(0, 10)).sort();
    const metricsResponse = (response: import('@playwright/test').Response) => {
        const u = new URL(response.url());
        return response.request().method() === 'GET' && u.pathname === '/api/admin/metrics/courses';
    };
    const initialPage = page.waitForResponse(response => metricsResponse(response)
        && new URL(response.url()).searchParams.get('page') === '0');
    await signIn(page, admin, 'admin');
    await expect(page.getByRole('heading', { name: 'Platform overview', exact: true })).toBeVisible();
    const metrics = page.getByRole('region', { name: 'Per-course metrics', exact: true });
    const assertMetricsPage = async (response: import('@playwright/test').Response, pageIndex: number) => {
        expect(response.status()).toBe(200);
        const result = await response.json(); expect(result.page).toBe(pageIndex); expect(result.size).toBe(20);
        // The same named, pressed Course buttons live in desktop table rows and mobile stacked rows.
        const rows = metrics.getByRole('button').and(metrics.locator('[aria-pressed]'));
        await expect(rows).toHaveText(result.content.map((row: { title: string }) => row.title));
        await expect(metrics.getByText('Loading course metrics…', { exact: true })).toHaveCount(0);
        return result;
    };
    // Settle the initial read before refreshing: its late response must never satisfy the next witness.
    await assertMetricsPage(await initialPage, 0);
    let displayedPage = 0;
    const findCourse = async (title: string) => {
        // Observe each actual server page before inspecting its rendered rows.
        // The UI page count and response envelope bound this walk, not fixture positions.
        let pageIndex = 0;
        let pageLimit: number | undefined;
        for (;;) {
            const dispatched = page.waitForRequest(request => {
                const u = new URL(request.url());
                return request.method() === 'GET' && u.pathname === '/api/admin/metrics/courses'
                    && u.searchParams.get('page') === String(pageIndex) && u.searchParams.get('size') === '20';
            });
            const responsePromise = page.waitForResponse(async response => response.request() === await dispatched);
            if (pageIndex === displayedPage) await page.getByRole('button', { name: 'Refresh', exact: true }).click();
            else await metrics.getByRole('button', { name: `Go to page ${pageIndex + 1}`, exact: true }).click();
            const result = await assertMetricsPage(await responsePromise, pageIndex);
            pageLimit ??= result.totalPages;
            displayedPage = pageIndex;
            const found = result.content.find((row: { title: string }) => row.title === title);
            if (found) {
                await expect(metrics.getByRole('button', { name: title, exact: true })).toBeVisible();
                return pageIndex;
            }
            expect(pageIndex + 1, `Course ${title} must be reachable through the bounded server pages`).toBeLessThan(Math.min(pageLimit!, result.totalPages));
            pageIndex++;
        }
    };
    expect(await findCourse('E2E Hidden Course')).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'E2E Hidden Course', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Mastery distribution by skill', exact: true })).toBeVisible();
    await expect(page.getByText('No skills in this course.', { exact: true })).toBeVisible();
    await expect(page.getByText('— · No joined learners', { exact: true }).first()).toBeVisible();
    await findCourse(courseTitle);
    await metrics.getByRole('button', { name: courseTitle, exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Mastery distribution by skill', exact: true })).toBeVisible();
    await expect(page.getByRole('listitem', { name: 'FE23 evidence skill: Unknown 1, Learning 0, Mastered 0, Weak 0', exact: true })).toBeVisible();
    const navigation = page.getByRole('button', { name: 'Toggle navigation', exact: true });
    if (await navigation.isVisible()) await navigation.click();
    await page.getByRole('link', { name: 'Audit log', exact: true }).filter({ visible: true }).first().click();
    const auditResults = page.getByRole('region', { name: 'Audit results', exact: true });
    const auditRows = auditResults.getByRole('table', { name: 'Audit log', exact: true })
        .or(auditResults.getByRole('list', { name: 'Audit log', exact: true }));
    await expect(auditRows).toBeVisible();
    await page.getByLabel('Search users for Actor', { exact: true }).fill(learner.email);
    await page.getByRole('button', { name: 'Search users', exact: true }).click();
    await expect(page.getByRole('button', { name: `${learner.displayName} · ${learner.email} · ${learnerIdentity.user.id}`, exact: true })).toBeVisible();
    await page.getByLabel('Search users for Actor', { exact: true }).fill(admin.email);
    await page.getByRole('button', { name: 'Search users', exact: true }).click();
    await page.getByRole('button', { name: `${admin.displayName} · ${admin.email} · ${identity.user.id}`, exact: true }).click();
    await page.getByLabel('Target type', { exact: true }).click(); await page.getByRole('option', { name: 'User', exact: true }).click();
    await page.getByLabel('Target UUID', { exact: true }).fill(learnerIdentity.user.id);
    await page.getByLabel('From (UTC)', { exact: true }).fill(days[0]); await page.getByLabel('To (UTC, inclusive)', { exact: true }).fill(days.at(-1)!);
    await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
    await expect(page.getByText('Showing 1–20 of 21 entries', { exact: true })).toBeVisible();
    await page.getByRole('region', { name: 'Audit results', exact: true }).getByRole('button', { name: 'Go to page 2', exact: true }).click();
    await expect(page.getByText('Showing 21 of 21 entries', { exact: true })).toBeVisible();
    await page.getByLabel('Action', { exact: true }).click(); await page.getByRole('option', { name: 'User locked', exact: true }).click();
    await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
    await expect(page.getByText('Showing 1–11 of 11 entries', { exact: true })).toBeVisible();
    await expect(auditRows.getByText('user_locked', { exact: true })).toHaveCount(11);
    await expect(auditRows.getByText(identity.user.id, { exact: true })).toHaveCount(11);
    await expect(auditRows.locator('code').filter({ hasText: /^User/ })).toHaveText(Array(11).fill(`User${learnerIdentity.user.id}`));
});
