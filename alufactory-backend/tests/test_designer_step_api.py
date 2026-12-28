"""Exercise the STEP HTTP contract without starting a server or touching a database."""
import importlib.util
import subprocess
import unittest
from unittest.mock import patch

from flask import Flask

from app.routes.designer_step import step_bp


OCP_AVAILABLE = importlib.util.find_spec('OCP') is not None
EXPORT = '/api/designer/step/export'
IMPORT = '/api/designer/step/import'


class DesignerStepApiTest(unittest.TestCase):
    def setUp(self):
        app = Flask(__name__)
        app.config['TESTING'] = True
        app.register_blueprint(step_bp)
        self.client = app.test_client()

    @unittest.skipUnless(OCP_AVAILABLE, 'cadquery-ocp (OCP) is not installed')
    def test_real_worker_assembly_round_trip(self):
        rail = {
            'name': 'MKL:P:2020', 'center': [10, -25, 400],
            'axes': [[0, 0, 1], [1, 0, 0], [0, 1, 0]], 'length': 800,
            'color': [0.6, 0.7, 0.8],
            'outline': [[-10, -10], [10, -10], [10, 10], [-10, 10]],
            'holes': [{'y': 0, 'z': 0, 'radius': 2.6}],
        }
        members = [rail, {**rail, 'center': [600, -25, 400]}]
        export = self.client.post(EXPORT, json={'parts': members})
        self.assertEqual(export.status_code, 200, export.data[:250])
        self.assertEqual(export.mimetype, 'model/step')
        self.assertIn('.step', export.headers['Content-Disposition'])
        self.assertTrue(export.cache_control.no_store)
        self.assertTrue(export.data.startswith(b'ISO-10303-21;'))
        self.assertTrue(export.data.rstrip().endswith(b'END-ISO-10303-21;'))
        self.assertIn(b'MANIFOLD_SOLID_BREP', export.data)
        result = self.client.post(IMPORT, data=export.data, content_type='model/step')
        self.assertEqual(result.status_code, 200, result.get_json())
        self.assertTrue(result.cache_control.no_store)
        data = result.get_json()
        self.assertEqual(data['warnings'], [])
        self.assertCountEqual([row['center'] for row in data['parts']], [m['center'] for m in members])
        for row in data['parts']:
            self.assertEqual(row['name'], rail['name'])
            self.assertEqual(row['basis'], rail['axes'])
            self.assertEqual(row['size'], [800, 20, 20])
            self.assertEqual(row['longitudinalBores'], 1)
            self.assertEqual(row['color'], rail['color'])

    def test_invalid_payloads_are_rejected_before_launch(self):
        with patch('app.routes.designer_step.subprocess.run') as launch:
            self.assertEqual(self.client.post(EXPORT, data='{}').status_code, 415)
            for body in (b'', b'example.txt', b'ISO-10303-21;\x00END-ISO-10303-21;'):
                self.assertEqual(self.client.post(IMPORT, data=body).status_code, 400)
            for marker in (b'DOCUMENT_FILE(', b'EXTERNALLY_DEFINED_ITEM(', b'External_Source (', b'REFERENCE;'):
                body = b'ISO-10303-21;\n' + marker + b'\nEND-ISO-10303-21;'
                result = self.client.post(IMPORT, data=body)
                self.assertEqual(result.status_code, 400)
                self.assertIn('外部引用', result.get_json()['error'])
            for path, maximum in ((EXPORT, 8), (IMPORT, 20)):
                headers = {'CONTENT_LENGTH': str(maximum * 1024 ** 2 + 1)}
                self.assertEqual(self.client.post(path, environ_overrides=headers).status_code, 413)
            launch.assert_not_called()

    @unittest.skipUnless(OCP_AVAILABLE, 'cadquery-ocp (OCP) is not installed')
    def test_worker_rejects_empty_assemblies_and_invalid_step(self):
        for response in (
            self.client.post(EXPORT, json={'parts': []}),
            self.client.post(IMPORT, data=b'ISO-10303-21;\nEND-ISO-10303-21;'),
        ):
            self.assertEqual(response.status_code, 422)
            self.assertTrue(response.get_json()['error'])
            self.assertNotIn('Traceback', response.get_json()['error'])

    @unittest.skipIf(OCP_AVAILABLE, 'cadquery-ocp (OCP) is installed')
    def test_worker_reports_503_cleanly_when_ocp_missing(self):
        for response in (
            self.client.post(EXPORT, json={'parts': []}),
            self.client.post(IMPORT, data=b'ISO-10303-21;\nEND-ISO-10303-21;'),
        ):
            self.assertEqual(response.status_code, 503)
            self.assertIn('STEP', response.get_json()['error'])
            self.assertNotIn('Traceback', response.get_json()['error'])

    def test_timeout_releases_conversion_capacity(self):
        with patch('app.routes.designer_step.subprocess.run', side_effect=subprocess.TimeoutExpired('worker', 45)):
            for _ in range(3):
                result = self.client.post(EXPORT, json={'parts': []})
                self.assertEqual(result.status_code, 422)
                self.assertIn('超时', result.get_json()['error'])
