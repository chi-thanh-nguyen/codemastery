"""Profile isolation, manifest admission and failure/recovery regressions; no live services."""
import contextlib
import copy
import importlib.util
import io
import json
import re
import runpy
import sqlite3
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

    def test_baseline_material_counts_include_hidden_seed_and_final_pdf(self):
        # Count only structural row headers, without interpreting lesson text.
        sql = d.asset('sample-data/seed/02-course-python-fundamentals.sql').decode()
        material_seed = sql[sql.index('CREATE TEMP TABLE sd02_material_seed'):]
        row_header = (r"^\s*\('[0-9a-f-]{36}', '[0-9a-f-]{36}', '(?:[^']|'')*', "
                      r"'text', '(published|hidden)', \$sd02_text\$")
        interim, final = material_seed.split('\\if :sd02_final_dataset', 1)
        interim_rows = re.findall(row_header, interim, re.MULTILINE)
        final_rows = re.findall(row_header, final, re.MULTILINE)
        self.assertEqual(interim_rows.count('hidden'), 1)
        self.assertEqual(d.load_profile('interim-v1')['counts']['learning_materials'], len(interim_rows))
        self.assertEqual(d.load_profile('final-v1')['counts']['learning_materials'],
                         len(interim_rows) + len(final_rows) + 1)  # protected L01 PDF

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
                      [('network', 'a'), ('backend', 'b'), ('frontend', 'c'), ('postgres', 'd'), ('minio', 'e')]}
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
                task.state['resources'][role]['start_state'] = 'done'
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
            self.assertFalse(inventory['d' * 64]['State']['Running'])
            self.assertFalse(inventory['e' * 64]['State']['Running'])
            stops = [call[-1] for call in events if call[0] == 'stop']
            self.assertEqual(stops, ['c' * 64, 'b' * 64, 'e' * 64, 'd' * 64])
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

    def test_malformed_frontend_inspection_cannot_skip_independent_backend_shutdown(self):
        for raw in ('{','[{}]','[null]',None,'config','running','networks'):
            for action in ('admin','cleanup'):
                with self.subTest(raw=raw,action=action),tempfile.TemporaryDirectory() as temp:
                    task,inventory,events=self.installation(Path(temp));original=task.docker
                    if raw=='config':inventory['c'*64]['Config']=None
                    if raw=='running':inventory['c'*64]['State']['Running']='unknown'
                    if raw=='networks':inventory['c'*64]['NetworkSettings']['Networks']=None
                    def docker(args,**kwargs):
                        if args[0]=='inspect' and args[-1]=='c'*64 and raw not in ('config','running','networks'):
                            return raw
                        return original(args,**kwargs)
                    task.docker=docker
                    if action=='admin':self.assertEqual(task.retire_admin_recovery(),['frontend'])
                    else:
                        with self.assertRaises(d.Refused):task.cleanup()
                    self.assertFalse(inventory['b'*64]['State']['Running'])
                    self.assertFalse(any(call[0]=='stop' and call[-1]=='c'*64 for call in events))
                    self.assertTrue(inventory['c'*64]['State']['Running'] is True or raw=='running')
                    self.assertFalse(any(call[0]=='rm' for call in events))
                    self.assertEqual(r.private_read(Path(temp)/'inventory.json')['status'],'retiring')

    def test_pending_deletion_inspection_timeout_preserves_barrier_but_stops_other_writer(self):
        for role,identity,other in (('frontend','c'*64,'b'*64),('backend','b'*64,'c'*64)):
            with self.subTest(role=role),tempfile.TemporaryDirectory() as temp:
                task,inventory,events=self.installation(Path(temp))
                task.state['docker_endpoint']='unix:///unit-owned-docker.sock'
                task.state['resources'][role]['state']='deleting';task.save()
                with patch.object(r.subprocess,'run',side_effect=subprocess.TimeoutExpired(['docker','inspect'],30)):
                    with self.assertRaises(d.Refused):task.cleanup()
                self.assertFalse(inventory[other]['State']['Running'])
                self.assertTrue(inventory[identity]['State']['Running'])
                self.assertTrue(inventory['d'*64]['State']['Running'])
                self.assertTrue(inventory['e'*64]['State']['Running'])
                self.assertEqual(task.state['resources'][role]['state'],'deleting')
                self.assertFalse(any(call[0]=='rm' for call in events))

    def test_ambiguous_backend_preserves_backing_services_and_all_resources(self):
        with tempfile.TemporaryDirectory() as temp:
            task, inventory, events = self.installation(Path(temp))
            task.state['resources']['backend'] = {'kind': 'container', 'state': 'pending'}
            with self.assertRaises(d.Refused): task.cleanup()
            self.assertTrue(inventory['d' * 64]['State']['Running'])
            self.assertTrue(inventory['e' * 64]['State']['Running'])
            self.assertFalse(any(call[0] == 'rm' for call in events))

    def test_failed_backing_shutdown_attempts_other_owned_service_without_removal(self):
        with tempfile.TemporaryDirectory() as temp:
            task, inventory, events = self.installation(Path(temp))
            original = task.docker
            def fail_minio(args, **kwargs):
                if args[0] == 'stop' and args[-1] == 'e' * 64:
                    raise d.Refused('Controlled backing shutdown failure')
                return original(args, **kwargs)
            task.docker = fail_minio
            with self.assertRaises(d.Refused): task.cleanup()
            self.assertTrue(inventory['e' * 64]['State']['Running'])
            self.assertFalse(inventory['d' * 64]['State']['Running'])
            self.assertFalse(any(call[0] == 'rm' for call in events))

    def test_interrupted_backing_shutdown_resumes_from_durable_retirement(self):
        with tempfile.TemporaryDirectory() as temp, contextlib.redirect_stdout(io.StringIO()):
            task, inventory, events = self.installation(Path(temp))
            original = task.docker
            def interrupt(args, **kwargs):
                result = original(args, **kwargs)
                if args[0] == 'stop' and args[-1] == 'e' * 64:
                    raise KeyboardInterrupt()
                return result
            task.docker = interrupt
            with self.assertRaises(KeyboardInterrupt): task.cleanup()
            resumed = r.Provisioner(Path(temp))
            self.assertEqual(resumed.state['status'], 'retiring')
            resumed.docker = original
            resumed.identify_daemon = lambda: None
            resumed.cleanup()
            self.assertEqual(resumed.state['status'], 'cleaned')
            self.assertEqual(inventory, {})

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

    def test_interrupted_network_removal_matches_exact_daemon_absence(self):
        for outcome in ('exact', 'other-id', 'permission', 'generic-not-found'):
            with self.subTest(outcome=outcome), tempfile.TemporaryDirectory() as temp, \
                    contextlib.redirect_stdout(io.StringIO()):
                task, inventory, events = self.installation(Path(temp))
                network = task.state['resources']['network']
                network['state'] = 'deleting'
                task.state['resources'] = {'network': network}
                inventory.clear()  # the real deletion succeeded before acknowledgement was lost
                task.docker_env = lambda: {}
                identity = network['id'] if outcome == 'exact' else 'f' * 64
                stderr = ('Error response from daemon: network ' + identity + ' not found\n').encode()
                if outcome == 'permission': stderr = b'permission denied while inspecting network\n'
                if outcome == 'generic-not-found': stderr = b'Error: endpoint not found\n'
                absent = subprocess.CompletedProcess([], 1, b'[]\n', stderr)
                with patch.object(r.subprocess, 'run', return_value=absent):
                    if outcome == 'exact':
                        task.cleanup()
                        self.assertEqual(task.state['status'], 'cleaned')
                        self.assertEqual(network['state'], 'removed')
                    else:
                        with self.assertRaises(d.Refused): task.cleanup()
                        self.assertEqual(network['state'], 'deleting')
                self.assertFalse(any(call[0] == 'rm' or call[:2] == ('network', 'rm') for call in events))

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
                with self.assertRaises(d.Refused): module.Probe(directory, exclusive_use=True)
            with r.exclusive(directory):
                result = subprocess.run([sys.executable, '-B', str(path), '--state', str(directory), '--execute', '--ack-exclusive-use'],
                                        capture_output=True, text=True, timeout=10)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('Another SD05 operation owns', result.stderr)
            self.assertFalse((directory / 'inventory.json').exists())




class ContainerStartRecovery(unittest.TestCase):
    def stopped_backend(self, directory):
        task, inventory, events = LifecycleRecovery().installation(directory)
        task.state['status'] = 'preparing'
        task.state['resources']['backend']['start_state'] = 'not_submitted'
        inventory['b'*64]['State'].update(Running=False, Status='created')
        task.save()
        original = task.docker
        def docker(args, **kwargs):
            if args[0] == 'start':
                events.append(tuple(args))
                self.assertEqual(r.private_read(directory/'inventory.json')['resources']['backend']['start_state'], 'pending')
                inventory['b'*64]['State'].update(Running=True, Status='running')
                return args[-1]
            return original(args, **kwargs)
        task.docker = docker
        return task, inventory, events

    def test_lost_start_ack_cannot_replay_or_stop_backing_before_late_start_settles(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp); task, inventory, events = self.stopped_backend(directory)
            normal = task.docker
            def unknown(args, **kwargs):
                if args[0] == 'start':
                    events.append(tuple(args)); raise d.Refused('Start acknowledgement lost; daemon outcome pending')
                return normal(args, **kwargs)
            task.docker = unknown
            with self.assertRaises(d.Refused): task.create_container('backend', 'sha256:backend')
            self.assertEqual(r.private_read(directory/'inventory.json')['resources']['backend']['start_state'], 'pending')
            self.assertFalse(inventory['b'*64]['State']['Running'])
            with self.assertRaisesRegex(d.Refused, 'start outcome'): task.cleanup()
            self.assertFalse(inventory['c'*64]['State']['Running'])
            self.assertTrue(inventory['d'*64]['State']['Running'])
            self.assertTrue(inventory['e'*64]['State']['Running'])
            self.assertFalse(any(call[0]=='rm' or (call[0]=='stop' and call[-1] in ('d'*64,'e'*64)) for call in events))
            # The pending daemon action may still become visible later. A stopped
            # snapshot above did not authorize backing shutdown or removal.
            inventory['b'*64]['State'].update(Running=True, Status='running')
            resumed = r.Provisioner(directory); resumed.docker = unknown; resumed.identify_daemon = lambda: None
            with self.assertRaisesRegex(d.Refused, 'start outcome'): resumed.create_container('backend', 'sha256:backend')
            self.assertEqual(sum(call[0]=='start' for call in events), 1)
            with self.assertRaises(d.Refused): resumed.cleanup()
            self.assertFalse(inventory['b'*64]['State']['Running'])
            self.assertTrue(inventory['d'*64]['State']['Running'])

    def test_start_crashes_preserve_pending_before_dispatch_and_after_ack_before_save(self):
        for boundary in ('pending', 'done'):
            with self.subTest(boundary=boundary), tempfile.TemporaryDirectory() as temp:
                directory=Path(temp); task, inventory, events=self.stopped_backend(directory)
                save=task.save
                def interrupt():
                    state=task.state['resources']['backend']['start_state']
                    if state==boundary:
                        if boundary=='pending': save()
                        raise KeyboardInterrupt()
                    save()
                task.save=interrupt
                with self.assertRaises(KeyboardInterrupt): task.create_container('backend', 'sha256:backend')
                resumed=r.Provisioner(directory); resumed.docker=task.docker; resumed.identify_daemon=lambda:None
                self.assertEqual(resumed.state['resources']['backend']['start_state'], 'pending')
                self.assertEqual(sum(call[0]=='start' for call in events), 0 if boundary=='pending' else 1)
                with self.assertRaises(d.Refused): resumed.create_container('backend', 'sha256:backend')
                with self.assertRaises(d.Refused): resumed.cleanup()
                self.assertTrue(inventory['d'*64]['State']['Running'])
                self.assertFalse(any(call[0]=='rm' for call in events))

    def test_acknowledged_start_and_unchanged_rerun_have_one_dispatch(self):
        with tempfile.TemporaryDirectory() as temp:
            task, inventory, events=self.stopped_backend(Path(temp))
            task.create_container('backend', 'sha256:backend')
            self.assertEqual(r.private_read(Path(temp)/'inventory.json')['resources']['backend']['start_state'], 'done')
            task.create_container('backend', 'sha256:backend')
            self.assertEqual(sum(call[0]=='start' for call in events), 1)

    def test_legacy_unknown_start_is_not_backfilled_from_stopped_snapshot(self):
        with tempfile.TemporaryDirectory() as temp:
            task, inventory, events=self.stopped_backend(Path(temp))
            del task.state['resources']['backend']['start_state']; task.save()
            with self.assertRaises(d.Refused): task.create_container('backend', 'sha256:backend')
            with self.assertRaisesRegex(d.Refused, 'start outcome'): task.cleanup()
            self.assertNotIn('start_state', r.private_read(Path(temp)/'inventory.json')['resources']['backend'])
            self.assertTrue(inventory['e'*64]['State']['Running'])
            self.assertFalse(any(call[0] in ('start','rm') for call in events))


class EndpointTransport(unittest.TestCase):
    def task(self):
        task = object.__new__(r.Provisioner)
        task.state = {'status': 'ready', 'api': 'http://127.0.0.1:54321',
                      'frontend': 'http://127.0.0.1:54322'}
        task.tokens, task.clients = {}, {}
        task.credentials = {'root': 'dW5pdC10ZXN0LW9ubHk=', 'accounts': {'actor': 'actor@example.test'}}
        task.identify_daemon = lambda: None
        task.owned = lambda role, **kwargs: {'Id': 'b' * 64}
        task.docker_env = lambda: {'DOCKER_HOST': 'unix:///unit-only.sock'}
        return task

    def test_logins_tokens_cookies_and_conditional_headers_use_exact_container_stdin(self):
        task = self.task()
        calls = []
        def exchange(args, **kwargs):
            request = kwargs['input']; calls.append((args, kwargs))
            if b'/api/auth/login ' in request:
                body = b'{"accessToken":"unit-token"}'
                cookie = b'Set-Cookie: refresh=unit-cookie; Path=/api\r\n'
            else:
                body = b'{"ok":true}'; cookie = b''
            return subprocess.CompletedProcess(args, 0, b'HTTP/1.1 200 OK\r\n'+cookie+
                b'Content-Type: application/json\r\nContent-Length: '+str(len(body)).encode()+b'\r\n\r\n'+body, b'')
        with patch.object(r.subprocess, 'run', side_effect=exchange), \
                patch.object(r.socket, 'create_connection', side_effect=AssertionError('Replaced host listener contacted')):
            self.assertEqual(task.request('PUT', '/api/test', 'actor', {'value': 1}, headers={'If-Match': '"v1"'})[:2], (200, {'ok': True}))
            task.request('GET', '/api/test', authenticated=False)
        self.assertEqual(len(calls), 3)
        for args, kwargs in calls:
            self.assertEqual(args[:4], ['docker', 'exec', '-i', 'b' * 64])
            self.assertEqual(args[4:], ['/usr/bin/timeout', '65', '/bin/bash', '-c', r.OwnedBackendSocket.PROGRAM])
            self.assertNotIn('unit-token', str(args)+str(kwargs['env']))
            self.assertNotIn('unit-cookie', str(args)+str(kwargs['env']))
            self.assertNotIn(r.password(task.credentials['root'], 'actor'), str(args)+str(kwargs['env']))
        self.assertIn(b'Authorization: Bearer unit-token', calls[1][1]['input'])
        self.assertIn(b'If-Match: "v1"', calls[1][1]['input'])
        self.assertIn(b'Cookie: refresh=unit-cookie', calls[1][1]['input'])
        self.assertNotIn(b'Authorization:', calls[2][1]['input'])
        self.assertNotIn(b'Cookie:', calls[2][1]['input'])
        self.assertIn(b'Connection: close', calls[1][1]['input'])

    def test_binary_chunked_errors_and_redirects_preserve_http_semantics(self):
        task = self.task()
        responses = [
            b'HTTP/1.1 200 OK\r\nContent-Type: application/pdf\r\nTransfer-Encoding: chunked\r\n\r\n4\r\n\x00PDF\r\n0\r\n\r\n',
            b'HTTP/1.1 401 Unauthorized\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n{}',
            b'HTTP/1.1 302 Found\r\nLocation: http://unrelated.test/\r\nContent-Length: 0\r\n\r\n']
        with patch.object(r.subprocess, 'run', side_effect=[subprocess.CompletedProcess([], 0, raw, b'') for raw in responses]) as run:
            self.assertEqual(task.request('GET', '/pdf', authenticated=False)[:2], (200, b'\x00PDF'))
            self.assertEqual(task.request('GET', '/protected', authenticated=False)[:2], (401, {}))
            self.assertEqual(task.request('GET', '/redirect', authenticated=False)[0], 302)
            self.assertEqual(run.call_count, 3)

    def test_disappearing_or_unowned_backend_fails_without_host_fallback_or_secret_diagnostics(self):
        task = self.task()
        for outcome in (subprocess.CompletedProcess([], 1, b'', b'unit-secret'), subprocess.TimeoutExpired('docker', 60)):
            with self.subTest(outcome=type(outcome).__name__), \
                    patch.object(r.subprocess, 'run', side_effect=outcome if isinstance(outcome, Exception) else None,
                                 return_value=outcome), \
                    patch.object(r.socket, 'create_connection', side_effect=AssertionError('Host fallback')):
                with self.assertRaises(d.Refused) as failure:
                    task.request('POST', '/login', body={'password': 'unit-secret'}, authenticated=False)
                self.assertNotIn('unit-secret', str(failure.exception))
        task.owned = lambda *args, **kwargs: (_ for _ in ()).throw(d.Refused('Ownership mismatch'))
        with patch.object(r.subprocess, 'run', side_effect=AssertionError('Unowned backend contacted')):
            with self.assertRaises(d.Refused): task.request('GET', '/read', authenticated=False)

    def test_incomplete_or_oversized_responses_fail_closed(self):
        task = self.task()
        responses = [b'HTTP/1.1 200 OK\r\nContent-Length: 20\r\n\r\nshort',
                     b'x' * r.OwnedBackendSocket.LIMIT]
        for raw in responses:
            with self.subTest(size=len(raw)), patch.object(r.subprocess, 'run', return_value=subprocess.CompletedProcess([], 0, raw, b'')):
                with self.assertRaises(d.Refused): task.request('GET', '/read', authenticated=False)

    def test_auth_verifier_requires_each_declared_denial_without_promoting_runtime_evidence(self):
        catalogue = {'accounts': [{'key': 'locked', 'email': 'locked@example.test', 'account_status': 'locked'}],
                     'courses': [{'key': 'hidden', 'publication_status': 'hidden'}]}
        for broken in (None, 'locked', 'admin', 'instructor', 'anonymous', 'ended-refresh', 'cookie-clear', 'disclosure', 'rotation-missing', 'bad-bearer', 'wrong-identity', 'wrong-course', 'bad-refresh-user'):
            with self.subTest(broken=broken):
                task = self.task(); task.state['phases'] = {}; task.save = lambda: None
                task.token = lambda actor: 'unit-token'
                jar = r.http.cookiejar.CookieJar()
                task.refresh_cookie_jar = lambda actor: jar
                rotated = r.http.cookiejar.Cookie(0, 'cm_refresh', 'r'*43, None, False,
                    '127.0.0.1', False, False, '/', True, False, None, True, None, None, {})
                jar.set_cookie(r.http.cookiejar.Cookie(0, 'cm_refresh', 'l'*43, None, False,
                    '127.0.0.1', False, False, '/', True, False, None, True, None, None, {}))
                refreshes, retained_requests = 0, []
                logged_out = False
                def request(method, path, actor=None, **kwargs):
                    nonlocal refreshes, logged_out
                    if path == '/api/auth/login': label, status = 'locked', 401
                    elif path.startswith('/api/admin/'): label, status = 'admin', 403
                    elif path.startswith('/api/instructor/'): label, status = 'instructor', 403
                    elif path == '/api/me/courses':
                        label, status = ('anonymous' if kwargs.get('authenticated') is False else 'revoked'), 401
                    elif path == '/api/auth/refresh':
                        refreshes += 1
                        if refreshes == 1:
                            if broken != 'rotation-missing': jar.set_cookie(rotated)
                            return 200, {'accessToken': 'rotated-unit-token', 'user': None if broken == 'bad-refresh-user' else {'id': d.uid('actor'), 'role': 'Learner'}}, {}
                        # A missing cookie returns 401 even when revocation is broken.
                        # Only the exact retained credential can expose that defect.
                        sent = kwargs.get('headers', {}).get('Cookie')
                        retained_requests.append(sent)
                        label, status = 'ended-refresh', 200 if sent == 'cm_refresh='+'r'*43 and broken == 'ended-refresh' else 401
                    elif path.endswith('/mastery-map'):
                        self.assertEqual(kwargs['headers']['Authorization'], 'Bearer rotated-unit-token')
                        if not logged_out and broken != 'bad-bearer':
                            return 200, {'learnerId': d.uid('wrong' if broken == 'wrong-identity' else 'actor'), 'courseId': d.uid('wrong-course' if broken == 'wrong-course' else 'identity-course')}, {}
                        label, status = 'revoked', 401
                    elif path == '/api/auth/logout':
                        logged_out = True
                        if broken != 'cookie-clear': jar.clear()
                        return 204, b'', {}
                    elif path == '/api/auth/password-reset-requests': return 202, {}, {}
                    else: return 404, {}, {}
                    if label == broken and label != 'ended-refresh': status = 200
                    reason, detail = ('Unauthorized', 'Authentication failed.') if status == 401 else ('Forbidden', 'Access is denied.')
                    body = {'type': 'about:blank', 'title': reason, 'status': status,
                            'detail': detail, 'instance': path.split('?', 1)[0]}
                    if label == 'instructor' and broken == 'disclosure': body['courses'] = ['protected fixture']
                    return status, json.dumps(body).encode(), {'Content-Type': 'application/problem+json',
                        'Cache-Control': 'no-store', 'WWW-Authenticate': 'Bearer'}
                task.request = request
                if broken:
                    with self.assertRaises(d.Refused): task.verify_auth_boundaries(catalogue, 'actor', 'identity-course')
                    self.assertNotIn('auth_boundaries', task.state['phases'])
                else:
                    task.verify_auth_boundaries(catalogue, 'actor', 'identity-course')
                    self.assertIn('ended-refresh-credential=401', task.state['phases']['auth_boundaries'])
                    self.assertEqual(retained_requests, ['cm_refresh='+'r'*43])
                    self.assertNotIn('r'*43, json.dumps(task.state))

    def test_real_cookie_jar_replays_only_the_ended_rotated_credential_in_memory(self):
        task = self.task(); task.state['phases'] = {}; task.save = lambda: None
        catalogue = {'accounts': [{'key': 'locked', 'email': 'locked@example.test', 'account_status': 'locked'}],
                     'courses': [{'key': 'hidden', 'publication_status': 'hidden'}]}
        refreshes = []; bearer_reads = []; logged_out = False
        def exchange(args, **kwargs):
            nonlocal logged_out
            raw = kwargs['input']; first, rest = raw.split(b'\r\n', 1)
            method, target, _ = first.decode().split(' '); path = target.split('?', 1)[0]
            headers, body = rest.split(b'\r\n\r\n', 1)
            cookie = None
            for line in headers.split(b'\r\n'):
                if line.startswith(b'Cookie: '): cookie = line[8:].decode()
            extra = {}; status = 200; value = {}
            if path == '/api/auth/login':
                if json.loads(body)['email'] == 'locked@example.test': status = 401
                else:
                    value = {'accessToken': 'unit-token'}
                    extra['Set-Cookie'] = 'cm_refresh='+'l'*43+'; Path=/; HttpOnly; SameSite=Strict'
            elif path.startswith(('/api/admin/', '/api/instructor/')): status = 403
            elif path == '/api/me/courses': status = 401
            elif path == '/api/auth/password-reset-requests': status = 202
            elif path == '/api/auth/refresh':
                refreshes.append(cookie)
                if len(refreshes) == 1:
                    self.assertEqual(cookie, 'cm_refresh='+'l'*43)
                    value = {'accessToken': 'rotated-unit-token', 'user': {'id': d.uid('actor'), 'role': 'Learner'}}
                    extra['Set-Cookie'] = 'cm_refresh='+'r'*43+'; Path=/; HttpOnly; SameSite=Strict'
                else:
                    self.assertEqual(cookie, 'cm_refresh='+'r'*43)
                    status = 401
            elif path.endswith('/mastery-map'):
                auth = next(line for line in headers.split(b'\r\n') if line.startswith(b'Authorization: '))
                bearer_reads.append(auth); self.assertEqual(auth, b'Authorization: Bearer rotated-unit-token')
                if logged_out: status = 401
                else: value = {'learnerId': d.uid('actor'), 'courseId': d.uid('identity-course')}
            elif path == '/api/auth/logout':
                logged_out = True
                self.assertEqual(cookie, 'cm_refresh='+'r'*43)
                status = 204; extra['Set-Cookie'] = 'cm_refresh=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict'
            else: status = 404
            media = 'application/json'
            if status in (401,403):
                reason, detail = ('Unauthorized','Authentication failed.') if status == 401 else ('Forbidden','Access is denied.')
                value = {'type':'about:blank','title':reason,'status':status,'detail':detail,'instance':path}
                media = 'application/problem+json'; extra['Cache-Control'] = 'no-store'
                if status == 401: extra['WWW-Authenticate'] = 'Bearer'
            data = b'' if status == 204 else json.dumps(value).encode()
            response = ('HTTP/1.1 '+str(status)+' Fixture\r\n'+('Content-Type: '+media+'\r\n' if status != 204 else '')+'Content-Length: '+str(len(data))+'\r\n'+
                        ''.join(k+': '+v+'\r\n' for k,v in extra.items())+'\r\n').encode()+data
            return subprocess.CompletedProcess(args,0,response,b'')
        with patch.object(r.subprocess, 'run', side_effect=exchange):
            task.verify_auth_boundaries(catalogue, 'actor', 'identity-course')
        self.assertEqual(refreshes, ['cm_refresh='+'l'*43, 'cm_refresh='+'r'*43])
        self.assertEqual(list(task.refresh_cookie_jar('actor')), [])
        self.assertNotIn('r'*43, json.dumps(task.state))
        self.assertNotIn('actor', task.tokens)
        self.assertEqual(len(bearer_reads), 2)
        self.assertEqual(bearer_reads[0], bearer_reads[1])

    def test_expected_denial_status_cannot_hide_payload_or_wrong_error_contract(self):
        task = self.task()
        safe = {'type': 'about:blank', 'title': 'Forbidden', 'status': 403,
                'detail': 'Access is denied.', 'instance': '/api/instructor/courses'}
        headers = {'Content-Type': 'application/problem+json', 'Cache-Control': 'no-store'}
        for body in ({**safe, 'courses': ['private']}, {**safe, 'detail': 'private'},
                     {'content': ['private']}, {**safe, 'instance': '/different'}):
            task.request = lambda *args, **kwargs: (403, body, headers)
            with self.assertRaises(d.Refused) as failure:
                task.require_safe_denial('GET', '/api/instructor/courses?page=0&size=20', 403, 'actor')
            self.assertNotIn('private', str(failure.exception))
        task.request = lambda *args, **kwargs: (403, safe, headers)
        task.require_safe_denial('GET', '/api/instructor/courses?page=0&size=20', 403, 'actor')

    def test_raw_denial_rejects_duplicate_fields_and_nonfinite_json_before_normalization(self):
        task = self.task()
        safe = b'{"type":"about:blank","title":"Forbidden","status":403,"detail":"Access is denied.","instance":"/api/instructor/courses"}'
        unsafe = [safe.replace(b'"detail":', b'"detail":"protected-fixture-data","detail":'),
                  safe.replace(b'"status":403', b'"status":NaN,"status":403')]
        for media in ('application/problem+json', 'application/problem+json; profile="application/json"'):
            for body in [safe, *unsafe]:
                raw = (b'HTTP/1.1 403 Forbidden\r\nContent-Type: '+media.encode()+
                       b'\r\nCache-Control: no-store\r\nContent-Length: '+str(len(body)).encode()+b'\r\n\r\n'+body)
                with patch.object(r.subprocess, 'run', return_value=subprocess.CompletedProcess([],0,raw,b'')):
                    if body == safe:
                        task.require_safe_denial('GET', '/api/instructor/courses', 403, authenticated=False)
                    else:
                        with self.assertRaises(d.Refused) as failure:
                            task.require_safe_denial('GET', '/api/instructor/courses', 403, authenticated=False)
                        self.assertNotIn('protected-fixture-data', str(failure.exception))



class LoadingRecovery(unittest.TestCase):
    # Both the fresh clock and fixture deadlines are beyond the old January 2027
    # boundary. No test in this class consults the execution date.
    class BeforeDeadlines(r.dt.datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2035, 1, 1, tzinfo=r.dt.timezone.utc)

    class AfterDeadlines(r.dt.datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2040, 1, 1, tzinfo=r.dt.timezone.utc)

    def setUp(self):
        clock = patch.object(r.dt, 'datetime', self.BeforeDeadlines)
        clock.start()
        self.addCleanup(clock.stop)

    @classmethod
    def setUpClass(cls):
        _, cls.catalogue, cls.bank, cls.resources = d.validate_profile('expanded-v1')

    def task(self, directory, profile='expanded-v1'):
        task = r.Provisioner(directory, profile)
        task.state = {'system_identifier': '123', 'phases': {}, 'journal': {}, 'status': 'preparing'}
        task.credentials = {'deadlines': {'baseline/loops': '2036-01-01T00:00:00+00:00',
            'baseline/files': '2036-01-02T00:00:00+00:00', **{a['key']: '2036-01-01T00:00:00+00:00'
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
            with patch.object(r.dt, 'datetime', self.AfterDeadlines):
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
            task.credentials['hashes']['baseline/p1'] = 'fixture-only'
            actual['users'].clear()
            with self.assertRaisesRegex(d.Refused, 'drifted'):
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

    def snapshot_fixture(self):
        # Execute emitted predicates AND projections through a small SQLite
        # dialect adapter. This is an offline oracle, not PostgreSQL qualification.
        database = sqlite3.connect(':memory:')
        self.addCleanup(database.close)
        database.row_factory = sqlite3.Row
        columns = {'skills': ',course_id text', 'skill_prerequisites': ',course_id text',
                   'lesson_skills': ',lesson_id text,skill_id text', 'questions': ',skill_id text',
                   'lessons': ',chapter_id text,publication_status text', 'chapters': ',course_id text',
                   'quizzes': ',course_id text,kind text,publication_status text',
                   'quiz_questions': ',quiz_id text,position integer'}
        tables = ('users','courses','chapters','lessons','learning_materials','skills','skill_prerequisites',
                  'lesson_skills','questions','quizzes','quiz_questions','assignments','enrollments')
        for table in tables:
            database.execute('CREATE TABLE '+table+' (id text'+columns.get(table, '')+')')
        queries = []
        def read(sql):
            queries.append(sql)
            self.assertTrue(sql.startswith('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; '))
            self.assertNotRegex(sql.upper(), r'\b(INSERT|UPDATE|DELETE|ALTER|TRUNCATE|DROP|CREATE)\b')
            result = {}
            changes = database.total_changes
            for table in tables:
                projection, remaining = sql.split('FROM public.'+table+' t WHERE ', 1)
                projection = projection.rsplit('(SELECT ', 1)[1].strip()
                depth = 0
                for end, char in enumerate(remaining):
                    if char == ')' and depth == 0: break
                    if char == '(': depth += 1
                    if char == ')': depth -= 1
                where = remaining[:end].replace('::uuid','').replace('public.','')
                fields = [row['name'] for row in database.execute('PRAGMA table_info('+table+')')]
                full_row = 'json_object('+','.join("'"+name+"',t."+name for name in fields)+')'
                projection = (projection.replace('to_jsonb(t)', full_row)
                              .replace('jsonb_build_object', 'json_object')
                              .replace('jsonb_agg', 'json_group_array')
                              .replace(' ORDER BY id', '').replace('::jsonb', ''))
                result[table] = json.loads(database.execute('SELECT '+projection+' FROM '+table+' t WHERE '+where).fetchone()[0])
            self.assertEqual(database.total_changes, changes)
            return json.dumps(result)
        task = object.__new__(r.Provisioner)
        task.psql = read
        return database, task, {table: [] for table in tables}, queries

    def test_snapshot_preserves_whole_baseline_graph_and_question_bank_guards(self):
        database, task, identities, _ = self.snapshot_fixture()
        course, skill, chapter, lesson = (d.uid('course/python', 'final-v1'), d.uid('baseline-skill'),
                                          d.uid('baseline-chapter'), d.uid('baseline-lesson'))
        database.execute('INSERT INTO skills VALUES (?,?)', (skill,course))
        database.execute('INSERT INTO chapters VALUES (?,?)', (chapter,course))
        database.execute('INSERT INTO lessons VALUES (?,?,?)', (lesson,chapter,'published'))
        identities['skills'] = [skill]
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
        database, task, identities, queries = self.snapshot_fixture()
        quiz, member, extra, unrelated = [d.uid('fixture/'+key) for key in ('quiz','member','extra','unrelated')]
        identities['quizzes'] = [quiz]
        identities['quiz_questions'] = [member]
        database.execute('INSERT INTO quizzes VALUES (?,?,?,?)', (quiz,d.uid('other-course'),'test','published'))
        database.execute('INSERT INTO quiz_questions VALUES (?,?,?)', (member,quiz,1))
        expected = task.relational_readback(identities)
        self.assertEqual(set(expected['quiz_questions']), {member})
        database.execute('INSERT INTO quiz_questions VALUES (?,?,?)', (extra,quiz,2))
        with_extra = task.relational_readback(identities)
        self.assertEqual(set(with_extra['quiz_questions']), {member,extra})
        self.assertNotEqual(with_extra, expected)
        database.execute('DELETE FROM quiz_questions WHERE id=?', (extra,))
        database.execute('INSERT INTO quiz_questions VALUES (?,?,?)', (unrelated,d.uid('unrelated-quiz'),3))
        self.assertEqual(task.relational_readback(identities), expected)
        database.execute('UPDATE quiz_questions SET position=9 WHERE id=?', (member,))
        self.assertNotEqual(task.relational_readback(identities), expected)
        database.execute('UPDATE quiz_questions SET position=1 WHERE id=?', (member,))
        self.assertEqual(task.relational_readback(identities), expected)
        database.execute('DELETE FROM quiz_questions WHERE id=?', (member,))
        missing = task.relational_readback(identities)
        self.assertEqual(missing['quiz_questions'], {})
        self.assertNotEqual(missing, expected)
        self.assertEqual(len(queries), 6)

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

    def test_cli_admin_recovery_refusal_contains_before_any_stack_restart(self):
        for fault in ('target','malformed-target','signature','pending-start','stopped-backend','ack-before-readback'):
            with self.subTest(fault=fault),tempfile.TemporaryDirectory() as temp:
                task,inventory,events=LifecycleRecovery().installation(Path(temp))
                task.credentials.update(self.task(Path(temp)).credentials)
                task.state.update(system_identifier='123',api='http://127.0.0.1:18080')
                values={**task.service_secrets(),'DB_HOST':'postgres','STORAGE_ENDPOINT':'http://minio:9000'}
                inventory['b'*64]['Config']['Env']=[key+'='+value for key,value in values.items()]
                inventory['b'*64]['NetworkSettings']['Ports']={'8080/tcp':[{'HostIp':'127.0.0.1','HostPort':'18080'}]}
                task.state['journal']={'admin/role/instructor':{'state':'done'},'admin/role/restore-learner':{'state':'pending'}}
                if fault=='ack-before-readback':task.state['journal']['admin/role/restore-learner']['state']='done'
                task.state['relational_snapshot']={'schema':1,'source_sha256':'retained-input-mismatch','rows':{}}
                if fault=='target':inventory['b'*64]['Config']['Env'].append('DB_HOST=unrelated')
                if fault=='malformed-target':inventory['b'*64]['Config']['Env']=None
                if fault=='pending-start':task.state['resources']['backend']['start_state']='pending'
                if fault=='stopped-backend':inventory['b'*64]['State']['Running']=False
                task.database_attestation=lambda:'codemastery.seed_target=disposable:123'
                reads=[]
                def psql(sql,**kwargs):
                    reads.append(sql)
                    self.assertTrue(sql.startswith('SELECT '),'Mutation before recovery admission')
                    return '123'
                task.psql=psql
                task.request=lambda *a,**kw:self.fail('Restoration attempted after failed admission')
                task.prepare_stack=lambda:self.fail('Stack restart preceded retained Admin recovery')
                task.save()
                with patch.object(r,'Provisioner',return_value=task):
                    with self.assertRaises(d.Refused):r.main(['provision','--state-dir',str(Path(temp).resolve())])
                self.assertEqual(r.private_read(Path(temp)/'inventory.json')['status'],'retiring')
                for identity in ('b'*64,'c'*64):self.assertFalse(inventory[identity]['State']['Running'])
                self.assertFalse(any(call[0] in ('start','rm') for call in events))
                self.assertTrue(inventory['d'*64]['State']['Running'])
                self.assertTrue(inventory['e'*64]['State']['Running'])

    def test_admin_containment_preserves_daemon_identity_refusal(self):
        with tempfile.TemporaryDirectory() as temp:
            task,inventory,events=LifecycleRecovery().installation(Path(temp))
            task.identify_daemon=lambda:(_ for _ in ()).throw(d.Refused('Daemon identity changed'))
            self.assertEqual(task.retire_admin_recovery(),['frontend','backend'])
            self.assertEqual(events,[])
            self.assertTrue(inventory['b'*64]['State']['Running'])
            self.assertTrue(inventory['c'*64]['State']['Running'])
            self.assertEqual(r.private_read(Path(temp)/'inventory.json')['phases']['retirement_shutdown_unresolved'],['frontend','backend'])

    def test_initial_daemon_refusal_retires_and_independently_probes_containment(self):
        for fault in ('transient','persistent','interrupt'):
            with self.subTest(fault=fault),tempfile.TemporaryDirectory() as temp:
                task,inventory,events=LifecycleRecovery().installation(Path(temp));probes=[]
                task.state['journal']={'admin/role/instructor':{'state':'done'},'admin/role/restore-learner':{'state':'pending'}}
                def identify():
                    probes.append('daemon')
                    if len(probes)==1 and fault=='interrupt':raise KeyboardInterrupt()
                    if len(probes)==1 or fault=='persistent':raise d.Refused('Daemon unavailable')
                task.identify_daemon=identify
                task.load=lambda *a:self.fail('Load after initial daemon refusal')
                task.prepare_stack=lambda:self.fail('Restart after initial daemon refusal')
                task.save()
                with patch.object(r,'Provisioner',return_value=task):
                    with self.assertRaises(KeyboardInterrupt if fault=='interrupt' else d.Refused):
                        r.main(['provision','--state-dir',str(Path(temp).resolve())])
                self.assertEqual(len(probes),2)
                durable=r.private_read(Path(temp)/'inventory.json')
                self.assertEqual(durable['status'],'retiring')
                if fault=='persistent':
                    self.assertEqual(events,[])
                    self.assertEqual(durable['phases']['retirement_shutdown_unresolved'],['frontend','backend'])
                for identity in ('b'*64,'c'*64):self.assertEqual(inventory[identity]['State']['Running'],fault=='persistent')

    def test_admin_recovery_refuses_unjournaled_or_unrelated_drift(self):
        for kind in ('unrelated', 'unjournaled', 'already-restored'):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as directory:
                task, inventory, _ = LifecycleRecovery().installation(Path(directory))
                task.credentials.update(self.task(Path(directory)).credentials)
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
                for identity in ('b'*64,'c'*64):
                    self.assertEqual(inventory[identity]['State']['Running'], kind=='unjournaled')

    def test_unknown_temporary_admin_restoration_durably_retires_and_quiesces_without_replay(self):
        for field, temporary, change, restore in (
                ('role', 'instructor', 'admin/role/instructor', 'admin/role/restore-learner'),
                ('account_status', 'locked', 'admin/status/lock', 'admin/status/restore-active')):
            for fault in (None, 'frontend-failure', 'backend-mismatch', 'interruption', 'recovery-interrupt'):
                with self.subTest(field=field, fault=fault), tempfile.TemporaryDirectory() as directory:
                    task, inventory, events = LifecycleRecovery().installation(Path(directory))
                    task.credentials.update(self.task(Path(directory)).credentials)
                    payload = d.build_payload(self.catalogue, self.bank, task.credentials['hashes'],
                                              task.credentials['deadlines'], self.resources)
                    original = next(row for row in payload['users'] if row['id'] == d.uid('user/learner-046'))
                    observed = {**original, field: temporary}
                    task.state['journal'] = {change: {'state': 'done'}, restore: {'state': 'pending'}}
                    task.save()
                    task.request = lambda *a, **kw: self.fail('Unknown restoration replayed')
                    reads = 0
                    def read(sql, **kwargs):
                        nonlocal reads
                        self.assertTrue(sql.startswith('SELECT '))
                        reads += 1
                        if fault == 'recovery-interrupt' and reads == 2: raise KeyboardInterrupt()
                        return json.dumps(observed)
                    task.psql = read
                    original_docker = task.docker
                    stop_attempts = []
                    if fault == 'backend-mismatch': inventory['b'*64]['Image'] = 'sha256:unrelated'
                    def docker(args, **kwargs):
                        if args[0] == 'stop':
                            stop_attempts.append(args[-1])
                            self.assertEqual(r.private_read(Path(directory)/'inventory.json')['status'], 'retiring')
                            if fault == 'interruption': raise KeyboardInterrupt()
                            if fault == 'frontend-failure' and args[-1] == 'c'*64: raise d.Refused('Controlled failure')
                        return original_docker(args, **kwargs)
                    task.docker = docker
                    if fault in ('interruption', 'recovery-interrupt'):
                        with self.assertRaises(KeyboardInterrupt): task.restore_admin_probe(self.catalogue, payload)
                    else:
                        with self.assertRaisesRegex(d.Refused, 'installation retired') as failure:
                            task.restore_admin_probe(self.catalogue, payload)
                    if fault == 'frontend-failure':
                        self.assertIn('c'*64, stop_attempts)
                        self.assertIn('frontend', str(failure.exception))
                        self.assertTrue(inventory['c'*64]['State']['Running'])
                    elif fault != 'interruption':
                        self.assertFalse(inventory['c'*64]['State']['Running'])
                    resumed = r.Provisioner(Path(directory))
                    self.assertEqual(resumed.state['status'], 'retiring')
                    if fault == 'frontend-failure':
                        self.assertEqual(resumed.state['phases']['retirement_shutdown_unresolved'], ['frontend'])
                    self.assertEqual(resumed.state['journal'][restore]['state'], 'pending')
                    self.assertEqual(observed[field], temporary)
                    self.assertFalse(any(call[0] == 'rm' for call in events))
                    self.assertTrue(inventory['d'*64]['State']['Running'])
                    if fault not in ('backend-mismatch', 'interruption'):
                        self.assertIn('b'*64, stop_attempts)
                        self.assertFalse(inventory['b'*64]['State']['Running'])
                    elif fault == 'backend-mismatch':
                        self.assertTrue(inventory['b'*64]['State']['Running'])
                        self.assertFalse(any(call[0] == 'stop' and call[-1] == 'b'*64 for call in events))
                    for action in ('provision', 'credential'):
                        with self.assertRaisesRegex(d.Refused, 'retired'):
                            r.main([action, '--state-dir', str(Path(directory).resolve())])
                    with self.assertRaises(d.Refused): resumed.request('GET', '/api/me/courses', 'actor')

    def test_first_admin_recovery_read_and_drift_contain_only_unsettled_changes(self):
        for completed in (False, True):
            for fault in ('refusal', 'interrupt', 'shape', 'drift'):
                with self.subTest(completed=completed, fault=fault), tempfile.TemporaryDirectory() as temp:
                    task, inventory, events = LifecycleRecovery().installation(Path(temp))
                    task.credentials.update(self.task(Path(temp)).credentials)
                    payload=d.build_payload(self.catalogue,self.bank,task.credentials['hashes'],task.credentials['deadlines'],self.resources)
                    original=next(row for row in payload['users'] if row['id']==d.uid('user/learner-046'))
                    task.state['journal']={'admin/role/instructor':{'state':'done'},
                        'admin/role/restore-learner':{'state':'done' if completed else 'pending','readback_verified':completed}}
                    task.save()
                    task.request=lambda *a,**kw:self.fail('Uncertain Admin recovery replayed a write')
                    def read(*a,**kw):
                        if fault=='refusal':raise d.Refused('Read unavailable')
                        if fault=='interrupt':raise KeyboardInterrupt()
                        return json.dumps({} if fault=='shape' else {**original,'display_name':'Unrelated drift'})
                    task.psql=read
                    with self.assertRaises(KeyboardInterrupt if fault=='interrupt' else d.Refused):
                        task.restore_admin_probe(self.catalogue,payload)
                    self.assertEqual(r.private_read(Path(temp)/'inventory.json')['status']=='retiring',not completed)
                    for identity in ('b'*64,'c'*64):self.assertEqual(inventory[identity]['State']['Running'],completed)
                    self.assertFalse(any(call[0]=='rm' for call in events))

    def test_admin_readback_temporary_value_overrides_done_restore_acknowledgement(self):
        for field,temporary,change,restore in (
            ('role','instructor','admin/role/instructor','admin/role/restore-learner'),
            ('account_status','locked','admin/status/lock','admin/status/restore-active')):
            for already_done in (False,True):
                with self.subTest(field=field,already_done=already_done), tempfile.TemporaryDirectory() as temp:
                    task,inventory,events=LifecycleRecovery().installation(Path(temp))
                    task.credentials.update(self.task(Path(temp)).credentials)
                    payload=d.build_payload(self.catalogue,self.bank,task.credentials['hashes'],task.credentials['deadlines'],self.resources)
                    original=next(row for row in payload['users'] if row['id']==d.uid('user/learner-046'))
                    actual={**original,field:temporary};calls=[]
                    task.state['journal']={change:{'state':'done'}}
                    if already_done:task.state['journal'][restore]={'state':'done'}
                    task.psql=lambda *a,**kw:json.dumps(actual)
                    task.token=lambda actor:'unit-token'
                    task.request=lambda *a,**kw:(calls.append(a) or (200,{'id':original['id']},{}))
                    with self.assertRaises(d.Refused):task.restore_admin_probe(self.catalogue,payload)
                    self.assertEqual(len(calls),0 if already_done else 1)
                    self.assertEqual(actual[field],temporary)
                    self.assertEqual(r.private_read(Path(temp)/'inventory.json')['status'],'retiring')
                    for identity in ('b'*64,'c'*64):self.assertFalse(inventory[identity]['State']['Running'])

    def test_admin_journal_write_failure_still_attempts_both_owned_shutdowns(self):
        active=[a['key'] for a in self.catalogue['accounts'] if a['role']=='learner' and a['account_status']=='active']
        for phase in ('promotion','restoration'):
            for permanent,error in ((permanent,error) for permanent in (False,True) for error in (OSError,d.Refused,KeyboardInterrupt)):
                with self.subTest(phase=phase,permanent=permanent,error=error), tempfile.TemporaryDirectory() as temp:
                    task,inventory,events=LifecycleRecovery().installation(Path(temp))
                    task.token=lambda actor:'unit-token';calls=[];failed=False;save=task.save
                    target='admin/role/instructor' if phase=='promotion' else 'admin/role/restore-learner'
                    def persist():
                        nonlocal failed
                        if task.state['journal'].get(target,{}).get('state')=='done' and (permanent or not failed):
                            failed=True;raise error('Injected private journal write failure')
                        save()
                    task.save=persist
                    task.request=lambda *a,**kw:(calls.append(a) or (200,{'id':d.uid(active[45])},{}))
                    stderr=io.StringIO()
                    with contextlib.redirect_stderr(stderr),self.assertRaises(KeyboardInterrupt if error==KeyboardInterrupt else d.Refused) as failure:
                        task.admin_account_scenarios(self.catalogue,{key:[] for key in active[:45]})
                    self.assertEqual(len(calls),1 if phase=='promotion' else 2)
                    self.assertEqual(task.retirement_durable,not permanent)
                    self.assertEqual(r.private_read(Path(temp)/'inventory.json')['status']=='retiring',not permanent)
                    if permanent:
                        if error!=KeyboardInterrupt:self.assertIn('UNVERIFIED',str(failure.exception))
                        self.assertIn('reconcile manually',stderr.getvalue())
                    for identity in ('b'*64,'c'*64):
                        self.assertFalse(inventory[identity]['State']['Running'])
                        self.assertTrue(any(call[0]=='stop' and call[-1]==identity for call in events))
                    self.assertFalse(any(call[0]=='rm' for call in events))

    def test_unsaved_shutdown_result_warns_even_after_durable_retirement(self):
        for interrupt in (False,True):
            with self.subTest(interrupt=interrupt),tempfile.TemporaryDirectory() as temp:
                task,inventory,_=LifecycleRecovery().installation(Path(temp))
                original_save=task.save;original_docker=task.docker;saves=0
                def save():
                    nonlocal saves
                    saves+=1
                    if saves==2:raise OSError('Final result write failed')
                    original_save()
                def docker(args,**kwargs):
                    if args[0]=='stop' and args[-1]=='b'*64:
                        if interrupt:raise KeyboardInterrupt()
                        raise d.Refused('Backend stop unavailable')
                    return original_docker(args,**kwargs)
                task.save=save;task.docker=docker;stderr=io.StringIO()
                with contextlib.redirect_stderr(stderr):
                    if interrupt:
                        with self.assertRaises(KeyboardInterrupt):task.retire_admin_recovery()
                    else:self.assertEqual(task.retire_admin_recovery(),['backend'])
                durable=r.private_read(Path(temp)/'inventory.json')
                self.assertEqual(durable['status'],'retiring')
                self.assertNotIn('retirement_shutdown_unresolved',durable.get('phases',{}))
                self.assertTrue(task.retirement_durable)
                self.assertIn('Shutdown result persistence UNVERIFIED',stderr.getvalue())
                self.assertIn('unresolved applications: backend',stderr.getvalue())
                self.assertTrue(inventory['b'*64]['State']['Running'])
                self.assertFalse(inventory['c'*64]['State']['Running'])

    def test_original_admin_probe_contains_refusal_unknown_and_interrupt_without_later_resume(self):
        active=[a['key'] for a in self.catalogue['accounts'] if a['role']=='learner' and a['account_status']=='active']
        memberships={key:[] for key in active[:45]}
        for field in ('role','accountStatus'):
            for failure in ('refused','unknown','interrupt','promotion-unknown','readback'):
                with self.subTest(field=field,failure=failure), tempfile.TemporaryDirectory() as temp:
                    task,inventory,events=LifecycleRecovery().installation(Path(temp))
                    task.token=lambda actor:'unit-token'
                    current={'role':'Learner','accountStatus':'active'}; calls=[]
                    def request(method,path,actor,body,**kwargs):
                        calls.append((path,body))
                        key=next(iter(body)); restoring=body[key] in ('Learner','active')
                        if key==field and ((restoring and failure!='promotion-unknown') or (not restoring and failure=='promotion-unknown')):
                            if failure=='refused': return 403,{},{}
                            if failure=='unknown' or failure=='promotion-unknown':
                                if not restoring: current.update(body)
                                raise d.Refused('Unknown handled operation')
                            if failure=='interrupt': raise KeyboardInterrupt()
                        current.update(body)
                        return 200,{'id':d.uid(active[45])},{}
                    task.request=request
                    def readback(*args):
                        current['role']='Instructor'
                        return {'content':[dict(current)]}
                    task.get=readback
                    if failure=='interrupt':
                        with self.assertRaises(KeyboardInterrupt): task.admin_account_scenarios(self.catalogue,memberships)
                    else:
                        with self.assertRaises(d.Refused): task.admin_account_scenarios(self.catalogue,memberships)
                    self.assertEqual(r.private_read(Path(temp)/'inventory.json')['status'],'retiring')
                    self.assertFalse(inventory['b'*64]['State']['Running'])
                    self.assertFalse(inventory['c'*64]['State']['Running'])
                    self.assertTrue(inventory['d'*64]['State']['Running'])
                    self.assertFalse(any(call[0]=='rm' for call in events))
                    if failure=='promotion-unknown':
                        changes=[body for _,body in calls if field in body]
                        self.assertEqual(len(changes),1)

    def test_original_admin_readback_shape_and_identity_cannot_bypass_containment(self):
        active=[a for a in self.catalogue['accounts'] if a['role']=='learner' and a['account_status']=='active']
        memberships={row['key']:[] for row in active[:45]};account=active[45]
        safe={'userId':d.uid(account['key']),'email':account['email'],'role':'Learner','accountStatus':'active'}
        responses=[{},None,{'content':None},{'content':[{'role':'Learner'}]},
                   {'content':[{**safe,'userId':d.uid('other')}]}, {'content':[{**safe,'email':'other@example.test'}]},
                   {'content':[safe]}]
        for body in responses:
            with self.subTest(body=body), tempfile.TemporaryDirectory() as temp:
                task,inventory,events=LifecycleRecovery().installation(Path(temp));mutations=[]
                def mutate(*args,**kwargs):
                    mutations.append(args);task.state['journal'][args[0]]={'state':'done'}
                    return {'id':'unit-result'}
                task.mutate=mutate
                task.get=lambda *args:body
                task.registration_proof=lambda email:{"challenge":"A"*43,"code":"123456"}
                if body=={'content':[safe]}:
                    task.admin_account_scenarios(self.catalogue,memberships)
                    self.assertEqual(task.state['status'],'ready')
                    self.assertEqual(len(mutations),5)
                    self.assertFalse(any(call[0]=='stop' for call in events))
                else:
                    with self.assertRaises(d.Refused):task.admin_account_scenarios(self.catalogue,memberships)
                    self.assertEqual(r.private_read(Path(temp)/'inventory.json')['status'],'retiring')
                    self.assertFalse(inventory['b'*64]['State']['Running'])
                    self.assertFalse(inventory['c'*64]['State']['Running'])
                    self.assertFalse(any(call[0]=='rm' for call in events))
                    self.assertEqual(len(mutations),4)

    def test_pending_restoration_reconciles_exact_original_without_business_replay(self):
        for restore_state in ('pending','done'):
            with self.subTest(restore_state=restore_state),tempfile.TemporaryDirectory() as directory:
                task,_,events=LifecycleRecovery().installation(Path(directory))
                task.credentials.update(self.task(Path(directory)).credentials)
                payload = d.build_payload(self.catalogue, self.bank, task.credentials['hashes'],
                                          task.credentials['deadlines'], self.resources)
                original = next(row for row in payload['users'] if row['id'] == d.uid('user/learner-046'))
                task.psql = lambda *a, **kw: json.dumps(original)
                task.state['journal'] = {'admin/role/instructor': {'state': 'done'},
                                         'admin/role/restore-learner': {'state': restore_state}}
                task.save()
                self.assertTrue(task.admin_probe_unsettled())
                task.request = lambda *a, **kw: self.fail('Restoration was replayed')
                task.restore_admin_probe(self.catalogue, payload)
                resumed=r.Provisioner(Path(directory))
                self.assertTrue(resumed.state['journal']['admin/role/restore-learner']['readback_verified'])
                self.assertFalse(resumed.admin_probe_unsettled())
                self.assertEqual(resumed.state['status'],'ready')
                self.assertEqual(events,[])

    def test_failed_verified_readback_checkpoint_remains_unverified_on_disk_and_in_memory(self):
        with tempfile.TemporaryDirectory() as temp:
            task,inventory,_=LifecycleRecovery().installation(Path(temp))
            task.credentials.update(self.task(Path(temp)).credentials)
            payload=d.build_payload(self.catalogue,self.bank,task.credentials['hashes'],task.credentials['deadlines'],self.resources)
            original=next(row for row in payload['users'] if row['id']==d.uid('user/learner-046'))
            task.state['journal']={'admin/role/instructor':{'state':'done'},'admin/role/restore-learner':{'state':'done'}}
            task.save();task.psql=lambda *a,**kw:json.dumps(original)
            task.save=lambda:(_ for _ in ()).throw(OSError('Checkpoint write unavailable'))
            task.request=lambda *a,**kw:self.fail('Known restore replayed')
            with contextlib.redirect_stderr(io.StringIO()),self.assertRaises(d.Refused):
                task.restore_admin_probe(self.catalogue,payload)
            self.assertTrue(task.admin_probe_unsettled())
            self.assertTrue(r.Provisioner(Path(temp)).admin_probe_unsettled())
            for identity in ('b'*64,'c'*64):self.assertFalse(inventory[identity]['State']['Running'])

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


class ShellRegistrationProof(unittest.TestCase):
    def test_shell_helper_ignores_prior_mail_and_refuses_a_suppressed_new_request(self):
        for deliver in (True,False):
            with self.subTest(deliver=deliver):
                sent=False;polls=0
                def response(request,**kwargs):
                    nonlocal sent,polls
                    path=__import__('urllib.parse',fromlist=['urlsplit']).urlsplit(request.full_url).path
                    if path.endswith('registration-email-requests'):
                        sent=True;value={'challenge':'A'*43}
                    else:
                        value=[{'id':1,'text':'code is: 111111'}]
                        if sent:
                            polls+=1
                            if deliver and polls>=2:value.append({'id':2,'text':'code is: 222222'})
                    return io.BytesIO(json.dumps(value).encode())
                times=iter([0,0,0,31])
                output=io.StringIO()
                with patch('sys.argv',['proof.py','owned-backend']),patch('sys.stdin',io.StringIO('{"email":"synthetic@example.test"}')), \
                        patch('urllib.request.urlopen',side_effect=response),patch('time.sleep'), \
                        patch('time.monotonic',side_effect=lambda:next(times)),contextlib.redirect_stdout(output):
                    with self.assertRaises(SystemExit) as stopped:
                        runpy.run_path(str(d.REPO/'infrastructure/testing/auth-email/proof.py'))
                if deliver:
                    self.assertEqual(stopped.exception.code,0)
                    self.assertEqual(json.loads(output.getvalue())['code'],'222222')
                else:
                    self.assertEqual(output.getvalue(),'')
                    self.assertNotEqual(stopped.exception.code,0)


class RegistrationEmailJournal(unittest.TestCase):
    def task(self):
        task=object.__new__(r.Provisioner)
        task.state={'status':'ready','journal':{}}
        task.saved=[];task.save=lambda:task.saved.append(copy.deepcopy(task.state))
        task.owned=lambda *args,**kwargs:{'Id':'owned-smtp'}
        task.messages=[{'id':5,'text':'Your code is: 111111'}]
        task.docker=lambda *args,**kwargs:json.dumps(task.messages)
        task.wait=lambda name,predicate,**kwargs: predicate() or (_ for _ in ()).throw(d.Refused('No new code'))
        return task

    def test_unknown_challenge_is_journaled_before_dispatch_and_never_replayed(self):
        task=self.task();calls=[]
        def unknown(*args,**kwargs):
            self.assertEqual(task.saved[-1]['journal']['auth/registration-email']['state'],'pending')
            calls.append(args);raise d.Refused('API outcome UNKNOWN')
        task.request=unknown
        with self.assertRaises(d.Refused):task.registration_proof('synthetic@example.test')
        with self.assertRaisesRegex(d.Refused,'not replayable'):task.registration_proof('synthetic@example.test')
        self.assertEqual(len(calls),1)
        self.assertEqual(task.state['journal']['auth/registration-email']['state'],'pending')

    def test_only_a_new_message_can_supply_the_proof_and_no_capability_is_journaled(self):
        task=self.task();handle='A'*43
        def request(*args,**kwargs):
            self.assertEqual(task.state['journal']['auth/registration-email']['state'],'pending')
            task.messages.append({'id':6,'text':'Your code is: 222222'})
            return 202,{'challenge':handle},{}
        task.request=request
        self.assertEqual(task.registration_proof('synthetic@example.test'),{'challenge':handle,'code':'222222'})
        self.assertNotIn(handle,json.dumps(task.saved));self.assertNotIn('222222',json.dumps(task.saved))
        with self.assertRaisesRegex(d.Refused,'not replayable'):task.registration_proof('synthetic@example.test')

    def test_acknowledged_but_undelivered_request_cannot_reuse_old_mail_or_replay(self):
        task=self.task();calls=[]
        task.request=lambda *args,**kwargs:(calls.append(args) or (202,{'challenge':'A'*43},{}))
        with self.assertRaisesRegex(d.Refused,'No new code'):task.registration_proof('synthetic@example.test')
        with self.assertRaisesRegex(d.Refused,'not replayable'):task.registration_proof('synthetic@example.test')
        self.assertEqual(len(calls),1)


if __name__ == '__main__':
    unittest.main()
