import unittest

from app.order_freight import validate_order_freight


def profile(length, quantity=1, model='3030'):
    return dict(product_id='p2', product_type='PROFILE', quantity=quantity, total_price=100,
                config={'variantId': model, 'length': length})


class OrderFreightTest(unittest.TestCase):
    def check_floor(self, items, fee, method='express', province='辽宁', level='standard'):
        validate_order_freight(items, province, method, fee - 1e-12, level)
        validate_order_freight(items, province, method, fee + 1, level)
        with self.assertRaisesRegex(ValueError, '运费'):
            validate_order_freight(items, province, method, fee - 0.01, level)

    def test_method_names_and_province_rates(self):
        items = [profile(1000, 2)]
        for fee, methods in [
            (16.5, ('express', '普通快递', 'Standard Express', '通常配送')),
            (21, ('standard', '德邦快递', 'Deppon Express', '德邦速配')),
            (23, ('sf', '顺丰快递', 'SF Express')),
            (38, ('anneng', '安能物流', 'ANE Logistics', 'ANE物流')),
        ]:
            for method in methods:
                with self.subTest(method=method):
                    self.check_floor(items, fee, method)
        self.check_floor(items, 10.4, province='山东')
        self.check_floor(items, 28, province='新疆')
        for method in ('sf_collect', '到付', 'Freight Collect', '着払い'):
            validate_order_freight(items, '新疆', method, 0, 'standard')
        for method in (None, '', 'unknown', '非到付'):
            with self.assertRaisesRegex(ValueError, '配送方式'):
                validate_order_freight(items, '辽宁', method, 0, 'standard')
        with self.assertRaisesRegex(ValueError, '省份'):
            validate_order_freight(items, '未知', 'express', 0, 'standard')

    def test_overlength_once_and_anneng_first_15kg(self):
        self.check_floor([profile(1500, 2)], 22.5)
        self.check_floor([profile(1501, 2)], 48.5)
        self.check_floor([profile(1501, 2)], 53, 'standard')
        self.check_floor([profile(1501, 2)], 53, 'sf')
        self.check_floor([profile(3000, 5)], 38, 'anneng')
        self.check_floor([profile(3000, 5), profile(1000)], 39.6, 'anneng')

    def test_real_board_area_and_packaged_weight(self):
        for pid in ('p1', 'p3', 'p5'):
            iron = dict(product_id=pid, config=dict(boardMaterial='iron', width=600, height=500, areaSqm=0.01))
            self.check_floor([iron], 28.5)  # 0.30 m² × 11.7 = 3.51 kg
        for pid in ('p1', 'p6'):
            wood = dict(product_id=pid, quantity=12, config=dict(boardMaterial='marine', thickness=5,
                                                                 width=600, height=500))
            self.check_floor([wood], 76.5)  # 12 kg after removing floating point noise
        self.check_floor([dict(product_id='p6', config=dict(areaSqm=0.5, thickness=9))], 22.5)
        self.check_floor([profile(1000, 2, '2020')], 16.5)  # 0.6 kg/m packed

    def test_furniture_multiplies_its_production_items(self):
        rows = [
            dict(product={'id': 'p2', 'type': 'PROFILE'}, quantity=2, config={'variantId': '3030', 'length': 2000}),
            dict(product={'id': 'p6', 'type': 'MARINE_BOARD'}, quantity=1, config={'thickness': 12, 'areaSqm': .25}),
            dict(product={'id': 'accessory', 'type': 'ACCESSORY'}, quantity=5),
        ]
        item = dict(product_id='p8', quantity=2, total_price=700,
                    config=dict(type='finished_furniture', finishedFurnitureCategory='finished_furniture',
                                productionItems=rows))
        self.check_floor([item], 96.5)  # 2 × (4 + 2) kg, one overlength fee

    def test_accessory_allowance_and_free_or_incomplete_rows(self):
        accessories = [dict(product_id='accessory', total_price=5)] * 2
        self.check_floor(accessories, 10.5, level='vip')
        validate_order_freight(accessories, '辽宁', 'express', 0, 'VIP+')
        frame = dict(product_id='p4', total_price=20)
        validate_order_freight([*accessories, frame], '辽宁', 'express', 0, 'standard')
        mixed = [*accessories, dict(profile(1000), total_price=10)]
        self.check_floor(mixed, 16.5)
        self.check_floor(mixed, 10.5, level='vip_plus')
        legacy = [frame, dict(product_type='profile', config={}), dict(product_id='p6', config={'thickness': 12})]
        validate_order_freight(legacy, '辽宁', None, 0, 'standard')

    def test_invalid_measurements_do_not_offset_real_parcels(self):
        for length in (-1000, 'NaN', 'inf', []):
            with self.assertRaises(ValueError):
                validate_order_freight([profile(1000), profile(length)], '辽宁', 'express', 0, 'standard')
