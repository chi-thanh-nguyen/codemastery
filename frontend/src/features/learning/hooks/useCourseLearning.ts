import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { ApiError, protocolError } from '../../../shared/types/apiTypes';
import { completeCourseLesson, getCourseProgress, getCourseResume, recordCourseVisit } from '../api/learningApi';
import type { MembershipOptions } from '../api/learningApi';
import type { CourseProgress, CourseResume, LearningCourseStructure, LearningProjection } from '../types/learningTypes';

export interface LearningReaders {
    readCourse: (courseId: string, options: MembershipOptions) => Promise<LearningCourseStructure>;
    readProjection: (courseId: string, options: MembershipOptions) => Promise<LearningProjection>;
}
interface Workspace { course: LearningCourseStructure; progress: CourseProgress; resume: CourseResume }
const key = (id: string) => id.toLowerCase();
/** Progress owns completion and canonical next; resume owns only the admitted last visit.
 * Independent CT22 reads can observe different completions. Reject incompatible publication
 * identities instead; a deliberate reload can recover a changed syllabus.
 */
export function reconcileWorkspace(course: LearningCourseStructure, progress: CourseProgress, resume: CourseResume): Workspace {
    const lessons = [...course.syllabus].sort((a,b)=>a.position-b.position).flatMap(c => [...c.lessons].sort((a,b) => a.position-b.position));
    const ids = lessons.map(l => key(l.id));
    if (key(course.id) !== key(progress.courseId) || key(course.id) !== key(resume.courseId)
        || ids.length !== progress.lessons.length || progress.lessons.some((l,i) => key(l.lessonId) !== ids[i])
        || resume.resumeLessonId !== null && !ids.includes(key(resume.resumeLessonId))
        || resume.nextLessonId !== null && !ids.includes(key(resume.nextLessonId))) throw protocolError();
    return {course,progress,resume};
}

/** Route/session owned reads and true-only mutations. No effect below runs from a GET alone. */
export function useCourseLearning(courseId: string, readers: LearningReaders) {
    const auth = useAuth(), generation = auth.generation;
    const [workspace, setWorkspace] = useState<Workspace|null>(null);
    const [loading,setLoading] = useState(true), [error,setError] = useState<unknown>(null);
    const [completing,setCompleting] = useState(false), [completionError,setCompletionError] = useState<string|null>(null);
    const [projection,setProjection] = useState<LearningProjection|null>(null), [projectionError,setProjectionError] = useState(false);
    const [revision,retry] = useState(0), [projectionRevision,retryProjection] = useState(0);
    const owner = useRef({courseId,generation,active:false});
    const read = useRef<AbortController|null>(null), mutation = useRef<AbortController|null>(null), visit = useRef<AbortController|null>(null);
    const authoritative = useRef<Workspace|null>(null);
    useLayoutEffect(() => {
        const receipt = {courseId,generation,active:true}; owner.current = receipt;
        authoritative.current = null; mutation.current = null;
        setWorkspace(null); setLoading(true); setError(null); setCompletionError(null); setCompleting(false);
        return () => { receipt.active=false; read.current?.abort(); mutation.current?.abort(); visit.current?.abort(); };
    },[courseId,generation]);
    const current = useCallback(() => owner.current.active && owner.current.courseId === courseId && owner.current.generation === generation && auth.isCurrent(generation),[courseId,generation,auth.isCurrent]);
    useEffect(() => {
        const c = new AbortController(); read.current = c;
        const owns = () => current() && read.current === c && !c.signal.aborted;
        const opts = {signal:c.signal,isCurrent:owns};
        authoritative.current = null; setLoading(true); setError(null); setWorkspace(null);
        void Promise.all([readers.readCourse(courseId,opts),getCourseProgress(courseId,opts),getCourseResume(courseId,opts)])
            .then(([course,progress,resume]) => { if (owns()) { const w = reconcileWorkspace(course,progress,resume); authoritative.current=w; setWorkspace(w); } })
            .catch(e => { if (owns()) setError(e); })
            .finally(() => { if (owns()) setLoading(false); });
        return () => { c.abort(); if (read.current === c) read.current=null; };
    },[courseId,generation,revision,readers.readCourse,current]);
    useEffect(() => {
        const c = new AbortController(), owns = () => current() && !c.signal.aborted;
        setProjection(null); setProjectionError(false);
        void readers.readProjection(courseId,{signal:c.signal,isCurrent:owns}).then(p => { if(owns()) setProjection(p); })
            .catch(() => { if(owns()) setProjectionError(true); });
        return () => c.abort();
    },[courseId,generation,projectionRevision,readers.readProjection,current]);
    const refresh = useCallback(() => { if (!mutation.current && current()) { authoritative.current=null; read.current?.abort(); setCompletionError(null); retry(n=>n+1); } },[current]);
    const markComplete = useCallback(async (lessonId:string) => {
        const before = authoritative.current;
        if (!current() || mutation.current || !before || !before.progress.lessons.some(l => key(l.lessonId)===key(lessonId) && !l.completed)) return;
        const c = new AbortController(); mutation.current=c;
        // Invalidate any earlier read before the mutation can settle.
        read.current?.abort(); setCompleting(true); setCompletionError(null);
        const owns = () => current() && mutation.current === c && !c.signal.aborted;
        const opts = {signal:c.signal,isCurrent:owns};
        let acknowledged=false;
        try {
            const updated = await completeCourseLesson(courseId,lessonId,opts);
            if(!owns()) return;
            acknowledged=true;
            authoritative.current={...before,progress:updated}; setWorkspace({...before,progress:updated});
            const [course,progress,resume] = await Promise.all([readers.readCourse(courseId,opts),getCourseProgress(courseId,opts),getCourseResume(courseId,opts)]);
            if(!owns()) return;
            const w = reconcileWorkspace(course,progress,resume); authoritative.current=w; setWorkspace(w);
            retryProjection(n=>n+1);
        } catch(e) {
            if(owns()) setCompletionError(e instanceof ApiError && e.kind==='cancelled' ? null : acknowledged ? "Completion saved. Couldn't refresh progress. Refresh to try again." : "Couldn't save completion. Try again.");
        } finally { if(owns()) { mutation.current=null; setCompleting(false); } }
    },[courseId,current,readers.readCourse]);
    const recordVisit = useCallback(async (lessonId:string) => {
        if(!current()) return;
        const c = new AbortController(); visit.current?.abort(); visit.current=c;
        const owns = () => current() && visit.current===c && !c.signal.aborted;
        try { await recordCourseVisit(courseId,lessonId,{signal:c.signal,isCurrent:owns}); }
        catch { /* CT22.resume: one silent attempt; never replay. */ }
        finally { if(visit.current===c) visit.current=null; }
    },[courseId,current]);
    // A changed owner never exposes the previous owner's content during render.
    const knownLessons=new Set(workspace?.course.syllabus.flatMap(c=>c.lessons.map(l=>key(l.id))) ?? []);
    const projectionInvalid=!!(workspace && projection && (projection.skills.some(s=>s.relatedLessonIds.some(id=>!knownLessons.has(key(id))))
        || projection.lessons.length!==knownLessons.size || projection.lessons.some(l=>!knownLessons.has(key(l.lessonId)))));
    const visible = owner.current.courseId===courseId && owner.current.generation===generation && auth.isCurrent(generation);
    return { course:visible?workspace?.course??null:null,progress:visible?workspace?.progress??null:null,resume:visible?workspace?.resume??null:null,
        loading:!visible||loading,errorStatus:error instanceof ApiError?error.status:null,errorMessage:error?"Couldn't load this course. Try again.":null,
        refresh,markComplete,recordVisit,completing,completionError,projection:visible&&!projectionInvalid?projection:null,projectionError:projectionError||projectionInvalid,
        refreshProjection:()=>retryProjection(n=>n+1),isCurrent:current };
}
