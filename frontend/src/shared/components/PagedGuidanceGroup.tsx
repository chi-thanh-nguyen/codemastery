import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode, Ref } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { GuidanceStack, type GuidanceEntryData } from './GuidanceStack';
import { LoadingView } from './StatusViews';
import type { PagedReadOptions } from '../types/apiTypes';
import { roles } from '../../app/theme/theme';

export interface GuidancePage<T> { content: T[]; totalPages: number }

/** Resource paging is separate from the card's local Item controls and performs only owner reads. */
export function GuidancePager({ label, page, pages, loading, error, previous, next, navRef,
    previousLabel = 'Previous page', nextLabel = 'Next page', emptyText = 'No pages to show.' }: {
    label: string; page: number; pages: number; loading?: boolean; error?: boolean;
    previous?: () => void; next?: () => void; navRef?: Ref<HTMLElement>;
    previousLabel?: string; nextLabel?: string; emptyText?: string;
}) {
    return <Box ref={navRef} component="nav" aria-label={label} sx={{ mt: 2, pt: 1.5, borderTop: `1px solid ${roles.line.hairline}`,
        display: 'flex', flexWrap: 'wrap', gap: .5, alignItems: 'center', justifyContent: 'space-between',
        '& [aria-disabled="true"]': { color: 'text.disabled' } }}>
        <Typography role="status" variant="caption" sx={{ flexBasis: '100%', mb: .5, fontVariantNumeric: 'tabular-nums' }}>{loading ? `Loading page ${page + 1}…`
            : error ? `Page ${page + 1} could not be loaded.` : pages === 0 ? emptyText : `Page ${page + 1} of ${pages}`}</Typography>
        <Button aria-label={previousLabel} aria-disabled={!previous} onClick={previous} sx={{ minHeight: 44 }}>Previous page</Button>
        <Button aria-label={nextLabel} aria-disabled={!next} onClick={next} sx={{ minHeight: 44 }}>Next page</Button>
    </Box>;
}

/**
 * One paged Guidance Stack group over a route-supplied, feature-owned read. A change of `identity`
 * (session generation, location, Course) restarts at page 0; a superseded or cancelled response is
 * discarded; a synchronous reader failure becomes the retryable error state. Reading never mutates.
 */
interface Props<T> {
    identity: string;
    title: string;
    read: (page: number, options: Required<PagedReadOptions>) => Promise<GuidancePage<T>>;
    entry: (row: T) => GuidanceEntryData | null;
    isCurrent?: () => boolean;
    emptyText?: string;
    headingLevel?: 'h2' | 'h3';
    children?: ReactNode;
}

export function PagedGuidanceGroup<T>(props: Props<T>) {
    return <GuidancePages key={props.identity} {...props} />;
}

function GuidancePages<T>({ identity, title, read, entry, isCurrent, emptyText = 'No items to show.', headingLevel = 'h3', children }: Props<T>) {
    const [selection, setSelection] = useState({ page: 0, revision: 0 });
    const { page, revision } = selection;
    const heading = useRef<HTMLHeadingElement>(null);
    const pager = useRef<HTMLElement>(null);
    const retry = useRef<HTMLButtonElement>(null);
    const focusOwner = useRef<HTMLElement | null>(null);
    const removingOwner = useRef<HTMLElement | null>(null);
    // Ref detach precedes host removal. Chromium may blur a still-connected node during removal.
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
    const key = `${identity}|${page}|${revision}`;
    const [state, setState] = useState<{ key: string; rows?: T[]; error?: boolean }>();
    // Page count survives a failed read of the same identity so the pager stays reachable.
    const [paging, setPaging] = useState<{ identity: string; totalPages: number }>();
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
    // Invalidate the prior committed request before another component's layout work can use it.
    useLayoutEffect(() => {
        const controller = new AbortController();
        const valid = () => !controller.signal.aborted && (isCurrent?.() ?? true);
        new Promise<GuidancePage<T>>(resolve => resolve(read(page, { signal: controller.signal, isCurrent: valid }))).then(data => {
            if (!valid()) return;
            if (page > 0 && data.totalPages <= page) { setSelection({ page: Math.max(0, data.totalPages - 1), revision }); return; }
            setPaging({ identity, totalPages: data.totalPages });
            setState({ key, rows: data.content });
        }, () => { if (valid()) setState({ key, error: true }); });
        return () => controller.abort();
    }, [key, identity, page, revision, read, isCurrent]);
    useLayoutEffect(() => {
        const owner = focusOwner.current;
        removingOwner.current = null;
        if (owner && !owner.isConnected) {
            focusOwner.current = null;
            if (document.hasFocus() && document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
        }
    });
    const visible = state?.key === key ? state : undefined;
    const totalPages = paging?.identity === identity ? paging.totalPages : 0;
    const go = (target: number) => setSelection({ page: target, revision });
    const entries = visible?.rows?.flatMap(row => entry(row) ?? []) ?? [];
    const label = title.toLowerCase();
    return <Box component="section" aria-label={title} sx={{ mt: 3 }} onFocusCapture={event => {
        const target = event.target as HTMLElement;
        focusOwner.current = pager.current?.contains(target) || retry.current === target ? target : null;
    }}>
        <Typography ref={heading} tabIndex={-1} component={headingLevel} variant="h4" sx={{ mb: 2 }}>{title}</Typography>
        {!visible ? <LoadingView message={`Loading ${label}…`} count={1} /> : visible.error
            ? <Alert severity="warning" action={<Button ref={retryRef} onClick={() => {
                setSelection({ page, revision: revision + 1 });
            }}>Try again</Button>}>Couldn't load {label}.</Alert>
            : <GuidanceStack entries={entries} emptyText={emptyText} />}
        {totalPages > 1 && <GuidancePager navRef={pagerRef} label={`${title} pages`} page={page} pages={totalPages}
            loading={!visible} error={visible?.error} previous={page > 0 ? () => go(page - 1) : undefined}
            next={visible?.rows && page + 1 < totalPages ? () => go(page + 1) : undefined} />}
        {children}
    </Box>;
}
