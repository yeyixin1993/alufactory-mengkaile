import json
from pathlib import Path
import tempfile
import unittest

from app import create_app
from app.models.user import Order, db
from app.profile_pricing import CATALOG
from app.shipping_address import REGIONS, shipping_address_error


class ShippingAddressTest(unittest.TestCase):
    def test_all_locations_use_the_store_tariff_keys(self):
        for rates in CATALOG['shipping'].values():
            self.assertEqual(set(REGIONS), set(rates))
        for province, locations in REGIONS.items():
            other = '辽宁' if province == '山东' else '山东'
            for location in locations:
                with self.subTest(location=location):
                    self.assertIsNone(shipping_address_error(province, location + '示例街1号'))
                    self.assertIn(province, shipping_address_error(other, location + '示例街1号'))

    def test_shared_address_cases(self):
        cases = json.loads(Path(__file__).with_name('shipping_address_cases.json').read_text(encoding='utf-8'))
        for province, detail, destination in cases['conflicts']:
            with self.subTest(detail=detail):
                self.assertIn(destination, shipping_address_error(province, detail))
        for province, detail in cases['accepted']:
            with self.subTest(detail=detail):
                self.assertIsNone(shipping_address_error(province, detail))
        for province, detail in [('未知', '街道'), ('', '街道'), ([], '街道'), ('上海', None), ('上海', '  ， ')]:
            self.assertTrue(shipping_address_error(province, detail))


class ShippingApiTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.app = create_app('testing', instance_path=directory.name)
        self.client = self.app.test_client()
        account = self.client.post('/api/auth/register', json={
            'username': 'shipping-test', 'phone': '13900000321', 'password': 'test-password',
        }).json
        self.headers = {'Authorization': 'Bearer ' + account['access_token']}
        self.addresses = f"/api/users/{account['user']['id']}/addresses"
        self.address = dict(recipient_name='客户', phone='13900000321', province='山东', detail='青岛市辽宁路')
        self.item = dict(product_id='p2', product_type='PROFILE', product_name='型材',
                         quantity=2, unit_price=50, total_price=100, config=dict(length=1000, variantId='3030'))
        self.order = dict(recipient_name='客户', phone='13900000321', province='山东', address_detail='青岛市辽宁路',
                          shipping_method='普通快递', shipping_fee=10.4, subtotal=100, total_amount=110.4,
                          items=[self.item])

    def reject(self, method, path, data, reason='shipping_address'):
        response = self.client.open(path, method=method, headers=self.headers, json=data)
        self.assertEqual(response.status_code, 400, response.json)
        self.assertEqual(response.json['reason'], reason)

    def test_address_book_checks_both_halves_of_partial_edits(self):
        self.reject('POST', self.addresses, dict(self.address, detail='辽宁省大连市旅顺口开发区'))
        self.reject('POST', self.addresses, dict(self.address, province='随便填'))
        saved = self.client.post(self.addresses, headers=self.headers, json=self.address).json['address']
        path = '/api/users/addresses/' + saved['id']
        self.reject('PUT', path, {'detail': '乌鲁木齐市天山区'})
        self.reject('PUT', path, {'province': '新疆'})
        self.assertEqual(self.client.get(self.addresses, headers=self.headers).json['addresses'], [saved])
        updated = self.client.put(path, headers=self.headers, json={'province': '辽宁', 'detail': '大连市山东路'})
        self.assertEqual(updated.status_code, 200, updated.json)

    def test_rejected_checkout_keeps_cart_and_cannot_reuse_a_lower_fee(self):
        self.client.put('/api/cart/sync', headers=self.headers, json={'items': [self.item]})
        before = self.client.get('/api/cart', headers=self.headers).json
        self.assertEqual(len(before['items']), 1)
        self.reject('POST', '/api/orders', dict(self.order, address_detail='辽宁省大连市旅顺口开发区'))
        self.reject('POST', '/api/orders', dict(self.order, province='未知'))
        self.reject('POST', '/api/orders', dict(self.order, province='辽宁', address_detail='大连市'), 'shipping_fee')
        self.assertEqual(self.client.get('/api/cart', headers=self.headers).json, before)
        self.assertEqual(self.client.get('/api/orders', headers=self.headers).json['orders'], [])

    def test_draft_checks_destination_fee_and_items_together(self):
        saved = self.client.post('/api/orders', headers=self.headers, json=self.order).json['order']
        path = '/api/orders/' + saved['id']
        self.reject('PUT', path, {'province': '辽宁'})
        self.reject('PUT', path, {'address_detail': '大连市'})
        destination = {'province': '新疆', 'address_detail': '乌鲁木齐市天山区'}
        self.reject('PUT', path, destination, 'shipping_fee')
        self.reject('PUT', path, {'shipping_fee': 0}, 'shipping_fee')
        self.reject('PUT', path, {'shipping_method': 'sf'}, 'shipping_fee')
        self.reject('PUT', path, {'items': [dict(self.item, quantity=4, total_price=200)]}, 'shipping_fee')
        self.assertEqual(self.client.get(path, headers=self.headers).json['province'], '山东')
        result = self.client.put(path, headers=self.headers, json={**destination, 'shipping_fee': 28})
        self.assertEqual(result.status_code, 200, result.json)
        self.assertEqual(result.json['order']['total_amount'], 128)

    def test_legacy_conflict_cannot_start_payment(self):
        saved = self.client.post('/api/orders', headers=self.headers, json=self.order).json['order']
        with self.app.app_context():
            order = db.session.get(Order, saved['id'])
            order.address_detail = '辽宁省大连市旅顺口开发区'
            db.session.commit()
        path = '/api/payments/orders/' + saved['id']
        self.reject('POST', path + '/alipay/create', {})
        self.reject('POST', path + '/process', {'payment_method': 'wechat_pay'})
        self.assertEqual(self.client.get('/api/orders/' + saved['id'], headers=self.headers).json['status'], 'pending')
