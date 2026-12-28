import tempfile
import unittest

from app import create_app
from app.models.user import db, User
from app.profile_colors import COLOR_SEEDS, registry_payload
from app.profile_surface_validation import validate_surface_config


class ProfileColorTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.app = create_app('testing', instance_path=self.temp.name)
        self.client = self.app.test_client()
        registered = self.client.post('/api/auth/register', json={
            'username': 'color-owner', 'phone': '13900000901', 'password': 'test-password',
        }).get_json()
        self.user_id = registered['user']['id']
        self.headers = {'Authorization': 'Bearer ' + registered['access_token']}

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()
        self.temp.cleanup()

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
                'province': '上海', 'address_detail': '测试地址', 'subtotal': 10,
                'shipping_method': 'sf_collect', 'shipping_fee': 0, 'total_amount': 10}

    def test_seed_publishes_known_mappings_via_public_endpoints(self):
        for path in ('/api/profiles/color-processes', '/api/profiles/colors'):
            data = self.client.get(path).get_json()
            self.assertTrue(data['enabled'])
            self.assertEqual(len(data['colors']), len(COLOR_SEEDS))
            self.assertEqual(data['legacyColors'], [])
            self.assertEqual(data['retiredColors'], [])
            self.assertEqual({p['id']: p['allowedCutEnds'] for p in data['processes']}, {
                'anodized': ['natural', 'colored'], 'water_based': ['colored'], 'textured': ['natural'],
            })
            self.assertEqual([p['name']['cn'] for p in data['processes']], ['喷砂阳极氧化', '喷砂高定水性漆', '喷涂砂纹'])

    def test_every_seed_sales_cut_and_length_boundary(self):
        with self.app.app_context():
            payload = registry_payload()
            for row in payload['colors']:
                if row.get('mappingStatus') != 'confirmed':
                    continue
                for process in row['allowedProcesses']:
                    ends = row['allowedCutEndsByProcess'][process]
                    limit = row['maxLengthMmByProcess'][process]
                    for end in ('natural', 'colored'):
                        config = self.config(row['id'], process, end, limit)
                        if end in ends:
                            validate_surface_config(config)
                            with self.assertRaises(ValueError):
                                validate_surface_config({**config, 'length': limit + 1})
                        else:
                            with self.assertRaises(ValueError):
                                validate_surface_config(config)
            for invalid in [self.config('red', end='natural'),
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
            validate_surface_config({'colorId': 'pink', 'finish': 'oxidized', 'length': 9999})

    def test_cart_and_order_mutations_validate_surface_configs(self):
        add = lambda config: self.client.post('/api/cart/items', headers=self.headers, json=self.item(config))
        first = add(self.config())
        self.assertEqual(first.status_code, 200, first.get_json())
        item_id = first.get_json()['cart']['items'][0]['id']
        original = self.client.get('/api/cart', headers=self.headers).get_json()
        invalid = self.config('red', end='natural')
        self.assertEqual(add(invalid).status_code, 400)
        self.assertEqual(self.client.put('/api/cart/items/' + item_id, headers=self.headers, json={'config': invalid, 'quantity': 4}).status_code, 400)
        self.assertEqual(self.client.put('/api/cart/sync', headers=self.headers, json={'items': [self.item(), self.item(invalid)]}).status_code, 400)
        self.assertEqual(self.client.get('/api/cart', headers=self.headers).get_json(), original)
        self.assertEqual(add(self.config('black', 'water_based', 'colored')).status_code, 200)
        self.assertEqual(add(self.config()).status_code, 200)
        rows = self.client.get('/api/cart', headers=self.headers).get_json()['items']
        self.assertEqual(len(rows), 2)
        self.assertEqual(sorted(row['quantity'] for row in rows), [1, 2])

        invalid_len = self.config('sapphire_blue', end='colored', length=1501)
        self.assertEqual(self.client.post('/api/orders', headers=self.headers, json=self.order_payload(invalid_len)).status_code, 400)
        nested = {'type': 'finished_furniture', 'productionItems': [self.item(), self.item(invalid_len)]}
        self.assertEqual(self.client.post('/api/orders', headers=self.headers, json=self.order_payload(nested)).status_code, 400)
        good = self.client.post('/api/orders', headers=self.headers, json=self.order_payload())
        self.assertEqual(good.status_code, 201, good.get_json())

    def test_disabled_feature_rejects_new_tags_at_every_write_boundary_but_keeps_history(self):
        order = self.client.post('/api/orders', headers=self.headers, json=self.order_payload()).get_json()['order']
        endpoint = '/api/orders/' + order['id']
        cart = self.client.post('/api/cart/items', headers=self.headers, json=self.item()).get_json()['cart']
        item_id = cart['items'][0]['id']
        self.app.config['PROFILE_COLOR_PROCESSES_ENABLED'] = False
        for config in [self.config(), self.config(surfaceProcess='unsupported'),
                       {'surfaceCutEnd': 'natural', 'colorId': 'black', 'finish': 'electrophoretic', 'length': 800},
                       {'productionItems': [self.item()]}]:
            self.assertEqual(self.client.post('/api/cart/items', headers=self.headers, json=self.item(config)).status_code, 400)
            self.assertEqual(self.client.put('/api/cart/sync', headers=self.headers, json={'items': [self.item(config)]}).status_code, 400)
            self.assertEqual(self.client.put('/api/cart/items/' + item_id, headers=self.headers, json={'config': config}).status_code, 400)
            self.assertEqual(self.client.post('/api/orders', headers=self.headers, json=self.order_payload(config)).status_code, 400)
            self.assertEqual(self.client.put(endpoint, headers=self.headers, json={'items': [self.item(config)]}).status_code, 400)
        self.assertEqual(self.client.get(endpoint, headers=self.headers).status_code, 200)
        self.assertEqual(self.client.put(endpoint, headers=self.headers, json={'memo': '保留历史制造配置'}).status_code, 200)
        legacy = {'colorId': 'black', 'finish': 'powder', 'length': 800}
        self.assertEqual(self.client.put('/api/cart/sync', headers=self.headers, json={'items': [self.item(legacy)]}).status_code, 200)
        self.assertEqual(self.client.post('/api/orders', headers=self.headers, json=self.order_payload(legacy)).status_code, 201)


if __name__ == '__main__':
    unittest.main()
