import { act as reactAct } from 'react';

export interface TestActScope {
    signal: AbortSignal;
    closed: boolean;
    pending: Set<Promise<unknown>>;
    timers: Set<() => void>;
    finished?: boolean;
    teardownError?: unknown;
}

/** Each suite supplies its own scope; this module owns no roots, globals or mutable state. */
export function createTestActHarness(current: () => TestActScope) {
    const admitTestScope = () => {
        if (current() && !current().finished) throw new Error('The previous test scope has not finished cleanup.');
    };
    const requireTestScope = (scope: TestActScope) => {
        if (scope.closed || scope.signal.aborted || scope !== current()) throw new Error('The test scope has ended.');
    };
    const drainTestScope = async (scope: TestActScope, budget = 1000) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
            await Promise.race([
                Promise.allSettled([...scope.pending]),
                new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Test act work did not settle; this file cannot admit another test scope.')), budget); }),
            ]);
        } finally { clearTimeout(timer); }
    };
    const act = async (action: () => unknown | Promise<unknown>) => {
        const scope = current(); requireTestScope(scope);
        const pending = Promise.resolve(reactAct(action)); scope.pending.add(pending);
        try { await pending; requireTestScope(scope); } finally { scope.pending.delete(pending); }
    };
    const pause = (milliseconds: number) => act(async () => {
        const scope = current();
        await new Promise<void>(resolve => {
            const finish = () => { clearTimeout(timer); scope.signal.removeEventListener('abort', finish); scope.timers.delete(finish); resolve(); };
            const timer = setTimeout(finish, milliseconds);
            scope.timers.add(finish); scope.signal.addEventListener('abort', finish, { once: true });
        });
    });
    const finishTestScope = async (cleanup: () => Promise<void>, budget = 1000) => {
        const scope = current();
        if (scope.closed) throw scope.teardownError ?? new Error('The previous test scope has not finished cleanup.');
        scope.closed = true;
        try {
            for (const finish of [...scope.timers]) finish();
            // Quarantine on failure: unfinished promises are not canceled by this deadline.
            await drainTestScope(scope, budget);
            await cleanup();
            scope.finished = true;
        } catch (error) { scope.teardownError = error; throw error; }
    };
    return { act, pause, admitTestScope, drainTestScope, finishTestScope };
}
