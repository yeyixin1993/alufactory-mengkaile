"""Price-free shipping API, order write isolation, and work sheet release lifecycle."""
from base64 import b64encode
import gzip
import json
import os
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from app import create_app
from app.fulfillment_preview import order_design_preview
from app.models.user import db, Order, User
from app.product_order_db import query_order_snapshots, update_product_order_task_progress

LIST = '/api/fulfillment/orders'
FIELDS = {'id', 'order_number', 'recipient_name', 'phone', 'province', 'address_detail',
          'status', 'shipping_method', 'tracking_number', 'created_at', 'pdf_available'}


def bearer(login):
    return {'Authorization': 'Bearer ' + login.get_json()['access_token']}


def snapshot(items, **extra):
    doc = {'format': 'mengkaile-diy', 'items': items, **extra}
    return b64encode(gzip.compress(json.dumps(doc).encode())).decode()


class FulfillmentTest(unittest.TestCase):
    def setUp(self):
        overrides = patch.dict(os.environ, {
            'ADMIN_OVERRIDE_PHONE': '', 'ADMIN_OVERRIDE_PASSWORD': '', 'SUPER_ADMIN_USER_ID': '',
        })
        overrides.start()
        self.addCleanup(overrides.stop)
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.app = create_app('testing', instance_path=temp.name)
        self.client = self.app.test_client()
        with self.app.app_context():
            owner = User(username='owner', phone='13900000001', is_admin=True)
            owner.set_password('admin-password')
            db.session.add(owner)
            db.session.commit()
        self.owner = bearer(self.client.post('/api/auth/admin/login', json={
            'phone': '13900000001', 'password': 'admin-password',
        }))
        credentials = {'username': 'worker', 'password': 'worker-password'}
        self.client.post('/api/admin/staff', headers=self.owner, json=credentials)
        self.worker = bearer(self.client.post('/api/auth/admin/login', json=credentials))
        self.customer = bearer(self.client.post('/api/auth/register', json={
            'username': 'shopper', 'phone': '13900000002', 'password': 'customer-password',
        }))
        result = self.client.post('/api/orders', headers=self.customer, json={
            'items': [{'product_id': '2020', 'product_name': '型材', 'product_type': 'profile',
                       'quantity': 1, 'unit_price': 1234.5, 'total_price': 1234.5,
                       'config': {'length': 600, 'nested': [{'unitPrice': 1234.5}]}}],
            'recipient_name': '张三', 'phone': '13800001111-3456', 'province': '上海',
            'address_detail': '测试路1号', 'shipping_method': 'sf', 'shipping_fee': 18,
            'memo': '折后 1234.5 元', 'subtotal': 1234.5, 'total_amount': 1252.5,
        })
        self.assertEqual(result.status_code, 201, result.get_json())
        order = result.get_json()['order']
        self.id, self.number = order['id'], order['order_number']
        self.staff_order = LIST + '/' + self.id
        self.original = '/api/orders/' + self.id
        self.admin_order = '/api/admin/orders/' + self.id
        self.review = self.admin_order + '/work-order'
        self.file = Path(temp.name) / 'order_pdfs' / (self.id + '_no_price.pdf')

    def get_orders(self, **params):
        response = self.client.get(LIST, headers=self.worker, query_string=params)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.cache_control.no_store)
        return response.get_json()['orders']

    def test_allowlist_protects_list_and_all_other_order_surfaces(self):
        self.assertEqual(self.client.get(LIST).status_code, 401)
        for method, suffix in [('GET', ''), ('PUT', '/' + self.id + '/tracking'),
                               ('PUT', '/' + self.id + '/status'), ('GET', '/' + self.id + '/pdf')]:
            self.assertEqual(self.client.open(LIST + suffix, headers=self.customer, method=method).status_code, 403)
        for method, url in [
            ('GET', '/api/admin/orders'), ('GET', '/api/admin/product-orders'),
            ('GET', self.admin_order + '/json'), ('GET', self.admin_order + '/pdf?without_price=1'),
            ('GET', self.review), ('PUT', self.review), ('DELETE', self.review),
            ('PUT', self.admin_order + '/status'), ('GET', self.original), ('PUT', self.original),
            ('DELETE', self.original), ('GET', self.original + '/pdf'), ('POST', self.original + '/pdf'),
        ]:
            self.assertEqual(self.client.open(url, headers=self.worker, method=method).status_code, 403, url)
        for search in ('张三', self.number, '1111-3456'):
            row, = self.get_orders(q=search, status='pending')
            self.assertEqual(set(row), FIELDS)
            self.assertTrue(row['created_at'].endswith('+08:00'))
            self.assertNotIn('1234.5', str(row))
        self.assertFalse(self.get_orders(status='shipped'))
        self.assertFalse(self.get_orders(q='%'))
        self.assertFalse(self.get_orders(page=2, per_page=1))
        self.assertEqual(self.client.get('/api/admin/orders', headers=self.owner).get_json()
                         ['orders'][0]['total_amount'], 1252.5)

    def test_update_tracking_only_and_reject_stale_changes(self):
        def update(**body):
            return self.client.put(self.staff_order + '/tracking', headers=self.worker, json=body)
        good = {'tracking_number': ' SF1234567 ', 'previous_tracking_number': ''}
        for changed in ({'status': 'shipped'}, {'admin_memo': 'note'}, {'total_amount': 0},
                        {'tracking_number': 1}, {'tracking_number': '   '}, {'tracking_number': 'x' * 101},
                        {'tracking_number': '123\nabc'}, {'tracking_number': '<x>'}):
            self.assertEqual(update(**{**good, **changed}).status_code, 400)
        saved = update(**good)
        self.assertEqual(saved.status_code, 200)
        self.assertEqual(set(saved.get_json()['order']), FIELDS)
        self.assertEqual(self.get_orders(q='SF123')[0]['tracking_number'], 'SF1234567')
        self.assertEqual(update(**good).status_code, 409)
        self.assertEqual(update(previous_tracking_number='SF1234567', tracking_number='SF999').status_code, 200)
        order = self.client.get(self.original, headers=self.customer).get_json()
        self.assertEqual(order['tracking_number'], 'SF999')
        self.assertEqual(order['status'], 'pending')
        self.assertEqual(order['total_amount'], 1252.5)
        self.assertIsNone(order['shipped_at'])
        rows, count = query_order_snapshots(self.app.instance_path)
        self.assertGreater(count, 0)
        self.assertTrue(all(row['tracking_number'] == 'SF999' for row in rows))

    def test_staff_design_preview_releases_only_geometry(self):
        url = self.staff_order + '/design-preview'
        self.assertEqual(self.client.get(url).status_code, 401)
        self.assertEqual(self.client.get(url, headers=self.customer).status_code, 403)
        self.assertEqual(self.client.get(LIST + '/missing/design-preview', headers=self.worker).status_code, 404)
        self.assertEqual(self.client.get(self.admin_order + '/json', headers=self.worker).status_code, 403)
        self.assertEqual(self.client.get(url, headers=self.worker).json['parts'], [
            {'type': 'PROFILE', 'shape': {'length': 600, 'variantId': '2020'}},
        ])
        part = dict(kind='profile', position=[10, 500, 30], rotation=[0, 0, 90], length=600,
                    variantId='2020', colorId='natural', id='private-id', name='private-label',
                    remark='private-note', accessoryPrice=1234.5, originalCartItem={'totalPrice': 1234.5},
                    holes=[{'positionMm': 200, 'side': 'A', 'type': 'through', 'unitPrice': 1234.5}])
        config = dict(designerProjectId='private-id', designerProjectName='private-name',
                      designerSnapshot=snapshot([part, dict(part, hiddenInScene=True)],
                                                finishedFurniture={'totalPriceCny': 1234.5,
                                                  'parameters': {'layout': 'corner', 'returnSide': 'right'}},
                                                production={'note': 'private-note'}),
                      unitPrice=1234.5, productionItems=[{'subtotal': 1234.5}])
        with self.app.app_context():
            db.session.get(Order, self.id).items[0].config = config
            db.session.commit()
        response = self.client.get(url + '?include_price=1', headers=self.worker)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.cache_control.no_store)
        self.assertEqual(set(response.json), {'id', 'order_number', 'designs', 'parts'})
        self.assertEqual(response.json['id'], self.id)
        self.assertEqual(response.json['parts'], [])
        design, = response.json['designs']
        self.assertTrue(design['lookFromLeft'])
        item, = design['items']
        self.assertEqual(item['position'], part['position'])
        self.assertEqual(item['rotation'], part['rotation'])
        self.assertEqual(item['holes'], [{'id': '0', 'side': 'A', 'type': 'through', 'positionMm': 200}])
        for token in ('private-', '1234.5', '1252.5', '13800001111', 'price', 'memo', 'order_json',
                      'designersnapshot', 'config', 'invoice', 'production', 'remark', 'originalcartitem'):
            self.assertNotIn(token, response.text.lower())
        with self.app.app_context():
            self.assertEqual(db.session.get(Order, self.id).items[0].config, config)

    def test_staff_preview_deduplicates_projects_and_handles_broken_and_shared_geometry(self):
        def row(project, data):
            return SimpleNamespace(product_type='PROFILE', product_id='3030',
                                   config=dict(designerProjectId=project, designerSnapshot=data, length=500))
        mesh = dict(positionsMm=[0, 0, 0, 10, 0, 0, 0, 10, 0], indices=[0, 1, 2],
                    boundsMm=dict(min=[0, 0, 0], max=[10, 10, 0], note='private'),
                    materials=[dict(name='private', rgba=[255, 0, 0, 255], texture={'base64': 'private'})],
                    groups=[dict(start=0, count=3, materialIndex=0, price=1234.5)])
        part = dict(kind='imported_component', position=[0, 0, 0], rotation=[0, 0, 0],
                    sourceMesh=dict(geometryRef='shared', source=dict(fileSha256='a' * 64, instancePath='private')))
        data = snapshot([part, dict(part, position=[0, 20, 0])], sourceGeometries={'shared': mesh})
        preview = order_design_preview([row('a', data), row('a', data), row('b', data), row('c', 'broken')])
        self.assertEqual(len(preview['designs']), 2)
        self.assertEqual(len(preview['designs'][0]['meshes']), 1)
        self.assertEqual([i['meshIndex'] for i in preview['designs'][0]['items']], [0, 0])
        self.assertEqual(preview['parts'], [{'type': 'PROFILE', 'shape': {'length': 500, 'variantId': '3030'}}])
        self.assertNotIn('private', str(preview))
        self.assertNotIn('1234.5', str(preview))

    def test_payment_mirrors_to_categories_and_stale_confirmation_cannot_undo_shipping(self):
        payment = '/api/payments/orders/' + self.id + '/process'
        data = {'payment_method': 'wechat_pay', 'transaction_no': 'original'}
        paid = self.client.post(payment, headers=self.customer, json=data)
        self.assertEqual(paid.status_code, 200, paid.json)
        rows, total = query_order_snapshots(self.app.instance_path, status='confirmed')
        self.assertEqual(total, 2)
        self.assertEqual(self.client.put(self.staff_order + '/status', headers=self.worker,
                                         json={'status': 'shipped'}).status_code, 200)
        before = self.client.get(self.original, headers=self.customer).json
        replay = self.client.post(payment, headers=self.customer, json=dict(data, transaction_no='duplicate'))
        self.assertEqual(replay.status_code, 200, replay.json)
        self.assertEqual(replay.json['order'], before)
        shipped, total = query_order_snapshots(self.app.instance_path, status='shipped')
        self.assertEqual([r['id'] for r in shipped], [r['id'] for r in rows])

    def test_staff_can_ship_a_paid_order_once_without_changing_other_data(self):
        self.upload(self.sheet())
        result = self.client.put(self.admin_order + '/status', headers=self.owner, json={
            'status': 'confirmed', 'tracking_number': 'SF999', 'admin_memo': 'internal',
        })
        self.assertEqual(result.status_code, 200)
        before = self.client.get(self.original, headers=self.customer).get_json()
        rows, count = query_order_snapshots(self.app.instance_path)
        self.assertGreater(count, 1)
        update_product_order_task_progress(self.app.instance_path, rows[0]['id'], 'finished')
        url = self.staff_order + '/status'
        body = {'status': 'shipped'}
        for invalid in ([], {}, {'status': 'confirmed'}, {'status': 'delivered'}, {'status': 'cancelled'},
                        {**body, 'memo': 'changed'}, {**body, 'tracking_number': 'SF000'},
                        {**body, 'admin_memo': 'changed'}, {**body, 'total_amount': 0}):
            self.assertEqual(self.client.put(url, headers=self.worker, json=invalid).status_code, 400)
        response = self.client.put(url, headers=self.worker, json=body)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.cache_control.no_store)
        self.assertEqual(set(response.json), {'order'})
        self.assertEqual(set(response.json['order']), FIELDS)
        self.assertNotIn('1234.5', response.text)
        self.assertEqual(response.json['order']['status'], 'shipped')
        self.assertEqual(response.json['order']['tracking_number'], 'SF999')
        self.assertTrue(response.json['order']['pdf_available'])
        self.assertEqual(self.download().data, self.sheet())
        after = self.client.get(self.original, headers=self.customer).get_json()
        self.assertTrue(after['shipped_at'].endswith('+08:00'))
        self.assertEqual(after['shipped_at'], after['updated_at'])
        self.assertEqual(after, {**before, 'status': 'shipped', 'shipped_at': after['shipped_at'],
                                 'updated_at': after['updated_at']})
        self.assertEqual(self.client.put(url, headers=self.worker, json=body).status_code, 409)
        self.assertEqual(self.client.get(self.original, headers=self.customer).get_json(), after)
        updated, total = query_order_snapshots(self.app.instance_path, status='shipped')
        self.assertEqual(total, count)
        self.assertTrue(all(row['tracking_number'] == 'SF999' for row in updated))
        self.assertEqual({row['id']: row['task_progress'] for row in updated}[rows[0]['id']], 'finished')

    def test_shipping_requires_confirmed_state_but_tracking_is_optional(self):
        body = {'status': 'shipped'}
        url = self.staff_order + '/status'
        self.assertEqual(self.client.put(url, json=body).status_code, 401)
        self.assertEqual(self.client.put(LIST + '/missing/status', headers=self.worker, json=body).status_code, 404)
        for status in ['pending', 'cancelled', 'delivered', 'confirmed']:
            changed = self.client.put(self.admin_order + '/status', headers=self.owner, json={'status': status})
            self.assertEqual(changed.status_code, 200)
            result = self.client.put(url, headers=self.worker, json=body)
            self.assertEqual(result.status_code, 200 if status == 'confirmed' else 409)
            row, = self.get_orders()
            self.assertEqual(row['status'], 'shipped' if status == 'confirmed' else status)
            self.assertIsNone(row['tracking_number'])
            self.assertFalse(row['pdf_available'])

    def upload(self, raw, pdf_type='without_price'):
        res = self.client.post(self.original + '/pdf', headers=self.customer,
                               json={'pdf_base64': b64encode(raw).decode(), 'pdf_type': pdf_type})
        self.assertEqual(res.status_code, 200, res.get_json())

    def download(self):
        return self.client.get(self.staff_order + '/pdf?include_price=1&without_price=0', headers=self.worker)

    def test_no_priced_fallback_and_review_bound_to_exact_file(self):
        self.upload(b'%PDF-1.4\n1252.5 CNY', 'with_price')
        self.assertEqual(self.download().status_code, 404)
        legacy = b'%PDF-1.4\nold sheet'
        self.upload(legacy)
        self.assertFalse(self.get_orders()[0]['pdf_available'])
        self.assertEqual(self.download().status_code, 404)
        preview = self.client.get(self.review, headers=self.owner)
        self.assertEqual(preview.data, legacy)
        revision = {'revision': preview.get_etag()[0]}
        self.upload(legacy + b' changed')
        self.assertEqual(self.client.put(self.review, headers=self.owner, json=revision).status_code, 409)
        revision = {'revision': self.client.get(self.review, headers=self.owner).get_etag()[0]}
        self.assertEqual(self.client.put(self.review, headers=self.owner, json=revision).status_code, 200)
        self.assertTrue(self.get_orders()[0]['pdf_available'])
        result = self.download()
        self.assertEqual(result.data, legacy + b' changed')
        self.assertIn(self.number + '_no_price.pdf', result.headers['Content-Disposition'])
        self.assertTrue(result.cache_control.no_store)
        self.assertEqual(self.client.delete(self.review, headers=self.owner).status_code, 200)
        self.assertEqual(self.download().status_code, 404)

    def test_wrong_order_and_reupload_after_withdrawal_require_review(self):
        self.upload(b'%PDF-1.4\n/Subject (Mengkaile/no-price-v2/ORDOTHER)\n%%EOF')
        self.assertEqual(self.download().status_code, 404)
        self.upload(self.sheet())
        self.assertEqual(self.download().status_code, 404)

    def sheet(self):
        return f'%PDF-1.4\n/Subject (Mengkaile/no-price-v2/{self.number})\n%%EOF'.encode()

    def source_revision(self):
        response = self.client.get(self.review + '/source', headers=self.owner)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.cache_control.no_store)
        self.assertEqual(response.get_json()['order']['items'][0]['config']['length'], 600)
        return response.get_json()['revision']

    def publish(self, revision, content):
        return self.client.post(self.review, headers=self.owner, json={
            'revision': revision, 'pdf_base64': b64encode(content).decode(),
        })

    def test_only_owner_can_rebuild_missing_work_order(self):
        for headers in (self.worker, self.customer):
            self.assertEqual(self.client.get(self.review + '/source', headers=headers).status_code, 403)
            self.assertEqual(self.client.post(self.review, headers=headers, json={}).status_code, 403)
        revision = self.source_revision()
        for content in (b'%PDF-1.4\n1252.5 CNY', self.sheet().replace(self.number.encode(), b'ORDOTHER')):
            self.assertEqual(self.publish(revision, content).status_code, 400)
        self.assertEqual(self.download().status_code, 404)
        self.assertEqual(self.publish(revision, self.sheet()).status_code, 200)
        self.assertFalse(self.file.exists())
        self.assertTrue(self.get_orders()[0]['pdf_available'])
        self.assertEqual(self.download().data, self.sheet())
        self.assertEqual(self.publish(revision, self.sheet()).status_code, 409)
        self.assertEqual(self.client.delete(self.review, headers=self.owner).status_code, 200)
        self.assertEqual(self.download().status_code, 404)

    def test_owner_copy_does_not_replace_customer_files_or_accept_stale_reviews(self):
        priced, legacy = b'%PDF-1.4\n1252.5 CNY', b'%PDF-1.4\nold'
        self.upload(priced, 'with_price')
        self.upload(legacy)
        previous = self.source_revision()
        self.client.put(self.original, headers=self.customer, json={'address_detail': '新地址'})
        self.assertEqual(self.publish(previous, self.sheet()).status_code, 409)
        self.assertEqual(self.publish(self.source_revision(), self.sheet()).status_code, 200)
        self.assertEqual(self.file.read_bytes(), legacy)
        self.assertEqual(self.file.with_name(self.id + '.pdf').read_bytes(), priced)
        self.upload(b'%PDF-1.4\nnew customer upload')
        self.assertEqual(self.download().data, self.sheet())
        self.assertEqual(self.client.get(self.review, headers=self.owner).data, self.sheet())
        self.assertEqual(self.client.get(self.admin_order + '/pdf?without_price=1', headers=self.owner).data,
                         self.sheet())
        self.assertTrue(self.client.get('/api/admin/orders', headers=self.owner)
                        .get_json()['orders'][0]['pdf']['staff_available'])

    def test_owner_withdrawal_survives_reupload(self):
        self.upload(self.sheet())
        self.assertEqual(self.download().status_code, 200)
        self.assertEqual(self.client.delete(self.review, headers=self.owner).status_code, 200)
        self.upload(self.sheet())
        self.assertEqual(self.download().status_code, 404)

    def test_status_update_preserves_release_but_change_to_order_notes_invalidates_it(self):
        self.upload(self.sheet())
        for changes, expected in [({}, 200), ({'memo': '新要求'}, 404)]:
            response = self.client.put(self.admin_order + '/status', headers=self.owner,
                                       json={'status': 'confirmed', **changes})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(self.download().status_code, expected)

    def test_new_template_matches_order_and_is_invalidated_on_replacement_or_edit(self):
        current = self.sheet()
        self.upload(current)
        self.assertEqual(self.download().data, current)
        self.file.write_bytes(b'%PDF-1.4\nunknown')
        self.assertEqual(self.download().status_code, 404)
        self.upload(current)
        update = self.client.put(self.original, headers=self.customer, json={'address_detail': '新地址'})
        self.assertEqual(update.status_code, 200)
        self.assertEqual(self.download().status_code, 404)
        self.assertFalse(self.get_orders()[0]['pdf_available'])
        self.assertEqual(self.client.delete(self.original, headers=self.customer).status_code, 200)
        self.assertEqual(self.download().status_code, 404)
        self.assertTrue(self.file.exists())
