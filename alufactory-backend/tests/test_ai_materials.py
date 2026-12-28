import unittest
from app.ai_quote import quote_profile, normalize_extracted_spec, CATALOG
from app.ai_review import build_review

class MaterialQuoteTests(unittest.TestCase):
    def quote(self, product, membership='standard', **kwargs):
        return quote_profile({'product':product, **kwargs}, membership)

    def test_missing_board_fields_are_specific_questions(self):
        for product in ('aluminum_plate','pegboard','marine_board','frame','accessory','cabinet_door'):
            reply, quote = quote_profile(normalize_extracted_spec({'product':product,'items':[]}), 'standard')
            self.assertIsNone(quote)
            self.assertNotIn('型材型号', reply)
            self.assertNotIn('攻丝', reply)
            self.assertNotIn('未能可靠', reply)
        reply,_ = self.quote('marine_board',width=600,height=800,quantity=1)
        self.assertIn('5/12/18',reply); self.assertIn('BBB',reply); self.assertIn('颜色',reply)

    def test_board_prices_minimum_area_memberships_free_shipping(self):
        for product,standard,plus in [('aluminum_plate',140,84),('pegboard',216,104)]:
            for membership,expected in [('standard',standard),('vip',standard),('vip_plus',plus)]:
                _,q=self.quote(product,membership,width=100,height=100,thickness=2,quantity=2)
                self.assertEqual(q['subtotal'],expected)
                self.assertEqual(q['shipping_fee'],0)
                self.assertTrue(q['free_shipping'])
                self.assertEqual(q['items'][0]['charged_area_sqm'],.1)
                self.assertIsNone(build_review(q['source_spec'],q))

    def test_metal_minimum_groups_sizes_but_not_material_thickness_or_color(self):
        a = dict(product='pegboard', width=80, height=80, thickness=2, quantity=1, color='natural')
        b = dict(a, width=90, height=100)
        for change, expected in [({}, 216), ({'color':'black'},432),
                                  ({'thickness':5},612), ({'product':'aluminum_plate'},356)]:
            with self.subTest(change=change):
                _, q = quote_profile({'items':[a, {**b, **change}]}, 'standard')
                self.assertEqual(q['subtotal'], expected)
        _, marine = self.quote('marine_board', width=80, height=80, thickness=12,
                               quantity=2, marine_spec='marine_bbb_plain', color='natural')
        self.assertEqual(marine['subtotal'], 54.4, 'Marine boards still have a per-piece minimum')

    def test_marine_color_and_weight(self):
        _, q=self.quote('marine_board',width=1000,height=1000,thickness=18,quantity=2,marine_spec='marine_bbb_plain',color='natural',province='天津')
        self.assertEqual(q['subtotal'],352); self.assertEqual(q['weight_kg'],24)
        self.assertIsNotNone(q['shipping_fee'])
        _, q=self.quote('marine_board',width=1000,height=1000,thickness=18,quantity=2,marine_spec='marine_bbb_uv_film',color='pink')
        self.assertEqual(q['subtotal'],600); self.assertTrue(q['shipping_pending'])

    def test_5mm_marine_base_rate_and_shipping_weight_scale_independently_of_drilling_and_paint(self):
        for membership in ('standard', 'vip', 'vip_plus'):
            for spec, base in [('marine_bbb_plain', 136), ('marine_bbb_uv_film', 155)]:
                for product, extra, options in [('marine_board', 0, {}), ('pegboard', 100, {'boardMaterial': 'marine'})]:
                    for color, paint in [('natural', 0), ('pink', 100)]:
                        row = dict(product=product, width=1000, height=1000, thickness=5, quantity=3,
                                   marine_spec=spec, color=color, province='天津', **options)
                        reply, q = quote_profile(row, membership)
                        self.assertIsNotNone(q, reply)
                        item = q['items'][0]
                        self.assertAlmostEqual(item['unit_rate'], base / 12 * 5 + extra + paint)
                        self.assertEqual(q['subtotal'], round(round(item['unit_rate'], 1) * 3, 1))
                        self.assertAlmostEqual(q['weight_kg'], 3 * 8 / 12 * 5)
                        self.assertFalse(q['free_shipping'])
                        self.assertGreater(q['shipping_fee'], 0)

    def test_5mm_marine_exact_kilograms_do_not_add_freight(self):
        for method in ('express', 'standard', 'sf', 'anneng'):
            tariff = CATALOG['shipping'][method]['天津']
            for width, billed in [(2250, 27), (2251, 28)]:
                _, q = self.quote('marine_board', width=width, height=1200, thickness=5, quantity=3,
                                  marine_spec='marine_bbb_plain', color='natural', province='天津',
                                  shipping_method=method)
                extra = billed - (15 if method == 'anneng' else 1)
                self.assertAlmostEqual(q['shipping_fee'], tariff['first'] + extra * tariff['next'])

    def test_5mm_marine_pegboards_keep_per_piece_minimum_and_actual_weight(self):
        _, half = self.quote('marine_board', width=300, height=950, thickness=5, quantity=2,
                             marine_spec='marine_bbb_plain', color='natural')
        self.assertEqual(half['subtotal'], 32.4)
        wood = dict(product='pegboard', boardMaterial='marine', thickness=5, marine_spec='marine_bbb_plain',
                    color='natural', width=100, height=100, quantity=2)
        metal = dict(product='pegboard', thickness=5, color='natural', width=100, height=100, quantity=2)
        reply, q = quote_profile({'items': [wood, metal]}, 'standard')
        self.assertIn('海洋板洞洞板', reply)
        self.assertEqual(q['items'][0]['subtotal'], 62.6)
        self.assertEqual(q['items'][1]['subtotal'], 396)
        self.assertAlmostEqual(q['weight_kg'], 0.02 * 8 / 12 * 5)
        self.assertTrue(q['shipping_pending'])
        self.assertFalse(q['free_shipping'])
        for patch in (dict(board_purchase_mode='full_sheet'), dict(width=2441), dict(thickness=2),
                      dict(pegHolePattern='round', pegHolePitch=10, pegHoleDiameter=15)):
            self.assertIsNone(quote_profile(dict(wood, **patch), 'standard')[1])

    def test_frame_and_door_have_different_rules(self):
        _,q=self.quote('frame',inner_width=500,inner_height=700,frame_type='wood',quantity=2)
        self.assertEqual(q['subtotal'],240); self.assertEqual(q['shipping_fee'],0)
        for h,hinges in [(1500,2),(2000,3),(2500,4),(3000,5)]:
            _,q=self.quote('cabinet_door',width=500,height=h,quantity=1)
            self.assertEqual(q['subtotal'],500*h/1e6*700+hinges*10)
            self.assertEqual(q['items'][0]['hinge_count'],hinges)
        _,q=self.quote('cabinet_door','vip_plus',width=500,height=2000,quantity=1)
        self.assertEqual(q['subtotal'],450)

    def test_mixed_partial_preserves_board_and_profile(self):
        spec={'items':[{'product':'pegboard','width':500,'height':400,'thickness':2,'quantity':1},{'model':'2020','length':1000,'color':'natural','quantity':1},{'product':'marine_board','quantity':1}],'province':'天津'}
        reply,q=quote_profile(spec,'standard')
        self.assertEqual(len(q['items']),2); self.assertEqual(len(q['pending_items']),1)
        self.assertTrue(q['partial']); self.assertIn('BBB',reply)
        self.assertEqual(q['length_m'],1)

    def test_metal_sheet_limits(self):
        for kind in ('aluminum_plate', 'pegboard'):
            for w, h in [(1500, 3000), (3000, 1500)]:
                reply, q = self.quote(kind, width=w, height=h, thickness=2, quantity=1)
                self.assertIsNotNone(q, reply)
            reply, q = self.quote(kind, width=1501, height=1501, thickness=2, quantity=1)
            self.assertIsNone(q)
            self.assertIn('1500', reply)

    def test_out_of_range_not_silently_clamped(self):
        reply,q=self.quote('aluminum_plate',width=3001,height=1000,thickness=2,quantity=1)
        self.assertIsNone(q); self.assertIn('3000',reply)

    def test_accessory_catalog_prices(self):
        from app.ai_order import cart_configuration
        a=next(a for a in CATALOG['accessories'] if not a.get('lengthPriced') and not a.get('naturalOnly') and a['price']['naturalBulk'] < a['price']['natural'])
        _,q=self.quote('accessory',accessory_key=a['key'],color='natural',quantity=100)
        self.assertEqual(q['subtotal'],round(a['price']['naturalBulk']*100,1))
        _,q_std=self.quote('accessory',membership='standard',accessory_key=a['key'],color='natural',quantity=1)
        self.assertEqual(q_std['unit_price'],a['price']['natural'])
        _,q_vip=self.quote('accessory',membership='vip',accessory_key=a['key'],color='natural',quantity=1)
        self.assertEqual(q_vip['unit_price'],a['price']['natural'])
        _,q_vp_nat=self.quote('accessory',membership='vip_plus',accessory_key=a['key'],color='natural',quantity=1)
        self.assertEqual(q_vp_nat['unit_price'],a['price']['naturalBulk'])
        _,q_vp_col=self.quote('accessory',membership='vip_plus',accessory_key=a['key'],color='colored',quantity=1)
        self.assertEqual(q_vp_col['unit_price'],a['price']['coloredBulk'])
        cart=cart_configuration(dict(product='accessory',accessory_key=a['key'],color='natural',quantity=1),'vip_plus')
        self.assertEqual(cart['config']['lines'][0]['unitPrice'],a['price']['naturalBulk'])
        self.assertTrue(cart['config']['lines'][0]['isBulk'])

    def test_marine_full_sheet_prices_and_cart_roundtrip(self):
        from app.ai_order import cart_configuration, apply_configuration
        from app.ai_advice import advice
        for membership in ('standard','vip','vip_plus'):
            for thickness,finish,price in [(5,'marine_bbb_plain',94.2),(5,'marine_bbb_uv_film',107.5),
                                           (12,'marine_bbb_plain',226),(12,'marine_bbb_uv_film',258),
                                           (18,'marine_bbb_plain',339),(18,'marine_bbb_uv_film',388)]:
                row=dict(product='marine_board',board_purchase_mode='full_sheet',thickness=thickness,marine_spec=finish,quantity=3)
                reply,q=quote_profile(row,membership)
                self.assertEqual(q['subtotal'],price*3)
                self.assertIn('整张板',reply)
                self.assertEqual(q['spec']['width'],2440)
                self.assertEqual(q['spec']['height'],1220)
                self.assertAlmostEqual(q['weight_kg'],2440*1220/1e6*3*{5: 8/12*5, 12: 8, 18: 12}[thickness])
                cart=cart_configuration(row,membership)
                self.assertEqual(cart['config']['boardPurchaseMode'],'full_sheet')
                restored=apply_configuration(row,cart['config'],3)
                self.assertEqual(quote_profile(restored,membership)[1]['subtotal'],price*3)
        answer=advice('BBB海洋板整张多少钱')['answer']
        for price in (226,258,339,388): self.assertIn(str(price),answer)

    def test_marine_custom_rotation_and_full_sheet_conflicts(self):
        base=dict(product='marine_board',thickness=18,marine_spec='marine_bbb_uv_film',color='natural',quantity=1)
        for w,h in [(1200,2400),(2400,1200)]:
            _,q=quote_profile(dict(base,width=w,height=h),'standard')
            self.assertEqual(q['subtotal'],576)
            self.assertEqual(q['items'][0]['area_sqm'],2.88)
        _,q=quote_profile(dict(base,width=2440,height=1220),'standard')
        self.assertEqual(q['subtotal'],595.4)
        for patch in [dict(width=2400,height=2400),dict(board_purchase_mode='full_sheet',color='pink'),dict(board_purchase_mode='full_sheet',width=1200,height=2400),dict(board_purchase_mode='full_sheet',width=1000)]:
            reply,q=quote_profile(dict(base,**patch),'standard')
            self.assertIsNone(q)
            self.assertTrue(reply)
        reply,_=quote_profile(dict(product='marine_board'),'standard')
        self.assertIn('整张板',reply)

class IronPegboardQuoteTests(unittest.TestCase):
    def test_iron_pegboard_quote_and_cart(self):
        from flask import Flask
        from app.ai_order import apply_configuration, cart_configurations
        from app.ai_advice import catalog_price_advice
        app = Flask(__name__)
        app.config['PROFILE_COLOR_PROCESSES_ENABLED'] = True
        with app.app_context():
            row = dict(product='pegboard', boardMaterial='iron', color='red', width=400,
                       height=400, thickness=1, quantity=1, province='天津')
            _, q = quote_profile(row, 'standard')
            self.assertEqual(q['subtotal'], 90)
            self.assertAlmostEqual(q['weight_kg'], 1.872)
            self.assertGreater(q['shipping_fee'], 0)
            self.assertEqual(q['items'][0]['spec']['surfaceProcess'], 'water_based')
            self.assertIsNone(quote_profile(dict(row, surfaceProcess='anodized'), 'standard')[1])
            self.assertEqual(quote_profile(dict(row, product='aluminum_plate'), 'standard')[1]['subtotal'], 50)
            self.assertEqual(quote_profile(dict(row, quantity=2), 'standard')[1]['subtotal'], 96)
            rows = [row, dict(row, width=200)]
            for second_color, expected in [('red', 90), ('black', 180)]:
                rows[1]['color'] = second_color
                _, quote = quote_profile({'items': rows}, 'standard')
                self.assertEqual(quote['subtotal'], expected)
                items = cart_configurations(rows, 'standard')
                self.assertEqual(sum(item['totalPrice'] for item in items), expected)
                self.assertEqual(apply_configuration(row, items[0]['config'], 1)['boardMaterial'], 'iron')
            self.assertIn('0.3㎡', catalog_price_advice('镀锌洞洞板每平方多少钱')['answer'])
