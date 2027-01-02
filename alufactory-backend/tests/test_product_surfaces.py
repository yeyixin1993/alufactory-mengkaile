import base64
import hashlib
import json
import os
import tempfile
import unittest
from unittest.mock import patch
from app import create_app
from app.models.user import db, User, Order
from app.pegboard_drawings import PegboardDrawing
from app.product_order_db import query_order_snapshots
from app.profile_surface_validation import validate_surface_config, validate_surface_items, ACCESSORIES, accessory_processes
from app.ai_quote import quote_single
from app.ai_order import cart_configuration, apply_configuration
from app.ai_advice import surface_process_advice


class ProductSurfacesTest(unittest.TestCase):
    @staticmethod
    def drawing(index, **spec):
        # Transport-level test fixtures with AC1015 section sentinel and PDF trailer.
        dwg = b'AC1015' + bytes(15) + (6).to_bytes(4, 'little') + bytes(56)
        dwg += bytes.fromhex('95a04e2899821ae55e41e05f9d3a4d00') + bytes(1024)
        pdf = b'%PDF-1.4\nstartxref\n0\n%%EOF'
        return dict(item_index=index, production_index=None, confirmed=True, quantity=1,
                    dwg_base64=base64.b64encode(dwg).decode(), pdf_base64=base64.b64encode(pdf).decode(),
                    spec={**dict(material='aluminum', width=500, height=400, thickness=2, pattern='ikea',
                                 pitch=40, diameter=6, mount={'type': 'through', 'offset': 100}), **spec})

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        with patch.dict(os.environ, {'ENABLE_PROFILE_COLOR_PROCESSES':'1'}):
            self.app = create_app('testing', instance_path=self.temp.name)
        self.client = self.app.test_client()
        r=self.client.post('/api/auth/register',json={'username':'surface-test','phone':'13900000852','password':'test-password'}).get_json()
        self.headers={'Authorization':'Bearer '+r['access_token']}
        self.ctx=self.app.app_context(); self.ctx.push()

    def tearDown(self):
        db.session.remove(); db.drop_all(); self.ctx.pop(); self.temp.cleanup()

    def board(self, **updates):
        return dict(dict(colorId='red',surfaceProcess='anodized',width=1500,height=1200,thickness=2),**updates)

    def frame(self, **updates):
        return dict(dict(frameType='aluminum',colorId='black',surfaceProcess='anodized',surfaceCutEnd='natural',width=3000,height=1000,innerWidth=3000,innerHeight=1000),**updates)

    def item(self, pid, config):
        types={'p1':'PEGBOARD','p2':'PROFILE','p4':'FRAME','p5':'ALUMINUM_PLATE','p6':'MARINE_BOARD','accessory':'ACCESSORY'}
        return dict(product_id=pid,product_type=types.get(pid,'PROFILE'),product_name='测试商品',quantity=1,unit_price=100,total_price=100,config=config)

    def test_pink_apple_gold_and_lime_gold_tees(self):
        for color_id in ('pink', 'apple_gold', 'lime_gold'):
            for series in ('1515','2020','3030'):
                row = next(r for r in ACCESSORIES if r['code'] == 9 and str(r['series']) == series)
                config = self.accessory([row], 'water_based')
                config['colorId'] = config['lines'][0]['colorId'] = color_id
                validate_surface_items([self.item('accessory', config)])

    def accessory(self, rows, process='anodized'):
        return {'type':'profile_accessory','colorMode':'colored','colorId':'black','surfaceProcess':process,
                'lines':[{'id':r['key'],'catalogKey':r['key'],'code':r['code'],'series':r['series'],'quantity':1,'surfaceProcess':process,'colorId':'black'} for r in rows]}

    def test_boards_validate_both_anodized_axes_and_existing_size_limits(self):
        for pid in ('p1','p5'):
            validate_surface_config(self.board(),product_id=pid)
            for updates in ({'width':1501},{'height':1501},{'surfaceProcess':'textured'},{'surfaceCutEnd':'colored'}, {'width':float('inf')}, {'height':True}):
                with self.subTest(pid=pid,updates=updates),self.assertRaises(ValueError):
                    validate_surface_config(self.board(**updates),product_id=pid)
            validate_surface_config(self.board(surfaceProcess='water_based',width=3000,height=1500),product_id=pid)
            with self.assertRaises(ValueError): validate_surface_config(self.board(surfaceProcess='water_based',width=3001),product_id=pid)
            validate_surface_config(self.board(colorId='black',width=2000),product_id=pid)

    def test_wood_natural_unpainted_and_frame_subtype_rules(self):
        validate_surface_config({'colorId':'wood_natural','width':2440,'height':1220},product_id='p6')
        validate_surface_config(self.board(colorId='cream_white',surfaceProcess='water_based',width=2440,height=1220),product_id='p6')
        for config in (self.board(surfaceProcess='anodized'),self.board(colorId='wood_natural',surfaceProcess='water_based'),self.board(surfaceProcess='water_based',surfaceCutEnd='colored')):
            with self.assertRaises(ValueError):validate_surface_config(config,product_id='p6')
        validate_surface_config(self.frame(),product_id='p4')
        with self.assertRaises(ValueError):validate_surface_config(self.frame(colorId='red',surfaceCutEnd='colored'),product_id='p4')
        validate_surface_config({'frameType':'wood',**self.board(surfaceProcess='water_based')},product_id='p4')
        for frame_type in ('wood','alu_wood'):
            with self.assertRaises(ValueError):validate_surface_config(self.frame(frameType=frame_type),product_id='p4')
        for panel in ('plate', 'pegboard'):
            validate_surface_config(self.board(doorPanelType=panel, surfaceProcess='water_based', width=1500, height=3000), product_id='p3')
            with self.assertRaises(ValueError):
                validate_surface_config(self.board(doorPanelType=panel, surfaceProcess='water_based', width=1501, height=3000), product_id='p3')

    def test_marine_pegboards_use_wood_surface_and_stock_limits(self):
        natural = dict(boardMaterial='marine', width=2440, height=1220, colorId='wood_natural', thickness=12)
        paint = dict(natural, width=1220, height=2440, colorId='red', surfaceProcess='water_based', thickness=18)
        validate_surface_items([self.item('p1', config) for config in
                                (natural, paint, dict(natural, thickness=5), dict(paint, thickness=5))])
        for config in (dict(natural, width=2441), dict(natural, thickness=6), dict(paint, width=1221),
                       dict(paint, thickness=2), dict(paint, surfaceProcess='anodized', height=1200),
                       dict(paint, colorId='wood_natural'), dict(paint, boardMaterial='aluminum')):
            with self.subTest(config=config), self.assertRaises(ValueError):
                validate_surface_items([self.item('p1', config)])
        with self.assertRaises(ValueError):
            validate_surface_items([dict(self.item('p1', natural), product_type='MARINE_BOARD')])

    def test_5mm_wood_pegboard_drawings_match_the_confirmed_order(self):
        wood = dict(width=440, height=2280, colorId='wood_natural', thickness=5, marineSpecId='marine_bbb_uv_film')
        configs = [dict(wood, boardMaterial='marine', pegHolePattern=pattern) for pattern in ('round', 'ikea')]
        drawings = [self.drawing(i, width=440, height=2280, material='marine', thickness=5,
                                 pattern=cfg['pegHolePattern'], pitch=100 if i == 0 else 40,
                                 diameter=15, mount={'type': 'panel'}) for i, cfg in enumerate(configs)]
        order = dict(items=[self.item('p1', cfg) for cfg in configs] + [self.item('p6', wood)],
                     recipient_name='客户', phone='13900000852', province='上海', address_detail='测试',
                     subtotal=300, shipping_method='sf_collect', shipping_fee=0, total_amount=300, pegboard_drawings=drawings)
        drawings[0]['spec']['thickness'] = 12
        self.assertEqual(self.client.post('/api/orders', headers=self.headers, json=order).status_code, 400)
        self.assertEqual(PegboardDrawing.query.count(), 0)
        drawings[0]['spec']['thickness'] = 5
        response = self.client.post('/api/orders', headers=self.headers, json=order)
        self.assertEqual(response.status_code, 201, response.get_json())
        self.assertCountEqual([row.spec for row in PegboardDrawing.query.all()], [d['spec'] for d in drawings])
        for category, count in [('pegboard', 2), ('marine_board', 1)]:
            rows, total = query_order_snapshots(self.temp.name, category_code=category)
            self.assertEqual(total, count)
            self.assertTrue(all(json.loads(row['item_config'])['thickness'] == 5 for row in rows))

    def test_unpainted_pegboard_cart_and_order_keep_distinct_patterns(self):
        board = dict(boardMaterial='marine', width=500, height=400, colorId='wood_natural', colorName='原色',
                     thickness=12, marineSpecId='marine_bbb_plain', unitRate=236)
        configs = [dict(board, pegHolePattern='round', pegHoleDiameter=15, pegHolePitch=100),
                   dict(board, pegHolePattern='square', pegHolePitch=38),
                   dict(board, pegHolePattern='ikea', pegHolePitch=40)]
        items = [dict(self.item('p1', config), product_name='海洋板洞洞板', unit_price=47.2, total_price=47.2)
                 for config in configs]
        for item in items + [items[0]]:
            response = self.client.post('/api/cart/items', headers=self.headers, json=item)
            self.assertEqual(response.status_code, 200, response.get_json())
        cart = self.client.get('/api/cart', headers=self.headers).get_json()
        self.assertEqual(len(cart['items']), 3)
        self.assertEqual({row['config']['pegHolePattern']: row['quantity'] for row in cart['items']},
                         {'round': 2, 'square': 1, 'ikea': 1})
        order = dict(items=items, recipient_name='客户', phone='13900000852', province='上海',
                     address_detail='测试', subtotal=141.6, shipping_method='sf_collect', shipping_fee=0, total_amount=141.6)
        order['pegboard_drawings'] = [
            self.drawing(i, material='marine', thickness=12, pattern=cfg['pegHolePattern'],
                         pitch=cfg['pegHolePitch'], diameter=15, mount={'type': 'panel'})
            for i, cfg in enumerate(configs)
        ]
        response = self.client.post('/api/orders', headers=self.headers, json=order)
        self.assertEqual(response.status_code, 201, response.get_json())
        rows, total = query_order_snapshots(self.temp.name, category_code='pegboard')
        self.assertEqual(total, 3)
        self.assertCountEqual([json.loads(row['item_config']) for row in rows], configs)
        self.assertEqual({row['item_color'] for row in rows}, {'原色'})
        self.assertEqual(len({row['item_sketch_svg'] for row in rows}), 3)
        User.query.one().is_admin = True
        db.session.commit()
        snapshots = self.client.get('/api/admin/product-orders?category=pegboard', headers=self.headers).json['orders']
        self.assertEqual(len(snapshots), 3)
        for row in snapshots:
            drawing, = row['pegboard_drawings']
            self.assertEqual(drawing['item_id'], row['item_id'])
            self.assertEqual(drawing['spec']['pattern'], configs[drawing['item_index']]['pegHolePattern'])
            self.assertNotIn('dwg_base64', row)
            self.assertNotIn('pdf_base64', row)

    def test_pegboard_drawings_are_atomic_private_and_replaceable(self):
        cfg = dict(width=500, height=400, thickness=2)
        item = self.item('p1', cfg)
        order = dict(items=[item], recipient_name='客户', phone='13900000852', province='上海',
                     address_detail='测试', total_amount=100)
        upload = self.drawing(0)
        url = '/api/orders'
        for bad in [[], [dict(upload, confirmed=False)], [self.drawing(0, width=501)],
                    [self.drawing(0, mount={'type': 'none'})],
                    [dict(upload, dwg_base64='')], [dict(upload, pdf_base64=None)],
                    [dict(upload, pdf_base64='invalid!')], [dict(upload, dwg_base64=upload['pdf_base64'])],
                    [dict(upload, pdf_base64=upload['dwg_base64'])],
                    [dict(upload, quantity=2)], [dict(upload, item_index=1)]]:
            response = self.client.post(url, headers=self.headers, json=dict(order, pegboard_drawings=bad))
            self.assertEqual(response.status_code, 400, response.get_json())
        self.assertEqual(Order.query.count(), 0)
        self.assertEqual(PegboardDrawing.query.count(), 0)
        response = self.client.post(url, headers=self.headers, json=dict(order, pegboard_drawings=[upload]))
        self.assertEqual(response.status_code, 201, response.get_json())
        order_id = response.json['order']['id']
        order_url = f'{url}/{order_id}'
        self.assertNotIn('base64', str(db.session.get(Order, order_id).order_json))
        original = PegboardDrawing.query.one().id
        self.assertEqual(self.client.put(order_url, headers=self.headers, json={'memo': '更新'}).status_code, 200)
        self.assertEqual(self.client.put(order_url, headers=self.headers, json=order).status_code, 400)
        self.assertEqual(PegboardDrawing.query.one().id, original)
        nested = dict(product={'id': 'p1', 'type': 'PEGBOARD'}, config=cfg, quantity=1)
        parent = dict(item, product_id='p8', product_type='WARDROBE', quantity=2, total_price=200, config={'productionItems': [nested]})
        repeated = dict(item_index=1, production_index=0, confirmed=True, quantity=2, spec=upload['spec'], drawing_index=0)
        replacement = dict(order, items=[dict(item, quantity=2, total_price=200), parent],
                           subtotal=400, total_amount=400,
                           pegboard_drawings=[dict(upload, quantity=2), repeated])
        for bad in [dict(repeated, drawing_index=1), dict(repeated, quantity=1),
                    dict(repeated, production_index=None), dict(repeated, dwg_base64=upload['dwg_base64'])]:
            update = dict(replacement, pegboard_drawings=[dict(upload, quantity=2), bad])
            self.assertEqual(self.client.put(order_url, headers=self.headers, json=update).status_code, 400)
        mismatch = dict(replacement, items=[dict(item, quantity=2, total_price=200, config=dict(cfg, colorName='黑色')), parent])
        self.assertEqual(self.client.put(order_url, headers=self.headers, json=mismatch).status_code, 400)
        self.assertEqual(PegboardDrawing.query.one().id, original)
        self.assertEqual(self.client.get(order_url, headers=self.headers).json['items'], response.json['order']['items'])
        response = self.client.put(order_url, headers=self.headers, json=replacement)
        self.assertEqual(response.status_code, 200, response.get_json())
        pair = PegboardDrawing.query.one()
        self.assertNotEqual(original, pair.id)
        self.assertEqual(len(pair.bindings), 2)
        download = f'/api/admin/orders/{order_id}/pegboard-drawings/{pair.id}'
        self.assertEqual(self.client.get(download + '/pdf').status_code, 401)
        self.assertEqual(self.client.get(download + '/dwg', headers=self.headers).status_code, 403)
        User.query.one().is_admin = True
        db.session.commit()
        summary = self.client.get('/api/admin/orders', headers=self.headers).json['orders'][0]
        self.assertEqual(len(summary['pegboard_drawings']), 2)
        self.assertNotIn('base64', str(summary))
        snapshots = self.client.get('/api/admin/product-orders?category=pegboard', headers=self.headers).json['orders']
        self.assertEqual(len(snapshots[0]['pegboard_drawings']), 1)
        self.assertEqual(snapshots[0]['pegboard_drawings'][0]['id'], pair.id)
        for ext in ('dwg', 'pdf'):
            file = self.client.get(download + '/' + ext, headers=self.headers)
            self.assertEqual(file.data, base64.b64decode(upload[ext + '_base64']))
            self.assertEqual(file.get_etag(), (hashlib.sha256(file.data).hexdigest(), False))
            self.assertTrue(file.cache_control.no_store)
            self.assertIn('attachment', file.headers['Content-Disposition'])
        self.assertEqual(self.client.get(download.replace(pair.id, original) + '/dwg', headers=self.headers).status_code, 404)
        self.assertEqual(self.client.get(download + '/unknown', headers=self.headers).status_code, 404)
        self.assertEqual(self.client.get(download.replace(order_id, 'another') + '/dwg', headers=self.headers).status_code, 404)
        self.assertEqual(self.client.delete(order_url, headers=self.headers).status_code, 200)
        self.assertEqual(PegboardDrawing.query.count(), 0)

    def test_legacy_pegboard_and_admin_editing_own_draft(self):
        cfg = dict(width=440, height=2280, boardMaterial='marine', thickness=12,
                   pegHolePattern='round', pegHoleDiameter=13.5, pegHolePitch=80)
        drawing = self.drawing(0, width=440, height=2280, material='marine', thickness=12,
                               pattern='round', diameter=13.5, pitch=80, mount={'type': 'panel'})
        payload = dict(items=[self.item('p1', cfg)], pegboard_drawings=[drawing],
                       recipient_name='客户', phone='13900000852', province='上海',
                       address_detail='测试', shipping_method='sf_collect', total_amount=100)
        created = self.client.post('/api/orders', headers=self.headers, json=payload)
        self.assertEqual(created.status_code, 201, created.get_json())
        url = '/api/orders/' + created.json['order']['id']
        # Orders placed before drawing storage was introduced have no pair.
        db.session.delete(PegboardDrawing.query.one())
        db.session.commit()
        self.assertEqual(self.client.put(url, headers=self.headers, json={'memo': '历史单'}).status_code, 200)
        User.query.one().is_admin = True
        db.session.commit()
        summary = self.client.get('/api/admin/orders', headers=self.headers).json['orders'][0]
        self.assertEqual(summary['pegboard_drawings'], [])
        self.assertEqual(self.client.put(url, headers=self.headers, json={'status': 'pending'}).status_code, 200)
        self.assertEqual(self.client.put(url, headers=self.headers, json={'pegboard_drawings': [drawing]}).status_code, 400)
        self.assertEqual(self.client.put(url, headers=self.headers, json={'items': payload['items']}).status_code, 400)
        saved = self.client.put(url, headers=self.headers, json=payload)
        self.assertEqual(saved.status_code, 200, saved.get_json())
        self.assertEqual(PegboardDrawing.query.one().spec, drawing['spec'])
        plain = self.item('p6', dict(width=440, height=2280, thickness=12))
        other = self.client.post('/api/auth/register', json={
            'username': 'other-admin', 'phone': '13900000853', 'password': 'test-password',
        }).json
        db.session.get(User, other['user']['id']).is_admin = True
        db.session.commit()
        other_headers = {'Authorization': 'Bearer ' + other['access_token']}
        self.assertEqual(self.client.put(url, headers=other_headers, json={'items': [plain]}).status_code, 403)
        self.assertEqual(PegboardDrawing.query.count(), 1)
        edited = self.client.put(url, headers=self.headers, json={'items': [plain]})
        self.assertEqual(edited.status_code, 200, edited.get_json())
        self.assertEqual(edited.json['order']['items'][0]['product_id'], 'p6')
        self.assertEqual(PegboardDrawing.query.count(), 0)
        self.assertEqual(self.client.put(url, headers=self.headers, json={'status': 'confirmed'}).status_code, 200)
        self.assertEqual(self.client.put(url, headers=self.headers, json=payload).status_code, 400)

    def test_pegboard_door_drawings_use_face_thickness_and_nested_quantity(self):
        cfg = dict(width=500, height=400, thickness=18, boardMaterial='aluminum', cabinetDoor=True,
                   doorMaterial='pegboard', materialThicknessMm=2, pegHoleDiameter=None)
        nested = dict(product={'id': 'p3', 'type': 'CABINET_DOOR'}, quantity=3,
                      config=dict(width=500, height=400, thickness=18, boardMaterial='iron',
                                  doorPanelType='pegboard', panelThickness=1,
                                  pegHolePattern='round', pegHolePitch=None))
        parent = dict(self.item('p8', {'productionItems': [nested]}), product_type='WARDROBE', quantity=2, total_price=200)
        door_drawing = self.drawing(0, mount={'type': 'none'})
        metal = dict(self.drawing(1, material='iron', thickness=1, pattern='round', pitch=25, mount={'type': 'none'}),
                     production_index=0, quantity=6)
        order = dict(items=[self.item('p1', cfg), parent], recipient_name='客户', phone='13900000852',
                     province='上海', address_detail='测试', shipping_method='sf_collect', subtotal=300, total_amount=300)
        for drawings in [[self.drawing(0, thickness=18, mount={'type': 'none'}), metal], [door_drawing, dict(metal, quantity=3)],
                         [self.drawing(0, mount={'type': 'side'}), metal]]:
            response = self.client.post('/api/orders', headers=self.headers, json=dict(order, pegboard_drawings=drawings))
            self.assertEqual(response.status_code, 400, response.get_json())
        order['pegboard_drawings'] = [door_drawing, metal]
        response = self.client.post('/api/orders', headers=self.headers, json=order)
        self.assertEqual(response.status_code, 201, response.get_json())
        self.assertCountEqual([(pair.spec['thickness'], pair.quantity) for pair in PegboardDrawing.query.all()],
                              [(2, 1), (1, 6)])

    def test_accessory_exceptions_come_from_catalog_not_client_tags(self):
        checked=set()
        for row in ACCESSORIES:
            if row.get('naturalOnly'):continue
            boundary=(row['code'],row['series'])
            if boundary in checked:continue
            checked.add(boundary)
            config=self.accessory([row])
            if 'anodized' in accessory_processes(row):
                validate_surface_config(config,product_id='accessory')
            else:
                with self.assertRaises(ValueError):validate_surface_config(config,product_id='accessory')
            validate_surface_config(self.accessory([row],'water_based'),product_id='accessory')
            with self.assertRaises(ValueError):validate_surface_config(self.accessory([row],'textured'),product_id='accessory')
        self.assertTrue(any(code==9 and series=='1515' for code,series in checked))
        one=next(a for a in ACCESSORIES if a['code']==1)
        two=next(a for a in ACCESSORIES if a['code']==2)
        with self.assertRaises(ValueError):validate_surface_config(self.accessory([one,two]),product_id='accessory')
        validate_surface_config(self.accessory([one,two],'water_based'),product_id='accessory')

    def test_natural_only_hardware_never_claims_paint_and_unknown_rows_fail_closed(self):
        two=next(a for a in ACCESSORIES if a['code']==2)
        natural=next(a for a in ACCESSORIES if a.get('naturalOnly'))
        mixed=self.accessory([two]); mixed['lines'].append({'id':natural['key'],'code':natural['code']})
        validate_surface_config(mixed,product_id='accessory')
        for changes in ({'surfaceProcess':'water_based'},{'colorId':'red'}):
            bad={**mixed,'lines':[mixed['lines'][0],{**mixed['lines'][1],**changes}]}
            with self.assertRaises(ValueError):validate_surface_config(bad,product_id='accessory')
        bad=self.accessory([two]);bad['lines'][0]['catalogKey']='unknown';bad['lines'][0]['id']='unknown'
        with self.assertRaises(ValueError):validate_surface_config(bad,product_id='accessory')
        bad=self.accessory([two]);bad['lines'][0]['code']=80
        with self.assertRaises(ValueError):validate_surface_config(bad,product_id='accessory')

    def test_designer_accessory_identity_preserves_series_and_coating(self):
        base = {'type':'profile_accessory','colorMode':'colored','colorId':'black','surfaceProcess':'anodized'}
        line = {'id':'9','code':9,'imageKey':'9','series':'1515','surfaceProcess':'anodized','colorId':'black'}
        validate_surface_config({**base,'lines':[line]},product_id='accessory')
        with self.assertRaises(ValueError):
            validate_surface_config({**base,'lines':[{**line,'series':'2020'}]},product_id='accessory')
        with self.assertRaises(ValueError):
            validate_surface_config({**base,'lines':[{**line,'series':None}]},product_id='accessory')
        cap = {**line, 'id': 'diy-profile-end-cap', 'code': 0, 'imageKey': '', 'surfaceProcess': 'water_based'}
        validate_surface_config({**base, 'surfaceProcess': 'water_based', 'lines': [cap]}, product_id='accessory')
        with self.assertRaises(ValueError):
            validate_surface_config({**base, 'lines': [{**cap, 'surfaceProcess': 'anodized'}]}, product_id='accessory')

    def test_designer_shelf_support_surfaces_in_finished_furniture(self):
        for key, series, parent in [
            ('diy-shelf-support', '2020', 'p7'),
            ('diy-12mm-board-shelf-support', '2020', 'p8'),
            ('diy-18mm-board-shelf-support', '3030', 'p8'),
        ]:
            row = dict(key=key, code=0, series=series)
            for process in ('anodized', 'water_based', 'textured'):
                with self.subTest(key=key, process=process):
                    config = self.accessory([row], process)
                    del config['lines'][0]['catalogKey']
                    config.update(accessoryWidthMm=12, accessoryHeightMm=2, accessoryLengthMm=400)
                    furniture = {'productionItems': [self.item('accessory', config)]}
                    if process == 'textured':
                        with self.assertRaises(ValueError):
                            validate_surface_config(furniture, product_id=parent)
                        continue
                    validate_surface_config(furniture, product_id=parent)
                    if process == 'anodized':
                        config['colorId'] = config['lines'][0]['colorId'] = 'orange'
                        config['accessoryLengthMm'] = 1500
                        validate_surface_config(furniture, product_id=parent)
                        config['accessoryLengthMm'] = 1501
                        with self.assertRaisesRegex(ValueError, '阳极氧化长度上限'):
                            validate_surface_config(furniture, product_id=parent)

    def test_designer_painted_order_screws_and_no3_brackets_with_unpainted_kits(self):
        catalog = {row['key']: row for row in ACCESSORIES}
        for series, thread, length, head, suffix in [
            ('2020', 'M6', 30, 'socket_cylinder', 'cap'),
            ('2020', 'M6', 20, 'button_socket', 'btn'),
            ('2020', 'M6', 8, 'flat_socket', 'cs'),
            ('3030', 'M8', 45, 'socket_cylinder', 'cap'),
            ('3030', 'M8', 20, 'button_socket', 'btn'),
        ]:
            row = catalog[f'10_{series}_{thread.lower()}x{length}_{suffix}::{series}']
            config = dict(self.accessory([row], 'water_based'), profileSize=series,
                          screwHead=head, screwThreadSize=thread, screwLengthMm=length)
            validate_surface_config(config, product_id='accessory')
        for series, bolt, nut in [('2020', 'm5x10_cap', 'm5_tnut'), ('3030', 'm6x12_cap', 'm6_tnut')]:
            for process in ['water_based', 'anodized']:
                config = self.accessory([catalog[f'3::{series}']], process)
                bolt_key = catalog[f'10_{series}_{bolt}::{series}']['key']
                nut_key = catalog[f'10_{series}_{nut}::{series}']['key']
                # Exterior kit screw follows bracket color via water-based paint; hidden T-nut stays unpainted 304
                config['lines'].append(dict(id=bolt_key, catalogKey=bolt_key, code=10, series=series,
                                            kitRole='screw', surfaceProcess='water_based', colorId='black', quantity=2))
                config['lines'].append(dict(id=nut_key, catalogKey=nut_key, code=10, series=series,
                                            kitRole='nut', quantity=2))
                validate_surface_config(config, product_id='accessory')
                # Custom overridden kit screw color (e.g. red screw on black bracket) is also valid
                custom_screw = dict(config, lines=[
                    config['lines'][0],
                    dict(config['lines'][1], colorId='red'),
                    config['lines'][2],
                ])
                validate_surface_config(custom_screw, product_id='accessory')
                # Hidden T-nut and self-tapping wood screw must never accept paint
                with self.assertRaises(ValueError):
                    validate_surface_config(dict(config, lines=[
                        config['lines'][0], config['lines'][1],
                        dict(config['lines'][2], surfaceProcess='water_based', colorId='black'),
                    ]), product_id='accessory')
        for hidden_key in ['10_1515_m4_tnut::1515', '10_2020_m5_tnut::2020', '10_3030_m6_tnut::3030', '10_2020_m5x12_st::2020']:
            with self.assertRaises(ValueError):
                validate_surface_config(self.accessory([catalog[hidden_key]], 'water_based'), product_id='accessory')

    def test_designer_screw_families_accept_paint_without_exposing_internal_skus(self):
        public_keys = {row['key'] for row in ACCESSORIES}
        for series, thread in [('1515', 'M4'), ('2020', 'M6'), ('3030', 'M8'), ('4040', 'M8')]:
            for head, suffix in [('socket_cylinder', 'cap'), ('button_socket', 'btn'), ('flat_socket', 'cs')]:
                key = f'10_{series}_{thread.lower()}_{suffix}::{series}'
                with self.subTest(key=key):
                    self.assertNotIn(key, public_keys)
                    row = dict(key=key, code=10, series=series)
                    config = dict(self.accessory([row], 'water_based'), profileSize=series,
                                  screwHead=head, screwThreadSize=thread, screwLengthMm=33)
                    validate_surface_config(config, product_id='accessory')
                    del config['lines'][0]['catalogKey']
                    nested = dict(product={'id': 'accessory', 'type': 'ACCESSORY'}, config=config)
                    validate_surface_config({'productionItems': [nested]}, product_id='p8')

    def test_designer_screw_paint_cart_and_order_require_matching_identity(self):
        row = dict(key='10_4040_m8_btn::4040', code=10, series='4040')
        config = dict(self.accessory([row], 'water_based'), profileSize='4040',
                      screwHead='button_socket', screwThreadSize='M8', screwLengthMm=29)
        line, = config['lines']
        for patch in [dict(series='1515'), dict(code=2), dict(colorId='red'), dict(id='3::4040'),
                      dict(catalogKey='10_4040_m4_btn::4040'), dict(catalogKey='10_4040_m8_bad::4040'),
                      dict(catalogKey='10_3030_m8x20_btn::3030')]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                validate_surface_config(dict(config, lines=[dict(line, **patch)]), product_id='accessory')
        for patch in [dict(profileSize='3030'), dict(screwHead='flat_socket'), dict(screwThreadSize='M6'),
                      dict(screwLengthMm=0), dict(screwLengthMm=True)]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                validate_surface_config(dict(config, **patch), product_id='accessory')
        for process in ['anodized', 'textured']:
            bad = dict(config, surfaceProcess=process, lines=[dict(line, surfaceProcess=process)])
            with self.subTest(process=process), self.assertRaises(ValueError):
                validate_surface_config(bad, product_id='accessory')
        item = dict(self.item('accessory', config), unit_price=2, total_price=2)
        added = self.client.post('/api/cart/items', headers=self.headers, json=item)
        self.assertEqual(added.status_code, 200, added.get_json())
        self.assertEqual(added.json['cart']['items'][0]['config'], config)
        order = dict(items=[item], recipient_name='客户', phone='13900000852', province='上海',
                     address_detail='测试', subtotal=2, shipping_method='sf_collect', shipping_fee=0, total_amount=2)
        saved = self.client.post('/api/orders', headers=self.headers, json=order)
        self.assertEqual(saved.status_code, 201, saved.get_json())
        self.assertEqual(saved.json['order']['items'][0]['config'], config)

    def test_product_identity_and_nested_items_cannot_bypass_limits(self):
        bad=self.item('p5',self.board(width=2000));bad['config']['category']='marine_board'
        with self.assertRaises(ValueError):validate_surface_items([bad])
        for spoof in ({'product_id':'missing'},{'product_type':'MARINE_BOARD'}):
            with self.assertRaises(ValueError):validate_surface_items([{**self.item('p5',self.board()),**spoof}])
        with self.assertRaises(ValueError):validate_surface_items([self.item('p5',{**self.board(),'variantId':'2020'})])
        nested={'product_id':'p7','config':{'productionItems':[{'product':{'id':'p5','type':'ALUMINUM_PLATE'},'config':self.board()}]}}
        validate_surface_items([nested])
        nested['config']['productionItems'][0]['config']['width']=2000
        with self.assertRaises(ValueError):validate_surface_items([nested])

    def test_api_add_update_sync_and_orders_enforce_product_rules_atomically(self):
        good=self.item('p5',self.board(surfaceProcess='water_based',width=2000))
        self.assertEqual(self.client.post('/api/cart/items',headers=self.headers,json=good).status_code,200)
        cart=self.client.get('/api/cart',headers=self.headers).get_json(); item_id=cart['items'][0]['id']
        invalid=self.item('p5',self.board(width=2000))
        self.assertEqual(self.client.post('/api/cart/items',headers=self.headers,json=invalid).status_code,400)
        self.assertEqual(self.client.put('/api/cart/items/'+item_id,headers=self.headers,json={'config':invalid['config']}).status_code,400)
        self.assertEqual(self.client.put('/api/cart/sync',headers=self.headers,json={'items':[good,invalid]}).status_code,400)
        self.assertEqual(self.client.get('/api/cart',headers=self.headers).get_json(),cart)
        order={'items':[invalid],'recipient_name':'客户','phone':'13900000852','province':'上海','address_detail':'测试','subtotal':100,'shipping_fee':0,'total_amount':100}
        self.assertEqual(self.client.post('/api/orders',headers=self.headers,json=order).status_code,400)
        order['items']=[good]
        response=self.client.post('/api/orders',headers=self.headers,json=order)
        self.assertEqual(response.status_code,201,response.get_json())
        order_id=response.get_json()['order']['id']
        self.assertEqual(self.client.put('/api/orders/'+order_id,headers=self.headers,json={'items':[invalid]}).status_code,400)

    def test_ai_quotes_cart_snapshots_and_prices_share_product_rules(self):
        plate={'product':'aluminum_plate','color':'sapphire_blue','surfaceProcess':'water_based','width':2000,'height':1000,'thickness':2,'quantity':1}
        reply,q=quote_single(plate,'standard');self.assertIsNotNone(q,reply)
        self.assertEqual(q['unit_price'],1400)
        config=cart_configuration(plate,'standard')['config']
        self.assertEqual(config['surfaceProcess'],'water_based');self.assertEqual(config['colorNames']['cn'],'宝石蓝')
        with self.assertRaises(ValueError):cart_configuration({**plate,'surfaceProcess':'anodized'},'standard')
        marine={**plate,'product':'marine_board','color':'cream_white','width':1000,'height':600,'thickness':18,'marine_spec':'marine_bbb_plain'}
        cfg=cart_configuration(marine,'standard')['config'];self.assertEqual(cfg['surfaceProcessName'],'水性漆')
        natural={**marine,'color':'natural'};natural.pop('surfaceProcess')
        self.assertNotIn('surfaceProcess',cart_configuration(natural,'standard')['config'])
        peg = dict(marine, product='pegboard', boardMaterial='marine', thickness=5, pegHolePattern='round')
        cfg = cart_configuration(peg, 'vip_plus')['config']
        self.assertEqual(cfg['surfaceProcessName'], '水性漆')
        self.assertEqual(cfg['unitPrice'], 154)
        self.assertEqual(cfg['pegDrillingRate'], 100)
        self.assertEqual(cfg['pegHoleDiameter'], 15)
        self.assertEqual(cfg['pegHolePitch'], 100)
        self.assertEqual(apply_configuration(peg, cfg, 1)['surfaceProcess'], 'water_based')
        with self.assertRaises(ValueError):
            cart_configuration(dict(peg, surfaceProcess='anodized'), 'standard')
        frame={'product':'frame','frame_type':'aluminum','color':'black','surfaceProcess':'anodized','surfaceCutEnd':'natural','inner_width':2000,'inner_height':1000,'quantity':1}
        cfg=cart_configuration(frame,'standard')['config'];self.assertEqual(cfg['surfaceCutEnd'],'natural')
        self.assertEqual(quote_single(frame,'standard')[1]['unit_price'],300)
        self.assertEqual(apply_configuration(frame,cfg,1)['surfaceProcess'],'anodized')
        with self.assertRaises(ValueError):cart_configuration({**frame,'color':'red','surfaceCutEnd':'colored'},'standard')

    def test_ai_accessory_quote_and_knowledge_match_exceptions(self):
        two=next(a for a in ACCESSORIES if a['code']==2)
        row={'product':'accessory','accessory_key':two['key'],'color':'black','surfaceProcess':'anodized','quantity':2}
        cfg=cart_configuration(row,'standard')['config'];self.assertEqual(cfg['lines'][0]['surfaceProcess'],'anodized')
        one=next(a for a in ACCESSORIES if a['code']==1)
        with self.assertRaises(ValueError):cart_configuration({**row,'accessory_key':one['key']},'standard')
        answer=surface_process_advice('配件可以阳极氧化吗')['answer'];self.assertIn('9号1515',answer);self.assertIn('不支持砂纹',answer)
        self.assertIn('1500mm',surface_process_advice('宝石蓝铝板阳极氧化尺寸')['answer'])
        wood=surface_process_advice('海洋板奶白水性漆工艺')['answer'];self.assertIn('原木本色',wood);self.assertNotIn('喷砂',wood)
        self.assertIn('不提供',surface_process_advice('铝木框工艺是什么')['answer'])

if __name__=='__main__':unittest.main()
