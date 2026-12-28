import tempfile
import unittest
import json
import sqlite3
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from flask import Flask
from sqlalchemy import inspect, text
from app import create_app
from app.invoice import ensure_invoice_schema, invoice_amounts
from app.models.user import db, Order, User
from app.order_snapshot import fingerprint_order_json


class InvoiceTest(unittest.TestCase):
    def setUp(self):
        self.instance = tempfile.TemporaryDirectory()
        self.app = create_app('testing', instance_path=self.instance.name)
        self.client = self.app.test_client()
        registered = self.client.post('/api/auth/register', json={
            'username': 'invoice-test', 'phone': '13900000201', 'password': 'test-password',
        }).get_json()
        self.user_id = registered['user']['id']
        self.headers = {'Authorization': f"Bearer {registered['access_token']}"}

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()
        self.instance.cleanup()

    def payload(self, **changes):
        payload = {
            'items': [{'product_id': '2020', 'product_name': '2020', 'product_type': 'profile',
                       'quantity': 1, 'unit_price': 100, 'total_price': 100, 'config': {}}],
            'recipient_name': '客户', 'phone': '13900000201', 'province': '上海',
            'address_detail': '测试地址', 'subtotal': 112.5, 'shipping_fee': 20,
            'overlength_fee': 20, 'total_amount': 132.5,
        }
        payload.update(changes)
        return payload

    def create(self, **changes):
        response = self.client.post('/api/orders', headers=self.headers, json=self.payload(**changes))
        self.assertEqual(response.status_code, 201, response.get_json())
        return response.get_json()['order']

    def test_rates_cover_services_and_shipping_without_invoice_details(self):
        for kind, fee, total in [('none', 0, 132.5), ('ordinary', 1.33, 133.83), ('vat', 13.25, 145.75)]:
            order = self.create(invoice_type=kind, invoice_rate=0.99, invoice_fee=999, total_amount=9999)
            self.assertEqual(order['invoice_fee'], fee)
            self.assertEqual(order['total_amount'], total)
            self.assertEqual(order['invoice_type'], kind)
            self.assertEqual(order['invoice_info'], {'title': '', 'tax_number': '', 'email': ''})
        legacy = self.create()
        self.assertEqual(legacy['invoice_type'], 'none')
        self.assertEqual(legacy['total_amount'], 132.5)

    def test_account_details_persist_but_do_not_change_order_snapshots(self):
        info = {'title': ' 公司甲 ', 'tax_number': ' 91310000TEST ', 'email': ' invoice@example.test '}
        response = self.client.put(f'/api/users/{self.user_id}', headers=self.headers, json={'invoice_info': info})
        self.assertEqual(response.status_code, 200, response.get_json())
        saved = response.get_json()['user']['invoice_info']
        self.assertEqual(saved['title'], '公司甲')
        first = self.create(invoice_type='ordinary')
        self.assertEqual(first['invoice_info'], saved)
        changed = self.client.put(f'/api/users/{self.user_id}', headers=self.headers, json={'invoice_info': {'title': '公司乙'}})
        self.assertEqual(changed.status_code, 200)
        fetched = self.client.get(f"/api/orders/{first['id']}", headers=self.headers).get_json()
        self.assertEqual(fetched['invoice_info'], saved)
        with self.app.app_context():
            order = db.session.get(Order, first['id'])
            self.assertEqual(order.order_json['invoice']['info'], saved)
            self.assertEqual(order.order_json['invoice']['fee'], 1.33)
        with sqlite3.connect(Path(self.instance.name) / 'product_orders.db') as conn:
            row = conn.execute('SELECT invoice_type, invoice_fee, invoice_info FROM product_order_entries '
                               'WHERE source_order_id = ? AND is_total_order = 1', (first['id'],)).fetchone()
            self.assertEqual(row[:2], ('ordinary', 1.33))
            self.assertEqual(json.loads(row[2]), saved)
        self.assertEqual(self.create(invoice_type='vat')['invoice_info']['title'], '公司乙')
        self.assertEqual(self.create(invoice_type='ordinary', invoice_info={})['invoice_info']['title'], '')
        cleared = self.client.put(f'/api/users/{self.user_id}', headers=self.headers, json={'invoice_info': None})
        self.assertEqual(cleared.status_code, 200)
        self.assertEqual(cleared.get_json()['user']['invoice_info']['title'], '')

    def test_pending_edits_recalculate_without_compounding(self):
        first = self.create(invoice_type='ordinary')
        endpoint = f"/api/orders/{first['id']}"
        for _ in range(2):
            updated = self.client.put(endpoint, headers=self.headers, json={
                'invoice_type': 'vat', 'total_amount': 0, 'invoice_fee': 0, 'invoice_rate': 0,
            })
            self.assertEqual(updated.status_code, 200)
            self.assertEqual(updated.get_json()['order']['total_amount'], 145.75)
        updated = self.client.put(endpoint, headers=self.headers, json={'shipping_fee': 30, 'subtotal': 120})
        self.assertEqual(updated.get_json()['order']['total_amount'], 165)
        removed = self.client.put(endpoint, headers=self.headers, json={'invoice_type': 'none'})
        self.assertEqual(removed.get_json()['order']['total_amount'], 150)
        self.assertEqual(removed.get_json()['order']['invoice_fee'], 0)
        with self.app.app_context():
            order = db.session.get(Order, first['id'])
            order.status = 'confirmed'
            db.session.commit()
        self.assertEqual(self.client.put(endpoint, headers=self.headers, json={'invoice_type': 'vat'}).status_code, 400)

    def test_invalid_input_and_owner_permissions(self):
        for changes in ({'invoice_type': 'free'}, {'invoice_type': ['vat']}, {'invoice_info': 'company'},
                        {'invoice_type': 'ordinary', 'subtotal': -1}, {'invoice_type': 'vat', 'shipping_fee': 'NaN'}):
            response = self.client.post('/api/orders', headers=self.headers, json=self.payload(**changes))
            self.assertEqual(response.status_code, 400, response.get_json())
        invalid_info = self.client.put(f'/api/users/{self.user_id}', headers=self.headers,
                                       json={'invoice_info': {'title': ['bad']}})
        self.assertEqual(invalid_info.status_code, 400)
        other = self.client.post('/api/auth/register', json={
            'username': 'invoice-other', 'phone': '13900000202', 'password': 'test-password',
        }).get_json()
        headers = {'Authorization': f"Bearer {other['access_token']}"}
        self.assertEqual(self.client.put(f'/api/users/{self.user_id}', headers=headers,
                                        json={'invoice_info': {'title': 'bad'}}).status_code, 403)
        self.assertEqual(self.client.put(f'/api/users/{self.user_id}', json={'invoice_info': {}}).status_code, 401)

    def test_admin_receives_invoice_details_and_legacy_fingerprints_stay_compatible(self):
        first = self.create(invoice_type='vat', invoice_info={'title': '公司', 'tax_number': '9131', 'email': 'a@example.test'})
        with self.app.app_context():
            user = db.session.get(User, self.user_id)
            user.is_admin = True
            db.session.commit()
        rows = self.client.get('/api/admin/orders', headers=self.headers).get_json()['orders']
        row = next(row for row in rows if row['id'] == first['id'])
        self.assertEqual(row['invoice_type'], 'vat')
        self.assertEqual(row['invoice_fee'], 13.25)
        self.assertEqual(row['invoice_info']['title'], '公司')
        legacy = {'items': [], 'amounts': {'subtotal': 100, 'total': 100}}
        explicit_none = {**legacy, 'invoice': {'type': 'none', 'rate': 0, 'fee': 0, 'info': None}}
        self.assertEqual(fingerprint_order_json(legacy), fingerprint_order_json(explicit_none))

    def test_order_arithmetic_validation_rejects_tampered_amounts(self):
        good_item = {'product_id': '2020', 'product_name': '2020', 'product_type': 'profile',
                     'quantity': 3, 'unit_price': 33.333333, 'total_price': 100, 'config': {}}
        valid = self.create(items=[good_item], subtotal=105, label_fee=5, shipping_fee=12, total_amount=117)
        self.assertEqual(valid['total_amount'], 117)

        tampered_cases = [
            {'items': []},
            {'items': [{**good_item, 'quantity': 0}]},
            {'items': [{**good_item, 'quantity': -2}]},
            {'items': [{**good_item, 'quantity': 1.5}]},
            {'items': [{**good_item, 'quantity': True}]},
            {'items': [{**good_item, 'unit_price': 0, 'total_price': 0}]},
            {'items': [{**good_item, 'unit_price': -10, 'total_price': -30}]},
            {'items': [{**good_item, 'unit_price': 0.01, 'total_price': 100}]},
            {'items': [{**good_item, 'unit_price': 33.33, 'total_price': 0.01}]},
            {'items': [good_item], 'subtotal': 99.5, 'total_amount': 119.5},
            {'items': [good_item], 'subtotal': 102, 'label_fee': 5, 'total_amount': 122},
            {'items': [good_item], 'shipping_fee': -5, 'total_amount': 107.5},
            {'items': [good_item], 'overlength_fee': -1},
            {'items': [good_item], 'subtotal': 100, 'shipping_fee': 20, 'total_amount': 0.01},
        ]
        for bad in tampered_cases:
            with self.subTest(bad=bad):
                res = self.client.post('/api/orders', headers=self.headers, json=self.payload(**bad))
                self.assertEqual(res.status_code, 400, res.get_json())

        endpoint = f"/api/orders/{valid['id']}"
        for bad_put in (
            {'subtotal': 50, 'total_amount': 62},
            {'total_amount': 0.01},
            {'shipping_fee': -10},
            {'items': [{**good_item, 'total_price': 0.01}], 'subtotal': 0.01, 'total_amount': 12.01},
        ):
            with self.subTest(bad_put=bad_put):
                res = self.client.put(endpoint, headers=self.headers, json=bad_put)
                self.assertEqual(res.status_code, 400, res.get_json())

    def test_partial_checkout_atomically_retains_remaining_cart_and_caps_huge_artwork_snapshot(self):
        rem_item = {
            'product_id': 'p2', 'product_name': '3030 型材', 'product_type': 'PROFILE',
            'quantity': 4, 'unit_price': 25, 'total_price': 100,
            'config': {'variantId': '3030', 'length': 600, 'colorId': 'natural', 'finish': 'oxidized'},
        }
        huge_data_url = 'data:image/jpeg;base64,' + ('A' * 80000)
        framed_item = {
            'product_id': 'p4', 'product_name': '定制相框', 'product_type': 'FRAME',
            'quantity': 1, 'unit_price': 70, 'total_price': 70,
            'config': {
                'frameType': 'wood', 'colorId': 'wood_natural', 'width': 300, 'height': 400,
                'innerWidth': 300, 'innerHeight': 400,
                'frameSimulation': {'version': 1, 'artwork': {'dataUrl': huge_data_url, 'filename': 'big.jpg', 'pixelWidth': 1200, 'pixelHeight': 1600}},
            },
        }
        self.client.put('/api/cart/sync', headers=self.headers, json={'items': [framed_item, rem_item]})
        created = self.create(
            items=[framed_item],
            subtotal=70,
            shipping_fee=0,
            total_amount=70,
            remaining_cart_items=[rem_item],
        )
        cart_after = self.client.get('/api/cart', headers=self.headers).get_json()
        self.assertEqual(len(cart_after['items']), 1)
        self.assertEqual(cart_after['items'][0]['product_id'], 'p2')
        self.assertEqual(cart_after['items'][0]['quantity'], 4)
        with self.app.app_context():
            order_row = db.session.get(Order, created['id'])
            artwork_snap = order_row.order_json['items'][0]['config']['frameSimulation']['artwork']
            self.assertNotIn('dataUrl', artwork_snap)
            self.assertEqual(len(artwork_snap['dataUrlSha256']), 64)


class InvoiceMigrationTest(unittest.TestCase):
    def test_legacy_rows_survive_idempotent_migration(self):
        app = Flask(__name__)
        app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
        db.init_app(app)
        with app.app_context():
            db.session.execute(text('CREATE TABLE users (id TEXT PRIMARY KEY)'))
            db.session.execute(text('CREATE TABLE orders (id TEXT PRIMARY KEY, total_amount FLOAT)'))
            db.session.execute(text("INSERT INTO orders VALUES ('old', 128.5)"))
            db.session.commit()
            ensure_invoice_schema()
            ensure_invoice_schema()
            row = db.session.execute(text('SELECT total_amount, invoice_type, invoice_rate, invoice_fee FROM orders')).one()
            self.assertEqual(tuple(row), (128.5, 'none', 0, 0))
            self.assertIn('invoice_info', {column['name'] for column in inspect(db.engine).get_columns('users')})
            db.session.remove()
            db.drop_all()


if __name__ == '__main__':
    unittest.main()
