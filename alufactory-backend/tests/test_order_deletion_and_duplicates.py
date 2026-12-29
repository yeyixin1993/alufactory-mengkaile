import unittest
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import create_app
from app.models.user import Address, Order, User, db


class OrderDeletionAndDuplicateTest(unittest.TestCase):
    def setUp(self):
        self.app = create_app('testing')
        self.client = self.app.test_client()
        registration = self.client.post('/api/auth/register', json={
            'username': 'delete-test-user',
            'phone': '13900000001',
            'password': 'test-password',
        })
        self.assertEqual(registration.status_code, 201, registration.get_json())
        payload = registration.get_json()
        self.token = payload['access_token']
        self.user_id = payload['user']['id']
        self.headers = {'Authorization': f'Bearer {self.token}'}

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def _order_payload(self, phone='13900000001'):
        return {
            'items': [{
                'product_id': '2020',
                'product_name': '2020',
                'product_type': 'profile',
                'quantity': 2,
                'unit_price': 10,
                'total_price': 20,
                'config': {'length': 500, 'color': 'natural'},
            }],
            'recipient_name': '测试客户',
            'phone': phone,
            'province': '上海',
            'address_detail': '测试地址1号',
            'subtotal': 20,
            'shipping_fee': 12,
            'total_amount': 32,
            'shipping_method': 'standard',
        }

    def test_designer_mode_in_admin_json_and_statistics_with_legacy_fallback(self):
        payload = self._order_payload()
        source = {'channel': 'parametric_template', 'designerMode': 'pro', 'importedFromJson': False}
        payload['items'][0]['config'].update({
            'designSource': source, 'parametricSummary': {'lightPresetId': 'trofast-cabinet'},
        })
        response = self.client.post('/api/orders', headers=self.headers, json=payload)
        self.assertEqual(response.status_code, 201, response.get_json())
        order_id = response.get_json()['order']['id']
        url = f'/api/admin/orders/{order_id}/json'
        self.assertEqual(self.client.get(url, headers=self.headers).status_code, 403)
        with self.app.app_context():
            db.session.get(User, self.user_id).is_admin = True
            db.session.commit()
        detail = self.client.get(url, headers=self.headers).get_json()
        self.assertEqual(detail['id'], order_id)
        self.assertEqual(detail['order_json']['designer_usage']['modes'], ['pro'])
        self.assertFalse(detail['order_json']['designer_usage']['inferred'])
        stats = self.client.get('/api/admin/statistics', headers=self.headers).get_json()['source_statistics']
        self.assertEqual(stats['breakdown'][0]['channel'], 'designer_pro')
        self.assertEqual(stats['designer_order_count'], 1)

        with self.app.app_context():
            order = db.session.get(Order, order_id)
            archived = dict(order.order_json)
            archived.pop('designer_usage')
            archived['items'][0]['config']['designSource'] = {'channel': 'parametric_template'}
            order.order_json = archived
            db.session.commit()
        legacy = self.client.get(url, headers=self.headers).get_json()
        self.assertEqual(legacy['order_json']['designer_usage']['modes'], ['light'])
        self.assertTrue(legacy['order_json']['designer_usage']['inferred'])
        self.assertEqual(legacy['duplicate_fingerprint'], detail['duplicate_fingerprint'])
        with self.app.app_context():
            self.assertNotIn('designer_usage', db.session.get(Order, order_id).order_json)

    def test_address_delete_order_status_guard_json_and_duplicate_warning(self):
        address = self.client.post(
            f'/api/users/{self.user_id}/addresses',
            headers=self.headers,
            json={
                'recipient_name': '测试客户',
                'phone': '13900000001',
                'province': '上海',
                'detail': '测试地址1号',
            },
        )
        self.assertEqual(address.status_code, 201, address.get_json())
        address_id = address.get_json()['address']['id']
        deleted_address = self.client.delete(f'/api/users/addresses/{address_id}', headers=self.headers)
        self.assertEqual(deleted_address.status_code, 200, deleted_address.get_json())

        first = self.client.post('/api/orders', headers=self.headers, json=self._order_payload())
        second = self.client.post('/api/orders', headers=self.headers, json=self._order_payload())
        self.assertEqual(first.status_code, 201, first.get_json())
        self.assertEqual(second.status_code, 201, second.get_json())
        first_order = first.get_json()['order']
        second_order = second.get_json()['order']
        with self.app.app_context():
            first_stored = Order.query.get(first_order['id'])
            second_stored = Order.query.get(second_order['id'])
            self.assertTrue(first_stored.order_json)
            self.assertEqual(first_stored.duplicate_fingerprint, second_stored.duplicate_fingerprint)

        with self.app.app_context():
            user = User.query.get(self.user_id)
            user.is_admin = True
            db.session.commit()

        admin_orders = self.client.get('/api/admin/orders', headers=self.headers)
        self.assertEqual(admin_orders.status_code, 200, admin_orders.get_json())
        rows = admin_orders.get_json()['orders']
        self.assertTrue(all('order_json' not in row and row['items'] == [] for row in rows))
        page_one = self.client.get('/api/admin/orders?per_page=1&page=1', headers=self.headers).get_json()
        page_two = self.client.get('/api/admin/orders?per_page=1&page=2', headers=self.headers).get_json()
        self.assertEqual(len(page_one['orders']), 1)
        self.assertEqual(page_one['total'], 2)
        self.assertNotEqual(page_one['orders'][0]['id'], page_two['orders'][0]['id'])
        detail = self.client.get(f"/api/admin/orders/{first_order['id']}/json", headers=self.headers)
        self.assertEqual(detail.status_code, 200)
        self.assertTrue(detail.get_json()['order_json']['items'])
        self.assertEqual(self.client.get(f"/api/admin/orders/{first_order['id']}/json").status_code, 401)
        duplicate_rows = [entry for entry in admin_orders.get_json()['orders'] if entry['is_duplicate']]
        self.assertEqual(len(duplicate_rows), 2)
        self.assertTrue(all(entry['duplicate_count'] == 2 for entry in duplicate_rows))

        with self.app.app_context():
            protected_order = Order.query.get(first_order['id'])
            protected_order.status = 'confirmed'
            db.session.commit()

        protected_delete = self.client.delete(
            f"/api/orders/{first_order['id']}",
            headers=self.headers,
        )
        self.assertEqual(protected_delete.status_code, 409, protected_delete.get_json())

        with self.app.app_context():
            cancellable_order = Order.query.get(first_order['id'])
            cancellable_order.status = 'cancelled'
            db.session.commit()

        cancelled_delete = self.client.delete(
            f"/api/orders/{first_order['id']}",
            headers=self.headers,
        )
        self.assertEqual(cancelled_delete.status_code, 200, cancelled_delete.get_json())

        pending_delete = self.client.delete(
            f"/api/orders/{second_order['id']}",
            headers=self.headers,
        )
        self.assertEqual(pending_delete.status_code, 200, pending_delete.get_json())

    def test_address_deletion_requires_owner_and_preserves_order_snapshot(self):
        address = self.client.post(
            f'/api/users/{self.user_id}/addresses', headers=self.headers,
            json={'recipient_name': '测试客户', 'phone': '13900000001',
                  'province': '上海', 'detail': '测试地址1号'},
        )
        self.assertEqual(address.status_code, 201)
        address_id = address.get_json()['address']['id']
        endpoint = f'/api/users/addresses/{address_id}'
        order = self.client.post('/api/orders', headers=self.headers, json=self._order_payload())
        self.assertEqual(order.status_code, 201)
        order_id = order.get_json()['order']['id']
        with self.app.app_context():
            order_before = db.session.get(Order, order_id).to_dict()

        other = self.client.post('/api/auth/register', json={
            'username': 'other-address-user', 'phone': '13900000002', 'password': 'test-password',
        })
        self.assertEqual(other.status_code, 201)
        other_headers = {'Authorization': f"Bearer {other.get_json()['access_token']}"}
        self.assertEqual(self.client.delete(endpoint).status_code, 401)
        self.assertEqual(self.client.delete(endpoint, headers=other_headers).status_code, 403)
        with self.app.app_context():
            self.assertIsNotNone(db.session.get(Address, address_id))

        self.assertEqual(self.client.delete(endpoint, headers=self.headers).status_code, 200)
        remaining = self.client.get(f'/api/users/{self.user_id}/addresses', headers=self.headers)
        self.assertEqual(remaining.get_json()['addresses'], [])
        with self.app.app_context():
            self.assertEqual(db.session.get(Order, order_id).to_dict(), order_before)
        self.assertEqual(self.client.delete(endpoint, headers=self.headers).status_code, 404)

    def test_optional_virtual_phone_is_validated_and_stored_canonically(self):
        address = self.client.post(
            f'/api/users/{self.user_id}/addresses',
            headers=self.headers,
            json={
                'recipient_name': '虚拟号客户',
                'phone': ' 13900000001－1234 ',
                'province': '上海',
                'detail': '测试地址2号',
            },
        )
        self.assertEqual(address.status_code, 201, address.get_json())
        self.assertEqual(address.get_json()['address']['phone'], '13900000001-1234')

        with self.app.app_context():
            saved = Address.query.get(address.get_json()['address']['id'])
            self.assertEqual(saved.phone, '13900000001-1234')

        invalid_address = self.client.post(
            f'/api/users/{self.user_id}/addresses',
            headers=self.headers,
            json={
                'recipient_name': '错误虚拟号',
                'phone': '13900000001-123',
                'province': '上海',
                'detail': '测试地址3号',
            },
        )
        self.assertEqual(invalid_address.status_code, 400, invalid_address.get_json())

        virtual_order = self.client.post(
            '/api/orders',
            headers=self.headers,
            json=self._order_payload('13900000001-5678'),
        )
        self.assertEqual(virtual_order.status_code, 201, virtual_order.get_json())
        self.assertEqual(virtual_order.get_json()['order']['phone'], '13900000001-5678')

        invalid_order = self.client.post(
            '/api/orders',
            headers=self.headers,
            json=self._order_payload('13900000001-12'),
        )
        self.assertEqual(invalid_order.status_code, 400, invalid_order.get_json())


if __name__ == '__main__':
    unittest.main()
