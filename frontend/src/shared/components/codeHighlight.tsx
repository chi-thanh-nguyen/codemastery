import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { RootContent } from 'hast';

interface Work { id: number; code: string; language: string; complete: (tree: RootContent[] | null) => void }
const queue = new Set<Work>();
let worker: Worker | undefined, current: Work | undefined, timer: ReturnType<typeof setTimeout> | undefined, sequence = 0;

function stopWorker() {
    clearTimeout(timer); timer = undefined;
    worker?.terminate(); worker = undefined;
}
function finish(tree: RootContent[] | null) {
    const job = current; current = undefined;
    clearTimeout(timer); timer = undefined;
    job?.complete(tree);
    queueMicrotask(startNext);
}
function startNext() {
    if (current) return;
    current = queue.values().next().value;
    if (!current) { stopWorker(); return; }
    queue.delete(current);
    try {
        if (!worker) {
            const instance = new Worker(new URL('./codeHighlight.worker.ts', import.meta.url), { type: 'module' });
            worker = instance;
            instance.onmessage = (event: MessageEvent<{ id: number; tree: RootContent[] | null }>) => {
                if (worker === instance && event.data.id === current?.id) finish(event.data.tree);
            };
            const fail = (event: Event) => { event.preventDefault(); if (worker === instance) { stopWorker(); finish(null); } };
            instance.onerror = fail; instance.onmessageerror = fail;
        }
        // Includes module startup. A stalled grammar is terminated, not awaited on the UI thread.
        timer = setTimeout(() => { stopWorker(); finish(null); }, 1000);
        worker.postMessage({ id: current.id, code: current.code, language: current.language });
    } catch { stopWorker(); finish(null); }
}
function requestHighlight(code: string, language: string, complete: Work['complete']) {
    const job = { id: sequence++, code, language, complete };
    queue.add(job); startNext();
    return () => {
        if (current !== job) { queue.delete(job); return; }
        current = undefined;
        stopWorker();
        // Let sibling cleanups cancel the rest of a departing question before
        // launching another worker. Surviving jobs keep their insertion order.
        queueMicrotask(startNext);
    };
}

/** Accept only source-preserving text/spans; even an invalid worker result cannot inject HTML. */
export function renderCode(code: string, tree: RootContent[] | null): ReactNode {
    try {
        if (!Array.isArray(tree)) return code;
        const text = (node: RootContent): string => node.type === 'text' ? node.value : node.type === 'element' ? node.children.map(text).join('') : '';
        if (tree.map(text).join('') !== code) return code;
        const render = (node: RootContent, index: number): ReactNode => {
            if (node.type === 'text') return node.value;
            if (node.type !== 'element' || node.tagName !== 'span') throw new Error('Unexpected syntax node');
            const names = node.properties.className;
            const className = Array.isArray(names) ? names.filter((value): value is string => typeof value === 'string' && /^[\w-]+$/.test(value)).join(' ') : undefined;
            return <span key={index} className={className}>{node.children.map((child, childIndex) => render(child, childIndex))}</span>;
        };
        return tree.map((node, index) => render(node, index));
    } catch { return code; }
}

/** One cancellable queued job per mounted sample; stale results never replace another source. */
export function HighlightedCode({ code, language }: { code: string; language: string }) {
    const [result, setResult] = useState<{ code: string; language: string; tree: RootContent[] | null }>();
    useEffect(() => requestHighlight(code, language, tree => setResult({ code, language, tree })), [code, language]);
    return result?.code === code && result.language === language ? renderCode(code, result.tree) : code;
}
