import { useEffect, useState } from 'react';
import { listCourseMetrics, readCourseMetrics } from '../api/reportingApi';
import { useReportingAccess, useReportingRead } from './useReportingRead';

export function useReportingMetrics(pageSize = 20) {
    const access = useReportingAccess();
    const [selection, setSelection] = useState({ owner: access.owner, page: 0, courseId: '' as string | null, revision: 0 });
    const criteria = selection.owner === access.owner ? selection : { owner: access.owner, page: 0, courseId: '' as string | null, revision: 0 };
    const [detailRevision, setDetailRevision] = useState(0);
    const list = useReportingRead(access, JSON.stringify([criteria.page, criteria.revision, pageSize]), options => listCourseMetrics(criteria.page, pageSize, options));
    const courses = list.data?.content ?? [];
    // A page/refresh hides the old selection synchronously; only a current row can own detail.
    const selectedCourseId = criteria.courseId === null ? '' : courses.some(row => row.courseId === criteria.courseId) ? criteria.courseId : '';
    const detail = useReportingRead(access, JSON.stringify([selectedCourseId, criteria.revision, detailRevision]), options => readCourseMetrics(selectedCourseId, options), !!selectedCourseId);
    const change = (patch: Partial<typeof criteria>) => { if (access.isCurrent()) setSelection({ ...criteria, ...patch }); };
    useEffect(() => {
        if (!list.data) return;
        const missingCourse = !!criteria.courseId && !courses.some(row => row.courseId === criteria.courseId);
        const page = criteria.page > 0 && criteria.page >= list.data.totalPages ? Math.max(0, list.data.totalPages - 1) : criteria.page;
        // Apply both corrections together: a page repair must not restore the old selection.
        if (missingCourse || page !== criteria.page) change({ page, courseId: missingCourse ? null : criteria.courseId });
    }, [list.data]);
    return { ...list, owner: access.owner, page: criteria.page, courses, detail, selectedCourseId, denied: access.denied, admitted: access.admitted,
        loadPage: (page: number) => change({ page, courseId: null }),
        selectCourseDetail: (courseId: string) => { if (courses.some(row => row.courseId === courseId)) change({ courseId }); },
        clearDetail: () => change({ courseId: null }),
        refresh: () => change({ revision: criteria.revision + 1 }),
        retryDetail: () => { if (access.isCurrent()) setDetailRevision(value => value + 1); },
    };
}
