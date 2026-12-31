"""Order/PDF persistence remains independent of the secondary category index."""
from base64 import b64encode
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import Mock, patch

from sqlalchemy import event
from sqlalchemy.dialects import mysql

from app import create_app, _upgrade_mysql_pdf_columns
from app.models.user import db, Order, Profile, User
from app.product_order_db import query_order_snapshots, update_product_order_task_progress
from app.routes.orders import save_order_pdf
from app.work_orders import read_work_order, set_work_order_release


class PdfSchemaTest(unittest.TestCase):
    def test_mysql_new_and_existing_profile_columns(self):
        names = ('pdf_base64', 'pdf_no_price_base64')
        for name in names:
            column = Profile.__table__.c[name]
            self.assertEqual(column.type.compile(dialect=mysql.dialect()), 'LONGTEXT')
        conn = Mock()
        _upgrade_mysql_pdf_columns(conn, [dict(name=n, type=mysql.TEXT()) for n in names], Mock())
        self.assertEqual([str(call.args[0]) for call in conn.execute.call_args_list],
                         [f'ALTER TABLE profiles MODIFY COLUMN {n} LONGTEXT' for n in names])
        conn.reset_mock()
        _upgrade_mysql_pdf_columns(conn, [dict(name=n, type=mysql.LONGTEXT()) for n in names], Mock())
        conn.execute.assert_not_called()


class OrderPdfPersistenceTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.app = create_app('testing', instance_path=temp.name)
        self.client = self.app.test_client()
        user = self.client.post('/api/auth/register', json={
            'phone': '13900000122', 'username': 'pdf-test', 'password': 'test-password',
        }).json
        self.headers = {'Authorization': 'Bearer ' + user['access_token']}

    def order(self):
        response = self.client.post('/api/orders', headers=self.headers, json={
            'recipient_name': '客户', 'phone': '13900000122', 'province': '上海', 'address_detail': '测试路1号',
            'subtotal': 100, 'total_amount': 100,
            'items': [dict(product_id='accessory', product_type='ACCESSORY', product_name='配件',
                           total_price=100, unit_price=100, quantity=1, config={})],
        })
        self.assertEqual(response.status_code, 201, response.json)
        return response.json['order']['id']

    def upload(self, order_id, content, kind='with_price', **extra):
        return self.client.post(f'/api/orders/{order_id}/pdf', headers=self.headers, json={
            'pdf_type': kind, 'pdf_base64': 'data:application/pdf;base64,' + b64encode(content).decode(),
            **extra,
        })

    def rows(self):
        return query_order_snapshots(self.app.instance_path)[0]

    def test_category_reads_keep_pdf_and_task_ids_even_for_empty_filters(self):
        order_id = self.order()
        self.assertEqual(self.upload(order_id, b'%PDF-1.4\npriced').status_code, 200)
        with self.app.app_context():
            User.query.one().is_admin = True
            db.session.commit()
        before = [row['id'] for row in self.rows()]
        url = '/api/admin/product-orders'
        for params in ({'category': 'accessory'}, {'status': 'shipped'}, {'category': 'pegboard'}):
            result = self.client.get(url, query_string=params, headers=self.headers)
            self.assertEqual(result.status_code, 200, result.json)
            rows = self.rows()
            self.assertTrue(all(row['pdf_available'] for row in rows))
            self.assertEqual([row['id'] for row in rows], before)

    def test_commit_survives_locked_snapshot_and_next_pdf_repairs_it(self):
        with patch('app.routes.orders.sync_order_snapshot', side_effect=sqlite3.OperationalError('locked')), \
                self.assertLogs(self.app.logger, level='ERROR'):
            order_id = self.order()
            response = self.client.put('/api/orders/' + order_id, headers=self.headers, json={'memo': 'updated'})
            self.assertEqual(response.status_code, 200)
        self.assertFalse(self.rows())
        self.assertEqual(self.upload(order_id, b'%PDF-1.4\nfirst').status_code, 200)
        self.assertTrue(self.rows())
        self.assertTrue(all(r['memo'] == 'updated' and r['pdf_available'] for r in self.rows()))
        with patch('app.routes.orders.update_snapshot_pdf_available', side_effect=sqlite3.OperationalError()), \
                self.assertLogs(self.app.logger, level='ERROR'):
            self.assertEqual(self.upload(order_id, b'%PDF-1.4\nsecond').status_code, 200)
        with self.app.app_context():
            self.assertEqual(Order.query.count(), 1)

    def test_large_pdfs_preserve_category_ids_progress_and_do_not_read_old_blobs(self):
        order_id = self.order()
        before = [r['id'] for r in self.rows()]
        self.assertEqual(len(before), 2)
        update_product_order_task_progress(self.app.instance_path, before[0], 'finished')
        free = b'%PDF-1.4\n' + b'A' * 100000
        priced = b'%PDF-1.4\n' + b'B' * 120000
        self.assertEqual(self.upload(order_id, free, 'without_price').status_code, 200)
        self.assertFalse(any(r['pdf_available'] for r in self.rows()))
        queries = []

        def capture(conn, cursor, statement, params, context, many):
            if statement.startswith('SELECT'):
                queries.append(statement)

        with self.app.app_context():
            engine = db.engine
        event.listen(engine, 'before_cursor_execute', capture)
        self.addCleanup(event.remove, engine, 'before_cursor_execute', capture)
        self.assertEqual(self.upload(order_id, priced).status_code, 200)
        self.assertTrue(any('FROM profiles' in query for query in queries))
        for field in ('profiles.pdf_base64', 'profiles.pdf_no_price_base64', 'orders.order_json', 'FROM order_items'):
            self.assertNotIn(field, ' '.join(queries))
        after = self.rows()
        self.assertEqual(before, [r['id'] for r in after])
        self.assertEqual(after[0]['task_progress'], 'finished')
        self.assertTrue(all(r['pdf_available'] for r in after))
        for option, expected in (('0', priced), ('1', free)):
            with self.client.get(f'/api/orders/{order_id}/pdf?without_price={option}', headers=self.headers) as result:
                self.assertEqual(result.data, expected)
        with self.app.app_context():
            profile = Profile.query.one()
            self.assertEqual(profile.pdf_base64, b64encode(priced).decode())
            self.assertEqual(profile.pdf_no_price_base64, b64encode(free).decode())

    def test_write_error_is_visible_and_keeps_previous_file(self):
        order_id = self.order()
        original = b'%PDF-1.4\noriginal'
        with patch('app.routes.orders.NamedTemporaryFile', side_effect=PermissionError()), \
                self.assertLogs(self.app.logger, level='ERROR'):
            self.assertEqual(self.upload(order_id, original).status_code, 500)
        with self.app.app_context():
            self.assertEqual(Profile.query.count(), 0)
        self.assertEqual(self.client.get(f'/api/orders/{order_id}/pdf', headers=self.headers).status_code, 404)
        self.assertFalse(any(r['pdf_available'] for r in self.rows()))
        self.assertEqual(self.upload(order_id, original).status_code, 200)
        with patch('pathlib.Path.replace', side_effect=OSError('disk full')), \
                self.assertLogs(self.app.logger, level='ERROR'):
            self.assertEqual(self.upload(order_id, b'%PDF-1.4\nreplacement').status_code, 500)
        directory = Path(self.app.instance_path) / 'order_pdfs'
        self.assertEqual([p.name for p in directory.iterdir()], [order_id + '.pdf'])
        self.assertEqual((directory / (order_id + '.pdf')).read_bytes(), original)
        with self.app.app_context():
            self.assertEqual(Profile.query.one().pdf_base64, b64encode(original).decode())

    def test_only_server_can_trust_a_first_unmarked_template(self):
        forged, generated = self.order(), self.order()
        vector = b'%PDF-1.4\nvector'
        self.assertEqual(self.upload(forged, vector, 'without_price', trusted_template=True).status_code, 200)
        with self.app.app_context():
            self.assertIsNone(read_work_order(db.session.get(Order, forged)))
            order = db.session.get(Order, generated)
            save_order_pdf(order, vector, without_price=True, trusted_template=True)
            db.session.commit()
            self.assertEqual(read_work_order(order), vector)
            set_work_order_release(order)
            db.session.commit()
            save_order_pdf(order, vector, without_price=True, trusted_template=True)
            db.session.commit()
            self.assertIsNone(read_work_order(order))
