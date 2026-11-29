import type { ReactNode } from 'react';
import { Typography } from '@mui/material';
import { DataTable } from '../../../../shared/components/DataTable';
import { EmptyView } from '../../../../shared/components/StatusViews';
import { StatusPill } from '../../../../shared/components/StatusPill';
import { CircleAction } from '../../../../shared/components/Tile';
import type { AdminCourseRow } from '../types/adminCourseTypes';

export function AdminCourseTable({ rows, onHide, loading = false, busy = false, filtered = false, footer }: {
    rows: AdminCourseRow[]; onHide: (row: AdminCourseRow) => void; loading?: boolean; busy?: boolean; filtered?: boolean; footer?: ReactNode;
}) {
    return <DataTable label="Courses" rows={rows} getRowId={row => row.id} loading={loading} footer={footer}
        empty={<EmptyView icon="catalogue" title={filtered ? 'No courses match' : 'No courses yet'} message={filtered ? 'Try another search or publication filter.' : 'Courses will appear here when instructors create them.'} />}
        columns={[
            { key: 'title', header: 'Title', primary: true, render: row => <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{row.title}</Typography> },
            { key: 'instructor', header: 'Instructor', render: row => row.instructorName ?? 'Name unavailable' },
            { key: 'publication', header: 'Publication', render: row => row.publication === 'published' ? <StatusPill size="tag" tone="mint" icon="eye">Published</StatusPill> : <StatusPill size="tag" tone="neutral" icon="eye-off">Hidden</StatusPill> },
        ]}
        actions={row => row.publication === 'published' ? <CircleAction label={`Hide course: ${row.title}`} icon="eye-off" disabled={busy} onClick={() => onHide(row)} /> : null} />;
}
