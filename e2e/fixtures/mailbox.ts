/** Synthetic, lifecycle-owned mailbox only. Never print or attach mail bodies/proofs. */
export async function mailbox(email: string, subject: string, url = process.env.E2E_MAILBOX_URL ?? '', after = 0) {
    const origin = new URL(url);
    if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1') throw new Error('An isolated loopback mailbox is required');
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
        const response = await fetch(new URL('/mailbox', origin), { method: 'POST',
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, after }), signal: AbortSignal.timeout(5000) });
        if (!response.ok) throw new Error('Isolated mailbox refused the request');
        const messages = await response.json();
        const message = messages.findLast((item: { subject: string }) => item.subject === subject);
        if (message) return message as { id: number; text: string };
        await new Promise(done => setTimeout(done, 100));
    }
    throw new Error('No email reached the isolated mailbox within the deadline');
}
export async function registrationProof(api: string, email: string, mailboxUrl?: string) {
    const response = await fetch(new URL('/api/auth/registration-email-requests', api), { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }), signal: AbortSignal.timeout(5000) });
    if (response.status !== 202) throw new Error('Registration email request failed');
    const result = await response.json();
    const message = await mailbox(email, 'Verify your CodeMastery email', mailboxUrl);
    const code = message.text.match(/code is: ([0-9]{6})/)?.[1];
    if (!code || typeof result.challenge !== 'string') throw new Error('Invalid isolated verification email');
    return { challenge: result.challenge as string, code };
}
