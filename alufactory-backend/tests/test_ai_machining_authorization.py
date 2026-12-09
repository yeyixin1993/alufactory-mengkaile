"""An assistant's tapping recommendation is not a customer machining request."""
import copy
import json
import unittest
from unittest.mock import patch

from flask import Flask
from flask_jwt_extended import JWTManager, create_access_token

from app.ai_machining_authorization import preserve_machining_on_spec_followup
from app.ai_models import AIAccount, AISettings
from app.ai_quote import quote_profile
from app.ai_review import build_review
from app.models.user import User, db
from app.routes.ai_chat import ai_bp


def initial_quote():
    return {'items': [{'model': '2020', 'color': 'natural', 'section': 'natural',
                       'length': length, 'quantity': 4, 'tapping': None}
                      for length in (390, 680, 1540)], 'province': None}


def conversation(spec):
    return [
        {'role': 'user', 'content': '2020铝型材，39cm-4根，68cm-4根，154cm-4根，报价'},
        {'role': 'assistant', 'content': json.dumps(spec, ensure_ascii=False)},
        {'role': 'user', 'content': '立方体框架，包括铝型材的尺寸是长43cm,高154cm，宽72cm，攻丝应该怎么处理合适。'},
        {'role': 'assistant', 'content': '建议12根全部两端攻丝。请确认立柱是否通长1540mm，并告知收货省份。'},
    ]


FOLLOWUP = '立柱是通长1540mm，长沙月亮岛街道'


class MachiningAuthorizationTest(unittest.TestCase):
    def test_advice_is_not_permission_when_customer_confirms_dimensions_and_address(self):
        original = initial_quote()
        history = conversation(original)
        extracted = copy.deepcopy(original)
        extracted['province'] = '湖南'
        for row in extracted['items']:
            row.update(tapping='both', tapping_ports={'left': [True], 'right': [True]},
                       machining_confirmed=True, source_notes='银白色；已确认两端攻丝',
                       remark='全部两端攻丝')
        saved = copy.deepcopy(extracted)
        result = preserve_machining_on_spec_followup(history, FOLLOWUP, extracted)
        self.assertEqual(extracted, saved, 'The guard must not mutate provider data or history')
        self.assertEqual(json.loads(history[1]['content']), original)
        self.assertEqual(result['province'], '湖南')
        for row in result['items']:
            self.assertIsNone(row['tapping'])
            self.assertNotIn('tapping_ports', row)
            self.assertNotIn('machining_confirmed', row)
            self.assertNotIn('攻丝', row.get('source_notes', ''))
            self.assertNotIn('攻丝', row.get('remark', ''))
            self.assertEqual(row['source_notes'], '银白色')
        _, expected = quote_profile({**original, 'province': '湖南'}, 'standard')
        _, quote = quote_profile(result, 'standard')
        self.assertEqual(quote['subtotal'], expected['subtotal'])
        self.assertEqual(quote['shipping_fee'], expected['shipping_fee'])
        self.assertFalse(build_review(result, quote)['ready'])

    def test_explicit_machining_replies_and_acceptance_still_reach_extraction(self):
        extracted = initial_quote()
        for row in extracted['items']:
            row['tapping'] = 'both'
        for message in ['两端都要', 'A面30mm', '全部两端攻丝', '每根加两个通孔',
                        '按你建议的加工方案做', '就按这个方案报价', '不加工价格']:
            with self.subTest(message=message):
                result = preserve_machining_on_spec_followup(conversation(initial_quote()), message, extracted)
                self.assertEqual(result, extracted)

    def test_known_machining_survives_reordered_rows_and_lost_provider_fields(self):
        original = initial_quote()
        original['items'][0].update(tapping='left', through_hole_count=1,
                                   holes=[{'side': 'A', 'positionMm': 30, 'type': 'through'}])
        original['items'][1].update(tapping='both', tapping_ports={'left': [True], 'right': [True]})
        original['items'][2].update(tapping='none', miter45_count=1,
                                   miter_cut={'left': {'enabled': True, 'side': 'AC', 'direction': 'up'},
                                              'right': {'enabled': False}})
        original['clarifications'] = [{'field': 'holes', 'stage': 'order', 'question': '孔位从哪端量？'}]
        extracted = initial_quote()
        extracted['items'].reverse()
        extracted['province'] = '湖南'
        result = preserve_machining_on_spec_followup(conversation(original), '发到湖南', extracted)
        self.assertEqual(result['items'], list(reversed(original['items'])))
        self.assertEqual(result['clarifications'], original['clarifications'])

    def test_identical_old_states_can_follow_a_dimension_change(self):
        original = initial_quote()
        for row in original['items']:
            row['tapping'] = 'none'
        extracted = copy.deepcopy(original)
        extracted['items'][0].update(length=400, tapping='both')
        result = preserve_machining_on_spec_followup(conversation(original), '390改为400mm', extracted)
        self.assertEqual(result['items'][0]['length'], 400)
        self.assertEqual(result['items'][0]['tapping'], 'none')

    def test_ambiguous_duplicate_rows_do_not_exchange_machining(self):
        original = initial_quote()
        original['items'] = [dict(original['items'][0], source_row=3, tapping='left'),
                             dict(original['items'][0], source_row=3, tapping='right')]
        extracted = copy.deepcopy(original)
        extracted['province'] = '湖南'
        for row in extracted['items']:
            row['tapping'] = 'both'
        result = preserve_machining_on_spec_followup(conversation(original), '湖南长沙', extracted)
        self.assertTrue(all(row['tapping'] is None for row in result['items']))
        self.assertEqual(len(result['clarifications']), 2)
        review = build_review(result, quote_profile(result, 'standard')[1])
        self.assertFalse(review['can_confirm'])
        self.assertIn('对应关系不明确', review['blocking_questions'][0])

    def test_new_line_does_not_inherit_another_profiles_holes(self):
        original = initial_quote()
        original['items'] = [dict(original['items'][0], tapping='both')]
        extracted = copy.deepcopy(original)
        extracted['items'].append(dict(original['items'][0], length=800))
        result = preserve_machining_on_spec_followup(conversation(original), '再加800mm四根', extracted)
        self.assertEqual(result['items'][0]['tapping'], 'both')
        self.assertIsNone(result['items'][1]['tapping'])
        self.assertIn('第2项', result['clarifications'][0]['question'])

    def test_root_defaults_and_mixed_materials_are_handled_without_mutating_boards(self):
        original = initial_quote()
        original['tapping'] = 'none'
        for row in original['items']:
            row.pop('tapping')
        board = {'product': 'aluminum_plate', 'width': 300, 'height': 200,
                 'thickness': 2, 'quantity': 1, 'color': 'natural'}
        original['items'].append(board)
        extracted = copy.deepcopy(original)
        extracted['tapping'] = 'both'
        extracted['machining_confirmed'] = True
        result = preserve_machining_on_spec_followup(conversation(original), '地址是湖南', extracted)
        self.assertNotIn('tapping', result)
        self.assertNotIn('machining_confirmed', result)
        self.assertTrue(all(row['tapping'] == 'none' for row in result['items'][:-1]))
        self.assertEqual(result['items'][-1], board)

    def test_answer_and_first_quote_are_left_to_extraction(self):
        for history, spec in [([], initial_quote()), (conversation(initial_quote()), {'intent': 'answer', 'answer': '你好'})]:
            self.assertEqual(preserve_machining_on_spec_followup(history, '湖南长沙', spec), spec)


class MachiningAuthorizationRouteTest(unittest.TestCase):
    def setUp(self):
        self.app = Flask(__name__)
        self.app.config.update(TESTING=True, SECRET_KEY='machining-authorization',
                               JWT_SECRET_KEY='machining-authorization-secret-32-characters',
                               SQLALCHEMY_DATABASE_URI='sqlite:///:memory:')
        db.init_app(self.app)
        JWTManager(self.app)
        self.app.register_blueprint(ai_bp)
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.create_all()
        db.session.add(User(id='authorization', username='authorization', phone='authorization',
                            password_hash='unused', membership_level='standard'))
        db.session.add(AISettings(id=1, enabled=True))
        db.session.commit()
        self.client = self.app.test_client()
        self.headers = {'Authorization': 'Bearer ' + create_access_token(identity='authorization')}
        self.env = patch.dict('os.environ', {'AI_PROVIDER': 'qwen', 'DASHSCOPE_API_KEY': 'test', 'AI_QWEN_BASE_URL': 'https://example.test/v1'})
        self.env.start()
        self.client.post('/api/ai/status', json={}, headers=self.headers)

    def tearDown(self):
        self.env.stop()
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def test_dimension_and_address_followup_does_not_accept_assistant_tapping_advice(self):
        original = initial_quote()
        account = db.session.get(AIAccount, 'u:authorization')
        account.history = conversation(original)
        db.session.commit()
        extracted = copy.deepcopy(original)
        extracted['province'] = '湖南'
        for row in extracted['items']:
            row.update(tapping='both', machining_confirmed=True)
        with patch('app.routes.ai_chat.provider_extract', return_value=(json.dumps(extracted), 0, {})) as provider:
            response = self.client.post('/api/ai/chat', headers=self.headers, json={
                'message': FOLLOWUP, 'request_id': '00000000-0000-4000-8000-000000000001'})
        self.assertEqual(response.status_code, 200)
        provider.assert_called_once()
        quote = response.json['quote']
        expected = quote_profile({**original, 'province': '湖南'}, 'standard')[1]
        self.assertEqual(quote['subtotal'], expected['subtotal'])
        self.assertEqual(quote['shipping_fee'], expected['shipping_fee'])
        self.assertEqual(quote['quantity'], 12)
        self.assertEqual(quote['length_m'], 10.44)
        self.assertTrue(all(row['spec']['tapping'] == 'none' for row in quote['items']))
        self.assertTrue(all(row['tapping'] is None for row in quote['source_spec']['items']))
        saved = json.loads(db.session.get(AIAccount, 'u:authorization').history[-1]['content'])
        self.assertTrue(all(row['tapping'] is None for row in saved['items']))
        self.assertFalse(response.json['review']['ready'])
