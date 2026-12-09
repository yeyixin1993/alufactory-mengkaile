import json
import unittest
from unittest.mock import patch
from flask import Flask
import test_ai_chat as fixtures
from app.ai_color_process import _processes, color_process_advice, normalize_surface_spec, is_surface_selection
from app.ai_models import AIAccount
from app.models.user import db

MESSAGE = '都是3060，喷砂喷漆黑色截面彩色'

class PaintAliasTest(unittest.TestCase):
    def test_alias_selects_only_water_based(self):
        for name in ('喷漆', '喷砂喷漆', '水性漆'):
            self.assertEqual(_processes(name), ['water_based'])
        self.assertEqual(_processes('喷砂'), [])
        self.assertEqual(_processes('喷涂砂纹'), ['textured'])
        self.assertTrue(is_surface_selection(MESSAGE))
        self.assertFalse(is_surface_selection('喷漆和阳极氧化有什么区别？'))

    def test_advice_and_normalization_use_water_based(self):
        app = Flask(__name__)
        app.config['PROFILE_COLOR_PROCESSES_ENABLED'] = True
        with app.app_context():
            answer = color_process_advice('黑色喷漆截面彩色可以吗')['answer']
            self.assertIn('喷砂高定水性漆', answer)
            self.assertNotIn('阳极氧化', answer)
            self.assertNotIn('喷涂砂纹', answer)
            for alias in ('喷漆', '喷砂喷漆', '水性漆'):
                spec, error = normalize_surface_spec(dict(color='black', surfaceProcess=alias, section='colored', length=2000))
                self.assertIsNone(error)
                self.assertEqual(spec['surfaceProcess'], 'water_based')
                self.assertEqual(spec['surfaceCutEnd'], 'colored')

class PaintAliasRouteTest(unittest.TestCase):
    setUp = fixtures.AIChatTest.setUp
    tearDown = fixtures.AIChatTest.tearDown
    headers = fixtures.AIChatTest.headers
    status = fixtures.AIChatTest.status

    @patch('app.routes.ai_chat.provider_extract')
    def test_selection_updates_quote_instead_of_faq(self, provider):
        self.app.config['PROFILE_COLOR_PROCESSES_ENABLED'] = True
        self.status()
        spec = {'items': [dict(model='3060', color='natural', length=900, quantity=4, tapping='none')], 'province': '浙江'}
        account = db.session.get(AIAccount, 'u:vip')
        account.history = [{'role': 'assistant', 'content': json.dumps(spec)}]
        db.session.commit()
        updated = {**spec, 'items': [{**spec['items'][0], 'color': 'black', 'surfaceProcess': '喷漆', 'section': 'colored'}]}
        provider.return_value = (json.dumps(updated), 0, {})
        response = self.client.post('/api/ai/chat', headers=self.headers(), json={
            'message': MESSAGE, 'request_id': '00000000-0000-4000-8000-000000000001'})
        self.assertEqual(response.status_code, 200)
        provider.assert_called_once()
        self.assertNotEqual(response.json.get('rule_id'), 'color-process-catalog')
        row = response.json['quote']['items'][0]['spec']
        self.assertEqual((row['model'], row['surfaceProcess'], row['section']), ('3060', 'water_based', 'colored'))
        self.assertEqual((row['length'], row['quantity'], row['province']), (900, 4, '浙江'))
