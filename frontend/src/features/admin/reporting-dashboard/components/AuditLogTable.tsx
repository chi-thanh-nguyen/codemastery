import { Box, Typography } from '@mui/material';
import { DataTable, PaginationBar } from '../../../../shared/components/DataTable';
import { EmptyView } from '../../../../shared/components/StatusViews';
import type { AuditEntry } from '../types/reportingTypes';
import { auditActions } from '../api/reportingApi';
import type { AuditActionCode } from '../types/reportingTypes';
import { codeFontStack } from '../../../../app/theme/theme';

export function AuditLogTable({ rows, page, pageSize, total, totalPages, onPage }: { rows: AuditEntry[]; page: number; pageSize: number; total: number; totalPages?: number; onPage: (page: number) => void }) {
    return <DataTable label="Audit log" rows={rows} getRowId={(row) => row.id}
        empty={<EmptyView icon="audit" title="No entries match these filters" message="Try a different actor, action or date range." />}
        columns={[
            { key: 'time', header: 'Time', primary: true, width: 170, render: (row) => <Box component="time" dateTime={row.atSort}>{row.atLabel}</Box> },
            { key: 'actor', header: 'Actor', render: (row) => <Box><Typography sx={{ fontWeight: 600 }}>{row.actor}</Typography>{row.actorId && <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>{row.actorId}</Typography>}</Box> },
            { key: 'action', header: 'Action', render: (row) => <Box><Typography>{Object.hasOwn(auditActions, row.action) ? auditActions[row.action as AuditActionCode] : row.action}</Typography><Box component="code" sx={{ fontFamily: codeFontStack, fontSize: '0.875rem' }}>{row.action}</Box></Box> },
            { key: 'target', header: 'Target', render: (row) => <Box component="code" sx={{ fontFamily: codeFontStack, overflowWrap: 'anywhere' }}>{row.targetType}{row.targetType && <br />}{row.targetReference ?? row.target}</Box> },
        ]}
        footer={<PaginationBar page={page} totalPages={totalPages ?? Math.ceil(total / pageSize)} totalItems={total} pageSize={pageSize} itemsOnPage={rows.length} onChange={onPage} noun="entries" />} />;
}
