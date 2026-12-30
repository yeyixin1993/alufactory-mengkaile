"""Only source parts that appeared in the accepted designer warning can be zero-priced."""
from base64 import b64encode
import gzip
import json
import tempfile
import unittest
from unittest.mock import patch

from app import create_app
from app.fulfillment_preview import decode_designer_snapshot
from app.models.user import Order
from app.routes.orders import _validate_and_normalize_order_items


def snapshot(*, semantic='unmapped_source_part', shared=True, **release):
    note = ('1个源模型部件未关联编号配件、价格待确认：源部件 X；这些部件暂按 ¥0 计入购物车和订单，'
            '生产 PDF 保留部件信息；请确认知悉价格待核实后继续。')
    mesh = dict(source=dict(fileSha256='a' * 64, instancePath='root/X', semanticType=semantic))
    part = dict(id='part-X', name='源部件 X', kind='imported_component', sourceMesh=mesh)
    geometry = dict(boundsMm=dict(min=[0, 0, 0], max=[12.5, 10, 10]))
    status = dict(status='acknowledged', valid=True, applies=True, scopes=['source_mesh_draft'],
                  blocking=[], acknowledgedAt='2026-12-01T00:00:00.000Z', advisories=[note],
                  acknowledgedAdvisories=[note])
    doc = dict(format='mengkaile-diy', items=[part], productionRelease={**status, **release})
    if shared:
        doc['sourceGeometries'] = {'fnv1a32:01234567': geometry}
        mesh['geometryRef'] = 'fnv1a32:01234567'
    else:
        mesh.update(geometry)
    return b64encode(gzip.compress(json.dumps(doc).encode())).decode()


def unpriced(encoded):
    key = 'diy-source-part::源部件_X::12.5::piece::0'
    line = dict(id=key, name='源部件 X', quantity=2, code=0, unitPrice=0, subtotal=0)
    return dict(product_id='accessory', product_type='ACCESSORY', product_name='配件', quantity=2,
                unit_price=0, total_price=0, config=dict(
                    type='profile_accessory', priceStatus='pending', priceBasis='piece',
                    importedSourcePart=True, unitTotal=0, totalQuantity=2, quantities={key: 2},
                    lines=[line], designerSnapshot=encoded,
                ))


class PendingPartsTest(unittest.TestCase):
    def test_order_preserves_source_identity_and_amount(self):
        with tempfile.TemporaryDirectory() as temp:
            app = create_app('testing', instance_path=temp)
            client = app.test_client()
            account = client.post('/api/auth/register', json={
                'phone': '13900000128', 'username': 'parts-test', 'password': 'test-password',
            }).json
            headers = {'Authorization': 'Bearer ' + account['access_token']}
            paid = dict(product_id='accessory', product_type='ACCESSORY', product_name='配件',
                        quantity=1, unit_price=100, total_price=100, config={})
            source = unpriced(snapshot())
            payload = dict(recipient_name='客户', phone='13900000128', province='上海', address_detail='测试路1号',
                           subtotal=100, total_amount=100, items=[paid, source])
            result = client.post('/api/orders', headers=headers, json=payload)
            self.assertEqual(result.status_code, 201, result.json)
            route = '/api/orders/' + result.json['order']['id']
            self.assertEqual(client.put(route, headers=headers, json=payload).status_code, 200)
            for change in [dict(subtotal=0, total_amount=0), dict(subtotal=1, total_amount=1),
                           dict(items=[paid, unpriced(snapshot(status='blocked'))])]:
                self.assertEqual(client.put(route, headers=headers, json={**payload, **change}).status_code, 400)
            with app.app_context():
                order = Order.query.one()
                self.assertEqual(order.total_amount, 100)
                stored, = [row for row in order.items if row.unit_price == 0]
                self.assertEqual(stored.quantity, 2)
                self.assertEqual(stored.config, source['config'])

    def test_shared_snapshot_is_decoded_once_per_validation(self):
        row = unpriced(snapshot(shared=False))
        with patch('app.pending_source_parts.decode_designer_snapshot', wraps=decode_designer_snapshot) as decode:
            _validate_and_normalize_order_items([row, row])
            self.assertEqual(decode.call_count, 1)
            _validate_and_normalize_order_items([row])
            self.assertEqual(decode.call_count, 2)

    def test_malformed_unaccepted_or_priced_parts_still_fail(self):
        for encoded in ('', 'not-valid', b64encode(b'bad gzip').decode(), snapshot(semantic='fixed_support'),
                        snapshot(status='requires_acknowledgement'), snapshot(acknowledgedAt=None),
                        snapshot(valid=False), snapshot(scopes=[]),
                        snapshot(acknowledgedAdvisories=[]), snapshot(blocking=['unresolved']),
                        snapshot(advisories=['other'], acknowledgedAdvisories=['other'])):
            with self.assertRaises(ValueError):
                _validate_and_normalize_order_items([unpriced(encoded)])
        with patch('app.fulfillment_preview._MAX_BYTES', 32), self.assertRaises(ValueError):
            _validate_and_normalize_order_items([unpriced(snapshot())])

    def test_zero_price_marker_cannot_waive_catalog_or_regular_line_charges(self):
        row = unpriced(snapshot())
        cfg = row['config']
        for change in [dict(product_id='p2'), dict(product_type='PROFILE'), dict(total_price=0.01),
                       dict(unit_price=0.01), dict(unit_price=-1), dict(quantity=3),
                       dict(config=dict(cfg, priceStatus='confirmed')), dict(config=dict(cfg, catalogItemId='3')),
                       dict(config=dict(cfg, lines=[dict(cfg['lines'][0], code=3)])),
                       dict(config=dict(cfg, lines=[dict(cfg['lines'][0], name='别的配件')])),
                       dict(config=dict(cfg, productionItems=[{'product_id': 'p2'}]))]:
            with self.assertRaises(ValueError):
                _validate_and_normalize_order_items([{**row, **change}])
