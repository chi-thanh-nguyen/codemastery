import { request as playwrightRequest } from '@playwright/test';
import { expect, expectNoPageOverflow, newAccount, registerThroughApi, signIn, target, test } from '../fixtures/auth-fixture';

/** Combined FE20 + IN11 production UI, REST and PostgreSQL. No intercepted requests. */
test('FE20 directory, role authority, lock revocation and unlock against the disposable backend', async ({ page, request }) => {
    test.skip(!target.fixture, 'Creates and changes accounts only in this run’s disposable stack.');
    test.setTimeout(120_000);
    const email = process.env.E2E_ADMIN_USERNAME, password = process.env.E2E_ADMIN_PASSWORD;
    if (!email || !password) throw new Error('Disposable Administrator fixture is missing');
    const administrator = { email, password, displayName: 'E2E User Administrator' }, learner = newAccount('FE20');
    await registerThroughApi(request, learner);
    const api = (path: string) => new URL('/api' + path, target.browserApi).href;
    const isolated = await playwrightRequest.newContext({ ignoreHTTPSErrors: target.fixture && new URL(target.browserApi).protocol === 'https:' && new URL(target.browserApi).hostname === '127.0.0.1' });
    try {
        const signedIn = await isolated.post(api('/auth/login'), { data: { email: learner.email, password: learner.password } });
        expect(signedIn.status()).toBe(200);
        const identity = await signedIn.json(), headers = { Authorization: `Bearer ${identity.accessToken}` };
        const refreshHeaders = { Origin: new URL(target.base).origin };
        // Establish that this context actually carries a usable refresh cookie before revocation.
        expect((await isolated.post(api('/auth/refresh'), { headers: refreshHeaders })).status()).toBe(200);
        // Initial protected Instructor request is refused with the same future bearer.
        expect((await isolated.get(api('/instructor/courses'), { headers })).status()).toBe(403);
        await signIn(page, administrator, 'admin');
        const navigation = page.getByRole('button', { name: 'Toggle navigation', exact: true });
        if (await navigation.isVisible()) await navigation.click();
        await page.getByRole('link', { name: 'Users', exact: true }).click(); await expect(page).toHaveURL(/\/admin\/users$/);
        const search = page.getByRole('searchbox', { name: 'Search users' });
        await search.fill(administrator.email); await expect(page.getByText('Showing 1 of 1 users')).toBeVisible();
        await expect(page.getByRole('button', { name: `Actions for ${administrator.displayName}`, exact: true })).toHaveCount(0);
        await search.fill(learner.email); await expect(page.getByText('Showing 1 of 1 users')).toBeVisible();
        await page.getByRole('button', { name: `View user: ${learner.displayName}`, exact: true }).click();
        const detail = page.getByRole('dialog', { name: 'User details' }); await expect(detail).toContainText(learner.email); await expect(detail).toContainText(identity.user.id);
        await page.getByRole('button', { name: 'Close user details' }).click();
        const action = async (name: string) => { await page.getByRole('button', { name: `Actions for ${learner.displayName}`, exact: true }).click(); await page.getByRole('menuitem', { name, exact: true }).click(); };
        await action('Change role'); await page.getByRole('dialog').getByRole('radio', { name: 'Instructor', exact: true }).check();
        await page.getByRole('dialog').getByRole('button', { name: 'Change role', exact: true }).click(); await expect(page.getByText('Role changed.', { exact: true })).toBeVisible();
        // Role change preserves the session; the next request observes fresh server permissions.
        expect((await isolated.get(api('/instructor/courses'), { headers })).status()).toBe(200);
        await action('Change role'); await page.getByRole('dialog').getByRole('button', { name: 'Change role', exact: true }).click();
        await expect(page.getByText('No change was needed.', { exact: true })).toBeVisible();
        await action('Lock account'); await page.getByRole('dialog').getByRole('button', { name: 'Lock account', exact: true }).click(); await expect(page.getByText('Account locked.', { exact: true })).toBeVisible();
        expect((await isolated.get(api('/instructor/courses'), { headers })).status()).toBe(401);
        await page.getByRole('group', { name: 'Account status' }).getByRole('button', { name: 'Active', exact: true }).click(); await expect(page.getByText('No users match', { exact: true })).toBeVisible();
        await page.getByRole('group', { name: 'Account status' }).getByRole('button', { name: 'Locked', exact: true }).click(); await expect(page.getByText('Showing 1 of 1 users')).toBeVisible();
        await action('Unlock account'); await page.getByRole('dialog').getByRole('button', { name: 'Unlock account', exact: true }).click(); await expect(page.getByText('Account unlocked.', { exact: true })).toBeVisible();
        await expect(page.getByText('No users match', { exact: true })).toBeVisible();
        // Unlock cannot resurrect the bearer or cookie whose session ended during lock.
        expect((await isolated.get(api('/instructor/courses'), { headers })).status()).toBe(401);
        expect((await isolated.post(api('/auth/refresh'), { headers: refreshHeaders })).status()).toBe(401);
        const fresh = await isolated.post(api('/auth/login'), { data: { email: learner.email, password: learner.password } }); expect(fresh.status()).toBe(200);
        expect((await fresh.json()).user.role).toBe('Instructor');
        await expectNoPageOverflow(page);
    } finally { await isolated.dispose(); }
});
