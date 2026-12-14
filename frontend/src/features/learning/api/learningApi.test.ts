// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bindAuthSession } from '../../../shared/api/httpClient';
import { getCourseMembership, getMyEnrolledCourses, enrollInCourse, leaveCourse } from './learningApi';
const id = '00000000-0000-4000-8000-000000000001';
let fetcher: ReturnType<typeof vi.fn>, unbind: () => void, invalidate: ReturnType<typeof vi.fn<(generation: number) => void>>;
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
beforeEach(() => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080'); fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher); invalidate = vi.fn<(generation: number) => void>();
    unbind = bindAuthSession({ capture: () => ({ generation: 1, accessToken: 'synthetic-test-credential', expiresAt: performance.now() + 10000 }), isCurrent: (generation) => generation === 1, invalidate });
});
afterEach(() => { unbind(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
it.each([[getCourseMembership, 'GET'], [enrollInCourse, 'PUT'], [leaveCourse, 'DELETE']] as const)('uses the approved authenticated singleton with %s', async (operation, method) => {
    fetcher.mockResolvedValue(json({ courseId: id, status: 'active' }));
    expect(await operation(id)).toEqual({ courseId: id, status: 'active' });
    const [url, init] = fetcher.mock.calls[0]; expect(url).toBe(`http://localhost:8080/api/courses/${id}/membership`); expect(init.method).toBe(method);
    expect(init.headers.get('Authorization')).toBe('Bearer synthetic-test-credential'); expect(init.credentials).toBe('omit'); expect(init.redirect).toBe('error'); expect(init.body).toBeUndefined();
});
it('reads the actual paged My Courses representation without invented dates', async () => {
    const result = { content: [{ id, title: 'Course', description: 'Description', instructorId: id, instructorDisplayName: null, status: 'left' }], page: 2, size: 20, totalElements: 41, totalPages: 3 };
    fetcher.mockResolvedValue(json(result)); expect(await getMyEnrolledCourses(2, 'left')).toEqual(result);
    expect(fetcher.mock.calls[0][0]).toBe('http://localhost:8080/api/me/courses?page=2&size=20&status=left');
});
it.each([{ courseId: id, status: 'DROPPED' }, { courseId: 'invalid', status: 'active' }, { courseId: id, status: 'none', token: 'invalid' }, { courseId: '00000000-0000-4000-8000-000000000002', status: 'active' }])('rejects unapproved or mismatched membership representations', async (value) => {
    fetcher.mockResolvedValue(json(value)); await expect(getCourseMembership(id)).rejects.toMatchObject({ kind: 'protocol' });
});
it('rejects malformed My Courses data', async () => {
    fetcher.mockResolvedValue(json({ content: [{ id, status: 'active' }], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    await expect(getMyEnrolledCourses()).rejects.toMatchObject({ kind: 'protocol' });
});
it('invalidates only current authenticated 401 and preserves a session after 403', async () => {
    fetcher.mockResolvedValueOnce(json(null, 403)); await expect(enrollInCourse(id)).rejects.toMatchObject({ status: 403 }); expect(invalidate).not.toHaveBeenCalled();
    fetcher.mockResolvedValueOnce(json(null, 401)); await expect(enrollInCourse(id)).rejects.toMatchObject({ status: 401 }); expect(invalidate).toHaveBeenCalledWith(1, 'synthetic-test-credential');
});
it('does not send after expiry or publish a cancelled response', async () => {
    unbind(); unbind = bindAuthSession({ capture: () => ({ generation: 1, accessToken: 'synthetic', expiresAt: performance.now() - 1 }), isCurrent: () => true, invalidate });
    await expect(enrollInCourse(id)).rejects.toMatchObject({ kind: 'cancelled' }); expect(fetcher).not.toHaveBeenCalled();
    await expect(getCourseMembership(id, { isCurrent: () => false })).rejects.toMatchObject({ kind: 'cancelled' });
});

const membershipOperations = [[getCourseMembership, 'GET'], [enrollInCourse, 'PUT'], [leaveCourse, 'DELETE']] as const;
const canonicalId = 'abcdefab-cdef-4abc-8def-abcdefabcdef';
for (const [operation, method] of membershipOperations) {
    it.each([
        [canonicalId.toUpperCase(), canonicalId],
        [canonicalId, canonicalId.toUpperCase()],
        ['aBcDeFaB-cDeF-4aBc-8DeF-aBcDeFaBcDeF', 'AbCdEfAb-CdEf-4AbC-8dEf-AbCdEfAbCdEf'],
    ])(`${method} accepts equivalent UUID identities with different casing: %s / %s`, async (route, response) => {
        fetcher.mockResolvedValue(json({ courseId: response, status: 'active' }));
        expect(await operation(route)).toEqual({ courseId: response, status: 'active' });
        expect(fetcher.mock.calls[0][1].method).toBe(method);
    });
    it.each([
        [canonicalId, 'not-a-uuid'],
        ['not-a-uuid', canonicalId],
        ['not-a-uuid', 'not-a-uuid'],
        [canonicalId, 'abcdefab-cdef-4abc-8def-abcdefabcdee'],
    ])(`${method} rejects malformed or different UUID identities: %s / %s`, async (route, response) => {
        fetcher.mockResolvedValue(json({ courseId: response, status: 'active' }));
        await expect(operation(route)).rejects.toMatchObject({ kind: 'protocol' });
    });
}

it.each(['./learningApi.ts', '../types/learningTypes.ts'])('keeps %s within the CT16 learning/shared import boundary', (relative) => {
    const path = fileURLToPath(new URL(relative, import.meta.url));
    const featureRoot = resolve(dirname(path), '..'), featuresRoot = dirname(featureRoot);
    const imports = [...readFileSync(path, 'utf8').matchAll(/(?:\bfrom\s*|\b(?:import|require)\s*(?:\(\s*)?)(['"])([^'"]+)\1/g)].map((match) => match[2]);
    const crossFeature = imports.filter((fileName) => {
        if (!fileName.startsWith('.')) return false;
        const target = resolve(dirname(path), fileName);
        return target.startsWith(featuresRoot + sep) && !target.startsWith(featureRoot + sep);
    });
    expect(crossFeature).toEqual([]);
});
const member = { id, title: 'Course', description: 'Description', instructorId: id, instructorDisplayName: null, status: 'active' };
it.each(['active', 'completed', 'left'])('decodes the learning-owned membership course with status %s', async (status) => {
    const result = { content: [{ ...member, status }], page: 0, size: 20, totalElements: 1, totalPages: 1 };
    fetcher.mockResolvedValue(json(result)); expect(await getMyEnrolledCourses()).toEqual(result);
});
it.each([
    null, [], { ...member, id: 'invalid' }, { ...member, id: 4 },
    { ...member, instructorId: 'invalid' }, { ...member, title: 3 }, { ...member, description: null },
    { ...member, instructorDisplayName: 4 }, { ...member, instructorDisplayName: undefined },
    { ...member, title: undefined }, { ...member, status: 'ACTIVE' }, { ...member, email: 'private@example.test' },
])('rejects malformed, missing or additional membership course fields (%#)', async (value) => {
    fetcher.mockResolvedValue(json({ content: [value], page: 0, size: 20, totalElements: 1, totalPages: 1 }));
    await expect(getMyEnrolledCourses()).rejects.toMatchObject({ kind: 'protocol' });
});

// FE08: transport-level contract regressions run through the real shared decoder lifecycle.
import { getCourseProgress,completeCourseLesson,getCourseResume,getLearnerLesson,listMyCourseProgress,b5DownloadMaterialFile } from './learningApi';
const lessonId='00000000-0000-4000-8000-000000000002', other='00000000-0000-4000-8000-000000000003';
const progress=()=>({courseId:id,title:'Course',membershipStatus:'active',completedLessons:0,totalLessons:1,progressPercentage:0,isComplete:false,nextLessonId:lessonId,lessons:[{lessonId,completed:false,masterySkipped:false}]});
it('consumes canonical progress, true-only completion and separately identified resume',async()=>{
    fetcher.mockResolvedValueOnce(json(progress()));expect(await getCourseProgress(id)).toEqual(progress());
    const done={...progress(),completedLessons:1,progressPercentage:100,isComplete:true,nextLessonId:null,lessons:[{lessonId,completed:true,masterySkipped:true}]};
    fetcher.mockResolvedValueOnce(json(done));await expect(completeCourseLesson(id,lessonId)).resolves.toEqual(done);expect(fetcher.mock.calls[1][1].body).toBe('{"completed":true}');
    fetcher.mockResolvedValueOnce(json({courseId:id,resumeLessonId:lessonId,nextLessonId:null}));await expect(getCourseResume(id)).resolves.toMatchObject({resumeLessonId:lessonId});
});
it.each([
    {courseId:other},{completedLessons:2},{progressPercentage:10},{isComplete:true},{nextLessonId:null},
    {lessons:[{lessonId,completed:false,masterySkipped:true}]},
    {lessons:[]},{lessons:[{lessonId,completed:false,masterySkipped:false},{lessonId,completed:false,masterySkipped:false}]},
])('rejects contradictory or wrong-identity progress %#',async patch=>{fetcher.mockResolvedValue(json({...progress(),...patch}));await expect(getCourseProgress(id)).rejects.toMatchObject({kind:'protocol'});});
it('completion must acknowledge the actual requested Lesson',async()=>{fetcher.mockResolvedValue(json(progress()));await expect(completeCourseLesson(id,lessonId)).rejects.toMatchObject({kind:'protocol'});});
it('preserves independent Active membership and calculated completion facts',async()=>{const p={...progress(),completedLessons:1,progressPercentage:100,isComplete:true,nextLessonId:null,lessons:[{lessonId,completed:true,masterySkipped:false}]};fetcher.mockResolvedValue(json(p));expect((await getCourseProgress(id)).membershipStatus).toBe('active');});
const lesson=()=>({id:lessonId,courseId:id,chapterId:id,title:'Lesson',contentMarkdown:'**Body**',materials:[{id:other,title:'Text',publicationStatus:'published',materialType:'text',textContent:'# Content'}]});
it.each([{id:other},{courseId:other},{chapterId:'bad'},{contentMarkdown:5},{materials:[{id:other,title:'hidden',publicationStatus:'hidden',materialType:'file'}]},{materials:[{...lesson().materials[0],storageKey:'private'}]}])('rejects malformed/context-incompatible Lesson %#',async patch=>{fetcher.mockResolvedValue(json({...lesson(),...patch}));await expect(getLearnerLesson(id,lessonId)).rejects.toMatchObject({kind:'protocol'});});
it('retains actual Lesson Markdown and discriminated text material',async()=>{fetcher.mockResolvedValue(json(lesson()));expect(await getLearnerLesson(id,lessonId)).toEqual(lesson());});
it('uses one filtered aggregate page and rejects unrelated Course summaries',async()=>{
    const {lessons,...summary}=progress();const page={content:[summary],page:0,size:100,totalElements:1,totalPages:1};fetcher.mockResolvedValueOnce(json(page));await listMyCourseProgress(0,100,{},[id]);expect(fetcher.mock.calls[0][0]).toContain(`page=0&size=100&courseId=${id}`);
    fetcher.mockResolvedValueOnce(json({...page,content:[{...summary,courseId:other}]}));await expect(listMyCourseProgress(0,100,{},[id])).rejects.toMatchObject({kind:'protocol'});
});
it('material download uses authenticated binary PDF transport and server filename',async()=>{
    fetcher.mockResolvedValue(new Response('%PDF-synthetic',{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="lesson.pdf"'}}));
    const file=await b5DownloadMaterialFile(id,lessonId,other);expect(file.filename).toBe('lesson.pdf');expect(file.blob.type).toBe('application/pdf');expect(fetcher.mock.calls[0][0]).toContain(`/lessons/${lessonId}/materials/${other}/file`);
});
it('PDF operation rejects another allowed transport media type',async()=>{fetcher.mockResolvedValue(new Response('PKfake',{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="x.zip"'}}));await expect(b5DownloadMaterialFile(id,lessonId,other)).rejects.toMatchObject({kind:'protocol'});});

// FE09 E02: exercise the real shared transport and decoder, including negative controls.
import { b8ReadPracticeRecommendation } from './learningApi';
const practiceLesson='abcdefab-cdef-4abc-8def-abcdefabcdef';
const recommendedPractice={quizId:id,quizTitle:'Loops practice',difficulty:'easy',targetDifficulty:'medium',fallback:true,skillId:id,skillName:'Loops',skillState:'learning',reason:'  Server reason <keep as text>  '};
const practiceBody=()=>({courseId:id,lessonId:practiceLesson,adaptiveEnabled:true,recommendation:recommendedPractice});
it('E02 reads only the requested Course/Lesson, preserves verbatim reason, and never starts an Attempt',async()=>{
    const courseId='bacdefab-cdef-4abc-8def-abcdefabcdef',body={...practiceBody(),courseId};
    fetcher.mockResolvedValue(json(body));expect(await b8ReadPracticeRecommendation(courseId.toUpperCase(),practiceLesson.toUpperCase())).toEqual(body);
    const [url,init]=fetcher.mock.calls[0];expect(url).toBe(`http://localhost:8080/api/courses/${courseId.toUpperCase()}/lessons/${practiceLesson.toUpperCase()}/practice-recommendation`);expect(init.method).toBe('GET');expect(init.body).toBeUndefined();expect(init.credentials).toBe('omit');expect(fetcher).toHaveBeenCalledOnce();
});
it.each([
    {courseId:practiceLesson},{lessonId:id},{extra:true},{recommendation:undefined},
    {adaptiveEnabled:false}, {recommendation:{...recommendedPractice,extra:true}},
    ...['quizTitle','skillName','reason'].map(field=>({recommendation:{...recommendedPractice,[field]:'   '}})),
    ...['quizId','skillId'].map(field=>({recommendation:{...recommendedPractice,[field]:'invalid'}})),
    {recommendation:{...recommendedPractice,difficulty:'mixed'}},{recommendation:{...recommendedPractice,targetDifficulty:'extreme'}},
    {recommendation:{...recommendedPractice,skillState:'skippable'}},{recommendation:{...recommendedPractice,fallback:false}},
    {recommendation:{...recommendedPractice,skillState:'weak'}},
    {recommendation:{...recommendedPractice,targetDifficulty:'easy',fallback:true}},
])('E02 rejects wrong identity, open objects and contradictory or malformed responses %#',async patch=>{
    fetcher.mockResolvedValue(json({...practiceBody(),...patch}));await expect(b8ReadPracticeRecommendation(id,practiceLesson)).rejects.toMatchObject({kind:'protocol'});
});
it.each([true,false])('E02 preserves successful null with adaptiveEnabled=%s',async adaptiveEnabled=>{
    const body={...practiceBody(),adaptiveEnabled,recommendation:null};fetcher.mockResolvedValue(json(body));expect(await b8ReadPracticeRecommendation(id,practiceLesson)).toEqual(body);
});
it.each([403,404,500])('E02 failure %s remains a failure, never null or a mutation retry',async status=>{
    fetcher.mockResolvedValue(json({},status));await expect(b8ReadPracticeRecommendation(id,practiceLesson)).rejects.toMatchObject({status});expect(fetcher).toHaveBeenCalledOnce();
});
it('E02 rejects a superseded response after body settlement',async()=>{
    let current=true,resolve!:(response:Response)=>void;fetcher.mockReturnValue(new Promise<Response>(yes=>{resolve=yes;}));
    const result=b8ReadPracticeRecommendation(id,practiceLesson,{isCurrent:()=>current});current=false;resolve(json(practiceBody()));await expect(result).rejects.toMatchObject({kind:'cancelled'});
});

// FE33 learning-owned public enrichment and authoritative visit timestamp.
import { getMyResume, getPublishedLearningCourse } from './learningApi';
const resumeSyllabus = { id, title: 'Course', description: '', instructorId: id, instructorDisplayName: null, prerequisiteDescription: null,
    syllabus: [{ id, title: 'Chapter', position: 4, lessons: [{ id, title: 'Lesson', position: 7 }] }] };
it('FE33 decodes a single public syllabus through learning without a bearer or catalogue import', async () => {
    fetcher.mockResolvedValue(json(resumeSyllabus)); expect(await getPublishedLearningCourse(id)).toEqual(resumeSyllabus);
    expect(fetcher.mock.calls[0][1].headers.has('Authorization')).toBe(false); expect(new URL(fetcher.mock.calls[0][0]).pathname).toBe(`/api/courses/${id}`);
});
it.each([
    {id:'00000000-0000-4000-8000-000000000002'}, {title:''}, {extra:true}, {syllabus:[{...resumeSyllabus.syllabus[0],lessons:[resumeSyllabus.syllabus[0].lessons[0],resumeSyllabus.syllabus[0].lessons[0]]}]},
    {syllabus:[resumeSyllabus.syllabus[0],resumeSyllabus.syllabus[0]]}, {syllabus:[{...resumeSyllabus.syllabus[0],position:0}]},
    {syllabus:[{...resumeSyllabus.syllabus[0],lessons:[{...resumeSyllabus.syllabus[0].lessons[0],title:''}]}]},
])('FE33 rejects invalid enrichment identity, duplicate syllabus or title %#', async patch => {
    fetcher.mockResolvedValue(json({...resumeSyllabus,...patch})); await expect(getPublishedLearningCourse(id)).rejects.toMatchObject({kind:'protocol'});
});
it.each(['2026-12-01','2026-02-30T00:00:00Z','2026-12-01T24:00:00Z','2026-12-01T10:00:00','2026-12-01T10:00:00+24:00'])('FE33 rejects invalid resume instant %s',async lastVisitedAt=>{
    fetcher.mockResolvedValue(json({position:{courseId:id,lessonId:id,lastVisitedAt}}));await expect(getMyResume()).rejects.toMatchObject({kind:'protocol'});
});
