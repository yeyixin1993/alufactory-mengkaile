"""Exercise checkout and the durable PDF worker without starting a browser."""
from base64 import b64encode
from datetime import datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

from sqlalchemy import event, text

from app import create_app
from app.models.user import db, Order, OrderItem
from app.order_pdf_jobs import OrderPdfJob, claim_job, process_one
from app.order_snapshot import fingerprint_order_json
from app.work_orders import read_work_order


OPTIONS = {'language': 'cn', 'include_304_screws': True}
ITEM = dict(product_id='p2', product_type='profile', product_name='2020',
            quantity=1, unit_price=100, total_price=100, config={'remark': '切口去毛刺'})
PRICED = b'%PDF-1.4\ncustomer 105.00'
UNPRICED = b'%PDF-1.4\nwork sheet'


def render(payload, without_price, progress):
    progress(35 if without_price else 80)
    return (UNPRICED if without_price else PRICED), True


class OrderPdfJobTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.app = create_app('testing', instance_path=temp.name)
        self.client = self.app.test_client()
        self.headers = self.register('13900000231')
        self.folder = Path(temp.name) / 'order_pdfs'
        self.payload = {
            'items': [ITEM], 'recipient_name': '客户', 'phone': '13900000231',
            'province': '上海', 'address_detail': '测试路1号', 'memo': '原始备注',
            'subtotal': 105, 'label_fee': 5, 'total_amount': 105, 'pdf_options': OPTIONS,
        }

    def register(self, phone):
        response = self.client.post('/api/auth/register', json={
            'phone': phone, 'username': 'pdf-' + phone, 'password': 'test-password',
        })
        return {'Authorization': 'Bearer ' + response.json['access_token']}

    def create(self, **changes):
        response = self.client.post('/api/orders', json={**self.payload, **changes}, headers=self.headers)
        self.assertEqual(response.status_code, 201, response.json)
        order = response.json['order']
        self.order_id = order['id']
        self.url = '/api/orders/' + self.order_id
        return order

    def status(self, retry=False):
        path = self.url + ('/pdf/retry' if retry else '/pdf/status')
        result = self.client.open(path, method='POST' if retry else 'GET', headers=self.headers)
        self.assertEqual(result.status_code, 200, result.json)
        self.assertTrue(result.cache_control.no_store)
        return result.json

    def download(self, expected, *, no_price=False):
        with self.client.get(self.url + '/pdf', query_string={'without_price': int(no_price)},
                             headers=self.headers) as result:
            if expected is None:
                self.assertEqual(result.status_code, 404)
            else:
                self.assertEqual(result.status_code, 200)
                self.assertEqual(result.data, expected)

    def process(self, renderer=render):
        with self.app.app_context():
            return process_one(renderer)

    def make_due(self):
        with self.app.app_context():
            db.session.get(OrderPdfJob, self.order_id).due = datetime.utcnow() - timedelta(seconds=1)
            db.session.commit()

    def work_order(self):
        with self.app.app_context():
            return read_work_order(db.session.get(Order, self.order_id))

    def test_upgrade_first_job_schema_preserves_queue_and_withdrawals(self):
        from config import TestingConfig
        from app.work_orders import set_work_order_release

        with patch.object(TestingConfig, 'SQLALCHEMY_DATABASE_URI', 'sqlite:///upgrade.db'):
            def restart():
                self.app = create_app('testing', instance_path=str(self.folder.parent))
                self.client = self.app.test_client()

            restart()
            self.headers = self.register('13900000231')
            ready_id = self.create()['id']
            self.process()
            queued_id = self.create()['id']
            with self.app.app_context():
                set_work_order_release(db.session.get(Order, ready_id))
                db.session.commit()
                # Reproduce the initial job table. create_all alone leaves it unchanged.
                for field in ('sheet_revision', 'has_rendered_unpriced'):
                    db.session.execute(text(f'ALTER TABLE order_pdf_jobs DROP COLUMN {field}'))
                db.session.commit()
            restart()
            with self.app.app_context():
                ready = db.session.get(OrderPdfJob, ready_id)
                self.assertTrue(ready.has_rendered_unpriced)
                self.assertEqual(ready.status, 'ready')
                self.assertIsNone(read_work_order(ready.order))
                queued = db.session.get(OrderPdfJob, queued_id)
                self.assertFalse(queued.has_rendered_unpriced)
                revision = queued.sheet_revision
                self.assertEqual(len(revision), 32)
            self.assertTrue(self.process())
            restart()
            with self.app.app_context():
                completed = db.session.get(OrderPdfJob, queued_id)
                self.assertEqual(completed.sheet_revision, revision)
                self.assertEqual(read_work_order(completed.order), UNPRICED)

    def test_checkout_commits_snapshot_job_and_remaining_cart_together(self):
        other = {**ITEM, 'product_id': 'other'}
        self.client.put('/api/cart/sync', headers=self.headers, json={'items': [ITEM, other]})
        self.payload['remaining_cart_items'] = [other]

        def cart_ids():
            return sorted(i['product_id'] for i in self.client.get('/api/cart', headers=self.headers).json['items'])

        def fail_insert(*args):
            raise RuntimeError('failed to persist PDF job')

        event.listen(OrderPdfJob, 'before_insert', fail_insert)
        try:
            failed = self.client.post('/api/orders', json=self.payload, headers=self.headers)
        finally:
            event.remove(OrderPdfJob, 'before_insert', fail_insert)
        self.assertEqual(failed.status_code, 500)
        self.assertEqual(cart_ids(), ['other', 'p2'])
        with self.app.app_context():
            for table in (Order, OrderItem, OrderPdfJob):
                self.assertEqual(table.query.count(), 0)

        saved = self.create()
        self.assertEqual(saved['total_amount'], 105)
        self.assertFalse(saved.get('items'))
        self.assertEqual(cart_ids(), ['other'])
        self.assertEqual(self.status()['status'], 'queued')
        self.download(None)
        with self.app.app_context():
            order = Order.query.one()
            job = OrderPdfJob.query.one()
            self.assertEqual(job.order_id, order.id)
            self.assertEqual(order.order_json['items'], [ITEM])
            self.assertEqual(job.fingerprint, fingerprint_order_json(order.order_json))
        history = self.client.get('/api/orders', headers=self.headers).json['orders']
        self.assertEqual(history[0]['pdf_status'], self.status())
        self.assertEqual(history[0]['items'][0]['config'], ITEM['config'])

    def test_status_and_checkout_summary_do_not_reload_items_or_large_blobs(self):
        self.create()
        self.process()
        selects = []

        def capture(conn, cursor, statement, params, context, many):
            if statement.startswith('SELECT'):
                selects.append(statement)

        with self.app.app_context():
            engine = db.engine
        event.listen(engine, 'before_cursor_execute', capture)
        self.addCleanup(event.remove, engine, 'before_cursor_execute', capture)
        self.assertEqual(self.status()['status'], 'ready')
        summary = self.client.get(self.url + '?summary=1', headers=self.headers).json
        self.assertEqual(summary['total_amount'], 105)
        self.assertFalse(summary.get('items'))
        queries = ' '.join(selects)
        self.assertIn('FROM order_pdf_jobs', queries)
        for value in ('orders.order_json', 'FROM order_items', 'profiles.pdf_base64', 'profiles.pdf_no_price_base64'):
            self.assertNotIn(value, queries)

    def test_payment_can_start_before_worker_claims_order(self):
        order = self.create()
        client = Mock()
        client.api_alipay_trade_page_pay.return_value = 'test-order'
        with patch('app.routes.payments._build_alipay_client', return_value=(client, None)):
            response = self.client.post('/api/payments/orders/' + self.order_id + '/alipay/create',
                                        headers=self.headers)
        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(response.json['out_trade_no'], order['order_number'])
        self.assertEqual(self.status()['status'], 'queued')
        self.assertTrue(self.process())
        self.assertEqual(self.status()['status'], 'ready')

    def test_crashed_worker_exhausts_lease_retries(self):
        self.create()
        for _ in range(3):
            with self.app.app_context():
                self.assertIsNotNone(claim_job())
            self.make_due()
        with self.assertLogs(self.app.logger, level='ERROR'):
            self.assertFalse(self.process())
        self.assertEqual(self.status()['status'], 'failed')
        self.assertEqual(self.status(retry=True)['status'], 'queued')
        self.assertTrue(self.process())

    def test_file_repair_does_not_undo_staff_download_withdrawal(self):
        from app.work_orders import set_work_order_release
        self.create()
        self.process()
        with self.app.app_context():
            set_work_order_release(Order.query.one())
            db.session.commit()
        (self.folder / (self.order_id + '_no_price.pdf')).unlink()
        self.assertEqual(self.status(retry=True)['status'], 'queued')
        self.assertTrue(self.process())
        self.download(UNPRICED, no_price=True)
        self.assertIsNone(self.work_order())

    def test_shared_snapshots_restore_order_edits_and_partial_cart(self):
        ref = dict(ITEM, config={'designerSnapshot': {'cacheSnapshotIndex': 0}})
        packed = dict(format='shared-snapshots-v1', snapshots=['first-project'], rows=[ref])
        other = dict(ref, product_id='other')
        self.create(items=packed, remaining_cart_items=[other])
        for expected in ('first-project', 'edited-project'):
            if expected == 'edited-project':
                packed['snapshots'] = [expected]
                result = self.client.put(self.url, headers=self.headers, json={
                    **self.payload, 'items': packed, 'remaining_cart_items': [other],
                })
                self.assertEqual(result.status_code, 200, result.json)
            cart = self.client.get('/api/cart', headers=self.headers).json['items']
            self.assertEqual(cart[0]['config']['designerSnapshot'], expected)
            with self.app.app_context():
                self.assertEqual(Order.query.one().order_json['items'][0]['config']['designerSnapshot'], expected)
            mock = Mock(side_effect=render)
            self.process(mock)
            self.assertEqual(mock.call_args.args[0]['snapshot']['items'][0]['config']['designerSnapshot'], expected)

    def test_reject_bad_or_oversized_references_before_writing(self):
        for index in (-1, True, '0', 1, 0):
            ref = dict(ITEM, config={'designerSnapshot': {'cacheSnapshotIndex': index}})
            packed = dict(format='shared-snapshots-v1', snapshots=['s' * 2048], rows=[ref] * 4)
            self.app.config['MAX_CONTENT_LENGTH'] = 7000
            response = self.client.post('/api/orders', headers=self.headers, json={**self.payload, 'items': packed})
            self.assertEqual(response.status_code, 413 if index == 0 else 400)
        with self.app.app_context():
            self.assertEqual(Order.query.count(), 0)

    def test_edit_rolls_back_invalid_options_and_only_regenerates_when_needed(self):
        self.create()
        self.process()
        for options in ('cn', {'language': 'invalid'}):
            changed = self.client.put(self.url, headers=self.headers, json={
                'memo': 'invalid edit', 'pdf_options': options,
            })
            self.assertEqual(changed.status_code, 400)
        self.assertEqual(self.client.get(self.url, headers=self.headers).json['memo'], self.payload['memo'])
        self.assertEqual(self.status()['status'], 'ready')
        same = self.client.put(self.url, headers=self.headers, json={'pdf_options': OPTIONS})
        self.assertEqual(same.status_code, 200)
        self.assertFalse(self.process())
        changed = self.client.put(self.url, headers=self.headers, json={
            'pdf_options': {**OPTIONS, 'include_304_screws': False},
        })
        self.assertEqual(changed.status_code, 200)
        self.assertEqual(self.status()['status'], 'queued')
        self.download(None)
        self.download(None, no_price=True)
        self.assertIsNone(self.work_order())
        mock = Mock(side_effect=render)
        self.assertTrue(self.process(mock))
        self.assertFalse(mock.call_args.args[0]['include304Screws'])

    def test_worker_renders_committed_snapshot_and_releases_only_the_safe_edition(self):
        saved = self.create()
        observed = []

        def capture(payload, without_price, progress):
            result = render(payload, without_price, progress)
            observed.append(self.status())
            return result

        mock = Mock(side_effect=capture)
        self.assertTrue(self.process(mock))
        self.assertEqual([c.args[1] for c in mock.call_args_list], [True, False])
        payload = mock.call_args.args[0]
        self.assertEqual(payload['snapshot']['items'], [ITEM])
        self.assertEqual(payload['orderNumber'], saved['order_number'])
        self.assertEqual((payload['language'], payload['include304Screws'], payload['labelFee']), ('cn', True, 5))
        self.assertEqual([(s['status'], s['progress']) for s in observed], [('rendering', 35), ('rendering', 80)])
        self.assertTrue(observed[1]['without_price'])
        self.assertFalse(observed[1]['with_price'])
        self.assertEqual(self.status()['progress'], 100)
        self.assertEqual(self.status(retry=True)['status'], 'ready')
        self.assertFalse(self.process())
        self.download(PRICED)
        self.download(UNPRICED, no_price=True)
        self.assertEqual(self.work_order(), UNPRICED)

        # A second order from the same account must never expose the profile's latest files.
        self.create()
        self.download(None)
        self.download(None, no_price=True)
        self.process(lambda payload, without_price, progress: (PRICED, False))
        self.assertEqual(self.status()['status'], 'ready')
        self.assertIsNone(self.work_order())

    def test_backoff_then_manual_retry_resumes_without_repeating_successful_edition(self):
        self.create()
        mock = Mock(side_effect=[(UNPRICED, True), TimeoutError(), TimeoutError(), TimeoutError(), (PRICED, True)])
        for attempt in range(3):
            if attempt:
                self.make_due()
            with self.assertLogs(self.app.logger, level='ERROR'):
                self.assertTrue(self.process(mock))
            self.assertEqual(self.status()['status'], 'queued' if attempt < 2 else 'failed')
            self.assertFalse(self.process(mock))
        self.download(UNPRICED, no_price=True)
        self.download(None)
        self.assertEqual(self.status(retry=True)['status'], 'queued')
        self.assertTrue(self.process(mock))
        self.assertEqual([c.args[1] for c in mock.call_args_list], [True, False, False, False, False])
        self.assertEqual(self.status()['status'], 'ready')
        self.assertEqual(self.work_order(), UNPRICED)
        self.download(PRICED)
        with self.app.app_context():
            self.assertEqual(Order.query.count(), 1)
            self.assertEqual(OrderPdfJob.query.count(), 1)

    def test_missing_file_is_repaired_without_regenerating_the_other_edition(self):
        self.create()
        self.process()
        (self.folder / (self.order_id + '.pdf')).unlink()
        self.assertEqual(self.status()['status'], 'failed')
        self.download(None)
        self.assertEqual(self.status(retry=True)['status'], 'queued')
        mock = Mock(side_effect=render)
        self.process(mock)
        self.assertEqual([c.args[1] for c in mock.call_args_list], [False])
        self.assertEqual(self.status()['status'], 'ready')
        self.download(PRICED)

    def test_expired_lease_can_be_reclaimed_and_late_result_is_discarded(self):
        self.create()
        claims = []

        def slow_render(payload, without_price, progress):
            claims.append(self.process())
            self.make_due()
            claims.append(self.process())
            return b'%PDF-1.4\nlate', True

        self.process(slow_render)
        self.assertEqual(claims, [False, True])
        self.assertEqual(self.status()['status'], 'ready')
        self.download(UNPRICED, no_price=True)
        self.download(PRICED)

    def test_edit_while_rendering_invalidates_both_editions_and_discards_stale_result(self):
        self.create()
        edits = []

        def edit_during_second_edition(payload, without_price, progress):
            if not without_price:
                edits.append(self.client.put(self.url, headers=self.headers, json={
                    'memo': '改版', 'pdf_options': {**OPTIONS, 'language': 'jp'},
                }))
            return b'%PDF-1.4\nold', True

        self.process(edit_during_second_edition)
        self.assertEqual(edits[0].status_code, 200)
        self.assertEqual(self.status()['status'], 'queued')
        self.download(None)
        self.download(None, no_price=True)
        self.assertIsNone(self.work_order())
        self.assertFalse((self.folder / (self.order_id + '.pdf')).exists())
        mock = Mock(side_effect=render)
        self.process(mock)
        self.assertEqual([c.args[1] for c in mock.call_args_list], [True, False])
        self.assertEqual(mock.call_args.args[0]['snapshot']['memo'], '改版')
        self.assertEqual(mock.call_args.args[0]['language'], 'jp')
        self.download(PRICED)
        self.download(UNPRICED, no_price=True)
        self.assertIsNone(self.work_order(), 'a replacement still requires review')

    def test_deletion_while_rendering_cancels_the_job(self):
        self.create()
        deleted = []

        def delete_during_render(payload, without_price, progress):
            deleted.append(self.client.delete(self.url, headers=self.headers).status_code)
            return UNPRICED, True

        self.process(delete_during_render)
        self.assertEqual(deleted, [200])
        self.assertFalse(self.process())
        self.assertFalse(list(self.folder.glob('*.pdf')))
        with self.app.app_context():
            self.assertEqual(OrderPdfJob.query.count(), 0)
            self.assertEqual(Order.query.count(), 0)

    def test_status_retry_and_files_are_private_and_uploads_cannot_replace_jobs(self):
        self.create()
        self.process()
        other = self.register('13900000232')
        for method, path in [('GET', '/pdf/status'), ('POST', '/pdf/retry'),
                             ('GET', '/pdf'), ('GET', '/pdf?without_price=1')]:
            self.assertEqual(self.client.open(self.url + path, method=method).status_code, 401)
            self.assertEqual(self.client.open(self.url + path, method=method, headers=other).status_code, 403)
        upload = self.client.post(self.url + '/pdf', headers=self.headers, json={
            'pdf_base64': b64encode(PRICED).decode(), 'pdf_type': 'without_price',
        })
        self.assertEqual(upload.status_code, 409)
        self.download(UNPRICED, no_price=True)

    def test_legacy_order_keeps_upload_flow_until_an_explicit_edit_opts_in(self):
        del self.payload['pdf_options']
        self.assertEqual(len(self.create()['items']), 1)
        self.assertEqual(self.status()['status'], 'legacy')
        self.assertEqual(self.status(retry=True)['status'], 'legacy')
        self.assertFalse(self.process())
        uploaded = self.client.post(self.url + '/pdf', headers=self.headers,
                                    json={'pdf_base64': b64encode(PRICED).decode()})
        self.assertEqual(uploaded.status_code, 200)
        self.download(PRICED)
        updated = self.client.put(self.url, headers=self.headers, json={'pdf_options': OPTIONS})
        self.assertEqual(updated.status_code, 200)
        self.assertFalse(updated.json['order'].get('items'))
        self.assertEqual(self.status()['status'], 'queued')
        self.download(None)
        self.assertTrue(self.process())
        self.assertEqual(self.status()['status'], 'ready')

    def test_owner_copy_revision_follows_sheet_edits_but_not_worker_claims(self):
        from app.models.user import User

        order = self.create()
        owner = self.register('13900000233')
        admin = self.register('13900000234')
        with self.app.app_context():
            superuser = User.query.filter_by(phone='13900000233').one()
            superuser.is_admin = True
            User.query.filter_by(phone='13900000234').one().is_admin = True
            db.session.commit()
            env = patch.dict('os.environ', {'SUPER_ADMIN_USER_ID': superuser.id})
            env.start()
            self.addCleanup(env.stop)
        credentials = dict(username='worker', password='worker-password')
        self.client.post('/api/admin/staff', headers=owner, json=credentials)
        login = self.client.post('/api/auth/admin/login', json=credentials)
        worker = {'Authorization': 'Bearer ' + login.json['access_token']}
        staff_pdf = '/api/fulfillment/orders/' + self.order_id + '/pdf'
        review = '/api/admin/orders/' + self.order_id + '/work-order'
        admin_pdf = '/api/admin/orders/' + self.order_id + '/pdf?without_price=1'
        owner_file = self.folder / (self.order_id + '_work_order.pdf')
        pdf = f"%PDF-1.4\n/Subject (Mengkaile/no-price-v2/{order['order_number']})\n%%EOF".encode()

        def publish(revision):
            return self.client.post(review, headers=owner, json={
                'revision': revision, 'pdf_base64': b64encode(pdf).decode(),
            })

        def source():
            return self.client.get(review + '/source', headers=owner).json['revision']

        # No existing file in either revision. The order fingerprint is unchanged.
        stale = source()
        print_source = '/api/admin/orders/' + self.order_id + '/json'
        preview = self.client.get(print_source, headers=admin).json
        self.assertEqual(preview['print_options'], dict(language='cn', include304Screws=True, labelFee=5))
        self.assertRegex(preview['print_date'], r'^\d{4}-\d{2}-\d{2}$')
        self.assertNotIn('print_options', preview['order_json'])
        self.assertEqual(self.client.put(self.url, headers=self.headers, json={
            'pdf_options': {**OPTIONS, 'language': 'en'},
        }).status_code, 200)
        self.assertEqual(self.client.get(print_source, headers=admin).json['print_options']['language'], 'en')
        self.assertEqual(publish(stale).status_code, 409)
        self.assertEqual(publish(source()).status_code, 200)
        self.process()
        self.assertEqual(self.client.get(staff_pdf, headers=worker).data, pdf)
        with self.client.get(admin_pdf, headers=admin) as result:
            self.assertEqual(result.data, pdf)
        self.assertEqual(self.client.get(review, headers=admin).status_code, 403)
        old = source()
        self.assertEqual(self.client.delete(review, headers=owner).status_code, 200)
        self.assertEqual(self.client.get(staff_pdf, headers=worker).status_code, 404)
        self.assertEqual(self.client.get(review, headers=owner).data, pdf)

        self.assertEqual(self.client.put(self.url, headers=self.headers, json={
            'address_detail': '新地址1号',
        }).status_code, 200)
        self.assertEqual(owner_file.read_bytes(), pdf)
        self.assertEqual(self.client.get(admin_pdf, headers=admin).status_code, 404)
        self.assertEqual(self.client.get(review, headers=owner).status_code, 404)
        row, = self.client.get('/api/admin/orders', headers=admin).json['orders']
        self.assertFalse(row['pdf']['no_price_available'])
        self.process()
        self.assertEqual(owner_file.read_bytes(), pdf)
        self.assertEqual(self.client.get(staff_pdf, headers=worker).status_code, 404)
        with self.client.get(admin_pdf, headers=admin) as result:
            self.assertEqual(result.data, UNPRICED)
        self.assertEqual(self.client.put(review, headers=owner, json={'revision': old}).status_code, 409)
        current = self.client.get(review, headers=owner)
        self.assertEqual(current.data, UNPRICED)
        self.assertEqual(self.client.put(review, headers=owner, json={
            'revision': current.get_etag()[0],
        }).status_code, 200)
        self.assertEqual(self.client.get(staff_pdf, headers=worker).data, UNPRICED)

    def test_unversioned_owner_file_is_legacy_only(self):
        del self.payload['pdf_options']
        self.create()
        self.folder.mkdir(exist_ok=True)
        old = self.folder / (self.order_id + '_work_order.pdf')
        old.write_bytes(b'%PDF-1.4\nlegacy copy')
        with self.app.app_context():
            self.assertEqual(read_work_order(db.session.get(Order, self.order_id), preview=True), old.read_bytes())
        self.assertEqual(self.client.put(self.url, headers=self.headers, json={'pdf_options': OPTIONS}).status_code, 200)
        self.process()
        with self.app.app_context():
            order = db.session.get(Order, self.order_id)
            self.assertEqual(read_work_order(order, preview=True), UNPRICED)
            self.assertIsNone(read_work_order(order))
            self.assertEqual(old.read_bytes(), b'%PDF-1.4\nlegacy copy')
