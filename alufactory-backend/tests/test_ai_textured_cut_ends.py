import json
import unittest
from unittest.mock import patch
from flask import Flask
import test_ai_chat as fixtures
from app.ai_color_process import (color_process_advice, color_process_catalog,
    correct_surface_process_answer, normalize_surface_spec, process_knowledge_text)

SCREENSHOT = '另外，黑色喷砂截面黑色属于喷涂砂纹工艺，最长可做3米，这些长度都没问题。\n杭州发货可以，运费在购物车按地址确认。'

class TexturedCutEndTest(unittest.TestCase):
    def test_screenshot(self):
        answer = correct_surface_process_answer(SCREENSHOT)
        self.assertNotIn('截面黑色属于喷涂砂纹', answer)
        self.assertNotIn('这些长度都没问题', answer)
        self.assertIn('喷涂砂纹只支持截面本色，不能做截面彩色', answer)
        self.assertIn('喷砂阳极氧化或喷砂高定水性漆', answer)
        self.assertIn('杭州发货可以，运费在购物车按地址确认。', answer)
        self.assertEqual(correct_surface_process_answer(answer), answer)

    def test_unrelated_answers(self):
        for answer in ('黑色喷砂阳极氧化支持截面彩色。', '喷涂砂纹只支持截面本色。', '材料合计123元。'):
            self.assertEqual(correct_surface_process_answer(answer), answer)

    def test_catalog_and_quotes(self):
        app = Flask(__name__)
        app.config['PROFILE_COLOR_PROCESSES_ENABLED'] = True
        with app.app_context():
            catalog = color_process_catalog()
            for color in catalog['colors']:
                if 'textured' not in color['allowedProcesses']:
                    continue
                spec = dict(model='2020', color=color['id'], surfaceProcess='textured', section='colored', length=1000)
                normalized, error = normalize_surface_spec(spec)
                self.assertIn('不能做截面彩色', error)
                self.assertEqual(normalized['surfaceProcess'], 'textured')
                self.assertEqual(normalized['section'], 'colored')
                self.assertIsNone(normalize_surface_spec({**spec, 'section': 'natural'})[1])
            answer = color_process_advice('黑色喷涂砂纹截面黑色可以吗')['answer']
            self.assertIn('您指定的截面方式目前不销售', answer)
            self.assertIn('截面本色', answer)
            self.assertIn('不能据此判断为喷涂砂纹', process_knowledge_text())

class TexturedReplyRouteTest(unittest.TestCase):
    setUp = fixtures.AIChatTest.setUp
    tearDown = fixtures.AIChatTest.tearDown
    headers = fixtures.AIChatTest.headers

    @patch('app.routes.ai_chat.provider_extract')
    def test_model_reply_and_history(self, provider):
        from app.ai_models import AIAccount
        from app.models.user import db
        provider.return_value = (json.dumps({'intent': 'answer', 'answer': SCREENSHOT}), 0, {})
        response = self.client.post('/api/ai/chat', headers=self.headers(), json={
            'message': '这批发杭州可以吗', 'request_id': '00000000-0000-4000-8000-000000000001'})
        self.assertEqual(response.status_code, 200)
        provider.assert_called_once()
        self.assertEqual(response.json['reply'], correct_surface_process_answer(SCREENSHOT))
        self.assertEqual(db.session.get(AIAccount, 'u:vip').history[-1]['content'], response.json['reply'])
