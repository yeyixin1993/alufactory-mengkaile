import io
import json
import uuid
import unittest
from unittest.mock import patch
import pypdfium2 as pdfium
import test_ai_chat as fixtures
from test_ai_attachments import attachment, png
from app.ai_models import AIAccount
from app.models.user import db
from app.routes.ai_chat import compact_context, retain_quote_context

SPEC = {'items': [dict(model='3060', color='natural', length=n, quantity=2, tapping='none') for n in (500, 900)], 'province': '浙江'}

class ContextTests(unittest.TestCase):
    def test_latest_list_survives_many_answers_and_older_quotes(self):
        old = {'role':'assistant', 'content':json.dumps({'model':'2020'})}
        latest = {'role':'assistant', 'content':json.dumps(SPEC)}
        history = [old, latest]
        for i in range(8):
            history = retain_quote_context(history + [{'role':'user','content':'咨询'}, {'role':'assistant','content':'说明'}])
        self.assertIn(latest, history)
        self.assertNotIn(old, history)
        compact = compact_context(history + [{'role':'assistant','content':json.dumps({'intent':'answer','answer':'说明'})}])
        self.assertTrue(any(h['content'] == json.dumps(SPEC, ensure_ascii=False, separators=(',', ':')) for h in compact))

class AttachmentFollowupTests(unittest.TestCase):
    setUp = fixtures.AIChatTest.setUp
    tearDown = fixtures.AIChatTest.tearDown
    headers = fixtures.AIChatTest.headers

    def send(self, message, files=None):
        data = {'message': message, 'request_id':str(uuid.uuid4())}
        if files is not None:
            data['attachments'] = files
        return self.client.post('/api/ai/chat', headers=self.headers(), json=data)

    @patch('app.routes.ai_chat.provider_name', return_value='deepseek')
    @patch('app.routes.ai_chat.provider_extract')
    def test_image_then_unsolicited_condition_keeps_original_source_and_latest_list(self, provider, _):
        self.app.config['PROFILE_COLOR_PROCESSES_ENABLED'] = True
        provider.return_value = (json.dumps(SPEC), 0, {})
        first = self.send('按附件报价', [attachment('清单.png', png(), 'image/png')])
        self.assertEqual(first.status_code, 200)
        images = provider.call_args.args[2]
        updated = {**SPEC, 'items': [{**r, 'color':'black', 'section':'colored'} for r in SPEC['items']]}
        provider.return_value = (json.dumps(updated), 0, {})
        second = self.send('都是3060，黑色截面彩色')
        self.assertEqual(second.status_code, 200)
        self.assertEqual(provider.call_count, 2)
        self.assertEqual(provider.call_args.args[2], images)
        self.assertIn('后续修改优先', provider.call_args.args[1])
        self.assertEqual(len(second.json['quote']['items']), 2)
        self.assertTrue(second.json['needs_confirmation'])
        self.send('确认以上识别信息')
        self.assertEqual(provider.call_count, 2)
        self.send('发浙江杭州')
        self.assertEqual(provider.call_count, 3)
        self.assertEqual(provider.call_args.args[2], images)
        self.assertFalse(json.loads(db.session.get(AIAccount, 'u:vip').history[-1]['content'])['_visual_pending'])

    @patch('app.routes.ai_chat.provider_name', return_value='deepseek')
    @patch('app.routes.ai_chat.provider_extract', return_value=(json.dumps(SPEC), 0, {}))
    def test_pdf_is_reused_and_reset_does_not_leak_old_attachment(self, provider, _):
        pdf = pdfium.PdfDocument.new()
        pdf.new_page(100,100)
        out = io.BytesIO()
        pdf.save(out)
        pdf.close()
        self.send('报价', [attachment('清单.pdf', out.getvalue())])
        self.send('收货地址杭州')
        self.assertIn('清单.pdf', provider.call_args.args[1])
        self.assertEqual(len(provider.call_args.args[2]), 1)
        response = self.client.post('/api/ai/reset', headers=self.headers(), json={})
        self.assertEqual(response.status_code, 200)
        self.send('另一个报价')
        self.assertEqual(len(provider.call_args.args), 2)
        self.assertNotIn('清单.pdf', provider.call_args.args[1])
