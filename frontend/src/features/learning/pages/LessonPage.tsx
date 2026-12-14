import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { Alert, Box, Button, Drawer, IconButton, Link as TextLink, Typography, useMediaQuery, useTheme } from '@mui/material';
import { Page, useStickyBarFocusClearance } from '../../../layouts/DashboardLayout';
import { PageHeader } from '../../../shared/components/PageHeader';
import { isPlainClick } from '../../../shared/components/SidebarNav';
import type { Crumb } from '../../../shared/components/PageHeader';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import { MasteryTag } from '../../../shared/components/StatusPill';
import { GuidanceStack, GuidanceEntry } from '../../../shared/components/GuidanceStack';
import type { GuidanceEntryData } from '../../../shared/components/GuidanceStack';
import { CourseOutline, LessonProgressPill, MarkerTag } from '../components/CourseOutline';
import { LiveLessonContent, LessonContent, MaterialList } from '../components/LessonContent';
import type { LessonBlock, LessonMaterialView, LessonProgressState, OutlineChapterView, SkillTagView, LessonAdaptiveMarker, LearnerLesson } from '../types/learningTypes';
import { control, presentationTokens, radius, shadow, roles } from '../../../app/theme/theme';
import { b5DownloadMaterialFile, getLearnerLesson } from '../api/learningApi';
import { useAuth } from '../../auth/hooks/useAuth';
import type { LearningReaders } from '../hooks/useCourseLearning';
import { useCourseLearning } from '../hooks/useCourseLearning';
import { ErrorView, LoadingView, SystemStateView } from '../../../shared/components/StatusViews';
import { Link, useNavigate } from 'react-router';
import { isDestinationLive } from '../../../routes/routePaths';
import { createLearningGuidance, LearningAdviceFeedback, type NavigateGuidance } from './CourseLearningPage';
import { ApiError } from '../../../shared/types/apiTypes';
export interface PrerequisiteWarningView { skillName: string; reviewLessonTitle?: string; reviewHref?: string; onReview?: () => void }
export interface LessonPageProps {
    courseTitle: string;
    liveContent?: ReactNode;
    skillFeedback?: ReactNode;
    lessonHref?: (id:string)=>string;
    /** Unmastered prerequisite skills in the API's order; `href` opens the Mastery Map with that skill selected (D8-11). */
    prerequisiteSkills?: { id: string; name: string; href?: string }[];
    chapterTitle: string;
    lesson: { id: string; title: string; position: number; progress: LessonProgressState; markers?: LessonAdaptiveMarker[]; blocks?: LessonBlock[]; materials?: LessonMaterialView[]; skills: SkillTagView[]; video?: { title: string; url: string } };
    chapters: OutlineChapterView[];
    onOpenLesson: (lessonId: string) => void;
    onMarkComplete: () => void;
    completion: 'idle' | 'saving' | 'error';
    onPrevious?: () => void;
    onNext?: () => void;
    hasPrevious?: boolean;
    hasNext?: boolean;
    completing?: boolean;
    completionError?: string | null;
    onRefreshProgress?: ()=>void;
    /** Set by the owner when an explicit Refresh progress remounts the reader; consumed on the next mount. */
    refreshFocus?: { current: boolean };
    /** US-06: an unmastered prerequisite warns but never blocks. */
    prerequisiteWarning?: PrerequisiteWarningView;
    /** Shown when this lesson is the target of a remedial recommendation. */
    remedialReason?: string;
    recommendation?: GuidanceEntryData;
    guidance?: GuidanceEntryData[];
    activity?: ReactNode;
    remedialCompleted?: boolean;
    onDownload?: (materialId: string) => void;
    /** Lesson Q&A (Interaction-owned), composed by the caller. */
    discussion?: ReactNode;
    reportAction?: ReactNode;
    back?: Crumb;
}

/** S8 Lesson reader: outline, reading column, lesson aside and a sticky completion bar. */
export function LessonPage({ courseTitle, chapterTitle, lesson, chapters, onOpenLesson, onMarkComplete, completion, onPrevious, onNext, prerequisiteWarning, remedialReason, remedialCompleted, recommendation, guidance, onDownload, discussion, reportAction, back, liveContent, skillFeedback, lessonHref, prerequisiteSkills, completionError, onRefreshProgress, refreshFocus, activity }: LessonPageProps) {
    const theme = useTheme();
    const wide = useMediaQuery(theme.breakpoints.up('xl'));
    const [outlineOpen, setOutlineOpen] = useState(false);
    const [warningsDismissed,setWarningsDismissed]=useState(false);
    const reader=useRef<HTMLElement>(null);
    const actionBar=useStickyBarFocusClearance();
    const done = lesson.progress !== 'not-started';
    const completionStatus=useRef<HTMLElement>(null), restoreCompletionFocus=useRef(false);
    useEffect(()=>{
        if(done && restoreCompletionFocus.current){restoreCompletionFocus.current=false;if(document.activeElement===document.body)completionStatus.current?.focus();}
    },[done]);
    // Refresh progress replaces the reader while it reloads, so its button is gone; the remounted reader returns
    // keyboard focus to the acknowledged status, never taking it from a control the learner moved to meanwhile.
    useEffect(()=>{
        if(!refreshFocus?.current)return;
        refreshFocus.current=false;
        if(done && document.activeElement===document.body)completionStatus.current?.focus({preventScroll:true});
    },[]); // Mount only: the flag belongs to the remount it requested.
    const outline = <CourseOutline lessonHref={lessonHref} compact chapters={chapters} view="outline" currentLessonId={lesson.id} onOpenLesson={(id) => { setOutlineOpen(false); onOpenLesson(id); }} />;
    const aside = <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }}>
        {skillFeedback}
        {(lesson.skills.length>0) && <Box component="section" aria-labelledby="lesson-skills" sx={{ pb: 3, borderBottom: `1px solid ${roles.line.hairline}` }}>
            <Typography id="lesson-skills" component="h2" variant="h4" sx={{ mb: 1.5 }}>Skills in this lesson</Typography>
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: .5 }}>
                {lesson.skills.map((skill) => <Box component="li" key={skill.id} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 1, rowGap: .5, minHeight: 44 }}>
                    <Typography variant="body2" sx={{ minWidth: 0, flex: '1 1 8rem', fontWeight: 400 }}>{skill.href?<TextLink component={Link} to={skill.href} sx={{color:roles.accent.linkOnTint,display:'inline-flex',minHeight:44,alignItems:'center',overflowWrap:'anywhere',maxWidth:'100%'}}>{skill.name}</TextLink>:skill.name}</Typography><MasteryTag state={skill.state} />
                </Box>)}
            </Box>
            <Typography variant="caption" sx={{ display: 'block', mt: 1.5, color: 'text.secondary' }}>Mastery states reflect the latest submitted quiz evidence for each skill.</Typography>
        </Box>}
        {guidance && guidance.length>0 ? <GuidanceStack title="Up next" headingVariant="h4" entries={guidance} /> : activity ? <Typography component="h2" variant="h4">Up next</Typography> : null}{activity}
        {recommendation && <Box><Typography component="h2" variant="h4" sx={{ mb: 1.5 }}>Recommended next</Typography><GuidanceEntry component="div" entry={recommendation} /></Box>}
        {!liveContent && <Box component="section" aria-labelledby="lesson-materials">
            <Typography id="lesson-materials" component="h2" variant="h4" sx={{ mb: 1.5 }}>Materials</Typography>
            <MaterialList materials={lesson.materials??[]} onDownload={onDownload} />
        </Box>}
        {reportAction && <Box sx={{ justifySelf: 'start' }}>{reportAction}</Box>}
    </Box>;
    // The reader is centred in its track; the stacked aside (< 1200 px) shares the reader's edges.
    return <Page aside={aside} asideLabel="Lesson details" stickyAside stackedAsideMaxWidth={presentationTokens.readingWidth}>
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', xl: `${presentationTokens.outlineWidth}px minmax(0, 1fr)` }, alignItems: 'start' }}>
            {wide && <Box sx={{ position: 'sticky', top: 104, maxHeight: 'calc(100dvh - 140px)', overflowY: 'auto', pr: 1 }}>{outline}</Box>}
            <Box ref={reader} component="article" aria-labelledby="lesson-title" sx={{ minWidth: 0, width: '100%', maxWidth: presentationTokens.readingWidth, mx: 'auto', overflowWrap:'anywhere' }}>
                <PageHeader title={lesson.title} titleId="lesson-title" back={back}
                    meta={<><Typography variant="body2" sx={{ color: 'text.secondary' }}>{courseTitle} · {chapterTitle} · Lesson {lesson.position}</Typography>
                        <LessonProgressPill progress={lesson.progress} />{lesson.markers?.map((marker) => <MarkerTag key={marker} marker={marker} />)}</>}
                    actions={!wide && <Button variant="outlined" onClick={() => setOutlineOpen(true)} startIcon={<PresentationIcon name="list" />}>Course outline</Button>} />
                {remedialReason && <Alert severity="info" icon={<PresentationIcon name="route" />} sx={{ mb: 3, bgcolor: roles.tone.lilac.tint }}>
                    <strong>Recommended review.</strong> <Box sx={{whiteSpace:'pre-wrap'}}>{remedialReason}</Box>
                    {remedialCompleted && <Box>You've completed this lesson. Reviewing it again is still recommended.</Box>}
                </Alert>}
                {prerequisiteWarning && <Alert severity="warning" sx={{ mb: 3 }} action={prerequisiteWarning.onReview && prerequisiteWarning.reviewLessonTitle
                    ? <Button component={prerequisiteWarning.reviewHref ? 'a' : 'button'} href={prerequisiteWarning.reviewHref} variant="text" size="small" color="inherit"
                        onClick={(event: MouseEvent<HTMLElement>) => { if (prerequisiteWarning.reviewHref && !isPlainClick(event)) return; event.preventDefault(); prerequisiteWarning.onReview?.(); }}>Review {prerequisiteWarning.reviewLessonTitle}</Button> : undefined}>
                    You haven't mastered {prerequisiteWarning.skillName} yet. This lesson builds on it. You can continue anyway.
                </Alert>}
                {!warningsDismissed && prerequisiteSkills && prerequisiteSkills.length > 0 && <Alert severity="warning" sx={{mb:3}} onClose={event=>{
                    // MUI's display rule overrides the browser's [hidden] rule. Remove the
                    // dismissed alert and return its focused close control to the reader heading.
                    if(event.currentTarget.contains(document.activeElement)){
                        const heading=reader.current?.querySelector<HTMLElement>('h1');
                        if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
                    }
                    setWarningsDismissed(true);
                }}>You haven't mastered {prerequisiteSkills.map((skill,i)=><Box component="span" key={skill.id}>{i>0&&', '}{skill.href?<TextLink component={Link} to={skill.href} sx={{color:roles.accent.linkOnTint,display:'inline-flex',minHeight:44,alignItems:'center',overflowWrap:'anywhere'}}>{skill.name}</TextLink>:skill.name}</Box>)} yet. This lesson builds on it. You can continue anyway.</Alert>}
                {liveContent ?? <LessonContent blocks={lesson.blocks??[]} />}
                {lesson.video && <Box component="figure" sx={{ m: 0, my: 4 }}>
                    <Box sx={{ aspectRatio: '16 / 9', bgcolor: roles.bg.frame, borderRadius: `${radius.md}px`, display: 'grid', placeItems: 'center', color: roles.text.onChrome, textAlign: 'center', p: 3 }}>
                        <Box><PresentationIcon name="video" sx={{ fontSize: 32, mb: 1 }} /><Typography>External video embed</Typography>
                            <Typography variant="caption" sx={{ color: roles.text.onChromeMuted }}>Videos play from the instructor's external link. CodeMastery doesn't host video.</Typography></Box>
                    </Box>
                    <Typography component="figcaption" variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
                        {lesson.video.title} · <TextLink href={lesson.video.url} target="_blank" rel="noreferrer noopener" sx={{ color: roles.accent.link }}>Open video in a new tab</TextLink>
                    </Typography>
                </Box>}
                {discussion && <Box id="discussion" tabIndex={-1} sx={{ mt: 6, scrollMarginTop: 12 }}>{discussion}</Box>}
                {/* Sticky inside the reader: it floats over the reading while the reader scrolls and settles at the
                    reader's end, so it never covers the stacked aside and needs no reserved clearance. A keyboard-focused
                    control in the reader (Q&A fields and actions) is scrolled clear of it. */}
                <Box ref={actionBar} role="region" aria-label="Lesson actions" sx={{
                    position: 'sticky', bottom: { xs: 8, sm: 16 }, zIndex: 5, mt: 6, bgcolor: roles.bg.raised, borderRadius: `${completion==='error'?radius.md:radius.pill}px`,
                    boxShadow: `${shadow.raised}, inset 0 0 0 1px ${roles.line.floating}`, p: 1, display: 'grid', gap: 1
                }}>
                    {completion === 'error' && <Box sx={{ px:1, display:'flex', flexWrap:'wrap', alignItems:'center', justifyContent:'center', gap:1 }}>
                        <Typography role="alert" variant="body2" sx={{ color: roles.tone.rose.strong, flex:'1 1 240px' }}>{completionError ?? "Couldn't save. Try again."}</Typography>
                        {done && onRefreshProgress && <Button onClick={onRefreshProgress}>Refresh progress</Button>}
                    </Box>}
                    <Box data-lesson-action-grid sx={{ display:'grid', gridTemplateColumns:'minmax(44px, 1fr) minmax(0, 3fr) minmax(44px, 1fr)', alignItems:'center', gap:1, minWidth:0 }}>
                        <Box sx={{ display:'flex', justifyContent:'flex-start', minWidth:0 }}>
                        <IconButton aria-label="Previous lesson" onClick={onPrevious} disabled={!onPrevious} sx={{...control.secondary,width:44,height:44,p:0,'& svg':{fontSize:24}}}><PresentationIcon name="arrow-left" /></IconButton>
                        </Box>
                        <Box data-lesson-completion sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minWidth: 0, textAlign:'center' }}>
                            {done ? <Typography ref={completionStatus} tabIndex={-1} role="status" sx={{ fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent:'center', gap: 1, minWidth:0, maxWidth:'100%', '& > span':{minWidth:0,overflowWrap:'anywhere'} }}><PresentationIcon name="check-circle" sx={{ color: roles.tone.mint.strong, flexShrink:0 }} /><span>{lesson.progress === 'completed' ? 'Lesson completed' : 'Counted as complete'}</span></Typography>
                                : <Button variant="contained" sx={{ minWidth:0, maxWidth:'100%', whiteSpace:'normal', overflowWrap:'anywhere' }} onClick={(event)=>{restoreCompletionFocus.current=document.activeElement===event.currentTarget;onMarkComplete();}} disabled={completion === 'saving'} aria-busy={completion === 'saving' || undefined}>{completion === 'saving' ? 'Saving…' : 'Mark as complete'}</Button>}
                        </Box>
                        <Box sx={{ display:'flex', justifyContent:'flex-end', minWidth:0 }}>
                            {onNext ? <Button variant={done ? 'contained' : 'outlined'} onClick={onNext} endIcon={<PresentationIcon name="arrow-right" />} sx={{ display: { xs: 'none', md: 'inline-flex' }, maxWidth:'100%', whiteSpace:'normal' }}>Next lesson</Button> : null}
                            <IconButton aria-label="Next lesson" onClick={onNext} disabled={!onNext} sx={{ ...control.secondary, width:44,height:44,p:0,'& svg':{fontSize:24}, display: { md: 'none' } }}><PresentationIcon name="arrow-right" /></IconButton>
                        </Box>
                    </Box>
                </Box>
            </Box>
        </Box>
        <Drawer anchor="left" open={outlineOpen && !wide} onClose={() => setOutlineOpen(false)}
            slotProps={{ paper: { sx: { bgcolor: roles.bg.canvas, color: roles.text.primary, width: 'min(340px, calc(100vw - 48px))', p: 2.5, borderRadius: '0 24px 24px 0' } } }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h4" component="p">Course outline</Typography>
                <IconButton aria-label="Close course outline" onClick={() => setOutlineOpen(false)}><PresentationIcon name="close" /></IconButton>
            </Box>
            {outline}
        </Drawer>
    </Page>;
}

/** One committed reader visit, including StrictMode's effect probe. A real route remount is a new visit. */
function RenderedVisit({record,lessonId,attempted}:{record:(id:string)=>Promise<void>;lessonId:string;attempted:{current:boolean}}) {
    useEffect(()=>{ if(!attempted.current){attempted.current=true;void record(lessonId);} },[record,lessonId]);
    return null;
}
export function LiveLessonPage({courseId,lessonId,readers,navigateGuidance,discussion,reportAction,activity}:{navigateGuidance?:NavigateGuidance;activity?:ReactNode;courseId:string;lessonId:string;readers:LearningReaders;discussion?:ReactNode|((lesson:LearnerLesson)=>ReactNode);reportAction?:ReactNode}) {
    const auth=useAuth(),generation=auth.generation,navigate=useNavigate();
    const learning=useCourseLearning(courseId,readers,lessonId);
    const identity=`${courseId.toLowerCase()}:${lessonId.toLowerCase()}:${generation}`;
    const [state,setState]=useState<{identity:string;data:LearnerLesson|null;loading:boolean;error:unknown}>({identity,data:null,loading:true,error:null});
    const [revision,retry]=useState(0);
    const visited=useRef(false),refreshFocus=useRef(false);
    useLayoutEffect(()=>{visited.current=false;refreshFocus.current=false;},[identity]);
    useEffect(()=>{
        // Capture runs before the initiating button arms intent; later interaction wins even without focusin.
        const cancel=()=>{refreshFocus.current=false;};
        const events=['pointerdown','keydown','input','focusin','visibilitychange'] as const;
        for(const event of events)document.addEventListener(event,cancel,true);
        window.addEventListener('blur',cancel);
        return ()=>{for(const event of events)document.removeEventListener(event,cancel,true);window.removeEventListener('blur',cancel);};
    },[]);
    useEffect(()=>{
        // Every terminal refusal/error/content mismatch ends this attempt before a later retry.
        if(learning.loading||state.loading)return;
        const lesson=state.identity===identity?state.data:null;
        const admitted=lesson && learning.course?.syllabus.some(ch=>ch.id.toLowerCase()===lesson.chapterId.toLowerCase()
            && ch.lessons.some(item=>item.id.toLowerCase()===lesson.id.toLowerCase()));
        if(state.error||learning.errorMessage||!learning.progress||!admitted)refreshFocus.current=false;
    },[learning.loading,learning.errorMessage,learning.course,learning.progress,state,identity]);
    const owner=useRef({courseId,lessonId,generation}); owner.current={courseId,lessonId,generation};
    useEffect(()=>{
        const c=new AbortController();
        const current=()=>!c.signal.aborted && auth.isCurrent(generation) && owner.current.courseId===courseId && owner.current.lessonId===lessonId && owner.current.generation===generation;
        setState({identity,data:null,loading:true,error:null});
        void getLearnerLesson(courseId,lessonId,{signal:c.signal,isCurrent:current}).then(data=>{if(current())setState({identity,data,loading:false,error:null});})
            .catch(error=>{if(current())setState({identity,data:null,loading:false,error});});
        return ()=>c.abort();
    },[courseId,lessonId,generation,revision]);
    const {course,progress}=learning,lesson=state.identity===identity?state.data:null;
    if(learning.loading||state.loading||state.identity!==identity) return <Page><LoadingView message="Loading lesson…"/></Page>;
    const status=state.error instanceof ApiError?state.error.status:learning.errorStatus;
    if(status===403)return <Page><SystemStateView icon="lock" title="Rejoin the course to continue." message="Your membership is required to access this lesson." actions={<Button component={Link} to={`/courses/${courseId}`} variant="contained">View course details</Button>}/></Page>;
    if(status===404)return <Page><SystemStateView icon="search" title="Lesson not available" message="It may have been hidden by the instructor." actions={<Button component={Link} to={`/courses/${courseId}/learn`} variant="contained">Back to course</Button>}/></Page>;
    if(state.error||learning.errorMessage||!course||!progress||!lesson)return <Page><ErrorView headingLevel="h1" title="Couldn't load lesson" message="Please try again." onRetry={()=>{learning.refresh();retry(n=>n+1);}}/></Page>;
    const byProgress=new Map(progress.lessons.map(l=>[l.lessonId.toLowerCase(),l]));
    const chapters:OutlineChapterView[]=[...course.syllabus].sort((a,b)=>a.position-b.position).map(ch=>({...ch,lessons:[...ch.lessons].sort((a,b)=>a.position-b.position).map(l=>{
        const p=byProgress.get(l.id.toLowerCase());return {...l,progress:p?.masterySkipped?'mastered-skip':p?.completed?'completed':'not-started'};
    })}));
    const flat=chapters.flatMap(ch=>ch.lessons.map(l=>({...l,chapterId:ch.id,chapterTitle:ch.title})));
    const index=flat.findIndex(l=>l.id.toLowerCase()===lesson.id.toLowerCase()),meta=flat[index];
    if(!meta||meta.chapterId.toLowerCase()!==lesson.chapterId.toLowerCase())return <Page><ErrorView headingLevel="h1" title="Course content changed" message="Reload the course to continue with its current lessons." onRetry={()=>{learning.refresh();retry(n=>n+1);}}/></Page>;
    const href=(id:string)=>`/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(id)}`;
    const open=(id:string)=>navigate(href(id));
    const p=byProgress.get(lesson.id.toLowerCase());
    const projection=learning.projection;
    const warningIds=projection?.adaptiveEnabled?projection.lessons.find(l=>l.lessonId.toLowerCase()===lesson.id.toLowerCase())?.unmasteredPrerequisiteSkillIds??[]:[];
    const mapHref=`/courses/${encodeURIComponent(courseId)}/mastery`,mapLive=isDestinationLive(mapHref,'Learner');
    const prerequisiteSkills=warningIds.map(id=>projection?.skills.find(s=>s.id.toLowerCase()===id.toLowerCase())).filter((skill):skill is NonNullable<typeof skill>=>!!skill)
        .map(skill=>({id:skill.id,name:skill.name,href:mapLive?`${mapHref}?skill=${encodeURIComponent(skill.id)}`:undefined}));
    const skills=projection?.skills.filter(s=>s.relatedLessonIds.some(id=>id.toLowerCase()===lesson.id.toLowerCase())).map(s=>({...s,href:mapLive?`${mapHref}?skill=${encodeURIComponent(s.id)}`:undefined}))??[];
    // Next follows the server's canonical first incomplete Lesson, never the next array index.
    const next=progress.nextLessonId && progress.nextLessonId.toLowerCase()!==lesson.id.toLowerCase()?progress.nextLessonId:null;
    return <><LessonPage key={identity} discussion={typeof discussion === 'function' ? discussion(lesson) : discussion} reportAction={reportAction} courseTitle={course.title} chapterTitle={meta.chapterTitle}
        lesson={{id:lesson.id,title:lesson.title,position:meta.position,progress:p?.masterySkipped?'mastered-skip':p?.completed?'completed':'not-started',skills}}
        liveContent={<LiveLessonContent isCurrent={learning.isCurrent} markdown={lesson.contentMarkdown} materials={lesson.materials} download={(id,signal)=>b5DownloadMaterialFile(courseId,lessonId,id,{signal,isCurrent:learning.isCurrent})}/>}
        skillFeedback={<LearningAdviceFeedback loading={learning.projectionLoading} error={learning.projectionError} retry={learning.refreshProjection}
            practiceLoading={learning.practiceLoading} practiceError={learning.practiceError} retryPractice={learning.refreshPractice}/>}
        activity={activity}
        guidance={createLearningGuidance(courseId,course,projection,learning.practice,navigateGuidance ?? (path => void navigate(path)),skills.length===0)}
        remedialReason={projection?.recommendation?.kind==='remedial' && projection.recommendation.lessonId.toLowerCase()===lesson.id.toLowerCase()?projection.recommendation.reason:undefined}
        remedialCompleted={projection?.recommendation?.targetCompleted}
        prerequisiteSkills={prerequisiteSkills} chapters={chapters} lessonHref={href} onOpenLesson={open}
        onPrevious={index>0?()=>open(flat[index-1].id):undefined} onNext={next?()=>open(next):undefined}
        completionError={learning.completionError} onRefreshProgress={()=>{refreshFocus.current=true;learning.refresh();}} refreshFocus={refreshFocus} onMarkComplete={()=>void learning.markComplete(lesson.id)} completion={learning.completing?'saving':learning.completionError?'error':'idle'}
        back={{label:course.title,href:`/courses/${courseId}/learn`,contextual:true}}/>
        <RenderedVisit record={learning.recordVisit} lessonId={lesson.id} attempted={visited}/></>;
}
