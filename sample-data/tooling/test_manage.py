"""Profile isolation, manifest admission and failure/recovery regressions; no live services."""
import contextlib
import copy
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tooling import dataset as d, runtime as r


class Profiles(unittest.TestCase):
    def test_all_profiles_validate_without_custody_or_network(self):
        with patch.object(r, 'secure_directory', side_effect=AssertionError('Custody touched')), \
                patch.object(r, 'command', side_effect=AssertionError('External command touched')):
            for name in ('interim-v1', 'final-v1', 'expanded-v1'):
                with self.subTest(name=name), contextlib.redirect_stdout(io.StringIO()):
                    r.main(['validate', '--profile', name])

    def test_dependency_and_exact_account_boundaries(self):
        first, final, expanded = [d.load_profile(name) for name in ('interim-v1', 'final-v1', 'expanded-v1')]
        self.assertEqual(len(first['seeds']), 2)
        self.assertEqual(final['seeds'], expanded['seeds'])
        self.assertEqual(len(final['seeds']), 5)
        self.assertEqual(first['accounts'], ['instructor', 'learner'])
        self.assertEqual(final['accounts'], ['instructor', 'learner', 'admin', 'p1', 'p2', 'p3'])
        self.assertEqual(expanded['composition'], ['interim-v1', 'final-v1', 'expanded-v1'])

    def test_bad_profile_dependency_or_order_fails_closed(self):
        original = d.read_json(d.REPO / 'sample-data/profiles.json')
        for kind in ('cycle', 'unknown', 'duplicate', 'order', 'foreign-account', 'sql-inventory'):
            bad = copy.deepcopy(original)
            if kind == 'cycle': bad['profiles'][0]['extends'] = 'final-v1'
            if kind == 'unknown': bad['profiles'][1]['extends'] = 'other'
            if kind == 'duplicate': bad['profiles'].append(bad['profiles'][0])
            if kind == 'order': bad['profiles'][0]['seeds'].reverse()
            if kind == 'foreign-account': bad['profiles'][0]['accounts'].append('admin')
            if kind == 'sql-inventory': bad['profiles'][1]['counts']['users); DELETE FROM users; --'] = 1
            with self.subTest(kind=kind), patch.object(d, 'read_json', return_value=bad):
                with self.assertRaises(d.Refused): d.load_profile('final-v1')

    def test_baseline_checksum_change_is_rejected(self):
        original = d.asset
        def altered(path):
            data = original(path)
            return data + b'-- drift' if path.endswith('01-users.sql') else data
        with patch.object(d, 'asset', side_effect=altered):
            with self.assertRaises(d.Refused): d.validate_profile('interim-v1')

    def test_selected_profile_emits_only_its_sql_and_inputs(self):
        for profile in ('interim-v1', 'final-v1'):
            with self.subTest(profile=profile), tempfile.TemporaryDirectory() as temp:
                task = r.Provisioner(Path(temp), profile)
                task.state = {'system_identifier': '123', 'phases': {}}
                task.credentials = {'deadlines': {}, 'hashes': {
                    'baseline/' + key: 'test-hash-' + key for key in task.profile['accounts']}}
                events = []
                task.verify_targets = lambda: events.append('verified')
                task.prepare_credentials = lambda accounts: events.append('credentials')
                task.save = task.save_credentials = lambda: None
                calls = []
                task.psql = lambda sql, **kwargs: calls.append((sql, kwargs['extra']))
                task.load({'accounts': [], 'courses': []}, {}, [])
                self.assertEqual(events, ['verified', 'credentials'])
                self.assertEqual([sql for sql, _ in calls], [d.asset(p).decode() for p in task.profile['seeds']])
                for _, inputs in calls:
                    if profile == 'interim-v1':
                        self.assertNotIn('CODEMASTERY_SEED_DATASET', inputs)
                        self.assertNotIn('CODEMASTERY_SEED_ADMIN_PASSWORD_HASH', inputs)
                        self.assertFalse(any('DEADLINE' in key or 'ADAPTIVE' in key for key in inputs))
                    else:
                        self.assertEqual(inputs['CODEMASTERY_SEED_DATASET'], 'final-v1')
                        self.assertIn('CODEMASTERY_SEED_P3_PASSWORD_HASH', inputs)

    def test_guard_failure_precedes_hash_preparation_and_sql(self):
        with tempfile.TemporaryDirectory() as temp:
            task = r.Provisioner(Path(temp), 'interim-v1')
            task.verify_targets = lambda: (_ for _ in ()).throw(d.Refused('Wrong target'))
            task.prepare_credentials = lambda _: self.fail('Credentials prepared before guard')
            task.psql = lambda *a, **kw: self.fail('SQL reached before guard')
            with self.assertRaises(d.Refused): task.load({'accounts': []}, {}, [])


class ManifestAdmission(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        _, cls.catalogue, cls.bank, cls.resources = d.validate_profile('expanded-v1')

    def test_duplicate_json_keys_and_nonfinite_numbers_refused(self):
        with tempfile.TemporaryDirectory() as temp:
            file = Path(temp) / 'bad.json'
            for content in ('{"id":1,"id":2}', '{"nested":{"x":1,"x":2}}', '{"value":NaN}', '{"value":Infinity}'):
                file.write_text(content)
                with self.subTest(content=content), self.assertRaises(d.Refused): d.read_json(file)

    def test_paths_cannot_escape_or_follow_symlinks(self):
        for path in ('/etc/passwd', 'sample-data/../README.md', 'sample-data\\seed\\01-users.sql'):
            with self.subTest(path=path), self.assertRaises(d.Refused): d.asset(path)
        with tempfile.TemporaryDirectory() as temp:
            fake = Path(temp)
            (fake / 'sample-data').mkdir()
            (fake / 'sample-data/link').symlink_to(d.REPO / 'README.md')
            with patch.object(d, 'REPO', fake), self.assertRaises(d.Refused): d.asset('sample-data/link')

    def test_resource_alias_and_source_snapshot_tampering_refused(self):
        duplicate = [self.resources[0], self.resources[0]]
        with self.assertRaises(d.Refused): d.validate_resources(duplicate)
        source = copy.deepcopy(next(row for row in self.resources if 'sourcePath' in row))
        source['sourceSha256'] = '0' * 64
        with self.assertRaises(d.Refused): d.validate_resources([source])
        source = copy.deepcopy(self.resources[0]); source['bytes'] += 1
        with self.assertRaises(d.Refused): d.validate_resources([source])

    def test_foreign_assignment_and_unrecorded_content_refused(self):
        for kind in ('assignment', 'provenance', 'content', 'namespace', 'difficulty'):
            catalogue, bank = copy.deepcopy(self.catalogue), copy.deepcopy(self.bank)
            if kind == 'assignment': catalogue['courses'][0]['assignments'][0]['lesson'] = 'course/foreign/lesson'
            if kind == 'provenance': catalogue['courses'][0]['chapters'][0]['lessons'][0]['sources'][0]['resource'] = 'missing'
            if kind == 'content': catalogue['courses'][0]['chapters'][0]['lessons'][0]['content_path'] = 'sample-data/README.md'
            if kind == 'namespace': catalogue['namespace'] = 'https://other.test/'
            if kind == 'difficulty':
                skill = bank['questions'][0]['skill']
                for q in bank['questions']:
                    if q['skill'] == skill: q['difficulty'] = 'easy'
            with self.subTest(kind=kind), self.assertRaises(d.Refused): d.preflight(catalogue, bank, self.resources)

    def test_manifest_refusal_precedes_custody_and_daemon(self):
        with patch.object(r, 'validate_profile', side_effect=d.Refused('Invalid data')), \
                patch.object(r, 'secure_directory', side_effect=AssertionError('Custody touched')), \
                patch.object(r, 'command', side_effect=AssertionError('Daemon touched')):
            with self.assertRaises(d.Refused): r.main(['provision'])


    def test_lesson_changed_after_admission_never_enters_payload(self):
        path = self.catalogue['courses'][0]['chapters'][0]['lessons'][0]['content_path']
        original = d.asset
        def edited(selected):
            return original(selected) + (b'\nUnreviewed post-admission edit\n' if selected == path else b'')
        hashes = {a['key']: 'fixture-only' for a in self.catalogue['accounts']}
        deadlines = {a['key']: '2027-01-01T00:00:00+00:00'
                     for c in self.catalogue['courses'] for a in c['assignments']}
        with patch.object(d, 'asset', side_effect=edited), self.assertRaises(d.Refused):
            d.build_payload(self.catalogue, self.bank, hashes, deadlines, self.resources)

    def test_late_seed_drift_precedes_all_sql_and_credential_work(self):
        with tempfile.TemporaryDirectory() as temp:
            task = r.Provisioner(Path(temp), 'final-v1')
            task.verify_targets = lambda: None
            task.prepare_credentials = lambda _: self.fail('Credentials prepared after baseline drift')
            task.psql = lambda *a, **kw: self.fail('SQL submitted after baseline drift')
            original = d.asset
            def edited(path):
                return original(path) + (b'-- changed after admission' if path.endswith('05-learner-profiles.sql') else b'')
            with patch.object(d, 'asset', side_effect=edited), self.assertRaises(d.Refused):
                task.load({'accounts': []}, {}, [])

    def test_pdf_changed_after_admission_is_refused_before_upload(self):
        task = object.__new__(r.Provisioner)
        task.mutate = lambda *a, **kw: self.fail('Upload attempted with changed PDF bytes')
        catalogue = copy.deepcopy(self.catalogue)
        course = next(c for c in catalogue['courses']
                      if any(l['pdfs'] for ch in c['chapters'] for l in ch['lessons']))
        with patch.object(d, 'asset', return_value=b'%PDF-changed after admission'), self.assertRaises(d.Refused):
            task.upload_materials({'courses': [course]}, self.resources, {})

    def test_payload_uses_the_verified_buffer_without_reopening(self):
        original = d.asset
        count = {}
        def once(path):
            count[path] = count.get(path, 0) + 1
            self.assertEqual(count[path], 1, 'Verified bytes must not be reopened before use')
            return original(path)
        hashes = {a['key']: 'fixture-only' for a in self.catalogue['accounts']}
        deadlines = {a['key']: '2027-01-01T00:00:00+00:00'
                     for c in self.catalogue['courses'] for a in c['assignments']}
        with patch.object(d, 'asset', side_effect=once):
            payload = d.build_payload(self.catalogue, self.bank, hashes, deadlines, self.resources)
        self.assertEqual(len(payload['lessons']), 168)
        self.assertEqual(len(count), 168)


class Recovery(unittest.TestCase):
    def test_initial_daemon_failure_leaves_no_credentials_and_can_retry(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            task = r.Provisioner(directory)
            with patch.object(r, 'command', return_value='unix:///test-only.sock'), \
                    patch.object(task, 'docker', side_effect=d.Refused('Daemon unavailable')):
                with self.assertRaises(d.Refused): task.identify_daemon()
            self.assertEqual(list(directory.iterdir()), [])
            self.assertIsNone(task.state)
            retry = r.Provisioner(directory)
            with patch.object(r, 'command', return_value='unix:///test-only.sock'), \
                    patch.object(retry, 'docker', return_value='test-daemon-id'):
                retry.identify_daemon()
            self.assertEqual(retry.state['daemon_id'], 'test-daemon-id')
            self.assertEqual(retry.state['profile'], 'expanded-v1')
            self.assertIsNotNone(r.private_read(directory / 'credentials.json'))

    def test_legacy_expanded_custody_and_profile_switch_refusal(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            state = {'schema': r.SCHEMA, 'owner': r.os.getuid(), 'checkout': str(r.REPO)}
            r.private_write(directory / 'inventory.json', state)
            r.private_write(directory / 'credentials.json', {'root': 'unit-only'})
            self.assertEqual(r.Provisioner(directory).profile['id'], 'expanded-v1')
            with self.assertRaises(d.Refused): r.Provisioner(directory, 'final-v1')

    def test_existing_credentials_are_reused_without_hash_helper(self):
        with tempfile.TemporaryDirectory() as temp:
            task = r.Provisioner(Path(temp), 'interim-v1')
            task.credentials = {'hashes': {'baseline/instructor': 'original-salt-A', 'baseline/learner': 'original-salt-B'}}
            before = copy.deepcopy(task.credentials['hashes'])
            with patch.object(r, 'command', side_effect=AssertionError('Hash helper must not run')):
                task.prepare_credentials([])
            self.assertEqual(task.credentials['hashes'], before)
            self.assertEqual(set(task.credentials['accounts']), {'baseline/instructor', 'baseline/learner'})

    def test_cleanup_empty_custody_never_contacts_daemon(self):
        with tempfile.TemporaryDirectory() as temp:
            with patch.object(r, 'command', side_effect=AssertionError('Daemon touched')):
                with self.assertRaises(d.Refused): r.main(['cleanup', '--state-dir', str(Path(temp).resolve())])


    def test_capability_verifier_refuses_unprepared_or_busy_custody(self):
        path = d.HERE / 'verify_api.py'
        spec = importlib.util.spec_from_file_location('capability_probe', path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp).resolve()
            with patch.object(r, 'command', side_effect=AssertionError('Daemon touched')):
                with self.assertRaises(d.Refused): module.Probe(directory)
            with r.exclusive(directory):
                result = subprocess.run([sys.executable, '-B', str(path), '--state', str(directory), '--execute'],
                                        capture_output=True, text=True, timeout=10)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('Another SD05 operation owns', result.stderr)
            self.assertFalse((directory / 'inventory.json').exists())


if __name__ == '__main__':
    unittest.main()
