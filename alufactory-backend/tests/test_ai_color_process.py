"""Live experimental sales rules are shared by AI knowledge, quotes and cart handoff."""
import json
import unittest
from unittest.mock import patch
from flask import Flask
from flask_jwt_extended import JWTManager, create_access_token
from app.models.user import db, User
from app.profile_colors import profile_colors_bp, seed_profile_colors, ProfileColor
from app.ai_models import AISettings, AIAccount
from app.routes.ai_chat import ai_bp, provider_extract
from app.ai_advice import surface_process_advice, catalog_price_advice, SURFACE_PROCESS_ANSWER
from app.ai_color_process import color_process_catalog, color_process_advice, process_knowledge_text
from app.ai_quote import quote_single, quote_profile, normalize_extracted_spec
from app.ai_order import cart_configuration, apply_configuration
from app.profile_pricing import profile_price_per_meter


class AIColorProcessTest(unittest.TestCase):
    def setUp(self):
        self.app=Flask(__name__)
        self.app.config.update(TESTING=True, SECRET_KEY='test', JWT_SECRET_KEY='color-test-key-at-least-32-characters',
            SQLALCHEMY_DATABASE_URI='sqlite:///:memory:', PROFILE_COLOR_PROCESSES_ENABLED=True)
        db.init_app(self.app); JWTManager(self.app)
        self.app.register_blueprint(profile_colors_bp); self.app.register_blueprint(ai_bp)
        self.ctx=self.app.app_context(); self.ctx.push(); db.create_all(); seed_profile_colors()
        db.session.add(User(id='owner',username='owner',phone='13900000888',password_hash='x',is_admin=True,membership_level='vip'))
        db.session.add(AISettings(id=1,enabled=True,markup_bps=1000)); db.session.commit()
        self.client=self.app.test_client()
        self.headers={'Authorization':'Bearer '+create_access_token(identity='owner')}

    def tearDown(self):
        db.session.remove(); db.drop_all(); self.ctx.pop()

    def spec(self, **updates):
        return dict(dict(model='2020',color='sapphire_blue',length=1000,quantity=2,section='colored',
                         tapping='none',province='广东',machining_confirmed=True,accessories='none'), **updates)

    def answer(self, question, membership='standard'):
        result=color_process_advice(question,membership)
        self.assertIsNotNone(result,question)
        return result['answer']

    def test_gate_preserves_legacy_rules_without_database_query(self):
        self.app.config['PROFILE_COLOR_PROCESSES_ENABLED']=False
        with patch('app.profile_colors.registry_payload', side_effect=AssertionError('must not query disabled registry')):
            self.assertIsNone(color_process_catalog())
            self.assertEqual(surface_process_advice('彩色是什么表面工艺')['answer'],SURFACE_PROCESS_ANSWER)
            reply, quote=quote_single(self.spec(color='pink',section='natural'), 'standard')
            self.assertIsNotNone(quote,reply)
            self.assertEqual(quote['spec']['section'],'colored')
            cart=cart_configuration(self.spec(color='pink',section='colored'),'standard')
            self.assertNotIn('surfaceProcess',cart['config'])
            self.assertNotIn('surfaceCutEnd',cart['config'])

    def test_color_process_cut_and_length_answers(self):
        answer=self.answer('宝石蓝的工艺和最长长度是什么')
        self.assertIn('喷砂阳极氧化，截面彩色，最长1.5米',answer)
        self.assertIn('喷砂高定水性漆，截面彩色，最长3米',answer)
        self.assertNotIn('截面本色',answer)
        self.assertIn('不销售',self.answer('宝石蓝阳极氧化可以截面本色吗'))
        self.assertIn('超出',self.answer('宝石蓝阳极氧化可以做3米长吗'))
        self.assertIn('截面本色或截面彩色，最长3米',self.answer('黑色阳极氧化最长多少'))
        self.assertIn('截面彩色，最长3米',self.answer('亮银色水性漆截面本色可以吗'))
        self.assertIn('不销售',self.answer('亮银色水性漆截面本色可以吗'))

    def test_natural_and_bright_silver_are_distinct(self):
        self.assertIn('银白',self.answer('银色最长多少米'))
        answer=self.answer('亮银色有哪些工艺')
        self.assertIn('亮银',answer)
        self.assertNotIn('银白',answer)
        self.assertIn('不销售',self.answer('银白色阳极氧化截面彩色能做吗'))
        self.assertEqual(self.answer('金色有哪些工艺'),self.answer('苹果金有哪些工艺'))

    def test_comparison_explains_owner_facts_without_universal_claims(self):
        answer=self.answer('三种表面工艺优缺点和耐磨性区别')
        for text in ('金属质感','色差','褪色','附着','耐磨性通常低于阳极氧化','涂层较厚','配件配合'):
            self.assertIn(text,answer)
        for text in ('绝对环保','永久不褪色','只能使用原生铝','设备采购'):
            self.assertNotIn(text,answer)

    def test_pending_and_unavailable_processes_never_get_invented_options(self):
        # All owner-confirmed colors are published; exercise the pending path with
        # a deliberately unconfirmed color instead of a seed entry.
        self.client.post('/api/admin/profile-colors', headers=self.headers, json={
            'id': 'pending_tone', 'name': {'cn': '待定色'}, 'mappingStatus': 'pending'})
        self.assertIn('尚未确认', self.answer('待定色有哪些工艺'))
        self.assertNotIn('最长', self.answer('待定色有哪些工艺'))
        self.assertIn('没有该工艺', self.answer('可乐红能做阳极氧化吗'))
        self.assertIn('耐磨性通常低于阳极氧化', self.answer('宝石蓝哪种工艺耐磨'))
        for question in ('2020黑色攻丝多少钱','18mm海洋板颜色价格','2mm铝板颜色有哪些','我要宝石蓝水性漆3米两根','宝石蓝水性漆3米2根总价'):
            self.assertIsNone(color_process_advice(question),question)

    def test_owner_crud_updates_knowledge_and_quotes_immediately(self):
        payload={'id':'owner_green','name':{'cn':'店主新绿'},'hex':'#12AB34','imageUrl':'/images/new-green.jpg',
                 'allowedProcesses':['water_based'],'allowedCutEndsByProcess':{'water_based':['colored']},
                 'maxLengthMmByProcess':{'water_based':2400},'mappingStatus':'confirmed'}
        r=self.client.post('/api/admin/profile-colors',headers=self.headers,json=payload)
        self.assertEqual(r.status_code,201,r.get_json())
        self.assertIn('最长2.4米',self.answer('店主新绿什么工艺最长多少'))
        reply,q=quote_single(self.spec(color='owner_green',surfaceProcess='water_based',length=2500),'vip')
        self.assertIsNone(q); self.assertIn('2400mm',reply)
        r=self.client.put('/api/admin/profile-colors/owner_green',headers=self.headers,json={'name':{'cn':'新绿改名'}})
        self.assertEqual(r.status_code,200,r.get_json())
        self.assertIn('新绿改名',process_knowledge_text())
        self.assertNotIn('店主新绿',process_knowledge_text())
        self.client.delete('/api/admin/profile-colors/owner_green',headers=self.headers)
        self.assertNotIn('新绿改名',process_knowledge_text())
        self.assertIn('已停用',self.answer('新绿改名有哪些工艺'))
        self.assertIsNone(quote_single(self.spec(color='owner_green',surfaceProcess='water_based'),'vip')[1])

    def test_quote_selects_only_unique_defaults_and_keeps_explicit_cut(self):
        reply,q=quote_single(self.spec(section=None,surfaceProcess='anodized'),'vip')
        self.assertIsNotNone(q,reply)
        self.assertEqual(q['spec']['surfaceCutEnd'],'colored')
        reply,q=quote_single(self.spec(color='black',section='natural',surfaceProcess='anodized',length=3000),'vip')
        self.assertIsNotNone(q,reply)
        self.assertEqual(q['spec']['section'],'natural')
        reply,q=quote_single(self.spec(color='black',section=None,surfaceProcess='anodized'),'vip')
        self.assertIsNone(q); self.assertIn('截面',reply)
        normalized=normalize_extracted_spec(self.spec(section='natural',surfaceProcess='anodized'))
        self.assertEqual(normalized['section'],'natural')
        self.assertIsNone(quote_single(normalized,'vip')[1])

    def test_invalid_process_cut_or_length_never_quotes_or_enters_cart(self):
        cases=[dict(surfaceProcess='anodized',length=1501),dict(surfaceProcess='water_based',section='natural'),
               dict(surfaceProcess='textured'),dict(surfaceProcess='made_up'),dict(surfaceProcess=''),dict(surfaceProcess=0),
               dict(color='natural',surfaceProcess='anodized',section='colored'),
               dict(color='black',surfaceProcess='textured',section='colored'),
               dict(surfaceProcess='anodized',surfaceCutEnd='natural',section='colored'),
               dict(color='pink',surfaceProcess='water_based')]
        for updates in cases:
            with self.subTest(updates=updates):
                reply,q=quote_single(self.spec(**updates),'standard')
                self.assertIsNone(q,reply)
                with self.assertRaises(ValueError): cart_configuration(self.spec(**updates),'standard')

    def test_membership_prices_only_list_sellable_cut_ends(self):
        for tier in ('standard','vip','vip_plus'):
            answer=catalog_price_advice('2020宝石蓝阳极氧化每米多少钱',tier)['answer']
            expected=profile_price_per_meter('2020','powder',tier)
            self.assertIn(f'{expected:g}元/米',answer)
            self.assertNotIn('截面本色',answer)
            answer=catalog_price_advice('2020宝石蓝阳极氧化截面本色每米多少钱',tier)['answer']
            self.assertIn('不销售',answer)
            self.assertNotIn('元/米',answer)

    def test_cart_and_editor_roundtrip_keep_surface_and_color_snapshots(self):
        source=self.spec(surfaceProcess='water_based',surfaceCutEnd='colored',length=3000)
        cart=cart_configuration(source,'vip')
        config=cart['config']
        self.assertEqual(config['surfaceProcess'],'water_based')
        self.assertEqual(config['surfaceCutEnd'],'colored')
        self.assertEqual(config['surfaceProcessName'],'喷砂高定水性漆')
        self.assertEqual(config['colorNames']['cn'],'宝石蓝')
        config['tapping']={'left':[False],'right':[False]}
        restored=apply_configuration(source,config,2)
        self.assertEqual(restored['surfaceProcess'],'water_based')
        self.assertEqual(restored['colorNames'],config['colorNames'])
        self.assertEqual(cart_configuration(restored,'vip')['config']['surfaceCutEnd'],'colored')

    def test_multi_line_quote_keeps_process_specific_limits(self):
        source={'items':[self.spec(surfaceProcess='anodized',length=1500),self.spec(surfaceProcess='water_based',length=3000)]}
        _,q=quote_profile(source,'vip')
        self.assertIsNotNone(q)
        self.assertFalse(q.get('partial'))
        self.assertEqual([r['spec']['surfaceProcess'] for r in q['items']],['anodized','water_based'])

    def test_provider_gets_live_matrix_and_priority_rules_without_network(self):
        with patch('app.routes.ai_chat.connection',return_value=('https://example.test','test')), \
             patch('app.routes.ai_chat.provider_name',return_value='qwen'), \
             patch('app.routes.ai_chat.model_name',return_value='test'), \
             patch('app.routes.ai_chat.urllib.request.urlopen',side_effect=RuntimeError('captured')) as opened:
            with self.assertRaisesRegex(RuntimeError,'captured'):
                provider_extract([], '宝石蓝适合哪种工艺', membership='vip')
        body=json.loads(opened.call_args.args[0].data)
        prompt=body['messages'][0]['content']
        for term in ('profileColorProcesses','allowedCutEndsByProcess','maxLengthMmByProcess','surfaceCutEnd','不得忽略超长','部分颜色在光照下可能褪色'):
            self.assertIn(term,prompt)

    def test_knowledge_chat_preserves_existing_quote_without_provider(self):
        self.client.post('/api/ai/status',headers=self.headers,json={})
        old=self.spec(surfaceProcess='water_based',surfaceCutEnd='colored')
        account=db.session.get(AIAccount,'u:owner')
        account.history=[{'role':'assistant','content':json.dumps(old)}]; db.session.commit()
        with patch('app.routes.ai_chat.provider_extract',side_effect=AssertionError('deterministic knowledge')):
            response=self.client.post('/api/ai/chat',headers=self.headers,json={
                'message':'宝石蓝阳极氧化最长多少','request_id':'00000000-0000-4000-8000-000000000081'})
        self.assertEqual(response.status_code,200,response.get_json())
        data=response.get_json()
        self.assertIn('最长1.5米',data['reply'])
        history=db.session.get(AIAccount,'u:owner').history
        self.assertTrue(any(old.get('surfaceProcess') in h.get('content','') for h in history))

if __name__=='__main__': unittest.main()
