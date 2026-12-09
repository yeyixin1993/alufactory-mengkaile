import copy
import json
import math
import unittest
from unittest.mock import patch
import test_ai_chat as fixtures
from app.ai_models import AIAccount
from app.models.user import db
from app.ai_quote import quote_profile, quote_single, CATALOG, rounded
from app.ai_shipping import shipping_selection

SPEC = {'items':[dict(model='3060',color='natural',section='natural',length=1600,quantity=8,tapping='none')], 'province':'浙江', '_visual_pending':True, 'clarifications':[{'stage':'order','question':'请核对加工要求'}]}

class ShippingTest(unittest.TestCase):
    def test_courier_tariff_overrides_cheapest(self):
        before = quote_profile(SPEC, 'standard')[1]
        self.assertEqual(before['shipping_method'], 'anneng')
        for method in CATALOG['shipping']:
            quote = quote_profile({**SPEC, 'shipping_method':method}, 'standard')[1]
            rate = CATALOG['shipping'][method]['浙江']
            expected = rate['first'] + (max(0, math.ceil(quote['weight_kg']-15))*rate['next'] if method=='anneng' else (max(1,math.ceil(quote['weight_kg']))-1)*rate['next']+20)
            self.assertEqual(quote['shipping_method'], method)
            self.assertEqual(quote['shipping_fee'], rounded(expected))
            self.assertEqual(quote['subtotal'], before['subtotal'])
            self.assertEqual(quote['total'], rounded(before['subtotal']+expected))
        self.assertEqual(quote_single({**SPEC['items'][0],'province':'浙江','shipping_method':'standard'},'standard')[1]['shipping_method'], 'standard')

    def test_pending_and_unsupported_never_switch_to_cheapest(self):
        for changes in ({'province':None,'shipping_method':'standard'}, {'shipping_method':'未知快递'}):
            quote = quote_profile({**SPEC, **changes}, 'standard')[1]
            self.assertTrue(quote['shipping_pending'])
            self.assertIsNone(quote['shipping_fee'])
            self.assertEqual(quote['shipping_method'], changes['shipping_method'])
        self.assertEqual(shipping_selection('请发运改成德邦快递'),'standard')
        self.assertIsNone(shipping_selection('德邦快递多少钱？'))

class ShippingRouteTest(unittest.TestCase):
    setUp=fixtures.AIChatTest.setUp
    tearDown=fixtures.AIChatTest.tearDown
    headers=fixtures.AIChatTest.headers
    status=fixtures.AIChatTest.status

    def send(self, text, n):
        return self.client.post('/api/ai/chat',headers=self.headers(),json={'message':text,'request_id':f'00000000-0000-4000-8000-{n:012d}'})

    @patch('app.routes.ai_chat.provider_extract')
    def test_shipping_change_keeps_pending_list_and_persists(self, provider):
        self.status()
        account=db.session.get(AIAccount,'u:vip')
        account.history=[{'role':'assistant','content':json.dumps(SPEC)}]
        db.session.commit()
        response=self.send('请发运改成德邦快递',1)
        self.assertEqual(response.status_code,200)
        quote=response.json['quote']
        self.assertEqual(quote['shipping_method'],'standard')
        self.assertEqual(quote['source_spec']['items'],SPEC['items'])
        self.assertEqual(quote['source_spec']['clarifications'],SPEC['clarifications'])
        self.assertTrue(response.json['needs_confirmation'])
        self.assertIn('已选择德邦快递',response.json['reply'])
        self.assertEqual(response.json['charged_cny'],0)
        provider.assert_not_called()
        provider.return_value=(json.dumps({**SPEC, 'shipping_method':'auto'}),0,{})
        self.assertEqual(self.send('收货浙江杭州',2).json['quote']['shipping_method'],'standard')
        self.assertEqual(self.send('改用最便宜的快递',3).json['quote']['shipping_method'],'anneng')
