import { test, expect, newAccount, target, gotoAfterRestore, signIn } from '../fixtures/auth-fixture';
import { mailbox, registrationProof } from '../fixtures/mailbox';

// Proofs are read through Node and never attached to traces, screenshots or reports.
test.use({ trace: 'off', screenshot: 'off' });
test.beforeEach(() => test.skip(!target.fixture, 'Requires the lifecycle-owned SMTP mailbox; external targets receive no mail.'));
test('accepts the same newly registered account with different device clocks', async ({ browser, request }) => {
    const account = newAccount('Clock');
    const proof = await registrationProof(target.api, account.email);
    expect((await request.post(new URL('/api/auth/register', target.api).href, { data: { ...account, ...proof } })).status()).toBe(201);
    for (const offsetMs of [0, -7_200_000, 7_200_000]) {
        const ownedHttps = new URL(target.base).protocol === 'https:' && new URL(target.base).hostname === '127.0.0.1';
        const device = test.info().project.use;
        const context = await browser.newContext({ ignoreHTTPSErrors: ownedHttps, viewport: device.viewport,
            isMobile: device.isMobile, hasTouch: device.hasTouch, userAgent: device.userAgent,
            deviceScaleFactor: device.deviceScaleFactor });
        try {
            await context.addInitScript(offset => {
                const wallTime = Date.now.bind(Date);
                Date.now = () => wallTime() + offset;
            }, offsetMs);
            const page = await context.newPage();
            await gotoAfterRestore(page, '/login');
            await page.locator('#login-email').fill(account.email);
            await page.locator('#login-password').fill(account.password);
            const response = page.waitForResponse(r => new URL(r.url()).pathname === '/api/auth/login');
            const protectedAccess = page.waitForResponse(r => ['/api/me/courses', '/api/me/course-progress'].includes(new URL(r.url()).pathname));
            await page.getByRole('button', { name: 'Sign in', exact: true }).click();
            const result = await response;
            expect(result.status()).toBe(200);
            test.info().annotations.push({ type: 'clock-evidence', description: JSON.stringify({ offsetMs, loginStatus: result.status() }) });
            await expect(page, `valid server login with device offset ${offsetMs}`).toHaveURL(new RegExp('/home$'));
            expect((await protectedAccess).status()).toBe(200);
            // Change the clock after installation and navigate without reloading the provider.
            // Real protected reads must remain admitted in both directions.
            for (const jump of [-7_200_000, 14_400_000]) {
                await page.evaluate(delta => {
                    const wallTime = Date.now.bind(Date);
                    Date.now = () => wallTime() + delta;
                }, jump);
                await page.getByRole('button', { name: /^Account menu,/ }).click();
                await page.getByRole('menuitem', { name: 'Profile', exact: true }).click();
                await expect(page).toHaveURL(new RegExp('/profile$'));
                const read = page.waitForResponse(r => ['/api/me/courses', '/api/me/course-progress'].includes(new URL(r.url()).pathname));
                await page.getByRole('link', { name: 'CodeMastery home', exact: true }).click();
                await expect(page).toHaveURL(new RegExp('/home$'));
                expect((await read).status()).toBe(200);
            }
            const restoredAccess = page.waitForResponse(r => ['/api/me/courses', '/api/me/course-progress'].includes(new URL(r.url()).pathname));
            await page.reload();
            await expect(page, `cookie restore with device offset ${offsetMs}`).toHaveURL(new RegExp('/home$'));
            expect((await restoredAccess).status()).toBe(200);
        } finally { await context.close(); }
    }
});
test('verifies mailbox ownership before account creation through the form', async ({ page }, info) => {
    const account = newAccount('Email');
    await gotoAfterRestore(page, '/register');
    await page.locator('#register-displayName').fill(account.displayName);
    await page.locator('#register-email').fill(account.email);
    await page.locator('#register-password').fill(account.password);
    await page.locator('#register-confirm').fill(account.password);
    await page.getByRole('button', { name: 'Send verification code', exact: true }).click();
    await expect(page.getByLabel('Verification code')).toBeFocused();
    for (const preference of ['Light', 'Dark', 'System']) {
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.getByRole('button', { name: /^Theme:/ }).click();
        await page.getByRole('menuitemradio', { name: preference, exact: true }).click();
        await expect(page.getByRole('menuitemradio', { name: preference, exact: true })).toHaveAttribute('aria-checked', 'true');
        await page.keyboard.press('Escape');
        const size = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
        expect(size.scroll).toBeLessThanOrEqual(size.client);
        await page.screenshot({ path: info.outputPath(`otp-${preference.toLowerCase()}.png`) });
    }
    const message = await mailbox(account.email, 'Verify your CodeMastery email');
    const code = message.text.match(/code is: ([0-9]{6})/)?.[1];
    if (!code) throw new Error('No code in isolated mailbox');
    await page.getByLabel('Verification code').fill(code);
    await page.getByRole('button', { name: 'Verify and create account', exact: true }).click();
    await expect(page.getByText('Account created. Sign in to continue.')).toBeVisible();
    await signIn(page, account);
});

test('follows the mailbox reset link over isolated HTTPS and consumes it once', async ({ page, request }) => {
    expect(new URL(target.base).protocol, 'run this focused suite with E2E_EMAIL_HTTPS=true').toBe('https:');
    const account = newAccount('Recovery');
    const proof = await registrationProof(target.api, account.email);
    expect((await request.post(new URL('/api/auth/register', target.api).href, { data: { ...account, ...proof } })).status()).toBe(201);
    await gotoAfterRestore(page, '/forgot-password');
    await page.getByLabel('Email address').fill(account.email);
    await page.getByRole('button', { name: 'Send reset link', exact: true }).click();
    const message = await mailbox(account.email, 'Reset your CodeMastery password');
    const link = message.text.match(/https:\/\/[^\s]+\/reset-password#token=[A-Za-z0-9_-]{43}/)?.[0];
    if (!link || new URL(link).origin !== new URL(target.base).origin) throw new Error('Reset origin does not match the owned HTTPS fixture');
    const token = new URL(link).hash.slice('#token='.length);
    await page.goto(link);
    await expect(page).toHaveURL(new URL('/reset-password', target.base).href);
    expect(await page.content()).not.toContain(token);
    const replacement = 'new-isolated-email-password-123';
    await page.getByLabel(/^New password/).fill(replacement);
    await page.getByLabel(/^Confirm new password/).fill(replacement);
    await page.getByRole('button', { name: 'Reset password', exact: true }).click();
    await expect(page.getByText('Password reset. Sign in with your new password.')).toBeVisible();
    const replay = await request.post(new URL('/api/auth/password-resets', target.api).href,
        { data: { token, password: 'another-isolated-password-123' } });
    expect(replay.status()).toBe(400);
    await signIn(page, { ...account, password: replacement });
    expect(await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }))).toEqual({ local: 0, session: 0 });
});
