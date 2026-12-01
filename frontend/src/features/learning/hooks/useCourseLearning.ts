import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { ApiError, protocolError } from '../../../shared/types/apiTypes';
import { b8ReadPracticeRecommendation, completeCourseLesson, getCourseProgress, getCourseResume, recordCourseVisit } from '../api/learningApi';
import type { MembershipOptions } from '../api/learningApi';
import type { CourseProgress, CourseResume, LearningCourseStructure, LearningProjection, RecommendedPractice } from '../types/learningTypes';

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
export function useCourseLearning(courseId: string, readers: LearningReaders, openLessonId?: string) {
    const auth = useAuth(), generation = auth.generation;
    const [workspace, setWorkspace] = useState<Workspace|null>(null);
    const [loading,setLoading] = useState(true), [error,setError] = useState<unknown>(null);
    const [completing,setCompleting] = useState(false), [completionError,setCompletionError] = useState<string|null>(null);
    const [projection,setProjection] = useState<{data:LearningProjection;workspace:Workspace}|null>(null), [projectionError,setProjectionError] = useState(false);
    const [revision,retry] = useState({value:0,advisory:false}), [projectionRevision,retryProjection] = useState(0);
    const [workspaceRecovery,setWorkspaceRecovery] = useState<'idle'|'loading'|'failed'>('idle');
    const projectionRead = useRef<AbortController|null>(null);
    const [practiceState,setPracticeState] = useState<{projection:LearningProjection;target:string;data:RecommendedPractice|null;error:'read'|'reconciliation'|null}|null>(null);
    const [practiceRevision,retryPractice] = useState(0);
    const practiceRead = useRef<AbortController|null>(null);
    const owner = useRef({courseId,generation,openLessonId,active:false});
    const read = useRef<AbortController|null>(null), mutation = useRef<AbortController|null>(null), visit = useRef<AbortController|null>(null);
    const authoritative = useRef<Workspace|null>(null);
    useLayoutEffect(() => {
        const receipt = {courseId,generation,openLessonId,active:true}; owner.current = receipt;
        authoritative.current = null; mutation.current = null;
        setWorkspace(null); setLoading(true); setError(null); setCompletionError(null); setCompleting(false); setWorkspaceRecovery('idle');
        return () => { receipt.active=false; read.current?.abort(); projectionRead.current?.abort(); practiceRead.current?.abort(); mutation.current?.abort(); visit.current?.abort(); };
    },[courseId,generation,openLessonId]);
    const current = useCallback(() => owner.current.active && owner.current.courseId === courseId && owner.current.generation === generation && owner.current.openLessonId === openLessonId && auth.isCurrent(generation),[courseId,generation,openLessonId,auth.isCurrent]);
    const refuseWorkspace = useCallback((failure:unknown) => {
        if (!(failure instanceof ApiError) || failure.kind!=='http' || failure.status!==403 && failure.status!==404) return false;
        // Only canonical reads/mutations establish learning admission. Optional advice
        // refusals keep their separate, nonblocking retry behavior.
        authoritative.current=null; read.current?.abort(); visit.current?.abort();
        projectionRead.current?.abort(); practiceRead.current?.abort();
        setWorkspace(null); setProjection(null); setPracticeState(null); setError(failure);
        setWorkspaceRecovery('idle'); setLoading(false);
        return true;
    },[]);
    const contentCurrent = useCallback(() => current() && authoritative.current!==null
        && (!openLessonId || authoritative.current.progress.lessons.some(l=>key(l.lessonId)===key(openLessonId))),[current,openLessonId]);
    useEffect(() => {
        // Completion may be admitted after recovery is scheduled but before this
        // effect runs. Its acknowledged result and reconciliation own the workspace.
        if (mutation.current) return;
        const c = new AbortController(); read.current = c;
        const owns = () => current() && read.current === c && !c.signal.aborted;
        const opts = {signal:c.signal,isCurrent:owns};
        const advisory = revision.advisory && authoritative.current !== null;
        if (!advisory) { authoritative.current = null; setLoading(true); setError(null); setWorkspace(null); }
        // Observe every canonical refusal, including one settling after a sibling's
        // transient failure. Promise.all alone would retain only the first rejection.
        const canonical = <T,>(request:Promise<T>) => request.catch(e=>{if(owns()) refuseWorkspace(e);throw e;});
        void Promise.all([canonical(readers.readCourse(courseId,opts)),canonical(getCourseProgress(courseId,opts)),canonical(getCourseResume(courseId,opts))])
            .then(([course,progress,resume]) => { if (owns()) { if(key(course.id)!==key(courseId)) throw protocolError(); const w = reconcileWorkspace(course,progress,resume); authoritative.current=w; setWorkspace(w); setWorkspaceRecovery('idle'); } })
            .catch(e => { if (owns()) { if(advisory) setWorkspaceRecovery('failed'); else setError(e); } })
            .finally(() => { if (owns()) setLoading(false); });
        return () => { c.abort(); if (read.current === c) read.current=null; };
    },[courseId,generation,revision,readers.readCourse,current,refuseWorkspace]);
    useEffect(() => {
        setProjection(null); setProjectionError(false);
        if (!workspace || loading || completing || workspaceRecovery!=='idle') return;
        const c = new AbortController(); projectionRead.current = c;
        const owns = () => current() && projectionRead.current === c && !c.signal.aborted;
        void readers.readProjection(courseId,{signal:c.signal,isCurrent:owns})
            .then(data => { if(owns()) setProjection({data,workspace}); })
            .catch(() => { if(owns()) setProjectionError(true); });
        return () => { c.abort(); if(projectionRead.current===c) projectionRead.current=null; };
    },[courseId,generation,workspace,loading,completing,workspaceRecovery,projectionRevision,readers.readProjection,current]);
    const refresh = useCallback(() => { if (!mutation.current && current()) { authoritative.current=null; read.current?.abort(); projectionRead.current?.abort(); practiceRead.current?.abort(); setProjection(null); setPracticeState(null); setCompletionError(null); setWorkspaceRecovery('idle'); retry(n=>({value:n.value+1,advisory:false})); } },[current]);
    // Cross-read conflicts need a new canonical snapshot before the projection and practice.
    // Keep admitted content mounted on transient failure; canonical refusals revoke it.
    const recoverAdvice = () => { if (!mutation.current && current()) {
        read.current?.abort(); projectionRead.current?.abort(); practiceRead.current?.abort();
        setProjection(null); setPracticeState(null); setWorkspaceRecovery('loading');
        retry(n=>({value:n.value+1,advisory:true}));
    } };
    const markComplete = useCallback(async (lessonId:string) => {
        const before = authoritative.current;
        if (!current() || mutation.current || !before || !before.progress.lessons.some(l => key(l.lessonId)===key(lessonId) && !l.completed)) return;
        const c = new AbortController(); mutation.current=c;
        // Invalidate any earlier read before the mutation can settle.
        read.current?.abort(); projectionRead.current?.abort(); practiceRead.current?.abort(); setProjection(null); setPracticeState(null); setWorkspaceRecovery('idle'); setCompleting(true); setCompletionError(null);
        const owns = () => current() && mutation.current === c && !c.signal.aborted;
        const opts = {signal:c.signal,isCurrent:owns};
        let acknowledged=false;
        try {
            const updated = await completeCourseLesson(courseId,lessonId,opts);
            if(!owns()) return;
            acknowledged=true;
            authoritative.current={...before,progress:updated}; setWorkspace({...before,progress:updated});
            // Reconciliation owns a workspace read independently of mutation settlement.
            // A transient sibling releases completion/recovery immediately, while every
            // still-current canonical refusal remains observable until superseded.
            const r = new AbortController(); read.current=r;
            const reconciles = () => current() && read.current===r && !r.signal.aborted;
            const readOpts = {signal:r.signal,isCurrent:reconciles};
            const canonical = <T,>(request:Promise<T>) => request.catch(e=>{if(reconciles()) refuseWorkspace(e);throw e;});
            const [course,progress,resume] = await Promise.all([canonical(readers.readCourse(courseId,readOpts)),canonical(getCourseProgress(courseId,readOpts)),canonical(getCourseResume(courseId,readOpts))]);
            if(!reconciles()) return;
            if(key(course.id)!==key(courseId)) throw protocolError(); const w = reconcileWorkspace(course,progress,resume); authoritative.current=w; setWorkspace(w);
        } catch(e) {
            if(owns() && !refuseWorkspace(e)) setCompletionError(e instanceof ApiError && e.kind==='cancelled' ? null : acknowledged ? "Completion saved. Couldn't refresh progress. Refresh to try again." : "Couldn't save completion. Try again.");
        } finally { if(owns()) { mutation.current=null; setCompleting(false); retryProjection(n=>n+1); } }
    },[courseId,current,readers.readCourse,refuseWorkspace]);
    const recordVisit = useCallback(async (lessonId:string) => {
        if(!contentCurrent()) return;
        const c = new AbortController(); visit.current?.abort(); visit.current=c;
        const owns = () => contentCurrent() && visit.current===c && !c.signal.aborted;
        try { await recordCourseVisit(courseId,lessonId,{signal:c.signal,isCurrent:owns}); }
        catch { /* CT22.resume: one silent attempt; never replay. */ }
        finally { if(visit.current===c) visit.current=null; }
    },[courseId,contentCurrent]);
    // Separately fetched authoritative projections can disagree after a concurrent write.
    // Discard advisory data as a unit; canonical content remains usable, with deliberate recovery.
    const visible = owner.current.courseId===courseId && owner.current.generation===generation && owner.current.openLessonId===openLessonId && auth.isCurrent(generation);
    const advice = visible && !loading && !completing && workspaceRecovery==='idle' && projection?.workspace===workspace ? projection.data : null;
    const knownLessons=new Set(workspace?.course.syllabus.flatMap(c=>c.lessons.map(l=>key(l.id))) ?? []);
    const recommendation=advice?.recommendation;
    const projectionInvalid=!!(workspace && advice && (
        advice.skills.some(s=>s.relatedLessonIds.some(id=>!knownLessons.has(key(id))))
        || advice.lessons.length!==knownLessons.size || new Set(advice.lessons.map(l=>key(l.lessonId))).size!==knownLessons.size
        || advice.lessons.some(l=>!knownLessons.has(key(l.lessonId)))
        || recommendation && (!knownLessons.has(key(recommendation.lessonId))
            || workspace.progress.lessons.find(l=>key(l.lessonId)===key(recommendation.lessonId))?.completed!==recommendation.targetCompleted)));
    const reconciled = projectionInvalid ? null : advice;
    const practiceTarget = reconciled?.adaptiveEnabled && workspace
        ? openLessonId ?? reconciled.recommendation?.lessonId ?? workspace.progress.nextLessonId : null;
    // Render-time ownership hides an old result before replacement effects have run.
    const practiceOwner=useRef({projection:reconciled,target:practiceTarget,generation});
    practiceOwner.current={projection:reconciled,target:practiceTarget,generation};
    useEffect(()=>{
        setPracticeState(null);
        if(!reconciled || !practiceTarget || !knownLessons.has(key(practiceTarget))) return;
        const c=new AbortController(); practiceRead.current=c;
        const owns=()=>current() && !c.signal.aborted && practiceRead.current===c
            && practiceOwner.current.projection===reconciled && practiceOwner.current.target===practiceTarget;
        void b8ReadPracticeRecommendation(courseId,practiceTarget,{signal:c.signal,isCurrent:owns}).then(result=>{
            if(!owns()) return;
            const r=result.recommendation;
            const skill=r?reconciled.skills.find(s=>key(s.id)===key(r.skillId)):null;
            if(result.adaptiveEnabled!==reconciled.adaptiveEnabled || r && (!skill || skill.name!==r.skillName || skill.state!==r.skillState
                || !skill.relatedLessonIds.some(id=>key(id)===key(practiceTarget)))) {
                setPracticeState({projection:reconciled,target:practiceTarget,data:null,error:'reconciliation'}); return;
            }
            setPracticeState({projection:reconciled,target:practiceTarget,data:r,error:null});
        }).catch(()=>{if(owns())setPracticeState({projection:reconciled,target:practiceTarget,data:null,error:'read'});});
        return ()=>{c.abort();if(practiceRead.current===c)practiceRead.current=null;};
    },[courseId,generation,reconciled,practiceTarget,practiceRevision,current]);
    const practiceVisible=visible && practiceState?.projection===reconciled && practiceState?.target===practiceTarget;
    const practiceConflict=practiceVisible && practiceState?.error==='reconciliation';
    const refreshProjection=()=>{if(projectionInvalid || practiceConflict || workspaceRecovery==='failed'){recoverAdvice();return;}if(current()) {projectionRead.current?.abort();practiceRead.current?.abort();setProjection(null);setPracticeState(null);retryProjection(n=>n+1);}};
    const refreshPractice=()=>{if(practiceConflict){recoverAdvice();return;}if(current()){practiceRead.current?.abort();setPracticeState(null);retryPractice(n=>n+1);}};
    return { course:visible?workspace?.course??null:null,progress:visible?workspace?.progress??null:null,resume:visible?workspace?.resume??null:null,
        loading:!visible||loading,errorStatus:error instanceof ApiError?error.status:null,errorMessage:error?"Couldn't load this course. Try again.":null,
        refresh,markComplete,recordVisit,completing,completionError,projection:practiceConflict?null:reconciled,projectionError:visible&&(projectionError||projectionInvalid||workspaceRecovery==='failed'),
        projectionLoading:visible&&!!workspace&&(workspaceRecovery==='loading'||!reconciled&&!projectionError&&!projectionInvalid&&workspaceRecovery!=='failed'),
        refreshProjection,isCurrent:contentCurrent,practice:practiceVisible?practiceState?.data??null:null,
        practiceError:practiceVisible&&!!practiceState?.error,practiceLoading:!!practiceTarget&&!practiceVisible,refreshPractice };
}
