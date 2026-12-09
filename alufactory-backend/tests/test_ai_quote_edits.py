"""Removing machining from the active quote must reprice that list, not answer a FAQ."""
import copy
import json
import unittest
from unittest.mock import patch

import test_ai_chat as fixtures
from app.ai_models import AIAccount, AILedger
from app.ai_quote import CATALOG, DANGER_FEE_PER_PIECE, PROFILE_MACHINING_RATES, quote_profile
from app.models.user import db
from app.routes.ai_chat import visual_draft


def frame_spec():
    return {
        'items': [dict(model='2020', color='natural', section='natural',
                       length=length, quantity=4, tapping='both',
                       tapping_ports={'left': [True], 'right': [True]},
                       machining_confirmed=True)
                  for length in (390, 680, 1540)],
        'province': '湖南', 'address': '长沙月亮岛街道', 'accessories': 'pending',
    }


class QuoteMachiningRemovalRouteTest(unittest.TestCase):
    setUp = fixtures.AIChatTest.setUp
    tearDown = fixtures.AIChatTest.tearDown
    headers = fixtures.AIChatTest.headers
    status = fixtures.AIChatTest.status

    def seed_quote(self, spec, *, stale_faq=False):
        self.status()
        account = db.session.get(AIAccount, 'u:vip')
        account.history = [
            {'role': 'user', 'content': '立柱是通长1540mm，长沙月亮岛街道'},
            {'role': 'assistant', 'content': json.dumps(spec, ensure_ascii=False)},
        ]
        if stale_faq:
            account.history += [
                {'role': 'user', 'content': '不加工价格'},
                {'role': 'assistant', 'content': '危险费：5元/根\n攻丝费：1.5元/个'},
            ]
        db.session.commit()
        return account

    def send(self, message, index=1):
        return self.client.post('/api/ai/chat', headers=self.headers(), json={
            'message': message,
            'request_id': f'00000000-0000-4000-8000-{index:012d}',
        })

    def assert_quote_response(self, response):
        self.assertEqual(response.status_code, 200, response.json)
        self.assertIsNotNone(response.json.get('quote'), response.json)
        self.assertNotEqual(response.json.get('rule_id'), 'machining-unit-prices')
        self.assertNotIn('攻丝费：', response.json['reply'])
        self.assertEqual(response.json['charged_cny'], 0)
        return response.json['quote']

    @patch('app.routes.ai_chat.provider_extract')
    def test_existing_tapped_frame_is_repriced_without_provider(self, provider):
        for index, message in enumerate(('不加工价格', '清单的价格，不打孔攻丝'), 1):
            with self.subTest(message=message):
                original = frame_spec()
                self.seed_quote(original)
                before = quote_profile(original, 'vip')[1]
                # A deterministic edit remains available even without model credentials.
                with patch.dict('os.environ', {'DASHSCOPE_API_KEY': '', 'AI_QWEN_BASE_URL': ''}):
                    response = self.send(message, index)
                    after = self.assert_quote_response(response)
                    self.assertEqual(self.send(message, index).json, response.json)
                self.assertEqual((after['quantity'], after['length_m']), (12, 10.44))
                self.assertAlmostEqual(before['subtotal'] - after['subtotal'],
                                       24 * PROFILE_MACHINING_RATES['end_tapping'])
                self.assertEqual(after['shipping_fee'], before['shipping_fee'])
                self.assertEqual(after['shipping_method'], before['shipping_method'])
                self.assertAlmostEqual(after['total'], after['subtotal'] + after['shipping_fee'])
                self.assertEqual(after['source_spec']['province'], '湖南')
                self.assertEqual(after['source_spec']['address'], '长沙月亮岛街道')
                self.assertEqual(after['source_spec']['accessories'], 'pending')
                for old, row in zip(original['items'], after['items']):
                    for field in ('model', 'color', 'section', 'length', 'quantity'):
                        self.assertEqual(row['spec'][field], old[field])
                    self.assertEqual(row['spec']['tapping'], 'none')
                    self.assertFalse(any(any(ports) for ports in row['spec'].get('tapping_ports', {}).values()))
                    self.assertTrue(row['spec']['machining_confirmed'])
        provider.assert_not_called()
        self.assertEqual(AILedger.query.filter_by(kind='faq').count(), 0)
        self.assertEqual(AILedger.query.filter_by(kind='usage').count(), 2,
                         'Idempotent retries do not duplicate ledger entries')

    def assert_already_without_holes_or_taps(self, reply):
        self.assertIn('已经是不打孔、不攻丝的价格', reply)
        for claim in ('取消', '优惠', '减掉', '减免', '减少'):
            self.assertNotIn(claim, reply)

    @patch('app.routes.ai_chat.provider_extract')
    def test_reported_phrases_confirm_already_unmachined_quote_without_price_reduction(self, provider):
        index = 0
        for tapping in ('none', None, 'missing'):
            for message in ('不加工价格', '清单的价格，不打孔攻丝'):
                with self.subTest(tapping=tapping, message=message):
                    index += 1
                    original = frame_spec()
                    for row in original['items']:
                        row.pop('tapping_ports')
                        row['machining_confirmed'] = tapping == 'none'
                        if tapping == 'missing':
                            row.pop('tapping')
                        else:
                            row['tapping'] = tapping
                    self.seed_quote(original)
                    before = quote_profile(original, 'vip')[1]
                    response = self.send(message, index)
                    after = self.assert_quote_response(response)
                    self.assert_already_without_holes_or_taps(response.json['reply'])
                    for field in ('subtotal', 'shipping_fee', 'shipping_method', 'total',
                                  'quantity', 'length_m'):
                        self.assertEqual(after[field], before[field])
                    self.assertEqual(after['source_spec']['province'], '湖南')
                    self.assertEqual(after['source_spec']['address'], '长沙月亮岛街道')
                    for old, priced in zip(original['items'], after['items']):
                        for field in ('model', 'color', 'section', 'length', 'quantity'):
                            self.assertEqual(priced['spec'][field], old[field])
                        self.assertEqual(priced['spec']['tapping'], 'none')
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_earlier_tapping_advice_does_not_override_latest_unmachined_spec(self, provider):
        original = frame_spec()
        for row in original['items']:
            row['tapping'] = 'none'
            row.pop('tapping_ports')
        account = self.seed_quote(original)
        account.history = [
            {'role': 'assistant', 'content': json.dumps(frame_spec(), ensure_ascii=False)},
            {'role': 'assistant', 'content': '建议12根全部两端攻丝，确认后更新报价。'},
            *account.history,
            {'role': 'assistant', 'content': '安装方式可考虑两端攻丝，当前报价以清单为准。'},
        ]
        db.session.commit()
        before = quote_profile(original, 'vip')[1]
        response = self.send('清单的价格，不打孔攻丝')
        after = self.assert_quote_response(response)
        self.assert_already_without_holes_or_taps(response.json['reply'])
        self.assertEqual(after['subtotal'], before['subtotal'])
        self.assertEqual(after['total'], before['total'])
        self.assertTrue(all(row['spec']['tapping'] == 'none' for row in after['items']))
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_repeated_semantic_request_does_not_claim_another_cancellation(self, provider):
        original = frame_spec()
        self.seed_quote(original)
        before = quote_profile(original, 'vip')[1]
        first = self.send('不加工价格')
        removed = self.assert_quote_response(first)
        self.assertLess(removed['subtotal'], before['subtotal'])
        self.assertIn('取消', first.json['reply'])
        second = self.send('清单的价格，不打孔攻丝', 2)
        unchanged = self.assert_quote_response(second)
        self.assert_already_without_holes_or_taps(second.json['reply'])
        for field in ('subtotal', 'shipping_fee', 'total'):
            self.assertEqual(unchanged[field], removed[field])
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_correction_after_wrong_faq_uses_latest_quote_and_persists_removal(self, provider):
        account = self.seed_quote(frame_spec(), stale_faq=True)
        result = self.assert_quote_response(self.send('清单的价格，不打孔攻丝'))
        db.session.refresh(account)
        stored = json.loads(account.history[-1]['content'])
        self.assertTrue(all(row['tapping'] == 'none' for row in stored['items']))
        # Asking again must not restore taps from earlier chat history.
        again = self.assert_quote_response(self.send('不加工价格', 2))
        self.assertEqual(again['subtotal'], result['subtotal'])
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_cancel_holes_and_taps_clears_details_but_preserves_miter_and_other_materials(self, provider):
        spec = frame_spec()
        row = spec['items'][0]
        row.update(color='black', section='colored', through_hole_count=2,
                   countersunk_count=1, threaded_hole_count=1, miter45_count=1,
                   holes=[{'side': 'A', 'positionMm': 30, 'type': 'through'},
                          {'side': 'B', 'positionMm': 70, 'type': 'countersunk'},
                          {'side': 'C', 'positionMm': 90, 'type': 'threaded', 'threadSize': 'M6'}],
                   miter_cut={'left': {'enabled': True, 'side': 'AC', 'direction': 'up'},
                              'right': {'enabled': False, 'side': 'AC', 'direction': 'up'}})
        accessory = next(item for item in CATALOG['accessories'] if not item.get('lengthPriced'))
        spec['items'] += [
            {'product': 'pegboard', 'width': 400, 'height': 300, 'thickness': 2,
             'quantity': 1, 'color': 'natural'},
            {'product': 'accessory', 'accessory_key': accessory['key'], 'quantity': 2, 'color': 'natural'},
        ]
        original = copy.deepcopy(spec)
        self.seed_quote(spec)
        result = self.assert_quote_response(self.send('清单的价格，不打孔攻丝'))
        source = result['source_spec']
        updated = source['items'][0]
        self.assertEqual(updated.get('holes', []), [])
        for field in ('through_hole_count', 'countersunk_count', 'threaded_hole_count'):
            self.assertEqual(updated.get(field, 0), 0)
        self.assertEqual(updated['tapping'], 'none')
        self.assertEqual(updated['miter45_count'], 1)
        self.assertEqual(updated['miter_cut'], original['items'][0]['miter_cut'])
        self.assertEqual((updated['color'], updated['section']), ('black', 'colored'))
        self.assertEqual(source['items'][-2:], original['items'][-2:])
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_no_machining_also_removes_miter_details_and_counts(self, provider):
        spec = frame_spec()
        spec['items'][0].update(
            miter45_count=1, holes=[{'side': 'A', 'positionMm': 30, 'type': 'through'}],
            through_hole_count=1,
            miter_cut={'left': {'enabled': True, 'side': 'AC', 'direction': 'up'},
                       'right': {'enabled': False, 'side': 'AC', 'direction': 'up'}})
        self.seed_quote(spec)
        result = self.assert_quote_response(self.send('不加工价格'))
        for row in result['items']:
            updated = row['spec']
            self.assertEqual(updated.get('miter45_count', 0), 0)
            self.assertFalse(any(end.get('enabled') for end in (updated.get('miter_cut') or {}).values()))
            self.assertEqual(updated.get('holes', []), [])
            self.assertEqual(updated['tapping'], 'none')
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_single_operation_cancellation_preserves_the_other(self, provider):
        for index, message in enumerate(('不攻丝价格', '不打孔价格'), 1):
            with self.subTest(message=message):
                spec = frame_spec()
                for row in spec['items']:
                    row.update(through_hole_count=1,
                               holes=[{'side': 'A', 'positionMm': 30, 'type': 'through'}])
                self.seed_quote(spec)
                response = self.send(message, index)
                result = self.assert_quote_response(response)
                if message == '不攻丝价格':
                    for misleading in ('已经是不打孔、不攻丝的价格', '不含加工费', '无加工费', '不含任何加工'):
                        self.assertNotIn(misleading, response.json['reply'])
                for row in result['items']:
                    updated = row['spec']
                    if message == '不攻丝价格':
                        self.assertEqual(updated['tapping'], 'none')
                        self.assertEqual(updated['holes'], spec['items'][0]['holes'])
                        self.assertEqual(updated['through_hole_count'], 1)
                    else:
                        self.assertEqual(updated['tapping'], 'both')
                        self.assertEqual(updated['tapping_ports'], {'left': [True], 'right': [True]})
                        self.assertEqual(updated.get('holes', []), [])
                        self.assertEqual(updated.get('through_hole_count', 0), 0)
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_already_untapped_quote_with_holes_does_not_claim_no_machining(self, provider):
        original = frame_spec()
        for row in original['items']:
            row.update(tapping='none', through_hole_count=1,
                       holes=[{'side': 'A', 'positionMm': 30, 'type': 'through'}])
            row.pop('tapping_ports')
        self.seed_quote(original)
        before = quote_profile(original, 'vip')[1]
        response = self.send('不攻丝价格')
        after = self.assert_quote_response(response)
        self.assertIn('不攻丝', response.json['reply'])
        for misleading in ('取消', '已经是不打孔、不攻丝的价格', '不含加工费', '无加工费', '不含任何加工'):
            self.assertNotIn(misleading, response.json['reply'])
        self.assertEqual(after['subtotal'], before['subtotal'])
        self.assertEqual(after['total'], before['total'])
        self.assertTrue(all(row['spec']['through_hole_count'] == 1 for row in after['items']))
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_visual_pending_draft_still_requires_confirmation(self, provider):
        spec = frame_spec()
        spec['_visual_pending'] = True
        account = self.seed_quote(spec)
        response = self.send('不加工价格')
        self.assert_quote_response(response)
        self.assertTrue(response.json['needs_confirmation'])
        db.session.refresh(account)
        self.assertTrue(visual_draft(account.history)['_visual_pending'])
        self.assertTrue(all(row['tapping'] == 'none' for row in visual_draft(account.history)['items']))
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_material_unit_price_with_no_machining_does_not_edit_active_quote(self, provider):
        spec = frame_spec()
        spec['_visual_pending'] = True
        account = self.seed_quote(spec)
        response = self.send('2020不加工多少钱一米')
        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(response.json.get('rule_id'), 'catalog-unit-prices')
        self.assertIsNone(response.json['quote'])
        self.assertIn('元/米', response.json['reply'])
        self.assertNotIn('攻丝费：', response.json['reply'])
        self.assertEqual(response.json['charged_cny'], 0)
        db.session.refresh(account)
        self.assertEqual(visual_draft(account.history), spec)
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_removes_resolved_field_question_but_keeps_color_and_shipping_questions(self, provider):
        spec = frame_spec()
        resolved = {'stage': 'order', 'field': 'tapping_ports', 'question': '左端还是右端？'}
        color = {'stage': 'quote', 'field': 'color', 'question': '颜色是否仍使用银白色？'}
        shipping = {'stage': 'shipping', 'field': 'province', 'question': '收货地址是否仍在湖南？'}
        spec['clarifications'] = [resolved, color, shipping]
        self.seed_quote(spec)
        response = self.send('不加工价格')
        result = self.assert_quote_response(response)
        questions = result['source_spec']['clarifications']
        self.assertNotIn(resolved, questions)
        self.assertIn(color, questions)
        self.assertIn(shipping, questions)
        self.assertNotIn(resolved['question'], response.json['reply'])
        self.assertIn(color['question'], response.json['reply'])
        self.assertIn(shipping['question'], response.json['reply'])
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_order_review_mode_still_returns_prices_in_reply(self, provider):
        spec = frame_spec()
        spec['order_review'] = True
        spec['accessories'] = 'none'
        self.seed_quote(spec)
        response = self.send('不加工价格')
        result = self.assert_quote_response(response)
        self.assertTrue(response.json['review']['ready'])
        self.assertIn(f"¥{result['subtotal']:.1f}", response.json['reply'])
        self.assertIn(f"¥{result['shipping_fee']:.1f}", response.json['reply'])
        self.assertIn(f"¥{result['total']:.1f}", response.json['reply'])
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_removing_optional_machining_preserves_short_cut_fee(self, provider):
        spec = frame_spec()
        for row in spec['items']:
            row['length'] = 80
        self.seed_quote(spec)
        before = quote_profile(spec, 'vip')[1]
        result = self.assert_quote_response(self.send('不加工价格'))
        self.assertAlmostEqual(before['subtotal'] - result['subtotal'],
                               24 * PROFILE_MACHINING_RATES['end_tapping'])
        with patch('app.ai_quote.DANGER_FEE_PER_PIECE', 0):
            without_short_cut_fee = quote_profile(result['source_spec'], 'vip')[1]
        self.assertAlmostEqual(result['subtotal'] - without_short_cut_fee['subtotal'],
                               12 * DANGER_FEE_PER_PIECE)
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_notes_and_remarks_explain_superseded_machining_request(self, provider):
        spec = frame_spec()
        spec['items'][0]['source_notes'] = '两端攻丝；标签朝外'
        spec['items'][0]['remark'] = '立柱，两端攻丝'
        self.seed_quote(spec)
        result = self.assert_quote_response(self.send('不加工价格'))
        updated = result['source_spec']['items'][0]
        for field, preserved in [('source_notes', '标签朝外'), ('remark', '立柱')]:
            with self.subTest(field=field):
                self.assertIn(preserved, updated[field])
                self.assertIn('不加工', updated[field])
                self.assertIn('最新', updated[field])
        provider.assert_not_called()

    @patch('app.routes.ai_chat.provider_extract')
    def test_without_quote_or_with_specific_edits_uses_provider(self, provider):
        provider.return_value = (json.dumps({'intent': 'answer', 'answer': '请确认要调整的清单。'}), 0, {})
        for index, (message, seed) in enumerate((
                ('不加工价格', False),
                ('第1项不打孔攻丝，重新报价', True),
                ('不加工，长度改成500mm，重新报价', True)), 1):
            with self.subTest(message=message):
                if seed:
                    self.seed_quote(frame_spec())
                response = self.send(message, index)
                self.assertEqual(response.status_code, 200, response.json)
                self.assertNotEqual(response.json.get('rule_id'), 'machining-unit-prices')
                self.assertEqual(provider.call_count, index)


if __name__ == '__main__':
    unittest.main()
