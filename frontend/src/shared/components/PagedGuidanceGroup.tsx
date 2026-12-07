import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { GuidanceNavigation, GuidanceStack, GuidanceViewport, type GuidanceEntryData } from './GuidanceStack';
import { LoadingView } from './StatusViews';
import type { PagedReadOptions } from '../types/apiTypes';

export interface GuidancePage<T> { content: T[]; totalPages: number; page?: number; size?: number; totalElements?: number }

interface SequenceProps {
    title: string;
    entries: GuidanceEntryData[];
    page?: number;
    pages?: number;
    /** Only supplied when resource rows and eligible entries are one-to-one. Same-response metadata. */
    position?: { offset: number; total: number };
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
    previous?: () => void;
    next?: () => void;
    emptyText?: string;
    headingLevel?: 'h2' | 'h3';
    children?: ReactNode;
}

/** One ordered resource group, with local selection and owner-supplied page-boundary reads. */
export function GuidanceSequence({ title, entries, page = 0, pages = 1, position, loading, error, onRetry, previous, next,
    emptyText = 'No items to show.', headingLevel = 'h3', children }: SequenceProps) {
    const [selection, select] = useState<{ page: number; id?: string; edge?: 'last' }>({ page });
    const index = selection.page === page ? Math.max(0, entries.findIndex(item => item.id === selection.id)) : 0;
    // An unresolved boundary follows bounds recovery until an eligible entry arrives.
    const selected = selection.id === undefined && selection.edge === 'last' ? entries.length - 1 : index;
    const current = entries[Math.max(0, selected)];
    const currentId = current?.id;
    useLayoutEffect(() => {
        if (!loading && !error && currentId !== undefined && (selection.page !== page || selection.id !== currentId)) {
            select({ page, id: currentId });
        }
    }, [loading, error, currentId, page, selection]);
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
        select({ page: page + direction, edge: direction < 0 ? 'last' : undefined });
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
            <GuidanceViewport reserve={pages > 1 || page > 0 || entries.length > 1}><GuidanceStack entries={!loading && !error && current ? [current] : []} emptyText={loading
                ? <LoadingView message={`Loading ${title.toLowerCase()}…`} count={1} /> : error
                    ? <Alert severity="warning" action={onRetry && <Button ref={retryRef} onClick={onRetry}>Try again</Button>}>{error}</Alert> : empty} /></GuidanceViewport>
        </Box>
        {(pages > 1 || page > 0 || entries.length > 1) && <GuidanceNavigation navRef={pagerRef} label={`${title} entries`} controls={contentId}
            status={status} previous={hasPrevious ? () => move(-1) : undefined} next={hasNext ? () => move(1) : undefined} />}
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
function GuidancePages<T>({ identity, title, read, entry, isCurrent, allRowsEligible = false, ...presentation }: Props<T>) {
    const [selection, setSelection] = useState({ page: 0, revision: 0 });
    const { page, revision } = selection;
    const key = `${identity}|${page}|${revision}`;
    const [state, setState] = useState<{ key: string; reader: typeof read; current: typeof isCurrent; data?: GuidancePage<T>; error?: boolean }>();
    const [totalPages, setTotalPages] = useState(0);
    useLayoutEffect(() => {
        const controller = new AbortController();
        const valid = () => !controller.signal.aborted && (isCurrent?.() ?? true);
        new Promise<GuidancePage<T>>(resolve => resolve(read(page, { signal: controller.signal, isCurrent: valid }))).then(data => {
            if (!valid()) return;
            if (page > 0 && data.totalPages <= page) { setSelection({ page: Math.max(0, data.totalPages - 1), revision }); return; }
            setTotalPages(data.totalPages);
            setState({ key, reader: read, current: isCurrent, data });
        }, () => { if (valid()) setState({ key, reader: read, current: isCurrent, error: true }); });
        return () => controller.abort();
    }, [key, page, revision, read, isCurrent]);
    const visible = state?.key === key && state.reader === read && state.current === isCurrent && (isCurrent?.() ?? true) ? state : undefined;
    const data = visible?.data;
    const entries = data?.content.flatMap(row => entry(row) ?? []) ?? [];
    const position = allRowsEligible && data?.page === page && data.size !== undefined && data.totalElements !== undefined
        && entries.length === data.content.length ? { offset: data.page * data.size, total: data.totalElements } : undefined;
    const go = (target: number) => { if (isCurrent?.() ?? true) setSelection({ page: target, revision }); };
    return <GuidanceSequence {...presentation} title={title} entries={entries} position={position}
        page={page} pages={data?.totalPages ?? totalPages} loading={!visible} error={visible?.error ? `Couldn't load ${title.toLowerCase()}.` : null}
        onRetry={() => { if (isCurrent?.() ?? true) setSelection({ page, revision: revision + 1 }); }}
        previous={page > 0 ? () => go(page - 1) : undefined}
        next={data && page + 1 < data.totalPages ? () => go(page + 1) : undefined} />;
}
