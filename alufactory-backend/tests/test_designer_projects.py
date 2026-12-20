"""Exercise designer storage with real JWTs and an isolated SQLite database."""
import base64
from concurrent.futures import ThreadPoolExecutor
import json
import os
import tempfile
import unittest
from unittest.mock import patch

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from flask import Flask
from flask_jwt_extended import JWTManager, create_access_token
from sqlalchemy import inspect

from app.models.designer_project import DesignerProject
from app.models.user import db, User
from app.routes.designer_projects import designer_projects_bp
from app.security import ENVELOPE_KEY, get_public_encryption_material, init_payload_encryption


PROJECTS = '/api/designer/projects'
ADMIN = '/api/admin/designer-projects'
EMPTY = {'format': 'mengkaile-diy', 'schemaVersion': 2, 'items': []}
ITEM = {'kind': 'profile', 'id': 'p1', 'position': [0, .7, 99], 'rotation': [0, 0, 1],
        'length': 1400, 'holes': [{'position': 15}], 'tappingLeft': True}


class DesignerProjectsTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.app = Flask(__name__)
        self.app.config.update(TESTING=True, JWT_SECRET_KEY='test' * 12,
                               SQLALCHEMY_DATABASE_URI='sqlite:///' + folder.name + '/projects.sqlite')
        JWTManager(self.app)
        db.init_app(self.app)
        self.app.register_blueprint(designer_projects_bp)
        self.client = self.app.test_client()
        self.headers = {}
        with self.app.app_context():
            db.create_all()
            for i, user in enumerate(('alice', 'bob', 'admin', 'disabled')):
                db.session.add(User(id=user, username=user, password_hash='x', phone=f'1380000000{i}',
                                    is_admin=user == 'admin', is_active=user != 'disabled'))
                self.headers[user] = {'Authorization': 'Bearer ' + create_access_token(identity=user)}
            db.session.commit()

    def create(self, name='柜子', document=EMPTY, user='alice'):
        result = self.client.post(PROJECTS, headers=self.headers[user], json={'name': name, 'document': document})
        self.assertEqual(result.status_code, 201, result.data)
        return result.json['project']

    def test_roundtrip_and_conflict(self):
        initial = {**EMPTY, 'items': [ITEM], 'finishedFurniture': {'name': '柜子'}}
        project = self.create('  书房  ', initial)
        self.assertEqual(project['name'], '书房')
        self.assertEqual(project['revision'], 1)
        copy = self.create('书房', initial)
        url = PROJECTS + '/' + project['id']
        auth = self.headers['alice']
        self.assertEqual(self.client.get(url, headers=auth).json, {'project': project, 'document': initial})
        renamed = self.client.put(url, headers=auth, json={'name': '书柜', 'revision': 1}).json['project']
        self.assertEqual(renamed['revision'], 2)
        self.assertEqual(self.client.get(url, headers=auth).json['document'], initial)
        self.assertEqual(self.client.get(PROJECTS, headers=auth).json, {'limit': 50, 'projects': [renamed, copy]})
        for method in ('PUT', 'DELETE'):
            response = self.client.open(url, headers=auth, method=method, json={'revision': 1, 'document': EMPTY})
            self.assertEqual(response.status_code, 409)
            self.assertEqual(response.json['code'], 'revision_conflict')
        self.assertEqual(self.client.get(url, headers=auth).json['document'], initial)
        saved = self.client.put(url, headers=auth, json={'revision': 2, 'document': EMPTY}).json['project']
        self.assertEqual((saved['name'], saved['revision'], saved['itemCount']), ('书柜', 3, 0))
        self.assertEqual(self.client.get(url, headers=auth).json['document'], EMPTY)
        self.assertEqual(self.client.delete(url, headers=auth, json={'revision': 3}).json, {'success': True})
        self.assertEqual(self.client.get(url, headers=auth).status_code, 404)
        self.assertEqual(self.client.get(PROJECTS + '/' + copy['id'], headers=auth).json['document'], initial)

    def test_shared_geometry_large_and_deferred(self):
        doc = {**EMPTY, 'schemaVersion': 3, 'provenance': {'data': os.urandom(80000).hex()},
               'sourceGeometries': {'ref': {'positionsMm': [0, 0, 0]}},
               'items': [{**ITEM, 'sourceMesh': {'geometryRef': 'ref', 'source': {'name': '支架'}}}]}
        project = self.create(document=doc)
        with self.app.app_context():
            row = db.session.get(DesignerProject, project['id'])
            self.assertIn('document_zlib', inspect(row).unloaded)
            self.assertGreater(len(row.document_zlib), 65535)
        response = self.client.get(PROJECTS + '/' + project['id'], headers=self.headers['alice'])
        self.assertEqual(response.json['document'], doc)
        self.assertIn('no-store', response.headers['Cache-Control'])

    def test_private_and_readonly_admin(self):
        project = self.create()
        self.create(name='客厅%', user='bob')
        for headers in ({}, {'Authorization': 'Bearer malformed'}):
            result = self.client.get(PROJECTS, headers=headers)
            self.assertEqual(result.status_code, 401)
            self.assertEqual(result.json['code'], 'login_required')
        self.assertEqual(self.client.get(PROJECTS, headers=self.headers['disabled']).status_code, 403)
        suffix = '/' + project['id']
        for method in ('GET', 'PUT', 'DELETE'):
            response = self.client.open(PROJECTS + suffix, headers=self.headers['bob'], method=method,
                                        json={'revision': 1, 'document': EMPTY})
            self.assertEqual(response.status_code, 404)
        for url in (ADMIN, ADMIN + suffix):
            self.assertEqual(self.client.get(url, headers=self.headers['alice']).status_code, 403)
        admin = self.headers['admin']
        self.assertEqual(self.client.get(ADMIN + '?pageSize=1&page=2', headers=admin).json['total'], 2)
        for search in ('alice', '13800000000', '柜', '%'):
            response = self.client.get(ADMIN, headers=admin, query_string={'search': search})
            self.assertEqual(response.json['total'], 1)
            self.assertNotIn('document', response.json['projects'][0])
        detail = self.client.get(ADMIN + suffix, headers=admin).json
        self.assertEqual(detail['document'], EMPTY)
        self.assertEqual(detail['project']['username'], 'alice')
        self.assertEqual(self.client.delete(ADMIN + suffix, headers=admin).status_code, 405)
        self.assertEqual(self.client.get(PROJECTS + suffix, headers=admin).status_code, 404)
        with self.app.app_context():
            db.session.delete(db.session.get(User, 'alice'))
            db.session.commit()
            self.assertEqual(DesignerProject.query.count(), 1)

    def test_encrypted_request_and_invalid_ciphertext(self):
        with self.app.app_context(), patch.dict(os.environ, {'PAYLOAD_ENCRYPTION_PRIVATE_KEY_PEM': ''}):
            init_payload_encryption(self.app)
            material = get_public_encryption_material()
        public_key = serialization.load_pem_public_key(material['public_key'].encode())
        key, iv = AESGCM.generate_key(bit_length=256), os.urandom(12)
        scheme = padding.OAEP(mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None)
        body = json.dumps({'name': '工作台', 'document': EMPTY}).encode()
        envelope = {
            'alg': material['algorithm'],
            'iv': base64.b64encode(iv).decode(),
            'encrypted_key': base64.b64encode(public_key.encrypt(key, scheme)).decode(),
            'ciphertext': base64.b64encode(AESGCM(key).encrypt(iv, body, None)).decode(),
        }
        auth = self.headers['alice']
        response = self.client.post(PROJECTS, headers=auth, json={ENVELOPE_KEY: envelope})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json['project']['name'], '工作台')
        envelope['ciphertext'] = 'bad'
        self.assertEqual(self.client.post(PROJECTS, headers=auth, json={ENVELOPE_KEY: envelope}).status_code, 400)
        self.assertEqual(len(self.client.get(PROJECTS, headers=auth).json['projects']), 1)

    def test_input_validation(self):
        auth = self.headers['alice']
        for bad in (None, {}, {**EMPTY, 'format': 'other'}, {**EMPTY, 'schemaVersion': 4},
                    {**EMPTY, 'items': [ITEM, ITEM]}, {**EMPTY, 'items': [{**ITEM, 'position': [1]}]},
                    {**EMPTY, 'items': [{**ITEM, 'sourceMesh': {'geometryRef': 'missing'}}]}):
            response = self.client.post(PROJECTS, headers=auth, json={'name': '柜', 'document': bad})
            self.assertEqual(response.status_code, 400)
        for name in (None, '  ', 'x' * 81, 'a\nb'):
            self.assertEqual(self.client.post(PROJECTS, headers=auth, json={'name': name, 'document': EMPTY}).status_code, 400)
        with patch('app.routes.designer_projects.DOCUMENT_LIMIT', 3):
            response = self.client.post(PROJECTS, headers=auth, json={'name': '柜', 'document': EMPTY})
            self.assertEqual(response.status_code, 413)
        self.assertFalse(self.client.get(PROJECTS, headers=auth).json['projects'])

    def test_concurrent_last_slot_and_revision(self):
        for i in range(49):
            self.create(str(i))
        auth = self.headers['alice']

        def race(method, url, data):
            def request(_):
                return self.app.test_client().open(url, headers=auth, method=method, json=data).status_code
            with ThreadPoolExecutor(max_workers=4) as pool:
                return sorted(pool.map(request, range(4)))

        self.assertEqual(race('POST', PROJECTS, {'name': '最后一个', 'document': EMPTY}), [201, 409, 409, 409])
        rows = self.client.get(PROJECTS, headers=auth).json['projects']
        self.assertEqual(len(rows), 50)
        self.create(user='bob')
        url = PROJECTS + '/' + rows[0]['id']
        self.assertEqual(race('PUT', url, {'name': '保存', 'revision': 1}), [200, 409, 409, 409])
        self.assertEqual(self.client.delete(url, headers=auth, json={'revision': 2}).status_code, 200)
        self.create()
