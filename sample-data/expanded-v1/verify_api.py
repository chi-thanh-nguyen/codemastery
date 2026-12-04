#!/usr/bin/env python3
"""Bounded SD05 author-side API probes. Requires explicit --execute after fresh readiness.
No repository mutation, database activity inserts, external target override or credential output.
"""
import argparse, collections, datetime, hashlib, importlib.util, json, sys, time
from pathlib import Path
sys.dont_write_bytecode=True
REPO=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('sd05_provision',REPO/'sample-data/expanded-v1/provision.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
OWNER='user/instructor-06'; LEARNER='user/learner-049'; OTHER='user/instructor-03'; ADMIN='baseline/admin'

class Probe:
 def __init__(self,state,admission=None,*,exclusive_use=False):
  if not exclusive_use:raise module.Refused('Explicit exclusive-use acknowledgement is required before custody or API access.')
  self.admission=admission or module.validate_profile('expanded-v1')
  self.p=module.Provisioner(module.secure_directory(state),admitted_profile=self.admission[0])
  if self.p.state is None or self.p.state.get('status')!='ready':
   raise module.Refused('Provision a ready owned expanded-v1 stack before capability verification.')
  self.p.verify_targets()
  self.path=state/'api-capability-journal.json'
  self.report=module.private_read(self.path) or {'schema':2,'run':self.p.state['run'],'status':'IN_PROGRESS','operations':{},'observations':[],'extras':{},'limits':[]}
  if self.report['run']!=self.p.state['run']:raise module.Refused('Probe journal belongs to another disposable run.')
  if self.report.get('schema')!=2:
   raise module.Refused('Legacy capability journal has no safe scenario checkpoints. Retain it for reconciliation; use a fresh disposable installation for this verifier.')
  if any(unit.get('state')!='done' and (unit.get('cycle_version')!=2 or 'bindings' not in unit or 'captured_changes' not in unit) for unit in self.report.get('reversible_units',{}).values()):
   raise module.Refused('Active legacy reversible cycle lacks observation checkpoints; retain it for manual reconciliation.')
  self.report['exclusive_use_acknowledged']=True
  self.scope=''
  self.save()
 def save(self):module.private_write(self.path,self.report)
 def check(self,key,condition,observed,capabilities=()):
  key=self.scope+key
  if condition and any(row['check']==key and row['status']=='PASS' for row in self.report['observations']):return
  self.report['observations'].append({'check':key,'status':'PASS' if condition else 'FAIL','observed':observed,'capabilities':list(capabilities)});self.save()
  if not condition:raise module.Refused('API capability assertion failed: '+key)
 def remembered(self,key,read):
  values=self.report.setdefault('inputs',{});key=self.scope+key
  if key not in values:values[key]=read();self.save()
  return values[key]
 def step(self,key,action):
  """Checkpoint a state-dependent read together with its preceding business writes."""
  checkpoints=self.report.setdefault('checkpoints',{});key=self.scope+key
  if key in checkpoints:return checkpoints[key]
  previous=self.scope;self.scope=key+'/'
  try:result=action()
  finally:self.scope=previous
  checkpoints[key]=result;self.save()
  return result
 def capture_publications(self,changes):
  captured=[]
  for n,(path,actor,temporary,original) in enumerate(changes):
   value=self.read('publication-original/'+str(n),path.removesuffix('/publication'),actor)
   if '/lessons/' in path:
    state=value.get('publicationStatus')
   elif '/quizzes/' in path and type(value.get('published')) is bool:
    state='published' if value['published'] else 'hidden'
   else:raise module.Refused('Publication original state is unavailable; no visibility changes were sent.')
   observed={'publicationStatus':state}
   if state not in ('published','hidden') or observed!=original:
    raise module.Refused('Publication fixture differs from its required original state; no visibility changes were sent.')
   captured.append([path,actor,temporary,observed])
  return captured
 def reversible(self,key,changes,observe,before=None,after_restore=None,*,publication=False,restore_check=None):
  """Only these bounded PUT cycles may run again, after acknowledged restoration.

  Unknown outcomes remain a hard boundary. Non-idempotent creates/attempts never
  participate in a new execution. A completed cycle is historical evidence and is
  skipped as a unit, rather than re-reading its already-restored intermediate state.
  """
  units=self.report.setdefault('reversible_units',{});key=self.scope+key
  unit=units.get(key);bindings=json.loads(json.dumps(changes))
  if unit and 'bindings' in unit and unit['bindings']!=bindings:
   raise module.Refused('Publication target/original bindings changed; no restoration was sent.')
  if unit and 'publication' in unit and unit['publication']!=publication:
   raise module.Refused('Reversible cycle interpretation changed; reconcile manually.')
  if unit and unit['state']=='done':return unit.get('result')
  if unit and unit.get('cycle_version')!=2:
   raise module.Refused('Active legacy reversible cycle lacks observation checkpoints; reconcile manually.')
  if unit and publication and unit.get('publication') is not True:
   raise module.Refused('Active legacy publication cycle lacks its original-state mode; reconcile manually.')
  if unit and ('captured_changes' not in unit or 'bindings' not in unit):
   raise module.Refused('Active legacy publication cycle lacks captured originals; reconcile manually.')
  if unit and unit['captured_changes']!=bindings:
   raise module.Refused('Captured publication originals do not match their retained target bindings; reconcile manually.')
  previous=self.scope
  if unit:
   self.scope=key+'/'+str(unit['attempt'])+'/'
   try:
    entries=[entry for name,entry in self.report['operations'].items() if name.startswith(self.scope)]
    if any(entry['state'] in ('pending','unknown') for entry in entries):
     raise module.Refused('Reversible verification outcome UNKNOWN; reconcile the retained journal before retry: '+key)
    # Finish only acknowledged restoration. A durably observed hidden state
    # resumes its post-restore reads against the original notification baseline.
    for n,(path,actor,temporary,original) in reversed(list(enumerate(unit['captured_changes']))):
     if self.report['operations'].get(self.scope+'change/'+str(n),{}).get('state')=='done':
      self.call('restore/'+str(n),'PUT',path,actor,original)
    if restore_check:restore_check()
    if unit['state'] in ('observed','restored'):
     unit['state']='restored';self.save()
     if publication:self.capture_publications(unit['captured_changes'])
     result=after_restore(unit.get('baseline')) if after_restore else unit.get('result')
     unit.update(state='done',result=result);self.save()
     return result
   finally:self.scope=previous
  captured=json.loads(json.dumps(self.capture_publications(changes))) if publication else bindings
  unit={'cycle_version':2,'state':'active','attempt':unit['attempt']+1 if unit else 1,'bindings':bindings,'captured_changes':captured,'publication':publication};units[key]=unit;self.save()
  self.scope=key+'/'+str(unit['attempt'])+'/'
  acknowledged=[]
  try:
   baseline=self.remembered('baseline',before) if before else None
   unit['baseline']=baseline;self.save()
   try:
    for n,(path,actor,temporary,original) in enumerate(unit['captured_changes']):
     self.call('change/'+str(n),'PUT',path,actor,temporary);acknowledged.append((n,path,actor,original))
    result=observe()
    unit.update(state='observed',result=result);self.save()
   finally:
    for n,path,actor,original in reversed(acknowledged):self.call('restore/'+str(n),'PUT',path,actor,original)
   unit['state']='restored';self.save()
   if publication:self.capture_publications(unit['captured_changes'])
   if restore_check:restore_check()
   if after_restore:result=after_restore(baseline)
   unit.update(state='done',result=result);self.save()
   return result
  finally:
   self.scope=previous
 def request(self,method,path,actor,body=None,headers=None,authenticated=True):
  if not path.startswith('/') or path.startswith('//'):raise module.Refused('Probe path refused.')
  # Conditional requests use the same immutable-container transport, cookie
  # isolation, response bounds and no-redirect policy as the core runtime.
  return self.p.request(method,path,actor,body,authenticated=authenticated,headers=headers)
 def call(self,key,method,path,actor,body=None,expected=(200,),headers=None,authenticated=True):
  key=self.scope+key
  mutation=method!='GET'
  if mutation:
   old=self.report['operations'].get(key)
   fingerprint={'method':method,'path':path,'actor':actor,'body_sha256':hashlib.sha256(json.dumps(body,sort_keys=True).encode()).hexdigest()}
   if old and old['state']=='done':
    if any(old.get(name)!=value for name,value in fingerprint.items()):raise module.Refused('Probe mutation input changed: '+key)
    return old.get('response',{})
   if old and old['state']=='rejected':raise module.Refused('Probe mutation was definitively rejected; reconcile retained fixture and journal manually before retry: '+key)
   if old:raise module.Refused('Probe intention already exists; reconcile before retry: '+key)
   if authenticated:self.p.token(actor)
   self.report['operations'][key]={'state':'pending',**fingerprint};self.save()
  status,value,response_headers=self.request(method,path,actor,body,headers,authenticated)
  if mutation:
   self.report['operations'][key].update(state='done' if status in expected else 'rejected' if status in (400,401,403,404,409,412,415,422,428) else 'unknown',status=status)
   if status in expected and isinstance(value,dict):self.report['operations'][key]['response']=value
   self.save()
  self.check(key.removeprefix(self.scope)+'/http',status in expected,{'status':status,'method':method,'path':path,'expected':list(expected)})
  return value
 def read(self,key,path,actor,expected=(200,)):return self.call(key,'GET',path,actor,expected=expected,authenticated=actor is not None)
 def observe(self,key,data,capabilities):self.check(key,True,data,capabilities)

def captured_lessons(sources,resources):
 # Admission and consumption share these exact buffers; later file reads cannot
 # introduce Markdown that was never checked against the retained manifest.
 inventory={row['path']:row for row in resources if 'path' in row}
 return {row['content_path']:module.verified_asset(row['content_path'],inventory[row['content_path']]['sha256']).decode()
         for row in sources}

def lab(probe,cat):
 p=probe
 workshop=next(c for c in cat['courses'] if c['key']=='course/python-oop-workshop-draft')
 path='/api/instructor/courses/'+module.uid(workshop['key'])
 original=p.read('workshop/owner',path,OWNER)
 p.read('workshop/other-owner',path,OTHER,(404,))
 p.observe('workshop/ownership',{'id':original['id'],'publicationStatus':original['publicationStatus']},['course.authoring','auth.access'])
 source=cat['courses'][0];sources=[l for ch in source['chapters'] for l in ch['lessons']][:4]
 content=captured_lessons(sources,p.admission[3])
 write={'title':'SD05 Python Object Design — Authoring Lab','description':'An API-authored Instructor lab using retained attributed Python readings to demonstrate chapter ordering, controlled state, Skill prerequisites and draft assessment review. This verification lab is separate from the versioned expanded-v1 catalogue.','prerequisiteDescription':'Python functions and the expanded Python Object-Oriented Programming readings'}
 course=p.call('lab/create','POST','/api/instructor/courses',OWNER,write,(201,));cid=course['id'];base='/api/instructor/courses/'+cid;api='/api/courses/'+cid
 p.report['extras']['authoring_lab']={'course_id':cid,'logical_reference':'runtime/authoring-lab','owner':OWNER,'excluded_from_versioned_catalogue':True};p.save()
 p.call('lab/edit','PUT',base,OWNER,{**write,'description':write['description']+' Owner edit verified.'})
 p.call('lab/edit-restore','PUT',base,OWNER,write)
 chapters=[];lessons=[]
 for i,title in enumerate(['Construction and controlled state','Representations and inheritance']):
  chapter=p.call('lab/chapter/'+str(i),'POST',base+'/chapters',OWNER,{'title':title},(201,));chapters.append(chapter)
  for j in range(2):
   reading=sources[i*2+j];body={'title':reading['title'],'contentMarkdown':content[reading['content_path']]}
   lesson=p.call('lab/lesson/'+str(i*2+j),'POST',base+'/chapters/'+chapter['id']+'/lessons',OWNER,body,(201,));lessons.append(lesson)
   p.call('lab/lesson-publish/'+str(i*2+j),'PUT',base+'/lessons/'+lesson['id']+'/publication',OWNER,{'publicationStatus':'published'})
 p.call('lab/chapter-edit','PUT',base+'/chapters/'+chapters[0]['id'],OWNER,{'title':chapters[0]['title']+' — edited'})
 p.call('lab/chapter-restore','PUT',base+'/chapters/'+chapters[0]['id'],OWNER,{'title':chapters[0]['title']})
 ids=[c['id'] for c in chapters]
 def chapter_order(expected=ids[::-1]):
  reversed_course=p.read('lab/chapter-order-read',base,OWNER)
  p.check('lab/chapter-order-observed/'+','.join(expected),[c['id'] for c in reversed_course['chapters']]==expected,[c['id'] for c in reversed_course['chapters']],['course.structure'])
 p.reversible('lab/chapter-order',[(base+'/chapters/order',OWNER,{'orderedIds':ids[::-1]},{'orderedIds':ids})],chapter_order,restore_check=lambda:chapter_order(ids))
 lid=[l['id'] for l in lessons[:2]];order=base+'/chapters/'+chapters[0]['id']+'/lessons/order'
 def lesson_order(expected=lid[::-1]):
  read=p.read('lab/lesson-order-read',base,OWNER)
  p.check('lab/lesson-order-observed/'+','.join(expected),[l['id'] for l in read['chapters'][0]['lessons']]==expected,[l['id'] for l in read['chapters'][0]['lessons']],['course.structure'])
 p.reversible('lab/lesson-order',[(order,OWNER,{'orderedIds':lid[::-1]},{'orderedIds':lid})],lesson_order,restore_check=lambda:lesson_order(lid))
 saved={'title':lessons[0]['title'],'contentMarkdown':lessons[0]['contentMarkdown']}
 p.call('lab/lesson-edit','PUT',base+'/lessons/'+lessons[0]['id'],OWNER,{**saved,'title':saved['title']+' — owner revision'})
 p.call('lab/lesson-edit-restore','PUT',base+'/lessons/'+lessons[0]['id'],OWNER,saved)
 text={'title':'Object construction — attributed reading','materialType':'text','textContent':content[sources[0]['content_path']]}
 material=p.call('lab/material-create','POST',base+'/lessons/'+lessons[0]['id']+'/materials',OWNER,text,(201,));mp=base+'/lessons/'+lessons[0]['id']+'/materials/'+material['id']
 p.call('lab/material-edit','PUT',mp,OWNER,{**text,'title':'Object construction — reviewed reading'})
 p.call('lab/material-publish','PUT',mp+'/publication',OWNER,{'publicationStatus':'published'})
 def public_readback():
  p.call('lab/course-publish','PUT',base+'/publication',OWNER,{'publicationStatus':'published'})
  public=p.read('lab/public-syllabus',api,None)
  p.check('lab/public-syllabus-observed',len(public['syllabus'])==2,{'course':cid,'chapter_count':len(public['syllabus'])},['course.authoring','course.structure','course.markdown'])
  p.read('lab/nonmember-lesson',api+'/lessons/'+lessons[0]['id'],LEARNER,(403,))
 p.step('lab/public-readback',public_readback)
 skills=[]
 for i,(name,description) in enumerate([('Object construction','Initialize an object with valid explicit state.'),('Instance state','Explain which attributes belong to separate instances.')]):
  skills.append(p.call('lab/skill/'+str(i),'POST',api+'/skills',OWNER,{'name':name,'description':description},(201,)))
 a,b=[s['id'] for s in skills]
 p.call('lab/skill-update','PUT',api+'/skills/'+a,OWNER,{'name':skills[0]['name'],'description':'Initialize an object and retain its construction invariant.'})
 p.call('lab/prerequisite','PUT',api+'/skills/'+b+'/prerequisites/'+a,OWNER,expected=(204,))
 p.call('lab/cycle-rejected','PUT',api+'/skills/'+a+'/prerequisites/'+b,OWNER,expected=(409,))
 foreign=module.uid(source['skills'][0]['key'])
 p.call('lab/foreign-skill-rejected','PUT',api+'/skills/'+a+'/prerequisites/'+foreign,OWNER,expected=(404,))
 temporary=p.call('lab/skill-temporary','POST',api+'/skills',OWNER,{'name':'Authoring review checkpoint','description':'Temporary unreferenced Skill used to verify safe deletion before publication.'},(201,))
 p.call('lab/skill-delete','DELETE',api+'/skills/'+temporary['id'],OWNER,expected=(204,))
 for n,lesson in enumerate(lessons):p.call('lab/mapping/'+str(n),'PUT',api+'/lessons/'+lesson['id']+'/skills/'+(a if n<2 else b),OWNER,expected=(204,))
 graph=p.read('lab/graph',api+'/skill-graph',OWNER)
 p.check('lab/graph-invariants',len(graph['prerequisites'])==1 and len(graph['mappings'])==4,{'skills':len(graph['skills']),'edges':len(graph['prerequisites']),'mappings':len(graph['mappings'])},['adaptive.skills'])
 p.call('lab/unmap','DELETE',api+'/lessons/'+lessons[0]['id']+'/skills/'+a,OWNER,expected=(204,))
 p.call('lab/remap','PUT',api+'/lessons/'+lessons[0]['id']+'/skills/'+a,OWNER,expected=(204,))
 policy=cat['policy'];settings={'adaptiveEnabled':False,'policy':policy};sp=api+'/adaptive-settings'
 status,current,headers=p.request('GET',sp,OWNER);etag=headers.get('ETag') or headers.get('Etag')
 p.check('lab/settings-etag',status==200 and bool(etag),{'status':status,'etag_present':bool(etag)})
 p.call('lab/settings-missing-header','PUT',sp,OWNER,settings,expected=(428,))
 p.call('lab/settings-stale','PUT',sp,OWNER,settings,expected=(412,),headers={'If-Match':'"stale-verification-tag"'})
 p.call('lab/settings-configure','PUT',sp,OWNER,settings,headers={'If-Match':etag})
 status,current,headers=p.request('GET',sp,OWNER);etag=headers.get('ETag') or headers.get('Etag')
 p.call('lab/settings-not-ready','PUT',sp,OWNER,{**settings,'adaptiveEnabled':True},expected=(409,),headers={'If-Match':etag})
 p.observe('lab/settings-observed',{'configured':current.get('policy') is not None,'adaptiveEnabled':current['adaptiveEnabled'],'readiness_refusal':409},['adaptive.configuration','adaptive.readiness'])
 # Two original lab authoring questions plus one temporary deletable Question. No duplicate imported bank.
 definitions=[{'skillId':a,'prompt':'In the object-design lab, which validation should a constructor perform before storing a requested capacity?','kind':'single_choice','difficulty':'easy','options':['Reject a negative capacity according to the object contract.','Store any capacity and hide failures forever.','Skip initialization for every empty input.','Reuse another instance without checking its state.'],'correctOptions':[True,False,False,False]},
 {'skillId':b,'prompt':'Two independently constructed lab objects each create self.events = []. Which action changes only the first object\'s event list?','kind':'single_choice','difficulty':'medium','options':['Append through the first object\'s events attribute.','Rebind a local name that never references either object.','Append to a completely unrelated local list.','Assign a new integer to the second object\'s capacity.'],'correctOptions':[True,False,False,False]}]
 questions=[]
 for n,body in enumerate(definitions):questions.append(p.call('lab/question/'+str(n),'POST',api+'/questions',OWNER,body,(201,)))
 temp={**definitions[0],'prompt':'A constructor validation failure should be silently converted into a valid-looking object.','kind':'true_false','options':['True','False'],'correctOptions':[False,True]}
 q=p.call('lab/question-temporary','POST',api+'/questions',OWNER,temp,(201,))
 p.call('lab/question-update','PUT',api+'/questions/'+q['id'],OWNER,{**temp,'prompt':'Returning invalid-looking object state is a substitute for rejecting a failed invariant.'})
 p.call('lab/question-delete','DELETE',api+'/questions/'+q['id'],OWNER,expected=(200,))
 p.read('lab/question-deleted-read',api+'/questions/'+q['id'],OWNER,(404,))
 quiz_write={'title':'Object design quick check','kind':'practice','timeLimitSeconds':120,'questionIds':[q['id'] for q in questions]}
 quiz=p.call('lab/quiz-create','POST',api+'/quizzes',OWNER,quiz_write,(201,))
 p.call('lab/quiz-update','PUT',api+'/quizzes/'+quiz['id'],OWNER,{**quiz_write,'questionIds':quiz_write['questionIds'][::-1]})
 p.call('lab/quiz-publish','PUT',api+'/quizzes/'+quiz['id']+'/publication',OWNER,{'publicationStatus':'published'})
 p.call('lab/quiz-hide','PUT',api+'/quizzes/'+quiz['id']+'/publication',OWNER,{'publicationStatus':'hidden'})
 deadline=p.remembered('lab/assignment-deadline',lambda:(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(days=30)).replace(microsecond=0).isoformat())
 assignment={'title':'Model a bounded event recorder','instructions':'Implement a Python class that rejects negative capacity, retains independent event lists, and explains two object invariants. Submit a harmless PDF explanation or ZIP containing source and a README; include an empty-input test and a mutation-isolation example. Instructor review considers correctness, clear invariants and readable examples.','deadlineAt':deadline,'lessonId':lessons[0]['id']}
 assigned=p.call('lab/assignment-create','POST',api+'/assignments',OWNER,assignment,(201,))
 ap=api+'/owned-assignments/'+assigned['id']
 p.call('lab/assignment-update','PUT',ap,OWNER,{**assignment,'instructions':assignment['instructions']+' Explain your validation order.'})
 p.call('lab/assignment-publish','PUT',ap+'/publication',OWNER,{'publicationStatus':'published'})
 p.call('lab/assignment-hide','PUT',ap+'/publication',OWNER,{'publicationStatus':'hidden'})
 p.call('lab/course-final-hidden','PUT',base+'/publication',OWNER,{'publicationStatus':'hidden'})
 p.read('lab/hidden-public-denial',api,None,(404,))
 final=p.read('lab/final-owner',base,OWNER)
 p.check('lab/final-hidden',final['publicationStatus']=='hidden',{'course':cid,'chapters':len(chapters),'lessons':len(lessons),'skills':len(skills),'questions':2,'quizzes':1,'assignments':1,'publicationStatus':final['publicationStatus']},['course.authoring','course.structure','assessment.question-authoring','assessment.quiz-authoring','assessment.assignment-authoring'])
 p.report['extras']['authoring_lab'].update(chapters=2,lessons=4,text_materials=1,skills=2,questions=2,quizzes=1,assignments=1,publication_status='hidden');p.save()

def mastery(probe,cat,bank):
 p=probe;course=next(c for c in cat['courses'] if c['key']=='course/cpp-fundamentals');cid=module.uid(course['key']);api='/api/courses/'+cid;owner=course['instructor']
 p.call('probe/enroll','PUT',api+'/membership',LEARNER)
 p.report['extras']['memberships']=[{'actor':LEARNER,'course':course['key']}];p.save()
 lessons=[l for ch in course['chapters'] for l in ch['lessons']]
 target=next(l for l in lessons if course['skills'][0]['key'] in l['skills'])
 path=api+'/lessons/'+module.uid(target['key'])+'/practice-recommendation'
 def initial_state():
  initial=p.read('mastery/unknown',api+'/mastery-map',LEARNER)
  p.check('mastery/initial-unknown',all(s['state']=='unknown' for s in initial['skills']),{'states':[s['state'] for s in initial['skills']]},['adaptive.mastery-states'])
  offer=p.read('mastery/placement-offer',api+'/adaptive-guidance',LEARNER)
  p.check('mastery/placement-offered',offer['placementOffered'],{'placementOffered':offer['placementOffered']},['adaptive.placement'])
  before=p.read('practice/unknown',path,LEARNER)
  p.check('practice/easy-initial',before['recommendation'] is not None and before['recommendation']['targetDifficulty']=='easy',before,['adaptive.practice'])
 p.step('mastery/initial',initial_state)
 diagnostic=next(q for q in course['quizzes'] if q['kind']=='diagnostic');final=next(q for q in course['quizzes'] if q['kind']=='test' and q['publication_status']=='published')
 def attempt(label,quiz,correct_count):
  def execute():
   base=api+'/quizzes/'+module.uid(quiz['key'])+'/attempts'
   started=p.call('mastery/'+label+'/start','POST',base,LEARNER,expected=(200,201));aid=started['attemptId'];used=collections.Counter();answers=[];expected_correct=0;expected_answers={}
   for key in quiz['questions']:
    q=bank[key];index=used[q['skill']];used[q['skill']]+=1;correct=index<correct_count
    mask=q['correct_options'][:]
    if not correct:
     wrong=next(i for i,v in enumerate(mask) if not v);mask=[i==wrong for i in range(len(mask))]
    expected_correct+=correct;expected_answers[module.uid(key)]=correct;answers.append({'questionId':module.uid(key),'selectedOptions':mask})
   result=p.call('mastery/'+label+'/submit','POST',base+'/'+aid+'/submission',LEARNER,{'answers':answers})
   actual={answer['questionId']:answer['correct'] for answer in result['answers']}
   p.check('mastery/'+label+'/graded',actual==expected_answers and len(result['answers'])==len(answers) and abs(float(result['scorePercentage'])-expected_correct*100/len(answers))<=0.011,{'attemptId':aid,'scorePercentage':result['scorePercentage'],'correct':sum(a['correct'] for a in result['answers'])},['assessment.attempt-lifecycle'])
   state=p.read('mastery/'+label+'/map',api+'/mastery-map',LEARNER)
   guidance=p.read('mastery/'+label+'/guidance',api+'/adaptive-guidance',LEARNER)
   progress=p.read('mastery/'+label+'/progress',api+'/progress',LEARNER)
   p.observe('mastery/'+label+'/outcomes',{'states':[s['state'] for s in state['skills']],'guidance':guidance['currentRecommendation'],'progress':progress},['adaptive.atomic-effects','adaptive.mastery-states','adaptive.guidance'])
   extras=p.report['extras'].setdefault('graded_attempts',[])
   if not any(row['id']==aid for row in extras):extras.append({'id':aid,'quiz':quiz['key'],'label':label});p.save()
   return state
  return p.step('mastery/attempt/'+label,execute)
 # Only one placement diagnostic. Further transitions use the ordinary repeatable final test.
 strong=attempt('strong-placement',diagnostic,999)
 p.check('mastery/mastered',all(s['state']=='mastered' for s in strong['skills']),[s['state'] for s in strong['skills']])
 def mastered_practice():
  hard=p.read('practice/mastered',path,LEARNER)
  p.check('practice/hard',hard['recommendation'] is not None and hard['recommendation']['targetDifficulty']=='hard',hard,['adaptive.practice'])
 p.step('practice/mastered-readback',mastered_practice)
 eligible=[q for q in course['quizzes'] if q['kind']=='practice' and q['publication_status']=='published' and {bank[k]['skill'] for k in q['questions']} <= set(target['skills']) and {bank[k]['difficulty'] for k in q['questions']}=={'hard'}]
 def fallback_readback():
  fallback=p.read('practice/fallback',path,LEARNER)
  p.check('practice/fallback-observed',bool(eligible) and fallback['recommendation'] is not None and fallback['recommendation']['fallback'] is True and fallback['recommendation']['difficulty']=='medium',fallback,['adaptive.practice'])
 changes=[(api+'/quizzes/'+module.uid(q['key'])+'/publication',owner,{'publicationStatus':'hidden'},{'publicationStatus':'published'}) for q in eligible]
 p.reversible('practice/fallback-cycle',changes,fallback_readback,publication=True)
 weak=attempt('weak-final',final,0)
 p.check('mastery/weak',all(s['state']=='weak' for s in weak['skills']),[s['state'] for s in weak['skills']])
 learning=attempt('learning-final',final,2)
 p.check('mastery/learning',all(s['state']=='learning' for s in learning['skills']),[s['state'] for s in learning['skills']])
 p.read('practice/learning',path,LEARNER)
 p.call('mastery/repeat-diagnostic-denied','POST',api+'/quizzes/'+module.uid(diagnostic['key'])+'/attempts',LEARNER,expected=(409,))
 insight='/api/instructor/courses/'+cid+'/learners/'+module.uid(LEARNER)
 for suffix in ['', '/mastery-map','/recommendations?page=0&size=20','/attempts?page=0&size=20']:p.read('insight'+suffix,insight+suffix,owner)
 p.read('mastery/recommendation-feed','/api/me/recommendations?page=0&size=20',LEARNER)
 p.observe('insight/owner-readbacks',{'learner':LEARNER,'course':course['key']},['adaptive.instructor-insights','adaptive.learner-reads','assessment.history-review'])
 # Same-value conditional PUT invokes positive readiness while preserving exact seeded policy/state.
 sp=api+'/adaptive-settings';status,current,headers=p.request('GET',sp,owner);etag=headers.get('ETag') or headers.get('Etag')
 p.call('settings/existing-ready','PUT',sp,owner,{'adaptiveEnabled':True,'policy':cat['policy']},headers={'If-Match':etag})
 p.observe('settings/existing-ready-preserved',{'adaptiveEnabled':True,'policy':cat['policy']},['adaptive.readiness','adaptive.configuration'])
 changed=json.loads(json.dumps(cat['policy']));changed['weak']={'numerator':1,'denominator':3}
 p.call('settings/history-freeze','PUT',sp,owner,{'adaptiveEnabled':True,'policy':changed},expected=(409,),headers={'If-Match':etag})
 preserved=p.read('settings/freeze-preserved',sp,owner)
 p.check('settings/exact-policy-preserved',preserved['policy']==cat['policy'],{'policy':preserved['policy']},['adaptive.configuration'])
 timer={'title':'SD05 bounded one-second expiry verification','kind':'test','timeLimitSeconds':1,'questionIds':[module.uid(final['questions'][0])]}
 quiz=p.call('timer/create','POST',api+'/quizzes',owner,timer,(201,));qid=quiz['id'];qp=api+'/quizzes/'+qid
 p.call('timer/publish','PUT',qp+'/publication',owner,{'publicationStatus':'published'})
 started=p.call('timer/start','POST',qp+'/attempts',LEARNER,expected=(200,201));aid=started['attemptId']
 def expiry_readback():
  deadline=time.monotonic()+30
  while True:
   observed=p.read('timer/poll',qp+'/attempts/'+aid,LEARNER)
   if observed['status']=='submitted':break
   if time.monotonic()>=deadline:raise module.Refused('Timed finalization was not observed in 30 seconds.')
   time.sleep(.5)
  p.check('timer/actual-expiry',observed['status']=='submitted' and float(observed['scorePercentage'])==0,{'attemptId':aid,'startedAt':observed['startedAt'],'expiresAt':observed['expiresAt'],'submittedAt':observed['submittedAt'],'scorePercentage':observed['scorePercentage']},['assessment.timed-expiry'])
 # The Learner attempt route requires a published Quiz. Persist its readback
 # before hiding the timer, so recovery never polls a deliberately hidden Quiz.
 p.step('timer/expiry-readback',expiry_readback)
 p.call('timer/hide','PUT',qp+'/publication',owner,{'publicationStatus':'hidden'})
 p.report['extras']['timer']={'quiz_id':qid,'attempt_id':aid,'quiz_status':'hidden','time_limit_seconds':1,'excluded_from_meaningful_quiz_floor':True};p.save()
 return course,lessons

def content_publication(probe,course,lessons):
 p=probe;owner=course['instructor'];cid=module.uid(course['key']);lesson=lessons[-1]
 lid=module.uid(lesson['key']);path='/api/instructor/courses/'+cid+'/lessons/'+lid+'/publication'
 def before():return [row['id'] for row in p.read('notifications-before','/api/me/notifications?page=0&size=100',LEARNER)['content']]
 def hidden():p.read('hidden-denial','/api/courses/'+cid+'/lessons/'+lid,LEARNER,(404,))
 def restored(before_ids):
  p.read('restored-read','/api/courses/'+cid+'/lessons/'+lid,LEARNER)
  after=p.read('notifications-after','/api/me/notifications?page=0&size=100',LEARNER)
  # Match the stable CT26 producer message for these admitted, distinct titles;
  # newer additive destination/type fields do not weaken the retained baseline.
  message='New lesson in "'+course['title']+'": "'+lesson['title']+'".'
  created=[row for row in after['content'] if row['id'] not in before_ids and row.get('message')==message]
  p.check('genuine-recipient',bool(created),{'restored_lesson':lesson['key'],'new_notification_ids':[row['id'] for row in created]},['interaction.notification-producers','course.structure'])
 p.reversible('content-publication/cycle',[(path,owner,{'publicationStatus':'hidden'},{'publicationStatus':'published'})],hidden,before,restored,publication=True)

def moderation(probe,course,lessons):
 p=probe;owner=course['instructor'];lid=module.uid(lessons[-1]['key']);base='/api/lessons/'+lid
 posts=[]
 for n,text in enumerate(['Which object invariant should be checked before accepting a construction argument? This is a synthetic clarity review for the authoring showcase.','Could the explanation distinguish an instance attribute from shared class-level state? This synthetic post will demonstrate moderation visibility.']):
  posts.append(p.call('moderation/root/'+str(n),'POST',base+'/discussion',LEARNER,{'content':text,'parentPostId':None},(201,)))
 p.call('moderation/instructor-reply','POST',base+'/discussion',owner,{'content':'Validate construction inputs before storing state, and compare two distinct instances to see whether each attribute is independent.','parentPostId':posts[0]['id']},(201,))
 reports=[]
 for n,post in enumerate(posts):reports.append(p.call('moderation/report/'+str(n),'POST',base+'/discussion/'+post['id']+'/reports',owner,{'reason':'Synthetic moderation verification: '+('retain this useful invariant question after review.' if n==0 else 'hide this designated demonstration post while preserving the rest of the discussion.')},(201,)))
 for n,decision in enumerate(['dismiss','hide']):p.call('moderation/decision/'+decision,'PUT','/api/admin/content-reports/'+reports[n]['id']+'/decision',ADMIN,{'decision':decision})
 threads=p.read('moderation/visibility',base+'/discussion?page=0&size=100',LEARNER)
 visible={row['id'] for row in threads['content']}
 p.check('moderation/decisions-visible',posts[0]['id'] in visible and posts[1]['id'] not in visible,{'dismissed_post_visible':posts[0]['id'] in visible,'hidden_post_visible':posts[1]['id'] in visible},['admin.moderation','interaction.reports','interaction.discussion','interaction.notification-producers'])
 p.read('moderation/audit','/api/admin/audit-logs?page=0&size=100',ADMIN)
 p.report['extras']['moderation']={'discussion_roots':2,'instructor_replies':1,'reports':2,'decisions':['dismiss','hide']};p.save()

if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--state',type=Path,required=True);parser.add_argument('--execute',action='store_true');parser.add_argument('--ack-exclusive-use',action='store_true');args=parser.parse_args()
 if not args.execute or not args.ack_exclusive_use:raise SystemExit('Explicit --execute and --ack-exclusive-use are required: no concurrent browser, API or Docker edits during verification/recovery.')
 admission=module.validate_profile('expanded-v1')
 with module.exclusive(module.secure_directory(args.state)):
  probe=None
  try:
   probe=Probe(args.state,admission,exclusive_use=args.ack_exclusive_use);cat=probe.admission[1];bank={q['key']:q for q in probe.admission[2]['questions']}
   completed=probe.report.setdefault('completed_phases',[])
   if 'lab' not in completed:
    lab(probe,cat);completed.append('lab');probe.save()
   probe.p.verify_targets()
   if 'mastery' not in completed:
    course,lessons=mastery(probe,cat,bank);completed.append('mastery');probe.save()
   else:
    course=next(c for c in cat['courses'] if c['key']=='course/cpp-fundamentals');lessons=[l for ch in course['chapters'] for l in ch['lessons']]
   probe.p.verify_targets()
   if 'content_publication' not in completed:
    content_publication(probe,course,lessons);completed.append('content_publication');probe.save()
   if 'moderation' not in completed:
    moderation(probe,course,lessons);completed.append('moderation');probe.save()
   probe.report['limits']=['Deadline reminder live execution NOT_RUN: owned profile deliberately disables its scheduler.','SMTP delivery and Profile editing are not falsely claimed.','Browser verification is a separate parent pass.','The lab and timed-expiry boundary Quiz are extra API-created entities excluded from versioned catalogue/meaningful-assessment floors.']
   probe.report['status']='PASS';probe.save()
   module.private_write(args.state/'api-capability-evidence.json',probe.report)
   print(json.dumps({'status':'PASS','checks':len(probe.report['observations']),'extras':probe.report['extras'],'journal':str(probe.path)},ensure_ascii=False))
  except Exception as error:
   if probe:
    probe.report['status']='FAILED_OR_INCOMPLETE';probe.report['failure_type']=type(error).__name__;probe.save()
    module.private_write(args.state/'api-capability-evidence.json',probe.report)
   print('API verification stopped safely: '+(str(error) if isinstance(error,module.Refused) else type(error).__name__),file=sys.stderr)
   raise SystemExit(1)
