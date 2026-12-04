"""Offline inventory and credential-custody regressions; no Docker or network writes."""
import collections
import hashlib
import importlib.util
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
        unittest.main(defaultTest=['Inventory', 'Custody', 'AnswerRecovery', 'CredentialDisplay'])
