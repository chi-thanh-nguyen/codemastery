import { useState } from 'react';
import type { ReactNode } from 'react';
import type { PageResponse } from '../../../../shared/types/apiTypes';
import { Box, Typography } from '@mui/material';
import { DataTable, PaginationBar } from '../../../../shared/components/DataTable';
import { EmptyView } from '../../../../shared/components/StatusViews';
import type { AuditEntry } from '../types/reportingTypes';
import { auditActions, isAuditTimestamp } from '../api/reportingApi';
import type { AuditActionCode } from '../types/reportingTypes';
import { codeFontStack } from '../../../../app/theme/theme';

/** Break at the RFC 3339 date/time boundary without changing precision or offset. */
export function auditTimeParts(value: string): { date: string; time: string } | null {
    if (!isAuditTimestamp(value)) return null;
    const separator = value.search(/t/i);
    return { date: value.slice(0, separator), time: value.slice(separator) };
}
function AuditTime({ row }: { row: AuditEntry }) {
    const parts = auditTimeParts(row.atLabel);
    return <Box component="time" dateTime={row.atSort}>
        {parts ? <><Box component="span" sx={{ display: 'block', whiteSpace: 'nowrap' }}>{parts.date}</Box>
            <Box component="span" sx={{ display: 'block', whiteSpace: 'nowrap' }}>{parts.time}</Box></> : row.atLabel}
    </Box>;
}

export function AuditLogTable({ rows, page, pageSize, total, totalPages, onPage, footer, pending }: { rows: AuditEntry[]; page: number; pageSize: number; total: number; totalPages?: number; onPage: (page: number) => void; footer?: ReactNode; pending?: ReactNode }) {
    return <>{pending ?? <DataTable label="Audit log" rows={rows} getRowId={(row) => row.id}
        empty={<EmptyView icon="audit" title="No entries match these filters" message="Try a different actor, action or date range." />}
        columns={[
            { key: 'time', header: 'Time', primary: true, width: 170, render: (row) => <AuditTime row={row} /> },
            { key: 'actor', header: 'Actor', render: (row) => <Box><Typography sx={{ fontWeight: 600 }}>{row.actor}</Typography>{row.actorId && <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>{row.actorId}</Typography>}</Box> },
            { key: 'action', header: 'Action', render: (row) => <Box><Typography>{Object.hasOwn(auditActions, row.action) ? auditActions[row.action as AuditActionCode] : row.action}</Typography><Box component="code" sx={{ fontFamily: codeFontStack, fontSize: '0.875rem' }}>{row.action}</Box></Box> },
            { key: 'target', header: 'Target', render: (row) => <Box component="code" sx={{ fontFamily: codeFontStack, overflowWrap: 'anywhere' }}>{row.targetType}{row.targetType && <br />}{row.targetReference ?? row.target}</Box> },
        ]}
        footer={footer === undefined ? <PaginationBar page={page} totalPages={totalPages ?? Math.ceil(total / pageSize)} totalItems={total} pageSize={pageSize} itemsOnPage={rows.length} onChange={onPage} noun="entries" nounOne="entry" /> : undefined} />}{footer}</>;
}


/** Keep controls mounted across same-owner reads, retaining only paging metadata, never rows. */
export function ReportingPagination({ data, page, onPage, noun, nounOne }: {
    data?: PageResponse<unknown>; page: number; onPage: (page: number) => void; noun: string; nounOne?: string;
}) {
    const summary = data ? JSON.stringify({ totalPages: data.totalPages, totalElements: data.totalElements, size: data.size }) : null;
    const [previous, setPrevious] = useState<string | null>(summary);
    if (summary !== null && summary !== previous) setPrevious(summary);
    const meta = summary ?? previous;
    if (!meta) return null;
    const { totalPages, totalElements, size } = JSON.parse(meta) as { totalPages: number; totalElements: number; size: number };
    return <Box aria-busy={!data || undefined} sx={{ py: 1.5 }}>
        <PaginationBar page={page} totalPages={totalPages} totalItems={totalElements} pageSize={size}
            loading={!data} itemsOnPage={data?.content.length ?? 0} onChange={onPage} noun={noun} nounOne={nounOne} />
    </Box>;
}
