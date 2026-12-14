"""Offline inventory and credential-custody regressions; no Docker or network writes."""
import collections
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import re
import tempfile
import subprocess
import time
import sys
import unittest
from unittest.mock import patch
import uuid

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
spec = importlib.util.spec_from_file_location('sd05_provision', HERE / 'provision.py')
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)


def read(name):
    return json.loads((HERE / name).read_text())


class Inventory(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalogue = read('catalogue.json')
        cls.questions = read('questions.json')['questions']
        cls.resources = read('resources.json')

    def test_delivery_floors_and_language_distribution(self):
        courses = self.catalogue['courses']
        published = [c for c in courses if c['publication_status'] == 'published']
        self.assertGreaterEqual(len(published), 20)
        self.assertGreaterEqual(len(courses) - len(published), 4)
        self.assertGreaterEqual(sum(c['adaptive_enabled'] for c in published), 8)
        self.assertGreaterEqual(sum(not c['adaptive_enabled'] for c in published), 12)
        self.assertEqual(set(c['language'] for c in published),
                         {'python', 'c', 'cpp', 'java', 'javascript', 'typescript', 'csharp', 'sql'})
        self.assertGreaterEqual(sum(len(c['chapters']) for c in published), 60)
        lessons = [l for c in published for ch in c['chapters'] for l in ch['lessons']]
        self.assertGreaterEqual(len(lessons), 160)
        self.assertGreaterEqual(sum(len(c['skills']) for c in courses), 100)
        self.assertGreaterEqual(len(self.questions), 600)
        self.assertGreaterEqual(sum(len(c['quizzes']) for c in courses), 100)
        self.assertGreaterEqual(sum(len(c['assignments']) for c in courses), 20)
        roles = collections.Counter(a['role'] for a in self.catalogue['accounts'])
        self.assertGreaterEqual(roles['learner'], 60)
        self.assertGreaterEqual(roles['instructor'], 6)
        self.assertEqual(roles['admin'], 0)
        self.assertEqual(len({c['title'] for c in courses}), len(courses))

    def test_namespace_accounts_ownership_and_acyclic_graphs(self):
        accounts = {a['key']: a for a in self.catalogue['accounts']}
        self.assertEqual(len(accounts), len(self.catalogue['accounts']))
        self.assertEqual(len({a['email'] for a in accounts.values()}), len(accounts))
        keys = list(accounts)
        for a in accounts.values():
            self.assertRegex(a['email'], r'^[a-z0-9][a-z0-9.+_-]*@example\.test$')
            self.assertIn(a['account_status'], ['active', 'locked'])
        for c in self.catalogue['courses']:
            keys.append(c['key'])
            self.assertEqual(accounts[c['instructor']]['role'], 'instructor')
            skills = {s['key']: s for s in c['skills']}
            self.assertEqual(len(skills), len(c['skills']))
            complete, active = set(), set()
            def visit(key):
                self.assertIn(key, skills)
                self.assertNotIn(key, active, 'Cyclic prerequisite graph')
                if key in complete:
                    return
                active.add(key)
                for parent in skills[key]['prerequisites']:
                    visit(parent)
                active.remove(key)
                complete.add(key)
            for s in skills:
                visit(s)
            if c['publication_status'] == 'published':
                self.assertEqual({x for ch in c['chapters'] for l in ch['lessons'] for x in l['skills']}, set(skills))
            for ch in c['chapters']:
                keys.append(ch['key'])
                for l in ch['lessons']:
                    keys.append(l['key'])
                    self.assertTrue(l['key'].startswith(c['key'] + '/'))
                    if c['publication_status'] == 'published':
                        self.assertTrue(l['skills'])
                    self.assertTrue(set(l['skills']).issubset(skills))
            keys.extend(skills)
            keys.extend(q['key'] for q in c['quizzes'])
            keys.extend(a['key'] for a in c['assignments'])
        keys.extend(q['key'] for q in self.questions)
        self.assertEqual(len(set(keys)), len(keys), 'Repeated logical identity')
        ids = [p.uid(k) for k in keys]
        self.assertEqual(len(set(ids)), len(ids))
        for k, identity in zip(keys, ids):
            self.assertEqual(identity, str(uuid.uuid5(uuid.NAMESPACE_URL,
                             'https://codemastery.test/expanded-v1/' + k)))

    def test_assessment_coverage_keys_masks_and_quiz_eligibility(self):
        questions = {q['key']: q for q in self.questions}
        self.assertEqual(len(questions), len(self.questions))
        prompts = set()
        coverage = collections.defaultdict(list)
        for q in self.questions:
            normalized = re.sub(r'\s+', ' ', q['prompt'].strip().lower())
            self.assertNotIn(normalized, prompts, 'Exact duplicate question prompt')
            prompts.add(normalized)
            self.assertGreater(len(q['prompt']), 20)
            self.assertTrue(q['explanation'].strip())
            self.assertEqual(len(q['options']), len(q['correct_options']))
            self.assertGreaterEqual(len(q['options']), 2)
            self.assertEqual(len(q['options']), len(set(q['options'])))
            self.assertTrue(all(type(x) is bool for x in q['correct_options']))
            self.assertGreaterEqual(sum(q['correct_options']), 1)
            self.assertLess(sum(q['correct_options']), len(q['options']))
            self.assertIn(q['kind'], ['single_choice', 'multiple_choice', 'true_false'])
            self.assertIn(q['difficulty'], ['easy', 'medium', 'hard'])
            if q['kind'] in ['single_choice', 'true_false']:
                self.assertEqual(sum(q['correct_options']), 1)
            if q['kind'] == 'true_false':
                self.assertEqual(q['options'], ['True', 'False'])
            coverage[q['skill']].append(q)
        for c in self.catalogue['courses']:
            skills = {s['key'] for s in c['skills']}
            for s in skills:
                self.assertGreaterEqual(len(coverage[s]), 6)
                self.assertEqual(set(q['difficulty'] for q in coverage[s]), {'easy', 'medium', 'hard'})
            for quiz in c['quizzes']:
                self.assertGreater(len(quiz['questions']), 1)
                self.assertEqual(len(set(quiz['questions'])), len(quiz['questions']))
                self.assertGreater(quiz['time_limit_seconds'], 0)
                self.assertTrue(all(questions[k]['skill'] in skills for k in quiz['questions']))

    def test_substantive_attributed_safe_published_content(self):
        hashes = set()
        resource_ids = {r['id'] for r in self.resources['markdown']}
        for c in self.catalogue['courses']:
            if c['publication_status'] != 'published':
                continue
            for ch in c['chapters']:
                for lesson in ch['lessons']:
                    data = p.asset(lesson['content_path'])
                    text = data.decode()
                    self.assertGreater(len(re.findall(r'\w+', text.split('## Source and license')[0])), 75,
                                       lesson['key'])
                    self.assertIn('## Source and license', text)
                    self.assertTrue(lesson['sources'])
                    self.assertTrue(all(s['resource'] in resource_ids for s in lesson['sources']))
                    self.assertEqual(text.count('```') % 2, 0, lesson['key'])
                    outside_code = '\n'.join(text.split('```')[::2])
                    self.assertNotRegex(outside_code, r'(?i)<script\b|\]\(\s*javascript:|<iframe\b|<object\b|<embed\b')
                    h = hashlib.sha256(data).hexdigest()
                    self.assertNotIn(h, hashes, 'Identical published lesson content')
                    hashes.add(h)

    def test_named_dom_excerpts_keep_api_references_and_complete_examples(self):
        lessons = REPO / 'sample-data/materials/expanded-v1/lessons'
        expected = {
            'javascript-dom-01.md': ['`parentNode`', '`childNodes`', 'DOCUMENT_POSITION_DISCONNECTED'],
            'javascript-dom-02.md': ['`querySelector()`', '`Element`'],
            'javascript-dom-04.md': ['<script></script>', 'alternatives', 'sect.appendChild(linkPara)'],
            'javascript-dom-06.md': ['`wheel`', '`touchstart`', '`touchmove`'],
            'javascript-dom-07.md': ['const container = document.querySelector("#container")', 'event.target.style.backgroundColor'],
            'javascript-dom-08.md': ['`FormData.append()`', '`FormData.delete()`', 'before submission'],
            'javascript-dom-09.md': ['function ()', 'modifyText("four")', '<table id="outside">'],
        }
        for filename, required in expected.items():
            text = (lessons / filename).read_text()
            self.assertNotIn('{{', text, filename)
            for value in required:
                self.assertIn(value, text, filename)
        prompt = next(q['prompt'] for q in self.questions
                      if q['key'] == 'course/python-oop/skill/5/question/5')
        code = re.search(r'```python\n(.*?)```', prompt, re.S).group(1)
        namespace = {}
        exec(compile(code, '<MRO question>', 'exec'), namespace)
        self.assertEqual([cls.__name__ for cls in namespace['D'].__mro__[:4]], ['D', 'B', 'C', 'A'])

    def test_named_sql_source_coordinates_locate_pinned_examples(self):
        import html
        resources = {r['id']: r for r in self.resources['adaptations']}
        for course in self.catalogue['courses']:
            if not course['key'].startswith('course/sql-'):
                continue
            for chapter in course['chapters']:
                for lesson in chapter['lessons']:
                    source = lesson['sources'][0]
                    self.assertEqual(source, resources[lesson['key']]['sources'][0])
                    self.assertLessEqual(source['start'], source['end'])
                    raw = p.asset(source['sourcePath']).decode().splitlines()
                    excerpt = '\n'.join(raw[source['start'] - 1:source['end']])
                    code = re.search(r'```sql\n(.*?)```', p.asset(lesson['content_path']).decode(), re.S)
                    if code is None:  # The introductory database-concepts excerpt has no SQL program.
                        self.assertEqual(lesson['key'], 'course/sql-fundamentals/lesson/1')
                        continue
                    normalize = lambda value: re.sub(r'\s+', '', html.unescape(value))
                    self.assertIn(normalize(code.group(1)), normalize(excerpt), lesson['key'])

    def test_resource_integrity_and_verified_media(self):
        for category in ['markdown', 'pdfs', 'licenses', 'adaptations']:
            for r in self.resources.get(category, []):
                self.assertEqual(hashlib.sha256(p.asset(r['path'])).hexdigest(), r['sha256'])
                self.assertTrue(r['sourceUrl'])
                if category != 'licenses':
                    self.assertTrue(r['license'])
                    self.assertTrue(r['licenseUrl'])
                    self.assertTrue(r['attribution'])
                if category == 'pdfs':
                    self.assertTrue(p.asset(r['path']).startswith(b'%PDF-'))
                    self.assertGreater(r['pages'], 0)
        pdf_ids = {m['id'] for m in self.resources['pdfs']}
        video_ids = {m['id'] for m in self.resources['videos']}
        lessons = [l for c in self.catalogue['courses'] for ch in c['chapters'] for l in ch['lessons']]
        self.assertGreaterEqual(len(set(v for l in lessons for v in l['videos'])), 24)
        self.assertGreaterEqual(len(set(v for l in lessons for v in l['pdfs'])), 16)
        self.assertTrue(all(set(l['pdfs']).issubset(pdf_ids) and set(l['videos']).issubset(video_ids)
                            for l in lessons))
        for v in self.resources['videos']:
            self.assertRegex(v['id'], r'^[A-Za-z0-9_-]{11}$')
            self.assertEqual(v['embedUrl'], 'https://www.youtube-nocookie.com/embed/' + v['id'])
            self.assertTrue(v['verification'])


class Custody(unittest.TestCase):
    def test_credential_derivation_unique_and_conforming(self):
        import base64
        root = base64.b64encode(bytes(range(32))).decode()
        passwords = [p.password(root, 'user/learner-' + str(i)) for i in range(100)]
        self.assertEqual(len(set(passwords)), 100)
        self.assertTrue(all(len(x) >= 15 and len(x.encode()) <= 72 for x in passwords))
        self.assertEqual(passwords[0], p.password(root, 'user/learner-0'))
        self.assertNotEqual(passwords[0], p.password(base64.b64encode(b'x' * 32).decode(), 'user/learner-0'))

    def test_private_state_round_trip_and_permissions(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary).resolve() / 'custody'
            self.assertEqual(p.secure_directory(directory), directory)
            p.private_write(directory / 'state.json', {'stage': 'prepared'})
            self.assertEqual(p.private_read(directory / 'state.json'), {'stage': 'prepared'})
            self.assertEqual((directory / 'state.json').stat().st_mode & 0o777, 0o600)
            p.private_write(directory / 'state.json', {'stage': 'complete'})
            self.assertEqual(p.private_read(directory / 'state.json'), {'stage': 'complete'})

    def test_unsafe_directory_and_symlinks_refused(self):
        with tempfile.TemporaryDirectory() as temporary:
            base = Path(temporary).resolve()
            unsafe = base / 'public'; unsafe.mkdir(mode=0o755)
            with self.assertRaises(p.Refused):
                p.secure_directory(unsafe)
            target = base / 'target'; target.mkdir(mode=0o700)
            link = base / 'linked'; link.symlink_to(target, target_is_directory=True)
            with self.assertRaises(p.Refused):
                p.secure_directory(link)
            with self.assertRaises(p.Refused):
                p.secure_directory(link / 'nested')
            data = target / 'data'; data.write_text('{}'); data.chmod(0o600)
            linked = base / 'data-link'; linked.symlink_to(data)
            with self.assertRaises(p.Refused):
                p.private_read(linked)
            hardlink = base / 'hard-link'; os.link(data, hardlink)
            with self.assertRaises(p.Refused):
                p.private_read(hardlink)

    def test_concurrent_provisioning_lock_refused(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            with p.exclusive(directory):
                with self.assertRaises(p.Refused):
                    with p.exclusive(directory):
                        self.fail('Concurrent provisioning admitted')

    def test_checkout_cannot_hold_credentials(self):
        with self.assertRaises(p.Refused):
            p.secure_directory(REPO)
        with self.assertRaises(p.Refused):
            p.secure_directory(REPO / 'backend' / 'target' / 'custody')


class CredentialDisplay(unittest.TestCase):
    def test_noninteractive_lookup_emits_no_secret(self):
        import contextlib
        import io
        output = io.StringIO()
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
            with patch.object(p.os, 'open', side_effect=OSError('No controlling terminal')):
                with self.assertRaises(p.Refused):
                    p.display_credential('example@example.test', 'unit-test-only')
        self.assertEqual(output.getvalue(), '')

    def test_checked_terminal_receives_selected_value_without_stdout(self):
        import contextlib
        import io
        output = io.StringIO()
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
            with patch.object(p.os, 'open', return_value=123), patch.object(p.os, 'isatty', return_value=True), \
                 patch.object(p.os, 'write', side_effect=lambda fd, data: len(data)) as write, \
                 patch.object(p.os, 'close') as close:
                p.display_credential('example@example.test', 'unit-test-only')
                self.assertEqual(write.call_args.args, (123, b'example@example.test\nunit-test-only\n'))
                close.assert_called_once_with(123)
        self.assertEqual(output.getvalue(), '')


class AnswerRecovery(unittest.TestCase):
    def test_pending_save_requires_exact_persisted_masks(self):
        expected = [{'questionId': '10000000-0000-5000-8000-000000000001', 'selectedOptions': [True, False]}]
        task = object.__new__(p.Provisioner)
        task.state = {'journal': {'save': {'state': 'pending'}}}
        task.save = lambda: None
        task.request = lambda *a, **kw: self.fail('Unknown writes must never replay')
        observed = {'status': 'active', 'questions': [{'questionId': '10000000-0000-5000-8000-000000000001', 'selectedOptions': [False, False]}]}
        def reconcile():
            return observed if p.answers_match_readback(observed, expected) else None
        with self.assertRaises(p.Refused):
            task.mutate('save', 'PUT', '/answers', 'actor', reconcile=reconcile)
        self.assertEqual(task.state['journal']['save']['state'], 'pending')
        observed['questions'][0]['selectedOptions'] = [True, False]
        task.mutate('save', 'PUT', '/answers', 'actor', reconcile=reconcile)
        self.assertEqual(task.state['journal']['save']['state'], 'done')

    def test_duplicate_membership_and_malformed_masks_cannot_settle(self):
        expected = [{'questionId': '10000000-0000-5000-8000-000000000001', 'selectedOptions': [True, False]}]
        base = {'questionId': '10000000-0000-5000-8000-000000000001', 'selectedOptions': [True, False]}
        for questions in [[base, base], [], [{**base, 'questionId': 'other'}],
                          [{**base, 'selectedOptions': [1, 0]}],
                          [{**base, 'selectedOptions': [True]}]]:
            self.assertFalse(p.answers_match_readback({'status': 'active', 'questions': questions}, expected))



class CapabilityRecovery(unittest.TestCase):
    """Faults against the actual verifier journal; these are offline regressions."""
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location('sd05_verify_api', HERE / 'verify_api.py')
        cls.v = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.v)

    def probe(self, report=None, *, actual_publication_reads=False):
        import copy
        from types import SimpleNamespace
        probe = object.__new__(self.v.Probe)
        probe.report = copy.deepcopy(report) if report else {'schema': 2, 'operations': {}, 'observations': [], 'extras': {}}
        probe.scope = ''
        probe.p = SimpleNamespace(token=lambda actor: None)
        probe.save = lambda: None
        if not actual_publication_reads:
            probe.capture_publications = lambda changes: json.loads(json.dumps(changes))
        return probe

    def test_previous_pass_never_accepts_current_http_failure(self):
        probe = self.probe()
        probe.request = lambda *a, **kw: (200, {}, {})
        probe.read('audit', '/audit', 'actor')
        probe.request = lambda *a, **kw: (503, {}, {})
        with self.assertRaises(p.Refused): probe.read('audit', '/audit', 'actor')
        self.assertEqual([row['status'] for row in probe.report['observations']], ['PASS', 'FAIL'])

    def test_failed_reversible_read_restores_then_opens_distinct_cycle(self):
        probe = self.probe(); visibility = ['published']; writes = []
        def request(method, path, actor, body=None, *args):
            if method == 'PUT': visibility[0] = body['publicationStatus']; writes.append(visibility[0])
            return 200, {}, {}
        probe.request = request
        changes = [('/publication', 'owner', {'publicationStatus': 'hidden'}, {'publicationStatus': 'published'})]
        def failed():
            self.assertEqual(visibility[0], 'hidden')
            probe.check('denial', False, {})
        with self.assertRaises(p.Refused): probe.reversible('visibility', changes, failed)
        self.assertEqual(visibility[0], 'published')
        probe = self.probe(probe.report); probe.request = request
        probe.reversible('visibility', changes, lambda: self.assertEqual(visibility[0], 'hidden'))
        self.assertEqual(writes, ['hidden', 'published', 'hidden', 'published'])
        probe.reversible('visibility', changes, lambda: self.fail('Completed cycle replayed'))
        self.assertEqual(len(writes), 4)

    def test_interruption_after_hide_or_restore_reconciles_before_new_cycle(self):
        class Interrupted(BaseException): pass
        for point in ('change/0', 'restore/0'):
            with self.subTest(point=point):
                probe = self.probe(); visibility = ['published']; writes = []; durable = {}; interrupted = [False]
                def request(method, path, actor, body=None, *args):
                    visibility[0] = body['publicationStatus']; writes.append(visibility[0])
                    return 200, {}, {}
                def save():
                    import copy
                    durable['report'] = copy.deepcopy(probe.report)
                    if not interrupted[0] and any(key.endswith(point) and row['state'] == 'done' for key, row in probe.report['operations'].items()):
                        interrupted[0] = True
                        raise Interrupted()
                probe.request = request; probe.save = save
                changes = [('/publication', 'owner', {'publicationStatus': 'hidden'}, {'publicationStatus': 'published'})]
                with self.assertRaises(Interrupted): probe.reversible('visibility', changes, lambda: None)
                resumed = self.probe(durable['report']); resumed.request = request
                resumed.reversible('visibility', changes, lambda: self.assertEqual(visibility[0], 'hidden'))
                self.assertEqual(writes, ['hidden', 'published'] * (2 if point == 'change/0' else 1))
                self.assertEqual(visibility[0], 'published')

    def test_unknown_reversible_outcome_blocks_all_replay(self):
        probe = self.probe(); calls = []
        def unknown(*args): calls.append(args); raise p.Refused('UNKNOWN')
        probe.request = unknown
        changes = [('/publication', 'owner', {'publicationStatus': 'hidden'}, {'publicationStatus': 'published'})]
        with self.assertRaises(p.Refused): probe.reversible('visibility', changes, lambda: None)
        with self.assertRaises(p.Refused): probe.reversible('visibility', changes, lambda: None)
        self.assertEqual(len(calls), 1)

    def test_failed_order_observation_requires_original_readback_before_another_cycle(self):
        probe=self.probe();order=['one','two'];writes=[];repair=[False]
        with tempfile.TemporaryDirectory() as temp:
            journal=Path(temp)/'order.json';probe.save=lambda:p.private_write(journal,probe.report)
            def request(method,path,actor,body=None,*args):
                if method=='GET':return 200,{'orderedIds':order[:]},{}
                writes.append(body['orderedIds'][:])
                if body['orderedIds']==['two','one'] or repair[0]:order[:]=body['orderedIds']
                return 200,{},{}
            probe.request=request
            changes=[('/course/chapters/order','owner',{'orderedIds':['two','one']},{'orderedIds':['one','two']})]
            def restored():
                actual=probe.read('original-order','/course','owner')['orderedIds']
                probe.check('exact-original-order',actual==['one','two'],actual)
            def failed():raise p.Refused('Temporary order read failed')
            with self.assertRaises(p.Refused):probe.reversible('order',changes,failed,restore_check=restored)
            durable=p.private_read(journal);probe.report.clear()
            probe=self.probe(durable);probe.save=lambda:p.private_write(journal,probe.report);probe.request=request
            with self.assertRaises(p.Refused):probe.reversible('order',changes,lambda:None,restore_check=restored)
            self.assertEqual(len(writes),2)
            self.assertEqual(probe.report['reversible_units']['order']['attempt'],1)
            order[:]=['one','two'];repair[0]=True
            probe.reversible('order',changes,lambda:self.assertEqual(order,['two','one']),restore_check=restored)
            self.assertEqual(len(writes),4)
            self.assertEqual(order,['one','two'])

    def test_known_rejected_restore_requires_manual_reconciliation_without_any_retry_request(self):
        probe=self.probe(actual_publication_reads=True);visibility=['published'];calls=[]
        with tempfile.TemporaryDirectory() as temp:
            journal=Path(temp)/'probe.json';probe.save=lambda:p.private_write(journal,probe.report)
            def request(method,path,actor,body=None,*args):
                calls.append(method)
                if method=='GET':return 200,{'published':visibility[0]=='published'},{}
                if body['publicationStatus']=='published':return 403,{},{}
                visibility[0]='hidden';return 200,{},{}
            probe.request=request
            changes=[('/api/courses/course/quizzes/quiz/publication','owner',{'publicationStatus':'hidden'},{'publicationStatus':'published'})]
            with self.assertRaises(p.Refused):probe.reversible('visibility',changes,lambda:None,publication=True)
            durable=p.private_read(journal);probe.report.clear()
            self.assertEqual(durable['operations']['visibility/1/restore/0']['state'],'rejected')
            self.assertEqual(visibility[0],'hidden')
            resumed=self.probe(durable,actual_publication_reads=True)
            resumed.request=lambda *a,**kw:self.fail('Known rejected restoration was replayed or a new cycle opened')
            with self.assertRaisesRegex(p.Refused,'definitively rejected'):
                resumed.reversible('visibility',changes,lambda:self.fail('Observation replayed'),publication=True)
            self.assertEqual(calls,['GET','PUT','PUT'])

    def test_checkpoint_resume_does_not_duplicate_business_create_or_extra(self):
        probe = self.probe(); calls = []
        probe.request = lambda *args: (calls.append(args) or (201, {'id': 'known-id'}, {}))
        def create():
            result = probe.call('create', 'POST', '/courses', 'owner', {'title': 'fixture'}, (201,))
            probe.report['extras']['course'] = result['id']
            return result
        self.assertEqual(probe.step('authoring', create), {'id': 'known-id'})
        probe.step('authoring', lambda: self.fail('Completed step replayed'))
        self.assertEqual(len(calls), 1)
        with self.assertRaises(p.Refused):
            probe.scope = 'authoring/'
            probe.call('create', 'POST', '/courses', 'owner', {'title': 'different'}, (201,))

    def test_publication_notification_requires_exact_lesson_and_recovers(self):
        probe = self.probe(actual_publication_reads=True)
        notifications = [{'id':'old','message':'New lesson in "Fixture course": "Fixture lesson".'}]
        visibility = ['published']; fail_after_restore = [True]; writes = []
        directory = tempfile.TemporaryDirectory(); self.addCleanup(directory.cleanup)
        journal = Path(directory.name)/'notification-journal.json'
        probe.save = lambda: p.private_write(journal,probe.report)
        course = {'key': 'course/fixture', 'title': 'Fixture course', 'instructor': 'owner'}
        lesson = {'key': 'course/fixture/lesson/1', 'title': 'Fixture lesson'}
        def request(method, path, actor, body=None, *args):
            if method == 'PUT':
                writes.append(body['publicationStatus'])
                visibility[0] = body['publicationStatus']
                if visibility[0] == 'published': notifications.append({'id': str(len(notifications)), 'message': 'Unrelated event'})
                return 200, {}, {}
            if method == 'GET' and '/api/instructor/' in path:
                return 200, {'publicationStatus': visibility[0]}, {}
            if 'notifications' in path:
                if fail_after_restore[0] and writes and visibility[0]=='published':
                    fail_after_restore[0] = False
                    raise p.Refused('Interrupted read')
                return 200, {'content': notifications[:]}, {}
            return (404 if visibility[0] == 'hidden' else 200), {}, {}
        probe.request = request
        with self.assertRaises(p.Refused): self.v.content_publication(probe, course, [lesson])
        self.assertEqual(visibility[0], 'published')
        self.assertIn('content-publication/cycle/1/baseline', probe.report['inputs'])
        durable = p.private_read(journal); probe.report.clear()
        probe = self.probe(durable, actual_publication_reads=True)
        probe.save = lambda: p.private_write(journal,probe.report)
        probe.request = request
        with self.assertRaises(p.Refused): self.v.content_publication(probe, course, [lesson])
        self.assertEqual(writes, ['hidden', 'published'])
        # The original producer event becomes visible later. Retrying only reads
        # must keep the initial baseline and must never publish another event.
        notifications.append({'id': 'delayed', 'message': 'New lesson in "Fixture course": "Fixture lesson".'})
        self.v.content_publication(probe, course, [lesson])
        self.assertEqual(visibility[0], 'published')
        self.assertEqual(probe.report['reversible_units']['content-publication/cycle']['attempt'], 1)
        self.assertEqual(writes, ['hidden', 'published'])
        self.assertEqual(probe.report['reversible_units']['content-publication/cycle']['baseline'], ['old'])

    def test_publication_requires_exclusive_ack_before_custody_or_target_access(self):
        with patch.object(self.v.module, 'validate_profile', side_effect=AssertionError('Admission touched')), \
                patch.object(self.v.module, 'secure_directory', side_effect=AssertionError('Custody touched')):
            with self.assertRaisesRegex(p.Refused, 'exclusive-use'):
                self.v.Probe(Path('/unused'))
        with tempfile.TemporaryDirectory() as temp:
            state=Path(temp)/'must-not-be-created'
            result=subprocess.run([sys.executable,'-B',str(HERE/'verify_api.py'),'--state',str(state),'--execute'],capture_output=True,text=True)
            self.assertNotEqual(result.returncode,0)
            self.assertIn('--ack-exclusive-use',result.stderr)
            self.assertFalse(state.exists())

    def test_acknowledged_but_ineffective_publication_restore_requires_read_only_reconciliation(self):
        quiz='/api/courses/course/quizzes/quiz/publication'
        for fault in ('ineffective','unavailable'):
            with self.subTest(fault=fault):
                probe=self.probe(actual_publication_reads=True);state=['published'];writes=[];fail_read=[True]
                def request(method,path,actor,body=None,*args):
                    if method=='PUT':
                        writes.append(body['publicationStatus'])
                        if body['publicationStatus']=='hidden' or fault=='unavailable':state[0]=body['publicationStatus']
                        return 200,{},{}
                    self.assertEqual(path,quiz.removesuffix('/publication'))
                    if len(writes)==2 and fault=='unavailable' and fail_read[0]:return 503,{},{}
                    return 200,{'published':state[0]=='published'},{}
                probe.request=request
                changes=[(quiz,'owner',{'publicationStatus':'hidden'},{'publicationStatus':'published'})]
                with self.assertRaises(p.Refused):probe.reversible('visibility',changes,lambda:None,publication=True)
                self.assertEqual(probe.report['reversible_units']['visibility']['state'],'restored')
                probe=self.probe(probe.report,actual_publication_reads=True);probe.request=request
                with self.assertRaises(p.Refused):probe.reversible('visibility',changes,lambda:self.fail('Observation replayed'),publication=True)
                self.assertEqual(writes,['hidden','published'])
                # External reconciliation repairs the fixture; the verifier only reads.
                state[0]='published';fail_read[0]=False
                probe.reversible('visibility',changes,lambda:self.fail('Observation replayed'),publication=True)
                self.assertEqual(probe.report['reversible_units']['visibility']['state'],'done')
                self.assertEqual(writes,['hidden','published'])

    def test_hidden_lesson_or_quiz_causes_zero_publication_writes(self):
        lesson='/api/instructor/courses/course/lessons/lesson/publication'
        quiz='/api/courses/course/quizzes/quiz/publication'
        for states in ({lesson:'hidden'}, {quiz:'hidden'}, {lesson:'published',quiz:'hidden'}):
            with self.subTest(states=states):
                probe=self.probe(actual_publication_reads=True); writes=[]
                def request(method,path,actor,body=None,*args):
                    if method!='GET': writes.append(path); self.fail('Visibility changed before all originals were admitted')
                    state=states[path+'/publication']
                    return 200,({'publicationStatus':state} if '/lessons/' in path else {'published':state=='published'}),{}
                probe.request=request
                changes=[(path,'owner',{'publicationStatus':'hidden'},{'publicationStatus':'published'}) for path in states]
                with self.assertRaisesRegex(p.Refused,'required original state'):
                    probe.reversible('visibility',changes,lambda:None,publication=True)
                self.assertEqual(writes,[])
                self.assertEqual(probe.report['operations'],{})

    def test_publication_snapshot_precedes_all_writes_and_survives_process_restart(self):
        class Interrupted(BaseException): pass
        lesson='/api/instructor/courses/course/lessons/lesson/publication'
        quiz='/api/courses/course/quizzes/quiz/publication'
        for boundary in ('snapshot','hide'):
            with self.subTest(boundary=boundary), tempfile.TemporaryDirectory() as temp:
                journal=Path(temp)/'probe.json'; states={lesson:'published',quiz:'published'}; calls=[]
                probe=self.probe(actual_publication_reads=True); crashed=False
                changes=[(path,'owner',{'publicationStatus':'hidden'},{'publicationStatus':'published'}) for path in states]
                def request(method,path,actor,body=None,*args):
                    calls.append((method,path))
                    if method=='PUT': states[path]=body['publicationStatus']; return 200,{},{}
                    state=states[path+'/publication']
                    return 200,({'publicationStatus':state} if '/lessons/' in path else {'published':state=='published'}),{}
                def save():
                    nonlocal crashed
                    p.private_write(journal,probe.report)
                    unit=probe.report.get('reversible_units',{}).get('visibility')
                    reached=unit is not None if boundary=='snapshot' else probe.report['operations'].get('visibility/1/change/0',{}).get('state')=='done'
                    if reached and not crashed: crashed=True; raise Interrupted()
                probe.request=request; probe.save=save
                with self.assertRaises(Interrupted):probe.reversible('visibility',changes,lambda:None,publication=True)
                durable=p.private_read(journal)
                self.assertEqual(durable['reversible_units']['visibility']['captured_changes'],json.loads(json.dumps(changes)))
                if boundary=='hide':self.assertEqual(states[lesson],'hidden')
                probe.report.clear()
                resumed=self.probe(durable,actual_publication_reads=True);resumed.request=request
                resumed.save=lambda:p.private_write(journal,resumed.report)
                resumed.reversible('visibility',changes,lambda:self.assertTrue(all(v=='hidden' for v in states.values())),publication=True)
                self.assertTrue(all(v=='published' for v in states.values()))
                first_put=next(i for i,c in enumerate(calls) if c[0]=='PUT')
                self.assertGreaterEqual(first_put,2)
                self.assertEqual([c[0] for c in calls[:2]],['GET','GET'])
                self.assertEqual(p.private_read(journal)['reversible_units']['visibility']['state'],'done')

    def test_legacy_or_changed_publication_originals_cannot_republish(self):
        changes=[('/api/instructor/courses/course/lessons/lesson/publication','owner',{'publicationStatus':'hidden'},{'publicationStatus':'published'})]
        bindings=json.loads(json.dumps(changes))
        variants=[{'state':'active','attempt':1},
                  {'state':'active','attempt':1,'publication':True,'bindings':bindings,'captured_changes':[]},
                  {'state':'active','attempt':1,'publication':True,'bindings':[[*bindings[0][:3],{'publicationStatus':'hidden'}]],'captured_changes':bindings}]
        for unit in variants:
            probe=self.probe(actual_publication_reads=True)
            probe.report['reversible_units']={'visibility':unit}
            probe.request=lambda *a,**kw:self.fail('Unbound restoration or original read was sent')
            with self.assertRaises(p.Refused):probe.reversible('visibility',changes,lambda:None,publication=True)
        probe=self.probe(actual_publication_reads=True)
        probe.report['reversible_units']={'visibility':{'state':'done','attempt':1,'result':'historical'}}
        probe.request=lambda *a,**kw:self.fail('Completed history replayed')
        self.assertEqual(probe.reversible('visibility',changes,lambda:None,publication=True),'historical')

    def test_reorder_cycles_keep_real_course_readbacks_without_publication_gets(self):
        probe=self.probe(actual_publication_reads=True)
        base='/api/instructor/courses/course'
        chapter_path=base+'/chapters/order';lesson_path=base+'/chapters/chapter/lessons/order'
        states={chapter_path:['chapter-1','chapter-2'],lesson_path:['lesson-1','lesson-2']};calls=[]
        def request(method,path,actor,body=None,*args):
            calls.append((method,path))
            if method=='PUT':states[path]=body['orderedIds'];return 200,{},{}
            self.assertEqual(path,base,'Reorder sent an unsupported publication-state GET')
            return 200,{'chapters':states[chapter_path][:],'lessons':states[lesson_path][:]},{}
        probe.request=request
        for key,path,field in [('lab/chapter-order',chapter_path,'chapters'),('lab/lesson-order',lesson_path,'lessons')]:
            original=states[path][:]
            def observe(field=field,original=original):
                value=probe.read('order-read',base,'owner')
                self.assertEqual(value[field],original[::-1])
            probe.reversible(key,[(path,'owner',{'orderedIds':original[::-1]},{'orderedIds':original})],observe)
            self.assertEqual(states[path],original)
        self.assertEqual(sum(method=='PUT' for method,_ in calls),4)
        self.assertEqual(sum(method=='GET' for method,_ in calls),2)

    def test_actual_lab_order_restoration_reads_exact_course_order_before_completion(self):
        class FinishedOrders(Exception):pass
        admission=p.validate_profile('expanded-v1')
        for fault in (None,'chapters','lessons'):
            with self.subTest(fault=fault):
                probe=self.probe(actual_publication_reads=True);probe.admission=admission
                base='/api/instructor/courses/lab';chapters={};order=[];puts=[];count=0
                def request(method,path,actor,body=None,*args):
                    nonlocal count
                    if method=='GET':
                        if actor==self.v.OTHER:return 404,{},{}
                        if path!=base:return 200,{'id':'workshop','publicationStatus':'hidden'},{}
                        return 200,{'chapters':[{'id':cid,'lessons':[{'id':lid} for lid in chapters[cid]]} for cid in order]},{}
                    if method=='POST':
                        if path=='/api/instructor/courses':return 201,{'id':'lab'},{}
                        count+=1;identity='item-'+str(count)
                        if path.endswith('/chapters'):chapters[identity]=[];order.append(identity)
                        else:chapters[path.split('/')[-2]].append(identity)
                        return 201,{**body,'id':identity},{}
                    if path.endswith('/order'):
                        kind='chapters' if path==base+'/chapters/order' else 'lessons'
                        puts.append((kind,body['orderedIds'][:]))
                        restoring=sum(k==kind for k,_ in puts)>1
                        if kind==fault and restoring:return 200,{},{}
                        if kind=='chapters':order[:]=body['orderedIds']
                        else:chapters[path.split('/')[-3]][:]=body['orderedIds']
                    elif body and 'owner revision' in body.get('title',''):raise FinishedOrders()
                    return 200,{},{}
                probe.request=request
                if fault is None:
                    with self.assertRaises(FinishedOrders):self.v.lab(probe,admission[1])
                    self.assertTrue(all(v['state']=='done' for v in probe.report['reversible_units'].values()))
                    continue
                with self.assertRaises(p.Refused):self.v.lab(probe,admission[1])
                key='lab/chapter-order' if fault=='chapters' else 'lab/lesson-order'
                self.assertEqual(probe.report['reversible_units'][key]['state'],'restored')
                with self.assertRaises(p.Refused):self.v.lab(probe,admission[1])
                self.assertEqual(sum(k==fault for k,_ in puts),2,'Retry rewrote an acknowledged order')
                original=probe.report['reversible_units'][key]['captured_changes'][0][3]['orderedIds']
                if fault=='chapters':order[:]=original
                else:chapters[order[0]][:]=original
                with self.assertRaises(FinishedOrders):self.v.lab(probe,admission[1])
                self.assertEqual(probe.report['reversible_units'][key]['state'],'done')
                self.assertEqual(sum(k==fault for k,_ in puts),2)

    def test_authoring_consumes_only_the_captured_verified_lesson_buffer(self):
        _, catalogue, _, resources = p.validate_profile('expanded-v1')
        lesson = catalogue['courses'][0]['chapters'][0]['lessons'][0]
        path = lesson['content_path']; original = p.asset(path)
        with patch.dict(p.verified_asset.__globals__, {'asset': lambda selected: original + b'changed'}):
            with self.assertRaises(p.Refused): self.v.captured_lessons([lesson], resources)
        original_open = Path.open
        reads = []
        def once(selected, mode='r', *args, **kwargs):
            if Path(selected).resolve() != (REPO / path).resolve():
                return original_open(Path(selected), mode, *args, **kwargs)
            reads.append(str(selected))
            if len(reads) > 1:
                raise AssertionError('Verified Lesson was reopened')
            return io.BytesIO(original) if 'b' in mode else io.StringIO(original.decode())
        with patch.object(Path, 'open', once), patch('builtins.open', once):
            captured = self.v.captured_lessons([lesson], resources)
        self.assertEqual(len(reads), 1)
        self.assertEqual(captured[path], original.decode())

    def test_capability_bindings_and_partial_evidence_are_truthful(self):
        rows = {row['id']: row for row in read('capabilities.json')['capabilities']}
        self.assertIn('user/learner-060', rows['auth.access']['dataset_bindings']['account_logical_keys'])
        catalogue = {row['key']: row for row in read('catalogue.json')['courses']}
        bound = rows['course.details']['dataset_bindings']['course_logical_keys']
        self.assertEqual(len({catalogue[key]['language'] for key in bound}), 8)
        for key in ('auth.access', 'auth.session', 'course.details', 'assessment.submission', 'admin.moderation', 'frontend.learner', 'frontend.instructor', 'frontend.admin'):
            self.assertEqual(rows[key]['status'], 'PARTIALLY_VERIFIED')
            self.assertTrue(rows[key]['historical_observations'])

    def test_retired_custody_cannot_start_optional_verification(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory).resolve()
            p.private_write(state / 'inventory.json', {'schema': p.SCHEMA, 'owner': os.getuid(),
                'checkout': str(p.REPO), 'profile': 'expanded-v1', 'status': 'retiring'})
            p.private_write(state / 'credentials.json', {})
            with patch.object(self.v.module.Provisioner, 'verify_targets', side_effect=AssertionError('Retired target contacted')):
                with self.assertRaisesRegex(p.Refused, 'ready owned'):
                    self.v.Probe(state, exclusive_use=True)
            self.assertFalse((state / 'api-capability-journal.json').exists())

    def test_mastery_resume_skips_prior_states_and_never_starts_duplicate_attempts(self):
        for persisted in (False, True):
            with self.subTest(persisted=persisted):
                self.mastery_resume('weak-final', persisted)

    def test_timer_hidden_before_phase_checkpoint_resumes_without_hidden_quiz_read(self):
        self.mastery_resume('timer-hide', True)

    def test_timer_hide_acknowledged_only_in_memory_refuses_unknown_replay(self):
        self.mastery_resume('timer-hide', False)

    def test_timer_expiry_checkpoint_recovers_from_last_durable_save(self):
        for persisted in (False, True):
            with self.subTest(persisted=persisted):
                self.mastery_resume('timer-expiry', persisted)

    def mastery_resume(self, point, persisted):
        class Interrupted(BaseException): pass
        skill = 'course/cpp-fundamentals/skill/1'
        bank = {key: {'skill': skill, 'difficulty': 'hard', 'correct_options': [True, False]}
                for key in ('question/1', 'question/2', 'question/3')}
        quizzes = [{'key': 'quiz/diagnostic', 'kind': 'diagnostic', 'publication_status': 'published', 'questions': ['question/1', 'question/2']},
                   {'key': 'quiz/final', 'kind': 'test', 'publication_status': 'published', 'questions': list(bank)},
                   {'key': 'quiz/hard', 'kind': 'practice', 'publication_status': 'published', 'questions': ['question/1']}]
        course = {'key': 'course/cpp-fundamentals', 'instructor': 'owner', 'skills': [{'key': skill}], 'quizzes': quizzes,
                  'chapters': [{'lessons': [{'key': 'lesson/1', 'skills': [skill]}]}]}
        policy = {'weak': {'numerator': 1, 'denominator': 2}}
        cat = {'courses': [course], 'policy': policy}
        state = {'mastery': 'unknown', 'hard_hidden': False, 'timer_hidden': False,
                 'attempts': {}, 'initial_reads': 0}
        probe = self.probe(actual_publication_reads=True)
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        journal = Path(directory.name) / 'journal.json'
        crashed = False
        owner_quiz_reads = []
        def request(method, path, actor, body=None, headers=None, authenticated=True):
            if method == 'GET' and path.endswith('/quizzes/' + self.v.module.uid('quiz/hard')):
                owner_quiz_reads.append(actor)
                self.assertEqual(actor, 'owner')
                return 200, {'published': not state['hard_hidden']}, {}
            if method == 'GET' and path.endswith('/mastery-map') and '/instructor/' not in path:
                if state['mastery'] == 'unknown': state['initial_reads'] += 1
                return 200, {'skills': [{'state': state['mastery']}]}, {}
            if method == 'GET' and path.endswith('/adaptive-guidance'):
                return 200, {'placementOffered': state['mastery'] == 'unknown', 'currentRecommendation': None}, {}
            if method == 'GET' and path.endswith('/practice-recommendation'):
                difficulty = {'unknown': 'easy', 'mastered': 'hard', 'weak': 'easy', 'learning': 'medium'}[state['mastery']]
                return 200, {'recommendation': {'targetDifficulty': difficulty,
                    'difficulty': 'medium' if state['hard_hidden'] else difficulty, 'fallback': state['hard_hidden']}}, {}
            if method == 'PUT' and path.endswith('/publication'):
                if self.v.module.uid('quiz/hard') in path: state['hard_hidden'] = body['publicationStatus'] == 'hidden'
                if '/quizzes/timer/' in path: state['timer_hidden'] = body['publicationStatus'] == 'hidden'
                return 200, {}, {}
            if path.endswith('/adaptive-settings'):
                if method == 'GET': return 200, {'adaptiveEnabled': True, 'policy': policy}, {'ETag': '"fixture"'}
                return (200 if body['policy'] == policy else 409), {}, {}
            if method == 'POST' and path.endswith('/quizzes'): return 201, {'id': 'timer'}, {}
            if method == 'POST' and path.endswith('/attempts'):
                if self.v.module.uid('quiz/diagnostic') in path and state['attempts']: return 409, {}, {}
                aid = str(len(state['attempts']) + 1); state['attempts'][aid] = path
                return 201, {'attemptId': aid}, {}
            if method == 'POST' and path.endswith('/submission'):
                answers = [{'questionId': row['questionId'], 'correct': row['selectedOptions'] == [True, False]} for row in body['answers']]
                number = len(state['attempts'])
                state['mastery'] = {1: 'mastered', 2: 'weak', 3: 'learning'}[number]
                return 200, {'answers': answers, 'scorePercentage': sum(row['correct'] for row in answers)*100/len(answers)}, {}
            if method == 'GET' and '/timer/attempts/' in path:
                if state['timer_hidden']: return 404, {}, {}
                return 200, {'status': 'submitted', 'scorePercentage': 0, 'startedAt': 'start', 'expiresAt': 'expiry', 'submittedAt': 'end'}, {}
            return 200, {}, {}
        def save():
            nonlocal crashed
            checkpoint = {'weak-final': 'mastery/attempt/weak-final', 'timer-expiry': 'timer/expiry-readback'}
            reached = (checkpoint[point] in probe.report.get('checkpoints', {}) if point in checkpoint
                       else probe.report['operations'].get('timer/hide', {}).get('state') == 'done')
            if reached and not crashed and not persisted:
                crashed = True
                raise Interrupted()
            p.private_write(journal, probe.report)
            if reached and not crashed:
                crashed = True
                raise Interrupted()
        probe.request = request; probe.save = save
        with self.assertRaises(Interrupted): self.v.mastery(probe, cat, bank)
        self.assertEqual(owner_quiz_reads, ['owner','owner'])
        self.assertEqual(state['mastery'], 'weak' if point == 'weak-final' else 'learning')
        self.assertEqual(len(state['attempts']), 2 if point == 'weak-final' else 4)
        durable = p.private_read(journal)
        if point == 'weak-final':
            self.assertEqual('mastery/attempt/weak-final' in durable.get('checkpoints', {}), persisted)
        if point == 'timer-hide':
            self.assertEqual(durable['operations']['timer/hide']['state'], 'done' if persisted else 'pending')
        # Discard all process memory. Only server effects and the last successful
        # atomic journal write survive, including an unresolved mutation intention.
        probe.report.clear()
        resumed = self.probe(durable, actual_publication_reads=True); resumed.request = request
        resumed.save = lambda: p.private_write(journal, resumed.report)
        if point == 'timer-hide' and not persisted:
            with self.assertRaisesRegex(p.Refused, 'reconcile before retry'):
                self.v.mastery(resumed, cat, bank)
            self.assertEqual(len(state['attempts']), 4)
            self.assertTrue(state['timer_hidden'])
            self.assertEqual(p.private_read(journal)['operations']['timer/hide']['state'], 'pending')
            return
        self.v.mastery(resumed, cat, bank)
        self.assertEqual(state['mastery'], 'learning')
        self.assertEqual(len(state['attempts']), 4)  # diagnostic, two finals, one separate timer
        self.assertEqual(state['initial_reads'], 1)
        self.assertEqual(len(resumed.report['extras']['graded_attempts']), 3)
        self.assertFalse(state['hard_hidden'])


class LiveGuards(unittest.TestCase):
    """Explicit --live only: target the recorded SD05-owned disposable stack."""
    @classmethod
    def setUpClass(cls):
        cls.directory = p.secure_directory(Path(os.environ.get('CODEMASTERY_SD05_TEST_STATE', str(p.DEFAULT_STATE))))
        cls.lock = p.exclusive(cls.directory)
        cls.lock.__enter__()
        cls.task = p.Provisioner(cls.directory)
        cls.task.verify_targets()

    @classmethod
    def tearDownClass(cls):
        cls.lock.__exit__(None, None, None)

    def counts(self):
        return self.task.psql("SELECT json_build_array((SELECT count(*) FROM public.users), "
           "(SELECT count(*) FROM public.courses),(SELECT count(*) FROM public.questions),"
           "(SELECT count(*) FROM public.assignments));\n")

    def probe(self, payload, expected, *, identifier=None, database='codemastery_sd05'):
        environment = self.task.docker_env({'PGPASSWORD': self.task.service_secrets()['POSTGRES_PASSWORD'],
            'CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER': identifier or self.task.state['system_identifier']})
        encoded = json.dumps(payload, ensure_ascii=True).replace('\\', '\\\\').replace("'", "\\'")
        sql = "\\set expanded_payload '" + encoded + "'\n" + (HERE / 'load.sql').read_text()
        args = ['docker', 'exec', '-i', '-e', 'PGPASSWORD', '-e', 'CODEMASTERY_SEED_TARGET_SYSTEM_IDENTIFIER',
                self.task.state['resources']['postgres']['id'], 'psql', '-X', '-q', '-U',
                'codemastery_sd05', '-d', database, '-v', 'ON_ERROR_STOP=1']
        started = time.monotonic()
        result = subprocess.run(args, input=sql.encode(), stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                env=environment, timeout=20)
        # Do not print the SQL payload or captured diagnostics on assertion failure.
        self.assertEqual(result.returncode, 3, 'Probe did not refuse with psql ON_ERROR_STOP')
        self.assertTrue(expected.encode() in result.stderr, 'Expected safe refusal reason absent')
        return time.monotonic() - started

    def empty_payload(self):
        return {'dataset': 'expanded-v1', **{key: [] for key in
            ('users','courses','chapters','lessons','learning_materials','skills',
             'skill_prerequisites','lesson_skills','questions','quizzes','quiz_questions','assignments')}}

    def test_wrong_cluster_refused_before_payload_or_write(self):
        before = self.counts()
        elapsed = self.probe(self.empty_payload(), 'connected cluster is not the expected target', identifier='1')
        self.assertEqual(before, self.counts())
        self.assertLess(elapsed, 10)

    def test_existing_row_conflict_rolls_back(self):
        before = self.counts()
        catalogue = read('catalogue.json')
        c = catalogue['courses'][0]
        # Read the real existing authoring row; no credential or derived outcome enters this probe.
        existing = json.loads(self.task.psql("SELECT row_to_json(c) FROM public.courses c WHERE id='" + p.uid(c['key']) + "';\n"))
        existing['title'] += ' conflicting import'
        payload = self.empty_payload(); payload['courses'] = [existing]
        self.probe(payload, 'existing row conflicts with expanded inventory')
        self.assertEqual(before, self.counts())

    def test_new_owned_database_without_attestation_refused(self):
        database = 'sd05_guard_probe_' + uuid.uuid4().hex[:12]
        # This database is created inside the positively owned cluster for this test only.
        self.task.psql('CREATE DATABASE ' + database + ';\n')
        try:
            self.probe(self.empty_payload(), 'database is not attested as a disposable seed target', database=database)
        finally:
            # Never guess a target: this exact database has a successful creation acknowledgement above.
            self.task.psql('DROP DATABASE ' + database + ';\n')

    def test_attempt_freezes_missing_membership(self):
        before = self.counts()
        raw = self.task.psql("SELECT row_to_json(q) FROM public.quizzes q WHERE EXISTS "
             "(SELECT 1 FROM public.attempts a WHERE a.quiz_id=q.id) ORDER BY q.id LIMIT 1;\n")
        self.assertTrue(raw, 'A real Attempt is required for the freeze probe')
        quiz = json.loads(raw)
        question_id = self.task.psql("SELECT id FROM public.questions ORDER BY id LIMIT 1;\n")
        payload = self.empty_payload(); payload['quizzes'] = [quiz]
        payload['quiz_questions'] = [{'id': str(uuid.uuid4()), 'quiz_id': quiz['id'],
                                     'question_id': question_id, 'position': 999}]
        self.probe(payload, 'an Attempt freezes Quiz membership')
        self.assertEqual(before, self.counts())

    def test_duplicate_namespace_rows_abort_transaction(self):
        before = self.counts(); c=read('catalogue.json')['courses'][0]
        existing=json.loads(self.task.psql("SELECT row_to_json(c) FROM public.courses c WHERE id='"+p.uid(c['key'])+"';\n"))
        payload=self.empty_payload(); payload['courses']=[existing,existing]
        self.probe(payload,'duplicate identity in inventory')
        self.assertEqual(before,self.counts())


if __name__ == '__main__':
    if '--live' in sys.argv:
        sys.argv.remove('--live')
        unittest.main(defaultTest='LiveGuards')
    else:
        unittest.main(defaultTest=['Inventory', 'Custody', 'AnswerRecovery', 'CredentialDisplay', 'CapabilityRecovery'])
