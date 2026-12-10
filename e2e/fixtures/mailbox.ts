/** Synthetic, lifecycle-owned mailbox only. Never print or attach mail bodies/proofs. */
async function mailboxSnapshot(email: string, url: string, after = 0) {
    let origin: URL;
    try { origin = new URL(url); } catch { throw new Error('An isolated loopback mailbox is required before registration'); }
    if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1') throw new Error('An isolated loopback mailbox is required');
    const response = await fetch(new URL('/mailbox', origin), { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, after }), signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('Isolated mailbox refused the request');
    const messages = await response.json();
    if (!Array.isArray(messages) || messages.some(m => !Number.isSafeInteger(m.id) || m.id < 1)) throw new Error('Invalid isolated mailbox');
    return messages as { id: number; subject: string; text: string }[];
}
export async function mailbox(email: string, subject: string, url = process.env.E2E_MAILBOX_URL ?? '', after = 0) {
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
        const messages = await mailboxSnapshot(email, url, after);
        const message = messages.findLast(item => item.id > after && item.subject === subject);
        if (message) return message as { id: number; text: string };
        await new Promise(done => setTimeout(done, 100));
    }
    throw new Error('No email reached the isolated mailbox within the deadline');
}
export async function registrationProof(api: string, email: string, mailboxUrl?: string) {
    // Validate and snapshot the owned mailbox before any side-effecting target request.
    const before = await mailboxSnapshot(email, mailboxUrl ?? process.env.E2E_MAILBOX_URL ?? '');
    const after = Math.max(0, ...before.map(message => message.id));
    const response = await fetch(new URL('/api/auth/registration-email-requests', api), { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }), signal: AbortSignal.timeout(5000) });
    if (response.status !== 202) throw new Error('Registration email request failed');
    const result = await response.json();
    const message = await mailbox(email, 'Verify your CodeMastery email', mailboxUrl, after);
    const code = message.text.match(/code is: ([0-9]{6})/)?.[1];
    if (!code || typeof result.challenge !== 'string') throw new Error('Invalid isolated verification email');
    return { challenge: result.challenge as string, code };
}
