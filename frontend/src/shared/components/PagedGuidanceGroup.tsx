import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { GuidanceNavigation, GuidanceStack, GuidanceViewport, type GuidanceEntryData } from './GuidanceStack';
import { LoadingView } from './StatusViews';
import { ApiError, cancelled, type PagedReadOptions } from '../types/apiTypes';

export interface GuidancePage<T> { content: T[]; totalPages: number; page?: number; size?: number; totalElements?: number }

interface SequenceProps {
    title: string;
    entries: GuidanceEntryData[];
    page?: number;
    pages?: number;
    /** Only supplied when resource rows and eligible entries are one-to-one. Same-response metadata. */
    position?: { offset: number; total: number };
    loading?: boolean;
    refreshing?: boolean;
    actionsUnavailable?: boolean;
    error?: string | null;
    onRetry?: () => void;
    previous?: () => void;
    next?: () => void;
    emptyText?: string;
    headingLevel?: 'h2' | 'h3';
    children?: ReactNode;
}

/** One ordered resource group, with local selection and owner-supplied page-boundary reads. */
export function GuidanceSequence({ title, entries, page = 0, pages = 1, position, loading, refreshing, actionsUnavailable, error, onRetry, previous, next,
    emptyText = 'No items to show.', headingLevel = 'h3', children }: SequenceProps) {
    const [selection, select] = useState<{ page: number; id?: string; edge?: 'last'; boundary?: boolean }>({ page });
    const index = selection.page === page ? Math.max(0, entries.findIndex(item => item.id === selection.id)) : 0;
    // An unresolved boundary follows bounds recovery until an eligible entry arrives.
    const selected = selection.page !== page && selection.edge === 'last' ? entries.length - 1 : index;
    const current = entries[Math.max(0, selected)];
    const currentId = current?.id;
    useLayoutEffect(() => {
        if (!loading && !error && currentId !== undefined && (selection.page !== page || selection.id !== currentId || selection.boundary && !refreshing)) {
            select({ page, id: currentId, ...(selection.boundary && refreshing ? { edge: selection.edge, boundary: true } : {}) });
        }
    }, [loading, refreshing, error, currentId, page, selection]);
    const contentId = useId();
    const heading = useRef<HTMLHeadingElement>(null), pager = useRef<HTMLElement>(null), retry = useRef<HTMLButtonElement>(null);
    const focusOwner = useRef<HTMLElement | null>(null), removingOwner = useRef<HTMLElement | null>(null);
    const boundaryPending = useRef(false);
    const pagerRef = useCallback((node: HTMLElement | null) => {
        if (!node && pager.current?.contains(focusOwner.current)) removingOwner.current = focusOwner.current;
        if (node?.contains(removingOwner.current)) removingOwner.current = null;
        pager.current = node;
    }, []);
    const retryRef = useCallback((node: HTMLButtonElement | null) => {
        if (!node && retry.current === focusOwner.current) removingOwner.current = focusOwner.current;
        if (node && node === removingOwner.current) removingOwner.current = null;
        retry.current = node;
    }, []);
    useLayoutEffect(() => {
        boundaryPending.current = false;
    }, [page, entries, loading, error]);
    useLayoutEffect(() => {
        const relinquish = (event: Event) => {
            if (!focusOwner.current?.contains(event.target as Node)) focusOwner.current = null;
        };
        const relinquishBlur = (event: FocusEvent) => {
            if (event.target === focusOwner.current && focusOwner.current?.isConnected
                && removingOwner.current !== focusOwner.current) focusOwner.current = null;
        };
        const relinquishWindow = () => { focusOwner.current = null; };
        document.addEventListener('focusin', relinquish);
        document.addEventListener('pointerdown', relinquish, true);
        document.addEventListener('focusout', relinquishBlur, true);
        window.addEventListener('blur', relinquishWindow);
        return () => {
            document.removeEventListener('focusin', relinquish);
            document.removeEventListener('pointerdown', relinquish, true);
            document.removeEventListener('focusout', relinquishBlur, true);
            window.removeEventListener('blur', relinquishWindow);
        };
    }, []);
    useLayoutEffect(() => {
        const owner = focusOwner.current;
        removingOwner.current = null;
        if (owner && !owner.isConnected) {
            focusOwner.current = null;
            if (document.hasFocus() && document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
        }
    });
    const move = (direction: -1 | 1) => {
        if (boundaryPending.current || loading && !(direction < 0 && previous)) return;
        const target = selected + direction;
        if (!loading && !error && current && target >= 0 && target < entries.length) { select({ page, id: entries[target].id }); return; }
        const read = direction < 0 ? previous : !error ? next : undefined;
        if (!read) return;
        boundaryPending.current = true;
        select({ page, id: currentId, edge: direction < 0 ? 'last' : undefined, boundary: true });
        read();
    };
    const hasPrevious = !!previous || !loading && !error && !!current && selected > 0;
    const hasNext = !loading && !error && (!!next || !!current && selected + 1 < entries.length);
    const status = loading ? 'Loading entries…' : error ? 'Entries could not be loaded.' : current
        ? position ? `${position.offset + selected + 1} of ${position.total}`
            : pages <= 1 && page === 0 ? `${selected + 1} of ${entries.length}` : 'Browse items'
        : pages > 1 ? 'No eligible items' : emptyText;
    const empty = pages > 1 ? 'No eligible items here. Keep browsing.' : emptyText;
    return <Box component="section" aria-label={title} sx={{ mt: headingLevel === 'h2' ? 0 : 3 }} onFocusCapture={event => {
        const target = event.target as HTMLElement;
        focusOwner.current = pager.current?.contains(target) || retry.current === target ? target : null;
    }}>
        <Typography ref={heading} tabIndex={-1} component={headingLevel} variant={headingLevel === 'h2' ? 'h2' : 'h4'} sx={{ mb: headingLevel === 'h2' ? 3 : 2, overflowWrap: 'anywhere' }}>{title}</Typography>
        <Box id={contentId} aria-busy={!!loading} aria-live={!position && pages > 1 ? 'polite' : undefined} aria-atomic={!position && pages > 1 ? true : undefined} data-guidance-page={page} data-guidance-selected={current?.id}>
            <GuidanceViewport reserve={pages > 1 || page > 0 || entries.length > 1}><GuidanceStack entries={current ? [actionsUnavailable ? { ...current, action: undefined } : current] : []} emptyText={loading
                ? <LoadingView message={`Loading ${title.toLowerCase()}…`} count={1} /> : error
                    ? <Alert severity="warning" action={onRetry && <Button ref={retryRef} onClick={onRetry}>Try again</Button>}>{error}</Alert> : empty} /></GuidanceViewport>
        </Box>
        {(pages > 1 || page > 0 || entries.length > 1) && <GuidanceNavigation navRef={pagerRef} label={`${title} entries`} controls={contentId}
            status={status} previous={hasPrevious ? () => move(-1) : undefined} next={hasNext ? () => move(1) : undefined} />}
        {current && error && <Alert severity="warning" sx={{ mt: 1.5 }} action={onRetry && <Button ref={retryRef} onClick={onRetry}>Try again</Button>}>{error}</Alert>}
        {children}
    </Box>;
}

interface Props<T> {
    identity: string;
    title: string;
    read: (page: number, options: Required<PagedReadOptions>) => Promise<GuidancePage<T>>;
    entry: (row: T) => GuidanceEntryData | null;
    isCurrent?: () => boolean;
    /** Owner guarantees that every row across this resource admits exactly one entry. */
    allRowsEligible?: boolean;
    emptyText?: string;
    headingLevel?: 'h2' | 'h3';
    children?: ReactNode;
}

/** Identity remounts isolate session, route and Course; the feature retains its read and decoder. */
export function PagedGuidanceGroup<T>(props: Props<T>) {
    return <GuidancePages key={props.identity} {...props} />;
}
/** Bounded, instance-owned page reads shared with Home recommendations; feature readers still own admission. */
export function useGuidancePages<P extends GuidancePage<unknown>>({ identity, read, isCurrent }: {
    identity: string;
    read: (page: number, options: Required<PagedReadOptions>) => Promise<P>;
    isCurrent?: () => boolean;
}) {
    type Task = { controller: AbortController; promise: Promise<P> };
    const owner = useMemo(() => ({ cache: new Map<number, P>(), settledPages: new Set<number>(), tasks: new Map<number, Task>(), alive: false, bounds: undefined as number | undefined }), [identity, read, isCurrent]);
    const [selection, setSelection] = useState({ identity, page: 0, revision: 0, resume: false });
    const { page, revision, resume } = selection.identity === identity ? selection : { page: 0, revision: 0, resume: false };
    const key = `${page}|${revision}`;
    const [display, setDisplay] = useState<{ owner: typeof owner; page: number; data: P }>();
    const [result, setResult] = useState<{ owner: typeof owner; key: string; error?: unknown }>();
    const active = isCurrent?.() ?? true;
    const cached = active ? owner.cache.get(page) : undefined;
    const usable = (data: P | undefined) => !!data && (page === 0 || page < data.totalPages);
    const shown = usable(cached) ? { owner, page, data: cached! } : active && display?.owner === owner ? display : undefined;
    const settled = result?.owner === owner && result.key === key;
    const error = active && settled ? result.error : undefined;
    const loading = active && !settled && !usable(cached);
    useLayoutEffect(() => {
        owner.alive = true;
        return () => {
            owner.alive = false;
            for (const task of owner.tasks.values()) task.controller.abort();
            owner.tasks.clear(); owner.cache.clear(); owner.settledPages.clear();
        };
    }, [owner]);
    useLayoutEffect(() => {
        if (!(isCurrent?.() ?? true)) return;
        let foreground = true;
        for (const [index, task] of owner.tasks) if (Math.abs(index - page) > 1) { task.controller.abort(); owner.tasks.delete(index); }
        for (const index of owner.cache.keys()) if (Math.abs(index - page) > 1) { owner.cache.delete(index); owner.settledPages.delete(index); }
        const fetchPage = (index: number): Task => {
            const existing = owner.tasks.get(index);
            if (existing) return existing;
            const controller = new AbortController();
            const valid = () => owner.alive && !controller.signal.aborted && (isCurrent?.() ?? true);
            const task: Task = { controller, promise: Promise.resolve().then(() => {
                if (!valid()) throw cancelled();
                return read(index, { signal: controller.signal, isCurrent: valid });
            }).then(data => {
                if (!valid()) throw cancelled();
                owner.cache.set(index, data);
                return data;
            }).finally(() => { if (owner.tasks.get(index) === task) owner.tasks.delete(index); }) };
            owner.tasks.set(index, task);
            return task;
        };
        const cached = owner.cache.get(page);
        if (cached && (page === 0 || page < cached.totalPages)) {
            setDisplay({ owner, page, data: cached });
            // Only a finished activation can resume without a read; an interrupted revalidation remains provisional.
            if (resume && owner.settledPages.has(page)) { setResult({ owner, key }); return; }
        }
        owner.settledPages.delete(page);
        const task = fetchPage(page);
        task.promise.then(data => {
            if (!foreground || !owner.alive || !(isCurrent?.() ?? true)) return;
            owner.bounds = data.totalPages;
            // Neighbours with different bounds belong to another population snapshot.
            for (const [index, prior] of owner.cache) if (index !== page && (prior.totalPages !== data.totalPages
                || prior.totalElements !== data.totalElements || prior.size !== data.size)) { owner.cache.delete(index); owner.settledPages.delete(index); }
            for (const [index, pending] of owner.tasks) if (index >= data.totalPages) {
                pending.controller.abort(); owner.tasks.delete(index);
            }
            if (page > 0 && page >= data.totalPages) {
                owner.cache.delete(page);
                setSelection({ identity, page: Math.max(0, data.totalPages - 1), revision: revision + 1, resume: false });
                return;
            }
            owner.settledPages.add(page);
            setDisplay({ owner, page, data }); setResult({ owner, key });
            // Only a foreground success warms its immediate neighbours; speculative success never crawls onward.
            for (const adjacent of [page - 1, page + 1]) if (adjacent >= 0 && adjacent < data.totalPages && !owner.cache.has(adjacent)) {
                void fetchPage(adjacent).promise.catch(() => { /* speculative failure is retried only on explicit navigation */ });
            }
        }, failure => {
            if (!foreground || !owner.alive || task.controller.signal.aborted || !(isCurrent?.() ?? true)) return;
            owner.cache.delete(page);
            if (failure instanceof ApiError && (failure.status === 403 || failure.status === 404)) {
                owner.cache.clear(); owner.settledPages.clear();
                for (const pending of owner.tasks.values()) pending.controller.abort();
                owner.tasks.clear(); setDisplay(undefined);
            }
            setResult({ owner, key, error: failure });
        });
        return () => {
            foreground = false;
            task.controller.abort();
            if (owner.tasks.get(page) === task) owner.tasks.delete(page);
        };
    }, [owner, page, revision, resume]);
    const choose = (target: number, resume = false) => {
        if (isCurrent?.() ?? true) setSelection({ identity, page: target, revision: revision + 1, resume });
    };
    return { data: shown?.data ?? null, page: shown?.page ?? page, pages: shown?.data.totalPages ?? 0, loading, refreshing: active && !settled && usable(cached), error,
        actionsUnavailable: !!shown && owner.bounds !== undefined && shown.page >= owner.bounds,
        retry: () => choose(page),
        previous: shown && (loading || error) && page !== shown.page ? shown.page < (owner.bounds ?? shown.data.totalPages) ? () => choose(shown.page, true)
            : page > 0 ? () => choose(page - 1) : undefined
            : (shown?.page ?? page) > 0 ? () => choose((shown?.page ?? page) - 1) : undefined,
        next: !loading && !error && shown && shown.page + 1 < shown.data.totalPages ? () => choose(shown.page + 1) : undefined };
}

function GuidancePages<T>({ identity, title, read, entry, isCurrent, allRowsEligible = false, ...presentation }: Props<T>) {
    const resource = useGuidancePages({ identity, read, isCurrent });
    const data = resource.data;
    const entries = data?.content.flatMap(row => entry(row) ?? []) ?? [];
    const position = allRowsEligible && data?.page === resource.page && data.size !== undefined && data.totalElements !== undefined
        && entries.length === data.content.length ? { offset: data.page * data.size, total: data.totalElements } : undefined;
    return <GuidanceSequence {...presentation} title={title} {...resource} entries={entries} position={position}
        error={resource.error ? `Couldn't load ${title.toLowerCase()}.` : null} onRetry={resource.retry} />;
}
