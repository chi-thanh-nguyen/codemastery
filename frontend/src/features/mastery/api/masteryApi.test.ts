// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {bindAuthSession} from '../../../shared/api/httpClient';
import {b6ReadMasteryMap,b6ReadAdaptiveGuidance} from './masteryApi';
const c='00000000-0000-4000-8000-000000000001',s='00000000-0000-4000-8000-000000000002',l='00000000-0000-4000-8000-000000000003';
const skill={id:s,name:'Loops',description:null,state:'unknown',prerequisiteSkillIds:[],relatedLessonIds:[l],latestScore:null,latestAssessedAt:null};
const map=()=>({courseId:c,learnerId:c,adaptiveEnabled:false,skills:[skill]});
const guidance=()=>({courseId:c,adaptiveEnabled:false,placementOffered:false,placementQuizId:null,currentRecommendation:null,lessons:[{lessonId:l,unmasteredPrerequisiteSkillIds:[]}]});
let fetcher:ReturnType<typeof vi.fn>,unbind:()=>void;
beforeEach(()=>{vi.stubEnv('VITE_API_BASE_URL','http://localhost:8080');fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);unbind=bindAuthSession({capture:()=>({generation:1,accessToken:'synthetic',expiresAt:Date.now()+10000}),isCurrent:()=>true,invalidate:vi.fn()});});
afterEach(()=>{unbind();vi.unstubAllGlobals();vi.unstubAllEnvs();});
const reply=(v:unknown)=>fetcher.mockResolvedValue(new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}}));
it('reads real map identity, state and related Lesson projection without inventing evidence',async()=>{reply(map());expect(await b6ReadMasteryMap(c,c)).toEqual(map());expect(fetcher.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer synthetic');});
it.each([{courseId:l},{learnerId:l},{skills:[{...skill,state:'skippable'}]},{skills:[{...skill,latestScore:101,latestAssessedAt:'2026-11-29T00:00:00Z'}]},{skills:[{...skill,latestScore:1}]},{skills:[{...skill,prerequisiteSkillIds:[s]}]},{skills:[{...skill,prerequisiteSkillIds:[l]}]},{skills:[skill,skill]},{skills:[{...skill,relatedLessonIds:[l,l]}]}])('rejects invalid map/context %#',async patch=>{reply({...map(),...patch});await expect(b6ReadMasteryMap(c,c)).rejects.toMatchObject({kind:'protocol'});});
it('reads disabled-mode guidance without fabricating a warning',async()=>{reply(guidance());expect(await b6ReadAdaptiveGuidance(c)).toEqual(guidance());});
it.each([{courseId:l},{placementOffered:true},{placementQuizId:s},{lessons:[{lessonId:l,unmasteredPrerequisiteSkillIds:[s]}]},{currentRecommendation:{type:'continue',targetLessonId:l,reason:'Continue',recommendedAt:'2026-11-29T00:00:00Z',targetCompleted:false}},{lessons:[{lessonId:'bad',unmasteredPrerequisiteSkillIds:[]}]}])('rejects contradictory guidance %#',async patch=>{reply({...guidance(),...patch});await expect(b6ReadAdaptiveGuidance(c)).rejects.toMatchObject({kind:'protocol'});});
it('allows authoritative completed remedial review and advisory warning',async()=>{const v={...guidance(),adaptiveEnabled:true,currentRecommendation:{type:'remedial',targetLessonId:l,reason:'Review Basics',recommendedAt:'2026-11-29T00:00:00Z',targetCompleted:true},lessons:[{lessonId:l,unmasteredPrerequisiteSkillIds:[s]}]};reply(v);expect(await b6ReadAdaptiveGuidance(c)).toEqual(v);});
