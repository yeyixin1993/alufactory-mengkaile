import os
import tempfile
import unittest
from unittest.mock import patch

from app import create_app
from app.models.user import db, User, Order
from app.profile_colors import ProfileColor, seed_profile_colors, COLOR_SEEDS, ensure_profile_colors_schema
from app.profile_surface_validation import validate_surface_config
from sqlalchemy import text, inspect
from flask import Flask


class ProfileColorTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        with patch.dict(os.environ, {'ENABLE_PROFILE_COLOR_PROCESSES': '1'}):
            self.app = create_app('testing', instance_path=self.temp.name)
        self.client = self.app.test_client()
        registered = self.client.post('/api/auth/register', json={
            'username': 'color-owner', 'phone': '13900000901', 'password': 'test-password',
        }).get_json()
        self.user_id = registered['user']['id']
        self.headers = {'Authorization': 'Bearer ' + registered['access_token']}
        with self.app.app_context():
            db.session.get(User, self.user_id).is_admin = True
            db.session.commit()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()
        self.temp.cleanup()

    def test_seed_publishes_only_known_mapping_and_never_overwrites_edits(self):
        data = self.client.get('/api/profiles/color-processes').get_json()
        self.assertEqual(len(data['colors']), 24)
        self.assertEqual([c['id'] for c in data['legacyColors']], ['pink'])
        for color in data['colors']:
            seed = next(c for c in COLOR_SEEDS if c['id'] == color['id'])
            for key in ('allowedProcesses', 'allowedCutEndsByProcess', 'maxLengthMmByProcess'):
                self.assertEqual(color[key], seed[key])
        self.assertEqual({p['id']: p['allowedCutEnds'] for p in data['processes']}, {
            'anodized': ['natural', 'colored'], 'water_based': ['colored'], 'textured': ['natural'],
        })
        self.assertEqual([p['name']['cn'] for p in data['processes']], ['喷砂阳极氧化', '喷砂高定水性漆', '喷涂砂纹'])
        edited = self.client.put('/api/admin/profile-colors/sky_blue', headers=self.headers, json={
            'name': {'cn': '店主确认蓝'}, 'allowedProcesses': ['water_based'], 'mappingStatus': 'confirmed', 'hex': '#00aacc',
        })
        self.assertEqual(edited.status_code, 200, edited.get_json())
        with self.app.app_context():
            seed_profile_colors()
            saved = db.session.get(ProfileColor, 'sky_blue')
            self.assertEqual(saved.name['cn'], '店主确认蓝')
            self.assertEqual(saved.name['en'], '店主确认蓝')
            self.assertEqual(saved.allowed_processes, ['water_based'])
        self.assertIn('sky_blue', [c['id'] for c in self.client.get('/api/profiles/colors').get_json()['colors']])
        # Explicitly unpublishing a known seed is an owner edit, even when its
        # original names/active status remain the same.
        self.assertEqual(self.client.put('/api/admin/profile-colors/silver', headers=self.headers, json={
            'allowedProcesses': [], 'mappingStatus': 'pending',
        }).status_code, 200)
        with self.app.app_context():
            seed_profile_colors()
            saved = db.session.get(ProfileColor, 'silver')
            self.assertEqual(saved.mapping_status, 'pending')
            self.assertEqual(saved.allowed_processes, [])

    def test_crud_retires_stable_id_without_rewriting_order_configs(self):
        created = self.client.post('/api/admin/profile-colors', headers=self.headers, json={
            'id': 'test_white', 'name': {'cn': '测试白'}, 'imageUrl': '/images/white.jpg',
            'allowedProcesses': ['textured'], 'mappingStatus': 'confirmed',
        })
        self.assertEqual(created.status_code, 201, created.get_json())
        with self.app.app_context():
            order = Order(order_number='COLOR-TEST', user_id=self.user_id, recipient_name='客户',
                          phone='13900000901', province='上海', address_detail='测试', total_amount=10,
                          order_json={'items': [{'config': {'colorId': 'test_white', 'colorName': '测试白'}}]})
            db.session.add(order)
            db.session.commit()
            order_id = order.id
        self.assertEqual(self.client.delete('/api/admin/profile-colors/test_white', headers=self.headers).status_code, 200)
        data = self.client.get('/api/profiles/colors').get_json()
        self.assertNotIn('test_white', [c['id'] for c in data['colors']])
        self.assertIn('test_white', [c['id'] for c in data['retiredColors']])
        self.assertEqual(self.client.post('/api/admin/profile-colors', headers=self.headers,
                                         json={'id': 'test_white', 'name': {'cn': '新白'}}).status_code, 409)
        self.assertEqual(self.client.put('/api/admin/profile-colors/test_white', headers=self.headers, json={'active': True}).status_code, 200)
        with self.app.app_context():
            self.assertEqual(db.session.get(Order, order_id).order_json['items'][0]['config']['colorName'], '测试白')

    def test_validation_is_atomic_and_admin_only(self):
        endpoint = '/api/admin/profile-colors/natural'
        self.assertEqual(self.client.get('/api/admin/profile-colors').status_code, 401)
        invalid = [{'id': 'renamed'}, {'hex': 'red'}, {'hex': '#abc'}, {'name': {'cn': ''}},
                   {'active': 1}, {'allowedProcesses': ['fake']}, {'allowedProcesses': ['anodized', 'anodized']},
                   {'allowedProcesses': [], 'mappingStatus': 'confirmed'}, {'sortOrder': -1},
                   {'imageUrl': 'javascript:alert(1)'}, {'imageUrl': '//example.com/x'},
                   {'imageUrl': '/images/../../bad'}, {'imageUrl': 'https://user:pass@example.com/a'},
                   {'unknown': 'field'}, {'mappingStatus': ['bad']},
                   {'allowedProcesses': ['water_based']}, {'allowedProcesses': ['textured']},
                   {'allowedCutEndsByProcess': {'anodized': ['colored']}},
                   {'maxLengthMmByProcess': {'anodized': 3001}},
                   {'maxLengthMmByProcess': {'anodized': True}},
                   {'maxLengthMmByProcess': {'anodized': 0}},
                   {'maxLengthMmByProcess': {'anodized': 20}},
                   {'maxLengthMmByProcess': {'water_based': 3000}}]
        for data in invalid:
            response = self.client.put(endpoint, headers=self.headers, json=data)
            self.assertEqual(response.status_code, 400, (data, response.get_json()))
        with self.app.app_context():
            self.assertEqual(db.session.get(ProfileColor, 'natural').allowed_processes, ['anodized'])
            db.session.get(User, self.user_id).is_admin = False
            db.session.commit()
        for method in ('get', 'put', 'delete'):
            path = '/api/admin/profile-colors' if method == 'get' else endpoint
            self.assertEqual(getattr(self.client, method)(path, headers=self.headers).status_code, 403)

    def config(self, color='black', process='anodized', end='natural', length=800, **changes):
        value = {'colorId': color, 'surfaceProcess': process, 'surfaceCutEnd': end, 'length': length,
                 'finish': 'oxidized' if color == 'natural' else 'powder' if end == 'colored' else 'electrophoretic'}
        value.update(changes)
        return value

    def item(self, config=None):
        return {'product_id': 'p2', 'product_name': '2020 型材', 'product_type': 'PROFILE',
                'quantity': 1, 'unit_price': 10, 'total_price': 10, 'config': config or self.config()}

    def order_payload(self, config=None):
        return {'items': [self.item(config)], 'recipient_name': '客户', 'phone': '13900000901',
                'province': '上海', 'address_detail': '测试地址', 'subtotal': 10, 'shipping_fee': 0, 'total_amount': 10}

    def test_every_seed_sales_cut_and_length_boundary(self):
        with self.app.app_context():
            for row in ProfileColor.query.filter_by(mapping_status='confirmed').all():
                for process in row.allowed_processes:
                    ends = row.allowed_cut_ends[process]
                    limit = row.max_length_mm_by_process[process]
                    for end in ('natural', 'colored'):
                        config = self.config(row.id, process, end, limit)
                        if end in ends:
                            validate_surface_config(config)
                            with self.assertRaises(ValueError):
                                validate_surface_config({**config, 'length': limit + 1})
                        else:
                            with self.assertRaises(ValueError):
                                validate_surface_config(config)
            for invalid in [self.config('red', end='natural'), self.config('pink'),
                            self.config('red', end='colored', finish='electrophoretic'),
                            self.config(aPillarMilling={'enabled': True}),
                            self.config(length=True), self.config(length=float('inf')),
                            self.config(length=None), self.config(length=0), self.config(length=1), self.config(length=20),
                            self.config(length=10**400),
                            self.config('silver', 'water_based', 'natural')]:
                with self.assertRaises(ValueError):
                    validate_surface_config(invalid)
            validate_surface_config(self.config('black', end='colored', aPillarMilling={'enabled': True}))
            validate_surface_config(self.config(length=21))
            legacy = self.config()
            legacy.pop('surfaceCutEnd')
            validate_surface_config(legacy)
            # Untagged historic configurations retain the legacy interpretation.
            validate_surface_config({'colorId': 'pink', 'finish': 'oxidized', 'length': 9999})

    def test_admin_sales_subset_and_length_updates_stay_within_process_capability(self):
        endpoint = '/api/admin/profile-colors/black'
        for invalid in [
            {'allowedCutEndsByProcess': {'anodized': ['natural', 'colored'], 'water_based': ['natural'], 'textured': ['natural']}},
            {'allowedCutEndsByProcess': {'anodized': ['natural', 'colored'], 'water_based': ['colored'], 'textured': ['colored']}},
            {'allowedCutEndsByProcess': {'anodized': [], 'water_based': ['colored'], 'textured': ['natural']}},
            {'maxLengthMmByProcess': {'anodized': 3001, 'water_based': 3000, 'textured': 3000}},
        ]:
            self.assertEqual(self.client.put(endpoint, json=invalid, headers=self.headers).status_code, 400)
        edited = self.client.put(endpoint, headers=self.headers, json={
            'allowedCutEndsByProcess': {'anodized': ['colored'], 'water_based': ['colored'], 'textured': ['natural']},
            'maxLengthMmByProcess': {'anodized': 1200, 'water_based': 3000, 'textured': 3000},
        })
        self.assertEqual(edited.status_code, 200, edited.get_json())
        with self.app.app_context():
            seed_profile_colors()
            row = db.session.get(ProfileColor, 'black')
            self.assertEqual(row.allowed_cut_ends['anodized'], ['colored'])
            self.assertEqual(row.max_length_mm_by_process['anodized'], 1200)
            with self.assertRaises(ValueError): validate_surface_config(self.config())
            with self.assertRaises(ValueError): validate_surface_config(self.config(end='colored', length=1201))

    def test_cart_mutations_validate_before_writes_and_keep_distinct_processes(self):
        add = lambda config: self.client.post('/api/cart/items', headers=self.headers, json=self.item(config))
        first = add(self.config())
        self.assertEqual(first.status_code, 200, first.get_json())
        item_id = first.get_json()['cart']['items'][0]['id']
        original = self.client.get('/api/cart', headers=self.headers).get_json()
        invalid = self.config('red', end='natural')
        self.assertEqual(add(invalid).status_code, 400)
        self.assertEqual(self.client.put('/api/cart/items/'+item_id, headers=self.headers, json={'config': invalid, 'quantity': 4}).status_code, 400)
        self.assertEqual(self.client.put('/api/cart/sync', headers=self.headers, json={'items': [self.item(), self.item(invalid)]}).status_code, 400)
        self.assertEqual(self.client.get('/api/cart', headers=self.headers).get_json(), original)
        # Same product ID with different process cannot merge into the first line.
        self.assertEqual(add(self.config('black', 'water_based', 'colored')).status_code, 200)
        self.assertEqual(add(self.config()).status_code, 200)
        rows = self.client.get('/api/cart', headers=self.headers).get_json()['items']
        self.assertEqual(len(rows), 2)
        self.assertEqual(sorted(row['quantity'] for row in rows), [1, 2])
        self.assertEqual(self.client.delete('/api/admin/profile-colors/black', headers=self.headers).status_code, 200)
        self.assertEqual(add(self.config()).status_code, 400)
        self.assertEqual(self.client.put('/api/cart/items/'+item_id, headers=self.headers, json={'quantity': 3}).status_code, 400)
        self.assertEqual(len(self.client.get('/api/cart', headers=self.headers).get_json()['items']), 2)

    def test_orders_reject_invalid_nested_or_retired_configs_without_mutating_history(self):
        invalid = self.config('sapphire_blue', end='colored', length=1501)
        self.client.post('/api/cart/items', headers=self.headers, json=self.item())
        before = self.client.get('/api/cart', headers=self.headers).get_json()
        response = self.client.post('/api/orders', headers=self.headers, json=self.order_payload(invalid))
        self.assertEqual(response.status_code, 400, response.get_json())
        nested = {'type': 'finished_furniture', 'productionItems': [self.item(), self.item(invalid)]}
        self.assertEqual(self.client.post('/api/orders', headers=self.headers, json=self.order_payload(nested)).status_code, 400)
        self.assertEqual(self.client.get('/api/cart', headers=self.headers).get_json(), before)
        good = self.client.post('/api/orders', headers=self.headers, json=self.order_payload())
        self.assertEqual(good.status_code, 201, good.get_json())
        order = good.get_json()['order']
        endpoint = '/api/orders/' + order['id']
        snapshot = self.client.get(endpoint, headers=self.headers).get_json()
        self.client.delete('/api/admin/profile-colors/black', headers=self.headers)
        with self.app.app_context():
            db.session.get(User, self.user_id).is_admin = False
            db.session.commit()
        self.assertEqual(self.client.get(endpoint, headers=self.headers).get_json(), snapshot)
        response = self.client.put(endpoint, headers=self.headers, json={'items': [self.item()], 'recipient_name': '不应保存'})
        self.assertEqual(response.status_code, 400, response.get_json())
        self.assertEqual(self.client.get(endpoint, headers=self.headers).get_json(), snapshot)
        # Address-only edit preserves an old snapshot; resubmitting retired
        # manufacturing selections does not create a new purchasable item.
        response = self.client.put(endpoint, headers=self.headers, json={'memo': '历史备注'})
        self.assertEqual(response.status_code, 200, response.get_json())
        legacy = {'colorId': 'black', 'finish': 'powder', 'length': 5000}
        self.assertEqual(self.client.post('/api/orders', headers=self.headers, json=self.order_payload(legacy)).status_code, 201)

    def test_disabled_feature_rejects_new_tags_at_every_write_boundary_but_keeps_history(self):
        order = self.client.post('/api/orders', headers=self.headers, json=self.order_payload()).get_json()['order']
        endpoint = '/api/orders/' + order['id']
        cart = self.client.post('/api/cart/items', headers=self.headers, json=self.item()).get_json()['cart']
        item_id = cart['items'][0]['id']
        with self.app.app_context():
            db.session.get(User, self.user_id).is_admin = False
            db.session.commit()
        self.app.config['PROFILE_COLOR_PROCESSES_ENABLED'] = False
        for config in [self.config(), self.config(surfaceProcess='unsupported'),
                       {'surfaceCutEnd': 'natural', 'colorId': 'black', 'finish': 'electrophoretic', 'length': 800},
                       {'productionItems': [self.item()]}]:
            self.assertEqual(self.client.post('/api/cart/items', headers=self.headers, json=self.item(config)).status_code, 400)
            self.assertEqual(self.client.put('/api/cart/sync', headers=self.headers, json={'items': [self.item(config)]}).status_code, 400)
            self.assertEqual(self.client.put('/api/cart/items/'+item_id, headers=self.headers, json={'config': config}).status_code, 400)
            self.assertEqual(self.client.post('/api/orders', headers=self.headers, json=self.order_payload(config)).status_code, 400)
            self.assertEqual(self.client.put(endpoint, headers=self.headers, json={'items': [self.item(config)]}).status_code, 400)
        self.assertEqual(self.client.get(endpoint, headers=self.headers).status_code, 200)
        self.assertEqual(self.client.get('/api/cart', headers=self.headers).get_json(), cart)
        self.assertEqual(self.client.put(endpoint, headers=self.headers, json={'memo': '保留历史制造配置'}).status_code, 200)
        legacy = {'colorId': 'black', 'finish': 'powder', 'length': 800}
        self.assertEqual(self.client.put('/api/cart/sync', headers=self.headers, json={'items': [self.item(legacy)]}).status_code, 200)
        self.assertEqual(self.client.post('/api/orders', headers=self.headers, json=self.order_payload(legacy)).status_code, 201)

    def test_disabled_experiment_has_no_public_or_admin_api(self):
        with tempfile.TemporaryDirectory() as temp, patch.dict(os.environ, {'ENABLE_PROFILE_COLOR_PROCESSES': '0'}):
            app = create_app('testing', instance_path=temp)
            client = app.test_client()
            self.assertEqual(client.get('/api/profiles/color-processes').status_code, 404)
            self.assertEqual(client.get('/api/admin/profile-colors').status_code, 404)
            with app.app_context():
                db.session.remove()
                db.drop_all()


class ProfileColorMigrationTest(unittest.TestCase):
    def test_old_table_migration_is_idempotent_and_upgrades_only_untouched_seeds(self):
        app = Flask(__name__)
        app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
        db.init_app(app)
        with app.app_context():
            db.session.execute(text('''CREATE TABLE profile_colors (
                id VARCHAR(50) PRIMARY KEY, name JSON NOT NULL, hex VARCHAR(7), image_url VARCHAR(500),
                active BOOLEAN NOT NULL, allowed_processes JSON NOT NULL, mapping_status VARCHAR(20),
                sort_order INTEGER, created_at DATETIME, updated_at DATETIME)'''))
            import json
            for row in [c for c in COLOR_SEEDS if c['id'] in ('sapphire_blue', 'red', 'apple_gold')]:
                names = ({**row['name'], 'cn': '店主的红色'} if row['id'] == 'red' else
                         {**row['name'], 'cn': '金色/苹果金'} if row['id'] == 'apple_gold' else row['name'])
                db.session.execute(text('''INSERT INTO profile_colors VALUES
                    (:id, :names, NULL, NULL, 1, '[]', 'pending', :position,
                    '2026-11-28 00:00:00', '2026-11-28 00:00:00')'''),
                    {'id': row['id'], 'names': json.dumps(names), 'position': row['sortOrder']})
            db.session.commit()
            ensure_profile_colors_schema()
            ensure_profile_colors_schema()
            seed_profile_colors()
            self.assertTrue({'allowed_cut_ends', 'max_length_mm_by_process', 'owner_managed'} <= {c['name'] for c in inspect(db.engine).get_columns('profile_colors')})
            self.assertEqual(db.session.get(ProfileColor, 'sapphire_blue').mapping_status, 'confirmed')
            self.assertEqual(db.session.get(ProfileColor, 'red').mapping_status, 'pending')
            self.assertEqual(db.session.get(ProfileColor, 'red').name['cn'], '店主的红色')
            self.assertEqual(db.session.get(ProfileColor, 'apple_gold').name['cn'], next(c['name']['cn'] for c in COLOR_SEEDS if c['id'] == 'apple_gold'))
            db.session.remove()
            db.drop_all()


if __name__ == '__main__':
    unittest.main()
