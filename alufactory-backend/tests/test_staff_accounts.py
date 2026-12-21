"""Authentication and account lifecycle for the price-free fulfillment console."""
import os
import tempfile
import unittest
from unittest.mock import patch

from app import create_app
from app.models.fulfillment import FulfillmentAccount
from app.models.user import User, db


STAFF = '/api/admin/staff'
LOGIN = '/api/auth/admin/login'
ME = '/api/auth/me'
OWNER_PHONE = '13900001001'
PASSWORD = 'fixture-password-123'
SUMMARY_KEYS = {'id', 'username', 'created_at', 'last_login'}


def bearer(payload):
    return {'Authorization': 'Bearer ' + payload['access_token']}


class StaffAccountsTest(unittest.TestCase):
    def setUp(self):
        overrides = patch.dict(os.environ, {
            'SUPER_ADMIN_USER_ID': '', 'ADMIN_OVERRIDE_PHONE': '', 'ADMIN_OVERRIDE_PASSWORD': '',
        })
        overrides.start()
        self.addCleanup(overrides.stop)
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.app = create_app('testing', instance_path=temp.name)
        self.client = self.app.test_client()
        owner = self.admin('owner', OWNER_PHONE)
        self.owner_id = owner['user']['id']
        self.owner = bearer(owner)
        self.assertEqual(owner['user']['admin_role'], 'super_admin')

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def admin(self, username, phone):
        with self.app.app_context():
            user = User(username=username, phone=phone, is_admin=True)
            user.set_password('test-owner-password')
            db.session.add(user)
            db.session.commit()
        response = self.client.post(LOGIN, json={'phone': phone, 'password': 'test-owner-password'})
        self.assertEqual(response.status_code, 200)
        return response.get_json()

    def create(self, name='worker'):
        res = self.client.post(STAFF, headers=self.owner, json={'username': name, 'password': PASSWORD})
        self.assertEqual(res.status_code, 201)
        account = res.get_json()['account']
        self.assertEqual(set(account), SUMMARY_KEYS)
        self.assertNotIn(PASSWORD, res.text)
        return account['id']

    def login(self, username='worker', password=PASSWORD):
        res = self.client.post(LOGIN, json={'username': username, 'password': password})
        self.assertEqual(res.status_code, 200)
        self.assertNotIn(password, res.text)
        payload = res.get_json()
        self.assertFalse(payload['user']['is_admin'])
        self.assertEqual(payload['user']['admin_role'], 'fulfillment')
        headers = bearer(payload)
        me = self.client.get(ME, headers=headers)
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.get_json()['user'], payload['user'])
        self.assertNotIn('password', me.text)
        self.assertNotIn('session_version', me.text)
        return headers

    def assert_revoked(self, headers):
        for path in (ME, '/api/fulfillment/orders'):
            self.assertEqual(self.client.get(path, headers=headers).status_code, 403, path)

    def test_initialize_credentials_only_returned_once(self):
        initial = self.client.post(STAFF + '/initialize', headers=self.owner)
        self.assertEqual(initial.status_code, 201)
        self.assertTrue(initial.cache_control.no_store)
        pair = initial.get_json()['accounts']
        self.assertEqual([row['username'] for row in pair], ['factory01', 'factory02'])
        self.assertNotEqual(pair[0]['password'], pair[1]['password'])
        retry = self.client.post(STAFF + '/initialize', headers=self.owner)
        self.assertEqual(retry.status_code, 409)
        for row in pair:
            self.assertEqual(set(row), {'username', 'password'})
            self.assertGreaterEqual(len(row['password']), 12)
            self.assertNotIn(row['password'], retry.text)
            self.login(**row)

        listing = self.client.get(STAFF, headers=self.owner)
        self.assertTrue(listing.cache_control.no_store)
        accounts = listing.get_json()['accounts']
        self.assertEqual(len(accounts), 2)
        for row in accounts:
            self.assertEqual(set(row), SUMMARY_KEYS)
            self.assertTrue(row['last_login'])
        with self.app.app_context():
            self.assertEqual(User.query.count(), 1)
            for row in pair:
                account = FulfillmentAccount.query.filter_by(username=row['username']).one()
                self.assertNotEqual(account.password_hash, row['password'])
                self.assertNotIn(account.password_hash, listing.text)
                self.assertNotIn(row['password'], listing.text)

    def test_reset_logout_delete_and_reuse_never_restore_old_sessions(self):
        account_id = self.create()
        first, second = self.login(), self.login()
        target = STAFF + '/' + account_id
        new_password = 'new-test-password'
        reset = self.client.post(target + '/reset-password', headers=self.owner, json={'password': new_password})
        self.assertEqual(reset.status_code, 200)
        self.assertEqual(set(reset.get_json()['account']), SUMMARY_KEYS)
        self.assertNotIn(new_password, reset.text)
        self.assert_revoked(first)
        self.assert_revoked(second)
        old = self.client.post(LOGIN, json={'username': 'worker', 'password': PASSWORD})
        self.assertEqual(old.status_code, 401)

        current = self.login(password=new_password)
        self.assertEqual(self.client.post('/api/auth/logout', headers=current).status_code, 200)
        self.assert_revoked(current)
        latest = self.login(password=new_password)
        self.assertEqual(self.client.delete(target, headers=self.owner).status_code, 200)
        self.assert_revoked(latest)
        deleted = self.client.post(LOGIN, json={'username': 'worker', 'password': new_password})
        self.assertEqual(deleted.status_code, 401)
        self.assertNotEqual(self.create(), account_id)
        self.assert_revoked(first)
        self.assert_revoked(latest)
        self.login()

    def test_username_namespace_is_case_insensitive_and_separate_from_storefront(self):
        customer = self.client.post('/api/auth/register', json={
            'username': 'worker', 'phone': '13800001001', 'password': 'customer-password',
        }).get_json()
        account_id = self.create('Worker')
        collision = self.client.post(STAFF, headers=self.owner, json={
            'username': 'WORKER', 'password': 'different-password',
        })
        self.assertEqual(collision.status_code, 409)
        self.login('WoRkEr')
        self.assertEqual(self.client.post(LOGIN, json={
            'username': 'worker', 'password': 'customer-password',
        }).status_code, 401)
        self.assertEqual(self.client.post('/api/auth/login', json={
            'username': 'worker', 'password': PASSWORD,
        }).status_code, 400)
        self.assertEqual(self.client.post('/api/auth/login', json={
            'phone': 'worker', 'password': PASSWORD,
        }).status_code, 401)
        self.assertEqual(self.client.delete(STAFF + '/' + account_id, headers=self.owner).status_code, 200)
        self.assertEqual(self.client.get(ME, headers=bearer(customer)).status_code, 200)
        self.assertEqual(self.client.delete(STAFF + '/' + self.owner_id, headers=self.owner).status_code, 404)

    def test_invalid_credentials_and_role_fields_are_rejected(self):
        valid = {'username': 'worker', 'password': PASSWORD}
        for invalid in (
            {'username': 'ab'}, {'username': 'x' * 41}, {'username': OWNER_PHONE},
            {'username': 'bad name'}, {'username': ['worker']}, {'password': 'x' * 11},
            {'password': 'x' * 129}, {'password': ' ' + PASSWORD}, {'password': 123456789012},
            {'is_admin': True}, {'admin_role': 'super_admin'},
        ):
            with self.subTest(field=next(iter(invalid))):
                response = self.client.post(STAFF, headers=self.owner, json={**valid, **invalid})
                self.assertEqual(response.status_code, 400)
        account_id = self.create()
        for body in ({}, {'password': 'short'}, {'password': PASSWORD, 'is_admin': True}):
            res = self.client.post(f'{STAFF}/{account_id}/reset-password', headers=self.owner, json=body)
            self.assertEqual(res.status_code, 400)
        for body in ({'username': 'worker'}, {'username': 'worker', 'password': 'wrong'},
                     {'username': 'missing', 'password': PASSWORD}):
            res = self.client.post(LOGIN, json=body)
            self.assertIn(res.status_code, (400, 401))
            self.assertNotIn('access_token', res.get_json())
        self.login()

    def test_only_selected_active_owner_can_manage_staff(self):
        self.assertEqual(self.client.get(ME, headers=self.owner).get_json()['user']['admin_role'], 'super_admin')
        other = self.admin('other-admin', '13900001002')
        self.assertNotEqual(other['user'].get('admin_role'), 'super_admin')
        other_headers = bearer(other)

        def check_access(owner_status, other_status):
            self.assertEqual(self.client.get(STAFF, headers=self.owner).status_code, owner_status)
            self.assertEqual(self.client.get(STAFF, headers=other_headers).status_code, other_status)

        check_access(403, 403)
        with patch.dict(os.environ, {'ADMIN_OVERRIDE_PHONE': '13900001002'}):
            check_access(403, 200)
            with patch.dict(os.environ, {'SUPER_ADMIN_USER_ID': self.owner_id}):
                check_access(200, 403)
            with patch.dict(os.environ, {'SUPER_ADMIN_USER_ID': 'nonexistent'}):
                check_access(403, 403)
        with self.app.app_context():
            db.session.get(User, other['user']['id']).is_active = False
            db.session.commit()
        check_access(403, 403)
        with patch.dict(os.environ, {'SUPER_ADMIN_USER_ID': other['user']['id']}):
            check_access(403, 403)

    def test_customer_and_staff_cannot_manage_accounts_or_access_privileged_routes(self):
        account_id = self.create()
        worker = self.login()
        customer = self.client.post('/api/auth/register', json={
            'username': 'customer', 'phone': '13800001001', 'password': 'customer-password',
            'is_admin': True, 'admin_role': 'super_admin',
        }).get_json()
        self.assertEqual(self.client.get(STAFF).status_code, 401)
        for headers in (bearer(customer), worker):
            for method, path in (
                ('GET', STAFF), ('POST', STAFF), ('POST', STAFF + '/initialize'),
                ('POST', f'{STAFF}/{account_id}/reset-password'), ('DELETE', f'{STAFF}/{account_id}'),
                ('GET', '/api/admin/users'), ('GET', '/api/admin/statistics'),
                ('POST', f'/api/admin/users/{self.owner_id}/reset-password'),
                ('POST', f'/api/admin/users/{customer["user"]["id"]}/promote'),
                ('GET', '/api/admin/profile-pricing'), ('GET', '/api/admin/carts'),
                ('GET', '/api/admin/profiles'), ('GET', '/api/ai/admin/recharges'),
            ):
                res = self.client.open(path, method=method, headers=headers)
                self.assertEqual(res.status_code, 403, path)
        for method, path in (
            ('GET', '/api/orders'), ('GET', '/api/orders/stats'), ('GET', '/api/profiles'),
            ('GET', '/api/payments/config'), ('POST', '/api/auth/change-password'),
            ('GET', f'/api/users/{self.owner_id}'), ('GET', '/api/admin/designer-projects'),
        ):
            res = self.client.open(path, method=method, headers=worker)
            self.assertIn(res.status_code, (401, 403), path)
        self.assertEqual(self.client.get(ME, headers=worker).status_code, 200)

    def test_legacy_admin_actions_cannot_replace_or_disable_owner(self):
        customer = self.client.post('/api/auth/register', json={
            'username': 'future-admin', 'phone': '13800001001', 'password': PASSWORD,
        }).get_json()
        promote = f'/api/admin/users/{customer["user"]["id"]}/promote'
        self.assertEqual(self.client.post(promote, headers=self.owner).status_code, 409)
        self.assertEqual(self.client.get(STAFF, headers=self.owner).status_code, 200)
        with patch.dict(os.environ, {'SUPER_ADMIN_USER_ID': self.owner_id}):
            self.assertEqual(self.client.post(promote, headers=self.owner).status_code, 200)
            other = bearer(customer)
            self.assertEqual(self.client.get('/api/admin/users', headers=other).status_code, 200)
            target = f'/api/admin/users/{self.owner_id}'
            profile = f'/api/users/{self.owner_id}'
            for method, path, data in (
                ('POST', promote, {}),
                ('POST', target + '/reset-password', {'new_password': PASSWORD}),
                ('POST', target + '/deactivate', {}),
                ('POST', target + '/activate', {}),
                ('DELETE', target + '/delete', {'admin_password': PASSWORD}),
                ('PUT', profile, {'is_active': False}),
            ):
                res = self.client.open(path, method=method, headers=other, json=data)
                self.assertEqual(res.status_code, 403, path)
            self.assertEqual(self.client.put(profile, headers=self.owner, json={'is_active': False}).status_code, 400)
            self.assertEqual(self.client.get(STAFF, headers=self.owner).status_code, 200)


if __name__ == '__main__':
    unittest.main()
