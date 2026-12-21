import os
import tempfile
import unittest
from unittest.mock import MagicMock, patch

from app import create_app
from app.models.user import Order, User, db


class AdminAuthSecurityTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.app = create_app('testing', instance_path=self.temp.name)
        self.client = self.app.test_client()

        cust = self.client.post('/api/auth/register', json={
            'username': 'normal-customer', 'phone': '13800001111', 'password': 'cust-password-123',
        }).get_json()
        self.customer_id = cust['user']['id']
        self.customer_token = cust['access_token']
        self.assertEqual(cust['user']['membership_level'], 'standard')

        adm = self.client.post('/api/auth/register', json={
            'username': 'site-admin', 'phone': '13900002222', 'password': 'admin-password-123',
        }).get_json()
        self.admin_id = adm['user']['id']
        self.admin_token = adm['access_token']
        with self.app.app_context():
            db.session.get(User, self.admin_id).is_admin = True
            db.session.commit()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()
        self.temp.cleanup()

    def test_public_create_test_accounts_endpoint_is_removed(self):
        res = self.client.post('/api/auth/create-test-accounts')
        self.assertEqual(res.status_code, 404)

    def test_admin_login_rejects_customers_and_accepts_active_admins(self):
        denied = self.client.post('/api/auth/admin/login', json={
            'phone': '13800001111', 'password': 'cust-password-123',
        })
        self.assertEqual(denied.status_code, 403)

        ok = self.client.post('/api/auth/admin/login', json={
            'phone': '13900002222', 'password': 'admin-password-123',
        })
        self.assertEqual(ok.status_code, 200)
        self.assertTrue(ok.get_json()['user']['is_admin'])

    def test_admin_cannot_deactivate_self_and_deactivated_admin_loses_access(self):
        headers = {'Authorization': f'Bearer {self.admin_token}'}
        self_deactivate = self.client.post(f'/api/admin/users/{self.admin_id}/deactivate', headers=headers)
        self.assertEqual(self_deactivate.status_code, 400)

        with self.app.app_context():
            db.session.get(User, self.admin_id).is_active = False
            db.session.commit()

        for path in ('/api/admin/users', '/api/admin/statistics', '/api/auth/me', '/api/orders'):
            res = self.client.get(path, headers=headers)
            self.assertEqual(res.status_code, 403, (path, res.status_code))

    def test_change_password_validates_old_password_and_min_length(self):
        headers = {'Authorization': f'Bearer {self.customer_token}'}
        wrong_old = self.client.post('/api/auth/change-password', headers=headers, json={
            'old_password': 'wrong-password',
            'new_password': 'new-valid-password-123',
        })
        self.assertEqual(wrong_old.status_code, 401)

        too_short = self.client.post('/api/auth/change-password', headers=headers, json={
            'old_password': 'cust-password-123',
            'new_password': '12345',
        })
        self.assertEqual(too_short.status_code, 400)

        ok = self.client.post('/api/auth/change-password', headers=headers, json={
            'old_password': 'cust-password-123',
            'new_password': 'new-valid-password-123',
        })
        self.assertEqual(ok.status_code, 200)

    def test_alipay_callbacks_verify_total_amount_and_app_id(self):
        with self.app.app_context():
            order = Order(
                order_number='ORD20261221TEST01',
                user_id=self.customer_id,
                recipient_name='张三',
                phone='13800001111',
                province='上海',
                address_detail='浦东新区测试路1号',
                subtotal=199.0,
                shipping_fee=0.0,
                total_amount=199.0,
                status='pending',
            )
            db.session.add(order)
            db.session.commit()
            order_id = order.id

        fake_client = MagicMock()
        fake_client.verify.return_value = True
        fake_settings = {
            'alipay': {'app_id': '2021000123456789', 'seller_id': '2088123456789012'},
            'payment_success_redirect': '/#/history',
        }

        with patch('app.routes.payments._build_alipay_client', return_value=(fake_client, None)), \
             patch('app.routes.payments.get_payment_settings', return_value=fake_settings):
            # 1. Forged 0.01 amount on async notify -> rejected
            bad_amt = self.client.post('/api/payments/alipay/notify', data={
                'sign': 'valid-sig',
                'sign_type': 'RSA2',
                'app_id': '2021000123456789',
                'out_trade_no': 'ORD20261221TEST01',
                'trade_no': '2026122122001400001',
                'total_amount': '0.01',
                'trade_status': 'TRADE_SUCCESS',
            })
            self.assertEqual(bad_amt.get_data(as_text=True), 'failure')

            # 2. Forged app_id on sync return -> rejected
            bad_app = self.client.get('/api/payments/alipay/return', query_string={
                'sign': 'valid-sig',
                'sign_type': 'RSA2',
                'app_id': '2021999999999999',
                'out_trade_no': 'ORD20261221TEST01',
                'trade_no': '2026122122001400001',
                'total_amount': '199.00',
            })
            self.assertIn('Payment verification failed', bad_app.get_data(as_text=True))

            with self.app.app_context():
                self.assertEqual(db.session.get(Order, order_id).status, 'pending')

            # 3. Valid notify with matching app_id and total_amount -> confirmed
            good_notify = self.client.post('/api/payments/alipay/notify', data={
                'sign': 'valid-sig',
                'sign_type': 'RSA2',
                'app_id': '2021000123456789',
                'seller_id': '2088123456789012',
                'out_trade_no': 'ORD20261221TEST01',
                'trade_no': '2026122122001400001',
                'total_amount': '199.00',
                'trade_status': 'TRADE_SUCCESS',
            })
            self.assertEqual(good_notify.get_data(as_text=True), 'success')
            with self.app.app_context():
                self.assertEqual(db.session.get(Order, order_id).status, 'confirmed')

    def test_production_config_rejects_default_secrets_and_persists_fallback_secrets(self):
        with tempfile.TemporaryDirectory() as temp, patch.dict(os.environ, {
            'DATABASE_URL': 'sqlite:///:memory:',
            'SECRET_KEY': 'your-secret-key-change-in-production',
            'JWT_SECRET_KEY': 'jwt-secret-key-change-in-production',
        }, clear=False):
            with self.assertRaises(RuntimeError):
                create_app('production', instance_path=temp)

        with tempfile.TemporaryDirectory() as temp:
            env_copy = {
                k: v for k, v in os.environ.items()
                if k not in ('SECRET_KEY', 'JWT_SECRET_KEY', 'DATABASE_URL')
            }
            with patch.dict(os.environ, env_copy, clear=True):
                app1 = create_app('production', instance_path=temp)
                app2 = create_app('production', instance_path=temp)
                self.assertEqual(app1.config['SECRET_KEY'], app2.config['SECRET_KEY'])
                self.assertEqual(app1.config['JWT_SECRET_KEY'], app2.config['JWT_SECRET_KEY'])
                self.assertGreaterEqual(len(app1.config['SECRET_KEY']), 32)
                self.assertTrue(app1.config['SQLALCHEMY_DATABASE_URI'].startswith('sqlite:///'))


if __name__ == '__main__':
    unittest.main()
