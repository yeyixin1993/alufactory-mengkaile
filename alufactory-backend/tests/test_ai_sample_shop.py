import json
import unittest
from unittest.mock import patch
import test_ai_chat as fixtures
from app.ai_advice import sample_shop_advice, SAMPLE_SHOP_URL
from app.ai_models import AIAccount
from app.models.user import db
from app.ai_quote_edits import latest_quote_spec

class SampleShopTest(unittest.TestCase):
    def test_links_use_owners_shop_without_inventory_promises(self):
        for message in ['色卡链接', '样品怎么买', '有小样吗', '喷砂水性漆色卡多少钱', '淘宝店铺链接', '色卡']:
            with self.subTest(message=message):
                reply = sample_shop_advice(message)
                self.assertIn(SAMPLE_SHOP_URL, reply['answer'])
                self.assertIn('萌开了家居', reply['answer'])
                self.assertEqual(reply['guidance'], [{'kind':'sample_shop'}])
        for message in ['收到色卡有色差', '不要样品', '黑色喷漆截面彩色', '样品尺寸不对']:
            self.assertIsNone(sample_shop_advice(message))

class SampleShopRouteTest(unittest.TestCase):
    setUp=fixtures.AIChatTest.setUp
    tearDown=fixtures.AIChatTest.tearDown
    headers=fixtures.AIChatTest.headers
    status=fixtures.AIChatTest.status

    @patch('app.routes.ai_chat.provider_extract')
    def test_active_quote_survives_sample_link_request(self, provider):
        self.status()
        original = {**fixtures.SPEC, '_visual_pending': True}
        account = db.session.get(AIAccount, 'u:vip')
        account.history = [{'role':'assistant','content':json.dumps(original)}]
        db.session.commit()
        response=self.client.post('/api/ai/chat', headers=self.headers(), json={
            'message':'给我水性漆色卡链接', 'request_id':'00000000-0000-4000-8000-000000000001'})
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json['rule_id'],'sample-taobao-shop')
        self.assertEqual(response.json['charged_cny'],0)
        self.assertIsNone(response.json['quote'])
        self.assertEqual(response.json['guidance'],[{'kind':'sample_shop'}])
        self.assertEqual(latest_quote_spec(db.session.get(AIAccount,'u:vip').history),original)
        provider.assert_not_called()
