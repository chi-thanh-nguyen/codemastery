/* Shared presentation shape; preview fixture IDs never enter the production client. */
export interface AdminCourseRow { id: string; title: string; instructorName: string | null; publication: 'published' | 'hidden' }

/** CT12-COURSE r2 / CT12-REST r1 wire shapes. */
export interface AdminCourse {
    courseId: string;
    title: string;
    publicationStatus: 'hidden' | 'published';
    instructorId: string;
    instructorDisplayName: string | null;
}
export type AdminCoursePage = import('../../../../shared/types/apiTypes').PageResponse<AdminCourse>;
export interface AdminCoursePublicationWrite { publicationStatus: 'hidden' }
export interface AdminCourseChange { course: AdminCourse; changed: boolean }

export interface AdminCourseSearch { query?: string; publicationStatus?: AdminCourse['publicationStatus']; page?: number; size?: number }
