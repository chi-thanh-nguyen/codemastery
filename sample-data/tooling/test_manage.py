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
                task.relational_readback = lambda identities: {table: {} for table in identities}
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


class LifecycleRecovery(unittest.TestCase):
    def installation(self, directory):
        task = r.Provisioner(directory)
        run = 'unit-owned-run'
        identities = {name: letter * 64 for name, letter in
                      [('network', 'a'), ('backend', 'b'), ('frontend', 'c'), ('postgres', 'd')]}
        task.state = {'schema': r.SCHEMA, 'owner': r.os.getuid(), 'checkout': str(r.REPO),
                      'profile': 'expanded-v1', 'status': 'ready', 'run': run,
                      'resources': {}, 'journal': {}, 'phases': {}}
        task.credentials = {'root': 'dW5pdC10ZXN0LW9ubHk=', 'accounts': {'unit': 'unit@example.test'}}
        inventory, events = {}, []
        for role, identity in identities.items():
            kind = 'network' if role == 'network' else 'container'
            labels = {'com.codemastery.sd05.run': run, 'com.codemastery.sd05.owner': str(r.os.getuid()),
                      'com.codemastery.sd05.role': role}
            task.state['resources'][role] = {'kind': kind, 'id': identity, 'state': 'created'}
            item = {'Id': identity, 'Labels': labels}
            if kind == 'container':
                task.state['resources'][role]['image'] = 'sha256:' + role
                item.update(Image='sha256:' + role, Config={'Labels': labels}, State={'Running': True, 'Status': 'running'},
                            NetworkSettings={'Networks': {'owned': {'NetworkID': identities['network']}}})
            inventory[identity] = item
        def docker(args, **kwargs):
            events.append(tuple(args))
            if args[0] == 'inspect':
                return json.dumps([inventory[args[-1]]])
            if args[0] == 'stop':
                inventory[args[-1]]['State']['Running'] = False
                return args[-1]
            if args[0] == 'rm' or args[:2] == ['network', 'rm']:
                inventory.pop(args[-1])
                return args[-1]
            self.fail('Unexpected lifecycle Docker command: ' + args[0])
        task.docker = docker
        task.identify_daemon = lambda: None
        task.save_credentials()
        task.save()
        return task, inventory, events

    def test_ambiguous_creation_quiesces_known_writers_without_adoption_or_removal(self):
        with tempfile.TemporaryDirectory() as temp:
            task, inventory, events = self.installation(Path(temp))
            task.state['resources']['storage-verifier'] = {'kind': 'container', 'state': 'pending'}
            with self.assertRaises(d.Refused): task.cleanup()
            self.assertEqual(r.private_read(Path(temp) / 'inventory.json')['status'], 'retiring')
            self.assertFalse(inventory['b' * 64]['State']['Running'])
            self.assertFalse(inventory['c' * 64]['State']['Running'])
            self.assertTrue(inventory['d' * 64]['State']['Running'])
            self.assertFalse(any(call[0] == 'rm' or call[:2] == ('network', 'rm') for call in events))
            self.assertTrue(all(call[-1] in inventory for call in events))
            self.assertNotIn('id', task.state['resources']['storage-verifier'])

    def test_unsubmitted_creation_is_not_adopted_by_name(self):
        with tempfile.TemporaryDirectory() as temp:
            task, _, events = self.installation(Path(temp))
            task.state['resources'] = {'network': {'kind': 'network', 'state': 'pending'}}
            with self.assertRaises(d.Refused): task.cleanup()
            self.assertEqual(events, [])
            self.assertEqual(task.state['status'], 'retiring')

    def test_one_failed_shutdown_does_not_leave_other_owned_writers_unattempted(self):
        for failed_role, other_role in [('frontend', 'backend'), ('backend', 'frontend')]:
            with self.subTest(failed=failed_role), tempfile.TemporaryDirectory() as temp:
                task, inventory, events = self.installation(Path(temp))
                failed_id = task.state['resources'][failed_role]['id']
                other_id = task.state['resources'][other_role]['id']
                original = task.docker
                def fail_one(args, **kwargs):
                    if args[0] == 'stop' and args[-1] == failed_id:
                        events.append(tuple(args))
                        raise d.Refused('Controlled shutdown failure')
                    return original(args, **kwargs)
                task.docker = fail_one
                with self.assertRaisesRegex(d.Refused, 'writer shutdown'): task.cleanup()
                self.assertEqual(r.private_read(Path(temp) / 'inventory.json')['status'], 'retiring')
                self.assertTrue(inventory[failed_id]['State']['Running'])
                self.assertFalse(inventory[other_id]['State']['Running'])
                self.assertTrue(inventory['d' * 64]['State']['Running'])
                self.assertFalse(any(call[0] == 'rm' or call[:2] == ('network', 'rm') for call in events))

    def test_no_submitted_resources_can_finish_cleanup(self):
        with tempfile.TemporaryDirectory() as temp, contextlib.redirect_stdout(io.StringIO()):
            task, _, events = self.installation(Path(temp))
            task.state['resources'] = {}
            task.cleanup()
            self.assertEqual(task.state['status'], 'cleaned')
            self.assertEqual(events, [])

    def test_interrupted_cleanup_durably_retires_before_first_stop(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp).resolve()
            task, _, events = self.installation(directory)
            original = task.docker
            def interrupt(args, **kwargs):
                if args[0] == 'stop': raise KeyboardInterrupt()
                return original(args, **kwargs)
            task.docker = interrupt
            with self.assertRaises(KeyboardInterrupt): task.cleanup()
            self.assertEqual(r.private_read(directory / 'inventory.json')['status'], 'retiring')
            with patch.object(r, 'command', side_effect=AssertionError('Retired target contacted')):
                for action in ('provision', 'credential'):
                    with self.subTest(action=action), self.assertRaisesRegex(d.Refused, 'retired'):
                        r.main([action, '--state-dir', str(directory)])
                with contextlib.redirect_stdout(io.StringIO()):
                    r.main(['status', '--state-dir', str(directory)])
            self.assertFalse(any(call[0] == 'rm' for call in events))

    def test_retired_installation_cannot_return_cached_mutation_or_authenticate(self):
        task = object.__new__(r.Provisioner)
        task.state = {'status': 'retiring', 'journal': {'cached': {'state': 'done', 'result': {'id': 'old'}}}}
        task.token = lambda *_: self.fail('Retired installation authenticated')
        with self.assertRaises(d.Refused): task.mutate('cached', 'POST', '/api/action', 'actor')
        with self.assertRaises(d.Refused): task.request('GET', '/api/action', 'actor')

    def test_cleanup_reconciles_acknowledged_absence_after_interrupted_removal(self):
        with tempfile.TemporaryDirectory() as temp, contextlib.redirect_stdout(io.StringIO()):
            task, inventory, _ = self.installation(Path(temp))
            original = task.docker
            interrupted = False
            def interrupt(args, **kwargs):
                nonlocal interrupted
                result = original(args, **kwargs)
                if args[0] == 'rm' and not interrupted:
                    interrupted = True
                    raise KeyboardInterrupt()
                return result
            task.docker = interrupt
            with self.assertRaises(KeyboardInterrupt): task.cleanup()
            self.assertEqual(task.state['resources']['frontend']['state'], 'deleting')
            self.assertNotIn('c' * 64, inventory)
            task.docker = original
            task.docker_env = lambda: {}
            absent = subprocess.CompletedProcess([], 1, b'', b'No such container')
            with patch.object(r.subprocess, 'run', return_value=absent) as inspect:
                task.cleanup()
            self.assertEqual(inspect.call_args.args[0][-1], 'c' * 64)
            self.assertEqual(task.state['status'], 'cleaned')
            self.assertEqual(inventory, {})

    def test_mismatched_resource_is_preserved_while_other_known_writers_stop(self):
        with tempfile.TemporaryDirectory() as temp:
            task, inventory, events = self.installation(Path(temp))
            inventory['d' * 64]['Image'] = 'sha256:unrelated'
            with self.assertRaises(d.Refused): task.cleanup()
            self.assertFalse(inventory['b' * 64]['State']['Running'])
            self.assertTrue(inventory['d' * 64]['State']['Running'])
            self.assertFalse(any(call[0] == 'rm' for call in events))

    def attestation(self, *, recorded=None, pending=False, setting='', nonempty=False):
        task = object.__new__(r.Provisioner)
        task.state = {'status': 'preparing'}
        if recorded is not None: task.state['system_identifier'] = recorded
        if pending: task.state['attestation_pending'] = True
        database = {'identifier': '123', 'setting': setting, 'nonempty': nonempty}
        calls, saved = [], []
        def psql(sql):
            calls.append(sql)
            if 'pg_control_system' in sql: return database['identifier']
            if 'pg_db_role_setting' in sql: return database['setting']
            if 'pg_class' in sql: return 'audit_logs\nusers'
            if 'EXISTS (SELECT 1' in sql: return 't' if database['nonempty'] else 'f'
            if sql.startswith('ALTER DATABASE'):
                database['setting'] = 'codemastery.seed_target=disposable:123'
                return ''
            self.fail('Unexpected attestation query')
        task.psql = psql
        task.save = lambda: saved.append(copy.deepcopy(task.state))
        return task, database, calls, saved

    def test_attestation_resumes_after_intent_persistence_before_database_write(self):
        task, database, calls, saved = self.attestation()
        original_save = task.save
        def interrupt():
            original_save()
            raise KeyboardInterrupt()
        task.save = interrupt
        with self.assertRaises(KeyboardInterrupt): task.attest_owned_database('123')
        self.assertEqual(database['setting'], '')
        self.assertTrue(saved[-1]['attestation_pending'])
        task.state = copy.deepcopy(saved[-1])
        task.save = original_save
        task.attest_owned_database('123')
        self.assertFalse(saved[-1]['attestation_pending'])
        self.assertEqual(sum(sql.startswith('ALTER DATABASE') for sql in calls), 1)
        self.assertTrue(any('public."audit_logs"' in sql and 'public."users"' in sql for sql in calls))

    def test_attestation_reconciles_unknown_database_write_without_repeating_it(self):
        task, database, calls, saved = self.attestation()
        original = task.psql
        def interrupt(sql):
            result = original(sql)
            if sql.startswith('ALTER DATABASE'): raise d.Refused('Unknown database response')
            return result
        task.psql = interrupt
        with self.assertRaises(d.Refused): task.attest_owned_database('123')
        self.assertTrue(saved[-1]['attestation_pending'])
        task.psql = original
        task.state = copy.deepcopy(saved[-1])
        task.attest_owned_database('123')
        self.assertEqual(sum(sql.startswith('ALTER DATABASE') for sql in calls), 1)
        self.assertFalse(saved[-1]['attestation_pending'])

    def test_attestation_reconciles_interrupted_final_marker_persistence(self):
        task, _, calls, saved = self.attestation()
        original_save = task.save
        def interrupt_final():
            if not task.state['attestation_pending']: raise KeyboardInterrupt()
            original_save()
        task.save = interrupt_final
        with self.assertRaises(KeyboardInterrupt): task.attest_owned_database('123')
        task.state = copy.deepcopy(saved[-1])
        task.save = original_save
        task.attest_owned_database('123')
        self.assertFalse(saved[-1]['attestation_pending'])
        self.assertEqual(sum(sql.startswith('ALTER DATABASE') for sql in calls), 1)

    def test_attestation_never_overwrites_conflict_or_repairs_completed_missing_marker(self):
        for recorded, pending, setting in [('123', True, 'codemastery.seed_target=disposable:456'),
                                            ('123', False, ''),
                                            (None, False, 'codemastery.seed_target=disposable:123')]:
            task, _, calls, _ = self.attestation(recorded=recorded, pending=pending, setting=setting)
            with self.subTest(recorded=recorded, pending=pending, setting=setting), self.assertRaises(d.Refused):
                task.attest_owned_database('123')
            self.assertFalse(any(sql.startswith('ALTER DATABASE') for sql in calls))

    def test_attestation_refuses_wrong_control_identity_and_nonempty_pending_target(self):
        for kind in ('recorded-cluster', 'connected-cluster', 'nonempty'):
            task, database, calls, _ = self.attestation(recorded='456' if kind == 'recorded-cluster' else '123', pending=True)
            if kind == 'connected-cluster': database['identifier'] = '456'
            if kind == 'nonempty': database['nonempty'] = True
            with self.subTest(kind=kind), self.assertRaises(d.Refused): task.attest_owned_database('123')
            self.assertFalse(any(sql.startswith('ALTER DATABASE') for sql in calls))

    def test_interrupted_initial_custody_pair_refuses_without_rotating_credentials(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            task = r.Provisioner(directory)
            with patch.object(r, 'command', return_value='unix:///unit-only.sock'), \
                    patch.object(task, 'docker', return_value='unit-daemon'), \
                    patch.object(task, 'save', side_effect=KeyboardInterrupt()):
                with self.assertRaises(KeyboardInterrupt): task.identify_daemon()
            original = (directory / 'credentials.json').read_bytes()
            with patch.object(r, 'command', side_effect=AssertionError('Orphan custody contacted target')):
                with self.assertRaisesRegex(d.Refused, 'Incomplete custody'): r.Provisioner(directory)
            self.assertEqual((directory / 'credentials.json').read_bytes(), original)
            self.assertFalse((directory / 'inventory.json').exists())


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


class LoadingRecovery(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        _, cls.catalogue, cls.bank, cls.resources = d.validate_profile('expanded-v1')

    def task(self, directory, profile='expanded-v1'):
        task = r.Provisioner(directory, profile)
        task.state = {'system_identifier': '123', 'phases': {}, 'journal': {}, 'status': 'preparing'}
        task.credentials = {'deadlines': {'baseline/loops': '2027-01-01T00:00:00+00:00',
            'baseline/files': '2027-01-02T00:00:00+00:00', **{a['key']: '2027-01-01T00:00:00+00:00'
            for c in self.catalogue['courses'] for a in c['assignments']}},
            'hashes': {**{a['key']: 'fixture-only' for a in self.catalogue['accounts']},
                       **{'baseline/' + key: 'fixture-only' for key in task.profile['accounts']}}}
        task.verify_targets = task.save = task.save_credentials = lambda: None
        task.prepare_credentials = lambda _: None
        return task

    def test_admitted_registry_is_not_reopened_after_admission(self):
        profile = d.load_profile('interim-v1')
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(r, 'load_profile', side_effect=AssertionError('Registry reopened')):
            task = r.Provisioner(Path(directory), 'interim-v1', admitted_profile=profile)
            self.assertEqual(task.profile['seed_sha256'], profile['seed_sha256'])
            with self.assertRaises(d.Refused):
                r.Provisioner(Path(directory), 'final-v1', admitted_profile=profile)

    def test_completed_load_uses_exact_read_only_snapshot_after_deadline_expiry(self):
        class Later(r.dt.datetime):
            @classmethod
            def now(cls, tz=None):
                return cls(2030, 1, 1, tzinfo=r.dt.timezone.utc)
        with tempfile.TemporaryDirectory() as directory:
            task = self.task(Path(directory))
            row_id = d.uid('user/learner-001')
            actual = {'users': {row_id: d.digest(b'original-user-row')}}
            task.relational_readback = lambda identities: copy.deepcopy(actual)
            writes = []
            task.psql = lambda sql, **kwargs: writes.append(sql)
            task.load(self.catalogue, self.bank, self.resources)
            original = copy.deepcopy(task.credentials)
            self.assertEqual(len(writes), 6)
            writes.clear()
            with patch.object(r.dt, 'datetime', Later):
                task.load(self.catalogue, self.bank, self.resources)
            self.assertEqual(writes, [])
            self.assertEqual(task.credentials, original)
            actual['users'][row_id] = d.digest(b'drifted-user-row')
            with self.assertRaisesRegex(d.Refused, 'drifted'):
                task.load(self.catalogue, self.bank, self.resources)
            self.assertEqual(writes, [])

    def test_completed_snapshot_rejects_source_change_and_missing_row(self):
        with tempfile.TemporaryDirectory() as directory:
            task = self.task(Path(directory), 'final-v1')
            actual = {'users': {d.uid('user/p1', 'final-v1'): d.digest(b'original')}}
            task.relational_readback = lambda identities: copy.deepcopy(actual)
            writes = []
            task.psql = lambda sql, **kwargs: writes.append(sql)
            task.load({'accounts': [], 'courses': []}, {}, [])
            writes.clear()
            task.credentials['hashes']['baseline/p1'] = 'different-original-salt'
            with self.assertRaisesRegex(d.Refused, 'inputs differ'):
                task.load({'accounts': [], 'courses': []}, {}, [])
            self.assertEqual(writes, [])

    def test_expired_incomplete_or_legacy_load_has_actionable_fresh_boundary(self):
        for profile in ('final-v1', 'expanded-v1'):
            with self.subTest(profile=profile), tempfile.TemporaryDirectory() as directory:
                task = self.task(Path(directory), profile)
                task.credentials['deadlines']['baseline/loops'] = '2000-01-01T00:00:00+00:00'
                task.state['phases'] = {'seed_files': 5, 'relational': {}}
                task.psql = lambda *a, **kw: self.fail('Expired legacy loader replayed')
                with self.assertRaisesRegex(d.Refused, 'new private state directory'):
                    task.load(self.catalogue if profile == 'expanded-v1' else {'accounts': [], 'courses': []},
                              self.bank if profile == 'expanded-v1' else {},
                              self.resources if profile == 'expanded-v1' else [])
                self.assertNotIn('relational_snapshot', task.state)

    def test_changed_completed_inputs_refuse_before_admin_restoration(self):
        with tempfile.TemporaryDirectory() as directory:
            task = self.task(Path(directory))
            task.state['relational_snapshot'] = {'schema': 1, 'source_sha256': 'different', 'rows': {}}
            task.restore_admin_probe = lambda *a: self.fail('Changed inputs reached business restoration')
            task.psql = lambda *a, **kw: self.fail('Changed inputs reached SQL')
            with self.assertRaisesRegex(d.Refused, 'inputs differ'):
                task.load(self.catalogue, self.bank, self.resources)

    def test_snapshot_preserves_whole_baseline_graph_and_question_bank_guards(self):
        # Execute the actual emitted selection predicates over a small relational
        # fixture. SQLite exercises row selection only, not PostgreSQL execution.
        import sqlite3
        database = sqlite3.connect(':memory:')
        database.row_factory = sqlite3.Row
        columns = {'skills': ',course_id text', 'skill_prerequisites': ',course_id text',
                   'lesson_skills': ',lesson_id text,skill_id text', 'questions': ',skill_id text',
                   'lessons': ',chapter_id text,publication_status text', 'chapters': ',course_id text',
                   'quizzes': ',course_id text,kind text,publication_status text', 'quiz_questions': ',quiz_id text'}
        tables = ('users','courses','chapters','lessons','learning_materials','skills','skill_prerequisites',
                  'lesson_skills','questions','quizzes','quiz_questions','assignments','enrollments')
        for table in tables: database.execute('CREATE TABLE '+table+' (id text'+columns.get(table, '')+')')
        course, skill, chapter, lesson = (d.uid('course/python', 'final-v1'), d.uid('baseline-skill'),
                                          d.uid('baseline-chapter'), d.uid('baseline-lesson'))
        database.execute('INSERT INTO skills VALUES (?,?)', (skill,course))
        database.execute('INSERT INTO chapters VALUES (?,?)', (chapter,course))
        database.execute('INSERT INTO lessons VALUES (?,?,?)', (lesson,chapter,'published'))
        identities = {table: [] for table in tables};identities['skills'] = [skill]
        task = object.__new__(r.Provisioner)
        def read(sql):
            result = {}
            for table in tables:
                remaining = sql.split('FROM public.'+table+' t WHERE ', 1)[1]
                depth = 0
                for end, char in enumerate(remaining):
                    if char == ')' and depth == 0: break
                    if char == '(': depth += 1
                    if char == ')': depth -= 1
                where = remaining[:end].replace('::uuid','').replace('public.','')
                result[table] = [dict(row) for row in database.execute('SELECT * FROM '+table+' t WHERE '+where)]
            return json.dumps(result)
        task.psql = read
        original = task.relational_readback(identities)
        for table, values in [('skills',(d.uid('extra-skill'),course)),
                              ('skill_prerequisites',(d.uid('extra-edge'),course)),
                              ('lesson_skills',(d.uid('extra-local-mapping'),lesson,d.uid('foreign-skill'))),
                              ('lesson_skills',(d.uid('extra-foreign-mapping'),d.uid('foreign-lesson'),skill)),
                              ('questions',(d.uid('extra-question'),skill)),
                              ('lessons',(d.uid('extra-unmapped-lesson'),chapter,'published')),
                              ('quizzes',(d.uid('extra-diagnostic'),course,'diagnostic','published'))]:
            with self.subTest(table=table, identity=values[0]):
                database.execute('INSERT INTO '+table+' VALUES ('+','.join('?' for _ in values)+')', values)
                self.assertNotEqual(task.relational_readback(identities), original)
                database.execute('DELETE FROM '+table+' WHERE id=?', (values[0],))
        database.execute('INSERT INTO skills VALUES (?,?)', (d.uid('lab-skill'),d.uid('lab-course')))
        database.execute('INSERT INTO lessons VALUES (?,?,?)', (d.uid('hidden-draft'),chapter,'hidden'))
        database.execute('INSERT INTO quizzes VALUES (?,?,?,?)', (d.uid('hidden-diagnostic'),course,'diagnostic','hidden'))
        database.execute('INSERT INTO quizzes VALUES (?,?,?,?)', (d.uid('published-practice'),course,'practice','published'))
        self.assertEqual(task.relational_readback(identities), original)
        database.close()

    def test_interrupted_relational_load_never_records_completion_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            task = self.task(Path(directory))
            writes = []
            def interrupted(sql, **kwargs):
                writes.append(sql)
                if len(writes) == 4:
                    raise d.Refused('Injected interrupted baseline load')
            task.psql = interrupted
            task.relational_readback = lambda _: self.fail('Snapshot before successful exact loaders')
            with self.assertRaises(d.Refused):
                task.load(self.catalogue, self.bank, self.resources)
            self.assertNotIn('relational_snapshot', task.state)
            self.assertNotIn('relational', task.state['phases'])

    def test_snapshot_reads_full_columns_and_rejects_extra_quiz_memberships(self):
        with tempfile.TemporaryDirectory() as directory:
            task = self.task(Path(directory))
            tables = ('users', 'courses', 'chapters', 'lessons', 'learning_materials', 'skills',
                      'skill_prerequisites', 'lesson_skills', 'questions', 'quizzes', 'quiz_questions',
                      'assignments', 'enrollments')
            identities = {table: [] for table in tables}
            quiz = d.uid('fixture/quiz'); member = d.uid('fixture/member')
            identities['quizzes'] = [quiz]
            identities['quiz_questions'] = [member]
            observed = {table: [] for table in tables}
            observed['quiz_questions'] = [{'id': member, 'quiz_id': quiz, 'position': 1}]
            queries = []
            def read(sql, **kwargs):
                queries.append(sql)
                return json.dumps(observed)
            task.psql = read
            expected = task.relational_readback(identities)
            observed['quiz_questions'].append({'id': d.uid('fixture/extra-member'), 'quiz_id': quiz, 'position': 2})
            self.assertNotEqual(task.relational_readback(identities), expected)
            self.assertTrue(all('READ ONLY' in query and 'OR quiz_id IN' in query for query in queries))
            self.assertTrue(all('INSERT ' not in query and 'UPDATE ' not in query for query in queries))

    def test_admin_role_and_status_recover_before_exact_reload(self):
        for field, temporary, change, restore, suffix in (
                ('role', 'instructor', 'admin/role/instructor', 'admin/role/restore-learner', '/role'),
                ('account_status', 'locked', 'admin/status/lock', 'admin/status/restore-active', '/account-status')):
            with self.subTest(field=field), tempfile.TemporaryDirectory() as directory:
                task = self.task(Path(directory))
                payload = d.build_payload(self.catalogue, self.bank, task.credentials['hashes'],
                                          task.credentials['deadlines'], self.resources)
                original = next(row for row in payload['users'] if row['id'] == d.uid('user/learner-046'))
                actual = {**original, field: temporary}
                task.state['journal'][change] = {'state': 'pending', 'method': 'PUT'}
                task.psql = lambda *a, **kw: json.dumps(actual)
                task.token = lambda _: 'unit-only'
                writes = []
                def request(method, path, actor, *args, **kwargs):
                    writes.append(path)
                    actual[field] = original[field]
                    return 200, {'id': actual['id']}, {}
                task.request = request
                task.restore_admin_probe(self.catalogue, payload)
                self.assertEqual(actual, original)
                self.assertEqual(len(writes), 1)
                self.assertTrue(writes[0].endswith(suffix))
                self.assertEqual(task.state['journal'][change]['state'], 'done')
                self.assertEqual(task.state['journal'][restore]['state'], 'done')

    def test_admin_recovery_refuses_unjournaled_or_unrelated_drift(self):
        for kind in ('unrelated', 'unjournaled', 'already-restored'):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as directory:
                task = self.task(Path(directory))
                payload = d.build_payload(self.catalogue, self.bank, task.credentials['hashes'],
                                          task.credentials['deadlines'], self.resources)
                original = next(row for row in payload['users'] if row['id'] == d.uid('user/learner-046'))
                actual = {**original, 'role': 'instructor'}
                task.state['journal']['admin/role/instructor'] = {'state': 'done' if kind != 'unjournaled' else 'rejected'}
                if kind == 'unrelated': actual['display_name'] = 'Unexpected changed display name'
                if kind == 'already-restored': task.state['journal']['admin/role/restore-learner'] = {'state': 'done'}
                task.psql = lambda *a, **kw: json.dumps(actual)
                task.mutate = lambda *a, **kw: self.fail('Unrelated drift was modified')
                with self.assertRaises(d.Refused): task.restore_admin_probe(self.catalogue, payload)

    def test_pending_restoration_reconciles_exact_original_without_business_replay(self):
        with tempfile.TemporaryDirectory() as directory:
            task = self.task(Path(directory))
            payload = d.build_payload(self.catalogue, self.bank, task.credentials['hashes'],
                                      task.credentials['deadlines'], self.resources)
            original = next(row for row in payload['users'] if row['id'] == d.uid('user/learner-046'))
            task.psql = lambda *a, **kw: json.dumps(original)
            task.state['journal'] = {'admin/role/instructor': {'state': 'done'},
                                     'admin/role/restore-learner': {'state': 'pending'}}
            task.request = lambda *a, **kw: self.fail('Unknown restoration was replayed')
            task.restore_admin_probe(self.catalogue, payload)
            self.assertEqual(task.state['journal']['admin/role/restore-learner']['state'], 'done')

    def test_expired_unexecuted_submission_refuses_but_completed_history_is_reusable(self):
        with tempfile.TemporaryDirectory() as directory:
            task = self.task(Path(directory))
            course = next(c for c in self.catalogue['courses'] if any(a['publication_status'] == 'published' for a in c['assignments']))
            assignment = next(a for a in course['assignments'] if a['publication_status'] == 'published')
            task.credentials['deadlines'][assignment['key']] = '2000-01-01T00:00:00+00:00'
            task.mutate = lambda *a, **kw: self.fail('New expired submission was attempted')
            with self.assertRaisesRegex(d.Refused, 'unexecuted showcase submission'):
                task.submissions({'user/learner-001': [course]})
            task.state['journal']['submission/user/learner-001/' + assignment['key']] = {'state': 'done'}
            class HistoryReached(Exception): pass
            task.mutate = lambda *a, **kw: (_ for _ in ()).throw(HistoryReached())
            with self.assertRaises(HistoryReached): task.submissions({'user/learner-001': [course]})


if __name__ == '__main__':
    unittest.main()
