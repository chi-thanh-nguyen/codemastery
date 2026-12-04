import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { GuidanceStack, type GuidanceEntryData } from './GuidanceStack';
import { LoadingView } from './StatusViews';
import type { PagedReadOptions } from '../types/apiTypes';

export interface GuidancePage<T> { content: T[]; totalPages: number }

/**
 * One paged Guidance Stack group over a route-supplied, feature-owned read. A change of `identity`
 * (session generation, location, Course) restarts at page 0; a superseded or cancelled response is
 * discarded; a synchronous reader failure becomes the retryable error state. Reading never mutates.
 */
export function PagedGuidanceGroup<T>({ identity, title, read, entry, isCurrent, emptyText = 'No items to show.', headingLevel = 'h3', children }: {
    identity: string;
    title: string;
    read: (page: number, options: Required<PagedReadOptions>) => Promise<GuidancePage<T>>;
    entry: (row: T) => GuidanceEntryData | null;
    isCurrent?: () => boolean;
    emptyText?: string;
    headingLevel?: 'h2' | 'h3';
    children?: ReactNode;
}) {
    const [selection, setSelection] = useState({ identity, page: 0, revision: 0 });
    const current = selection.identity === identity ? selection : { identity, page: 0, revision: 0 };
    const { page, revision } = current;
    const key = `${identity}|${page}|${revision}`;
    const [state, setState] = useState<{ key: string; rows?: T[]; error?: boolean }>();
    // Page count survives a failed read of the same identity so the pager stays reachable.
    const [paging, setPaging] = useState<{ identity: string; totalPages: number }>();
    useEffect(() => {
        const controller = new AbortController();
        const valid = () => !controller.signal.aborted && (isCurrent?.() ?? true);
        new Promise<GuidancePage<T>>(resolve => resolve(read(page, { signal: controller.signal, isCurrent: valid }))).then(data => {
            if (!valid()) return;
            if (page > 0 && data.totalPages <= page) { setSelection({ identity, page: Math.max(0, data.totalPages - 1), revision }); return; }
            setPaging({ identity, totalPages: data.totalPages });
            setState({ key, rows: data.content });
        }, () => { if (valid()) setState({ key, error: true }); });
        return () => controller.abort();
    }, [key, identity, page, revision, read, isCurrent]);
    const visible = state?.key === key ? state : undefined;
    const totalPages = paging?.identity === identity ? paging.totalPages : 0;
    const go = (target: number) => setSelection({ identity, page: target, revision });
    const entries = visible?.rows?.flatMap(row => entry(row) ?? []) ?? [];
    const label = title.toLowerCase();
    return <Box component="section" aria-label={title} sx={{ mt: 3 }}>
        <Typography component={headingLevel} variant="h4" sx={{ mb: 2 }}>{title}</Typography>
        {!visible ? <LoadingView message={`Loading ${label}…`} count={1} /> : visible.error
            ? <Alert severity="warning" action={<Button onClick={() => setSelection({ identity, page, revision: revision + 1 })}>Try again</Button>}>Couldn't load {label}.</Alert>
            : <GuidanceStack entries={entries} emptyText={emptyText} />}
        {totalPages > 1 && <Box component="nav" aria-label={`${title} pages`} sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', mt: 2 }}>
            <Button aria-disabled={page === 0} onClick={() => { if (page > 0) go(page - 1); }}>Previous</Button>
            <Typography role="status" variant="caption">{!visible ? `Loading page ${page + 1}…` : visible.error ? 'Page could not be loaded.' : `Page ${page + 1} of ${totalPages}`}</Typography>
            <Button aria-disabled={!visible?.rows || page + 1 >= totalPages} onClick={() => { if (visible?.rows && page + 1 < totalPages) go(page + 1); }}>Next</Button>
        </Box>}
        {children}
    </Box>;
}
