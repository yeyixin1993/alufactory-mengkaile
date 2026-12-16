import json
import secrets
import unittest
import uuid
from datetime import datetime
from unittest.mock import MagicMock, patch

from flask import Flask
from flask_jwt_extended import JWTManager, create_access_token

from app.ai_conversations import adopt_orphan_requests
from app.ai_models import AIAccount, AIConversationMessage, AILedger, AIRequest, AISettings, SCALE
from app.ai_provider import BEIJING
from app.models.user import User, db
from app.routes.ai_chat import ai_bp
from app.routes.designer_assistant import designer_assistant_bp, parse_intent

ROUTE = 'app.routes.designer_assistant.'
COMMAND = '生成2020框架 宽1000 深500 高800'
RESULT = json.dumps({'commands': [COMMAND], 'reply': '请核对。'})


class DesignerAssistantTest(unittest.TestCase):
    def setUp(self):
        app = Flask(__name__)
        app.config.update(TESTING=True, SECRET_KEY=secrets.token_hex(32),
                          SQLALCHEMY_DATABASE_URI='sqlite:///:memory:')
        db.init_app(app)
        JWTManager(app)
        app.register_blueprint(ai_bp)
        app.register_blueprint(designer_assistant_bp)
        self.ctx = app.app_context()
        self.ctx.push()
        db.create_all()
        db.session.add(User(id='buyer', username='buyer', phone='1', password_hash='x'))
        db.session.add(AISettings(id=1, enabled=True, markup_bps=1000))
        db.session.commit()
        self.client = app.test_client()
        self.headers = {'Authorization': 'Bearer ' + create_access_token(identity='buyer')}
        self.body = {'request_id': str(uuid.uuid4()), 'message': '帮我搭一个2020架子，宽1米、深50厘米、高80厘米',
                     'context': '当前没有选中任何型材'}
        self.configured = patch(ROUTE + 'is_configured', return_value=True)
        self.configured.start()
        self.extract = patch(ROUTE + 'extract_intent', return_value=(RESULT, 100000, {}))
        self.model = self.extract.start()

    def tearDown(self):
        self.extract.stop()
        self.configured.stop()
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def post(self, headers=None, **overrides):
        return self.client.post('/api/ai/designer', headers=headers, json={**self.body, **overrides})

    def test_sales_history_is_isolated_billing_and_retries_are_shared(self):
        response = self.post(self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json['commands'], [COMMAND])
        self.assertAlmostEqual(response.json['charged_cny'], .0011)
        self.assertAlmostEqual(response.json['balance_cny'], 4.9989)
        self.assertEqual(self.post(self.headers).json, response.json)
        self.assertEqual(self.post(self.headers, context='已选横梁').status_code, 409)
        self.assertEqual(self.model.call_count, 1)
        self.assertEqual(AILedger.query.filter_by(kind='usage').one().delta, -110000)
        self.assertNotIn('选中', AIRequest.query.one().message)
        self.assertEqual(adopt_orphan_requests(), 0)
        sales = self.client.post('/api/ai/status', headers=self.headers, json={}).json
        self.assertEqual(sales['history'], [])
        self.assertAlmostEqual(sales['balance_cny'], 4.9989)
        self.assertEqual(AIConversationMessage.query.count(), 0)
        self.assertEqual(db.session.get(AIAccount, 'u:buyer').history, [])

    def test_guest_budget_and_request_validation(self):
        token = self.post().json['visitor_token']
        self.assertTrue(token)
        guest = AIAccount.query.one()
        self.assertAlmostEqual(guest.balance / SCALE, .9989)
        guest.balance = 0
        db.session.commit()
        response = self.post(visitor_token=token, request_id=str(uuid.uuid4()))
        self.assertEqual(response.json['reason'], 'trial_exhausted')
        self.assertEqual(self.post(visitor_token='invalid').status_code, 400)
        self.assertEqual(self.post(message='').status_code, 400)
        self.assertEqual(self.post(context='选' * 2001).status_code, 400)
        self.assertEqual(self.post(scene={'items': []}).status_code, 400)
        self.assertEqual(self.model.call_count, 1)

    def test_offline_price_questions_never_edit(self):
        with patch(ROUTE + 'is_configured', return_value=False):
            self.assertEqual(self.post(self.headers).status_code, 503)
            answer = self.post(self.headers, message='两端攻丝多少钱？')
        self.assertEqual(answer.json['commands'], [])
        self.assertIn('元', answer.json['reply'])
        self.assertEqual(answer.json['charged_cny'], 0)
        self.model.assert_not_called()

    def test_lock_limits_and_disabled_service(self):
        self.client.post('/api/ai/status', headers=self.headers, json={})
        buyer = db.session.get(AIAccount, 'u:buyer')
        buyer.busy = 'sales'
        db.session.commit()
        self.assertEqual(self.post(self.headers).status_code, 409)
        self.assertEqual(buyer.busy, 'sales')
        with patch(ROUTE + 'rate_limit', return_value=False):
            self.assertEqual(self.post(self.headers).status_code, 429)
        buyer.enabled = False
        db.session.commit()
        self.assertEqual(self.post(self.headers).status_code, 503)
        self.model.assert_not_called()

    def test_unsupported_command_and_timeout_release_account_without_charge(self):
        self.model.return_value = (json.dumps({'commands': ['提交订单'], 'reply': '已完成'}), 100000, {})
        self.assertEqual(self.post(self.headers).status_code, 502)
        self.model.side_effect = TimeoutError('private details')
        response = self.post(self.headers, request_id=str(uuid.uuid4()))
        self.assertEqual(response.status_code, 502)
        self.assertNotIn('private details', str(response.json))
        buyer = db.session.get(AIAccount, 'u:buyer')
        self.assertEqual(buyer.balance, 5 * SCALE)
        self.assertIsNone(buyer.busy)
        self.assertEqual({r.status for r in AIRequest.query.all()}, {'invalid', 'reconcile'})

    def test_allowlist_and_no_chained_actions(self):
        for cmd in ['两端攻丝', '自动打孔攻丝', '选中型材自动打孔攻丝', '缩短5mm', '左端延长20mm', '整体上移20mm', '高度1860处加内嵌层板',
                    '删除最底下的层板', '左侧加全盖侧板', '加背板', '选中第2根型材', '检查干涉', '修复干涉']:
            self.assertEqual(parse_intent(json.dumps({'commands': [cmd], 'reply': ''}), cmd)['commands'], [cmd])
        for commands in [['两端攻丝', '删除选中'], ['撤销\n删除选中'], ['前侧加侧板'], ['提交订单'], [{'scene': {}}]]:
            with self.assertRaises(ValueError):
                parse_intent(json.dumps({'commands': commands, 'reply': ''}), '任意')
        with self.assertRaises(ValueError):
            parse_intent(RESULT, '怎么搭框架？')
        for cmd, message in [('删除选中', '不要删除选中'), ('删除选中', '重做'), ('全部型材改松绿', '这根改松绿'),
                             ('两端攻丝', '两端攻丝多少钱'), ('左端攻丝', '先左端攻丝然后改长度')]:
            with self.assertRaises(ValueError):
                parse_intent(json.dumps({'commands': [cmd], 'reply': ''}), message)
        result = {'commands': [], 'reply': '你想做多高的框架？'}
        self.assertEqual(parse_intent(json.dumps(result), '搭框架'), result)

    def test_auto_drill_tap_proposals_preserve_scope(self):
        for command, message in [('自动打孔攻丝', '请给整个架子各连接处钻孔并攻丝'),
                                 ('选中型材自动打孔攻丝', '帮我把所选型材参与的接点开孔攻牙'),
                                 ('自动打孔攻丝 全部通孔', '整个架子钻孔并攻丝，用双通孔方案'),
                                 ('选中型材自动打孔攻丝 全部通孔', '所选型材打孔攻丝，沉头孔全部换成通孔配半圆头螺丝')]:
            with self.subTest(command=command):
                self.model.return_value = (json.dumps({'commands': [command], 'reply': '已加工'}), 100000, {})
                response = self.post(self.headers, message=message, request_id=str(uuid.uuid4()))
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json['commands'], [command])
                self.assertIn('请核对', response.json['reply'])
                self.assertNotIn('已加工', response.json['reply'])

    def test_auto_drill_tap_requires_both_operations_and_exact_scope(self):
        for message in ['只做两端攻丝', '整架自动打孔', '不要一键打孔攻丝', '取消自动打孔攻丝',
                        '自动打孔攻丝多少钱', '打孔攻丝怎么做', '整架2040自动打孔攻丝',
                        '只给3030打孔攻丝', 'H1接点打孔攻丝', '距端面12mm打孔攻丝',
                        '选中型材自动打孔攻丝', '这根钻孔攻丝', '只给立柱自动打孔攻丝', '给一个接点打孔攻丝']:
            with self.subTest(message=message), self.assertRaises(ValueError):
                parse_intent(json.dumps({'commands': ['自动打孔攻丝'], 'reply': ''}), message)
        with self.assertRaises(ValueError):
            parse_intent(json.dumps({'commands': ['选中型材自动打孔攻丝'], 'reply': ''}), '整架自动打孔攻丝')

    def test_all_through_requires_explicit_matching_mode_and_scope(self):
        through = '自动打孔攻丝 全部通孔'
        selected = '选中型材' + through
        for command in (through, selected):
            result = parse_intent(json.dumps({'commands': [command], 'reply': ''}), command)
            self.assertEqual(result['commands'], [command])
        for command, message in [
            (through, '整架打孔攻丝'), (through, '双通孔'), (through, '全部通孔，帮我两端攻丝'),
            (through, '整架自动打孔攻丝，部分用通孔'), (through, '请问自动打孔攻丝双通孔是什么'),
            (through, '整架自动打孔攻丝，不要双通孔'), (through, '自动打孔攻丝，双通孔距端面12mm'),
            (through, '自动打孔攻丝，A面全部通孔'), (through, '给一个接点打孔攻丝，全部通孔'),
            (through, selected), (selected, through), ('自动打孔攻丝', through),
            ('选中型材自动打孔攻丝', selected), ('两端攻丝', through), ('左端攻丝', selected),
            ('两端攻丝', '给选中型材开孔并攻丝'), ('全部型材两端攻丝', '整架全部打孔攻丝，双通孔'),
        ]:
            with self.subTest(command=command, message=message), self.assertRaises(ValueError):
                parse_intent(json.dumps({'commands': [command], 'reply': ''}), message)

    def test_qwen_sends_only_summary_with_cached_prompt_billing(self):
        self.extract.stop()
        provider = MagicMock()
        provider.__enter__.return_value.read.return_value = json.dumps({
            'choices': [{'finish_reason': 'stop', 'message': {'content': RESULT}}],
            'usage': {'prompt_tokens': 1000, 'completion_tokens': 50,
                      'prompt_tokens_details': {'cached_tokens': 100}},
        }).encode()
        with patch(ROUTE + 'connection', return_value=('https://example.test', secrets.token_hex(16))), \
             patch.dict('os.environ', {'AI_PROVIDER': 'qwen', 'AI_QWEN_CACHED_INPUT_CNY_PER_MILLION': '0.04'}), \
             patch(ROUTE + 'urllib.request.urlopen', return_value=provider) as send:
            response = self.post(self.headers)
        self.assertEqual(response.status_code, 200)
        messages = json.loads(send.call_args.args[0].data)['messages']
        self.assertEqual([m['role'] for m in messages], ['system', 'user'])
        self.assertEqual(json.loads(messages[1]['content']), {k: self.body[k] for k in ('message', 'context')})
        self.assertAlmostEqual(response.json['charged_cny'], .0002464)

    def test_deepseek_verified_usage_only(self):
        self.extract.stop()
        now = int(datetime(2026, 12, 8, 10, tzinfo=BEIJING).timestamp())
        reply = {
            'created': now,
            'choices': [{'finish_reason': 'stop', 'message': {'content': RESULT}}],
            'usage': {'prompt_tokens': 1000, 'completion_tokens': 50, 'prompt_cache_hit_tokens': 100},
        }
        with patch(ROUTE + 'connection', return_value=('https://example.test', secrets.token_hex(16))), \
             patch.dict('os.environ', {'AI_PROVIDER': 'deepseek'}), \
             patch(ROUTE + 'time.time', return_value=now), patch(ROUTE + 'urllib.request.urlopen') as send:
            send.return_value.__enter__.return_value.read.return_value = json.dumps(reply).encode()
            first = self.post(self.headers)
            self.assertEqual(first.status_code, 200)
            self.assertAlmostEqual(first.json['charged_cny'], .0024244)
            reply['usage']['prompt_cache_hit_tokens'] = 1100
            send.return_value.__enter__.return_value.read.return_value = json.dumps(reply).encode()
            second = self.post(self.headers, request_id=str(uuid.uuid4()))
            self.assertEqual(second.status_code, 502)
            self.assertEqual(second.json['charged_cny'], 0)
            self.assertEqual(second.json['balance_cny'], first.json['balance_cny'])
