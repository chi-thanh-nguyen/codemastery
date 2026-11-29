import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { Page } from '../../../../layouts/DashboardLayout';
import { PageHeader, SearchPill } from '../../../../shared/components/PageHeader';
import { PaginationBar, TableToolbar } from '../../../../shared/components/DataTable';
import { SegmentedControl } from '../../../../shared/components/ViewRail';
import { ConfirmDialog } from '../../../../shared/components/ConfirmDialog';
import { ErrorView, SystemStateView } from '../../../../shared/components/StatusViews';
import { AdminCourseTable } from '../components/AdminCourseTable';
import { useAdminCourses } from '../hooks/useAdminCourses';
import type { PublicationFilter } from '../hooks/useAdminCourses';
import type { AdminCourseRow } from '../types/adminCourseTypes';

const consequences = 'Learners will no longer see this course. Only its instructor can publish it again.';
interface ScreenProps {
    rows: AdminCourseRow[]; query: string; status: PublicationFilter; onSearch: (query: string) => void; onFilter: (status: PublicationFilter) => void;
    target: AdminCourseRow | null; onHide: (row: AdminCourseRow) => void; onCancel: () => void; onConfirm: () => void;
    busy?: boolean; loading?: boolean; notice?: ReactNode; error?: ReactNode; footer?: ReactNode; total?: number;
}
/** S24 presentation shared with the isolated preview; it never chooses a transport or filters server rows. */
function AdminCoursesScreen({ rows, query, status, onSearch, onFilter, target, onHide, onCancel, onConfirm, busy = false, loading = false, notice, error, footer, total }: ScreenProps) {
    const [draft, setDraft] = useState(query);
    const search = useRef<HTMLDivElement>(null);
    return <Page>
        <PageHeader title="Courses" subtitle="All courses on the platform and their publication state." />
        {notice}
        <TableToolbar count={total === undefined ? undefined : `${total} ${total === 1 ? 'course' : 'courses'}`}>
            <Box component="form" role="search" aria-label="Course search" onSubmit={event => { event.preventDefault(); onSearch(draft); }} sx={{ display: 'flex', flex: '1 1 280px', gap: 1.5, alignItems: 'center', minWidth: 0 }}>
                <Box ref={search} sx={{ flex: '1 1 240px', maxWidth: 360, minWidth: 0 }}>
                    <SearchPill label="Search courses" value={draft} onChange={setDraft} onClear={() => { setDraft(''); onSearch(''); }} />
                </Box>
                <Button type="submit" variant="outlined">Search</Button>
            </Box>
            <SegmentedControl label="Publication" value={status} onChange={onFilter} options={[{ value: 'all', label: 'All' }, { value: 'published', label: 'Published' }, { value: 'hidden', label: 'Hidden' }]} />
        </TableToolbar>
        {error ?? <AdminCourseTable rows={rows} onHide={onHide} loading={loading} busy={busy} filtered={query !== '' || status !== 'all'} footer={footer} />}
        <ConfirmDialog open={!!target} isDestructive title={`Hide ${target?.title ?? 'course'}?`} message={consequences}
            confirmLabel="Hide course" busy={busy} cancelDisabled={busy}
            onExited={() => { requestAnimationFrame(() => {
                // Wait for MUI to remove the exited portal. WebKit clears its focus at removal.
                if (document.activeElement === document.body && search.current?.isConnected) search.current.querySelector('input')?.focus();
            }); }} onCancel={onCancel} onConfirm={onConfirm}>
            {busy && <Typography role="status" sx={{ mt: 2 }}>Hiding course…</Typography>}
        </ConfirmDialog>
    </Page>;
}

/** Production FE21: mounted only after the Administrator route guard and keyed by session generation. */
export function ProductionAdminCoursesPage() {
    const courses = useAdminCourses();
    const row = (course: NonNullable<typeof courses.data>['content'][number]): AdminCourseRow => ({ id: course.courseId, title: course.title, instructorName: course.instructorDisplayName, publication: course.publicationStatus });
    if (courses.denied) return <Page><SystemStateView icon="lock" title="You don't have access to this page" message="Your account no longer has permission to manage courses. Reload CodeMastery or sign in again to update your menus." /></Page>;
    const data = courses.data;
    return <AdminCoursesScreen rows={data?.content.map(row) ?? []} query={courses.criteria.query} status={courses.criteria.publicationStatus}
        onSearch={courses.search} onFilter={courses.filter} loading={courses.loading} busy={courses.busy} total={data?.totalElements}
        target={courses.target ? row(courses.target) : null} onHide={course => courses.select(course.id)} onCancel={courses.cancel} onConfirm={() => void courses.confirmHide()}
        notice={courses.notice && <Alert severity={courses.notice.severity} role={courses.notice.severity === 'error' ? 'alert' : 'status'} sx={{ mb: 3 }}>{courses.notice.message}</Alert>}
        error={courses.error && <Box role="alert"><ErrorView title="Courses could not be loaded" message={courses.error.status === 400 || courses.error.kind === 'validation' ? 'Check your search and publication filter, then try again.' : courses.error.kind === 'protocol' ? 'The course response could not be verified. Try again.' : 'Check your connection and try again. Only refreshed courses can be managed.'} onRetry={courses.reload} /></Box>}
        footer={data && <PaginationBar page={data.page} totalPages={data.totalPages} totalItems={data.totalElements} pageSize={data.size} itemsOnPage={data.content.length} onChange={courses.setPage} noun="courses" nounOne="course" />} />;
}

/** Fixture-only adapter for /preview. Local filtering and sample writes never reach production. */
export function AdminCoursesPage({ courses, onHide, notice }: { courses: AdminCourseRow[]; onHide: (id: string) => void; notice?: ReactNode }) {
    const [query, setQuery] = useState(''), [status, setStatus] = useState<PublicationFilter>('all'), [target, setTarget] = useState<AdminCourseRow | null>(null);
    const rows = courses.filter(course => (status === 'all' || course.publication === status) && course.title.toLowerCase().includes(query.toLowerCase()));
    return <AdminCoursesScreen rows={rows} query={query} status={status} onSearch={setQuery} onFilter={setStatus} total={rows.length} notice={notice}
        target={target} onHide={setTarget} onCancel={() => setTarget(null)} onConfirm={() => { if (target?.publication === 'published') onHide(target.id); setTarget(null); }} />;
}
