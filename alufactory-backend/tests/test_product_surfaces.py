import os
import tempfile
import unittest
from unittest.mock import patch
from app import create_app
from app.models.user import db
from app.profile_surface_validation import validate_surface_config, validate_surface_items, ACCESSORIES, accessory_processes
from app.ai_quote import quote_single
from app.ai_order import cart_configuration, apply_configuration
from app.ai_advice import surface_process_advice


class ProductSurfacesTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        with patch.dict(os.environ, {'ENABLE_PROFILE_COLOR_PROCESSES':'1'}):
            self.app = create_app('testing', instance_path=self.temp.name)
        self.client = self.app.test_client()
        r=self.client.post('/api/auth/register',json={'username':'surface-test','phone':'13900000852','password':'test-password'}).get_json()
        self.headers={'Authorization':'Bearer '+r['access_token']}
        self.ctx=self.app.app_context(); self.ctx.push()

    def tearDown(self):
        db.session.remove(); db.drop_all(); self.ctx.pop(); self.temp.cleanup()

    def board(self, **updates):
        return dict(dict(colorId='red',surfaceProcess='anodized',width=1500,height=1200,thickness=2),**updates)

    def frame(self, **updates):
        return dict(dict(frameType='aluminum',colorId='black',surfaceProcess='anodized',surfaceCutEnd='natural',width=3000,height=1000,innerWidth=3000,innerHeight=1000),**updates)

    def item(self, pid, config):
        types={'p1':'PEGBOARD','p2':'PROFILE','p4':'FRAME','p5':'ALUMINUM_PLATE','p6':'MARINE_BOARD','accessory':'ACCESSORY'}
        return dict(product_id=pid,product_type=types.get(pid,'PROFILE'),product_name='测试商品',quantity=1,unit_price=100,total_price=100,config=config)

    def accessory(self, rows, process='anodized'):
        return {'type':'profile_accessory','colorMode':'colored','colorId':'black','surfaceProcess':process,
                'lines':[{'id':r['key'],'catalogKey':r['key'],'code':r['code'],'series':r['series'],'quantity':1,'surfaceProcess':process,'colorId':'black'} for r in rows]}

    def test_boards_validate_both_anodized_axes_and_existing_size_limits(self):
        for pid in ('p1','p5'):
            validate_surface_config(self.board(),product_id=pid)
            for updates in ({'width':1501},{'height':1501},{'surfaceProcess':'textured'},{'surfaceCutEnd':'colored'}, {'width':float('inf')}, {'height':True}):
                with self.subTest(pid=pid,updates=updates),self.assertRaises(ValueError):
                    validate_surface_config(self.board(**updates),product_id=pid)
            validate_surface_config(self.board(surfaceProcess='water_based',width=2400),product_id=pid)
            with self.assertRaises(ValueError): validate_surface_config(self.board(surfaceProcess='water_based',width=2401),product_id=pid)
            validate_surface_config(self.board(colorId='black',width=2000),product_id=pid)

    def test_wood_natural_unpainted_and_frame_subtype_rules(self):
        validate_surface_config({'colorId':'wood_natural','width':2440,'height':1220},product_id='p6')
        validate_surface_config(self.board(colorId='cream_white',surfaceProcess='water_based',width=2440,height=1220),product_id='p6')
        for config in (self.board(surfaceProcess='anodized'),self.board(colorId='wood_natural',surfaceProcess='water_based'),self.board(surfaceProcess='water_based',surfaceCutEnd='colored')):
            with self.assertRaises(ValueError):validate_surface_config(config,product_id='p6')
        validate_surface_config(self.frame(),product_id='p4')
        with self.assertRaises(ValueError):validate_surface_config(self.frame(colorId='red',surfaceCutEnd='colored'),product_id='p4')
        validate_surface_config({'frameType':'wood',**self.board(surfaceProcess='water_based')},product_id='p4')
        for frame_type in ('wood','alu_wood'):
            with self.assertRaises(ValueError):validate_surface_config(self.frame(frameType=frame_type),product_id='p4')
        with self.assertRaises(ValueError):validate_surface_config(self.board(surfaceProcess='water_based'),product_id='p3')

    def test_accessory_exceptions_come_from_catalog_not_client_tags(self):
        checked=set()
        for row in ACCESSORIES:
            if row.get('naturalOnly'):continue
            boundary=(row['code'],row['series'])
            if boundary in checked:continue
            checked.add(boundary)
            config=self.accessory([row])
            if 'anodized' in accessory_processes(row):
                validate_surface_config(config,product_id='accessory')
            else:
                with self.assertRaises(ValueError):validate_surface_config(config,product_id='accessory')
            validate_surface_config(self.accessory([row],'water_based'),product_id='accessory')
            with self.assertRaises(ValueError):validate_surface_config(self.accessory([row],'textured'),product_id='accessory')
        self.assertTrue(any(code==9 and series=='1515' for code,series in checked))
        one=next(a for a in ACCESSORIES if a['code']==1)
        two=next(a for a in ACCESSORIES if a['code']==2)
        with self.assertRaises(ValueError):validate_surface_config(self.accessory([one,two]),product_id='accessory')
        validate_surface_config(self.accessory([one,two],'water_based'),product_id='accessory')

    def test_natural_only_hardware_never_claims_paint_and_unknown_rows_fail_closed(self):
        two=next(a for a in ACCESSORIES if a['code']==2)
        natural=next(a for a in ACCESSORIES if a.get('naturalOnly'))
        mixed=self.accessory([two]); mixed['lines'].append({'id':natural['key'],'code':natural['code']})
        validate_surface_config(mixed,product_id='accessory')
        for changes in ({'surfaceProcess':'water_based'},{'colorId':'red'}):
            bad={**mixed,'lines':[mixed['lines'][0],{**mixed['lines'][1],**changes}]}
            with self.assertRaises(ValueError):validate_surface_config(bad,product_id='accessory')
        bad=self.accessory([two]);bad['lines'][0]['catalogKey']='unknown';bad['lines'][0]['id']='unknown'
        with self.assertRaises(ValueError):validate_surface_config(bad,product_id='accessory')
        bad=self.accessory([two]);bad['lines'][0]['code']=80
        with self.assertRaises(ValueError):validate_surface_config(bad,product_id='accessory')

    def test_designer_accessory_identity_preserves_series_and_coating(self):
        base = {'type':'profile_accessory','colorMode':'colored','colorId':'black','surfaceProcess':'anodized'}
        line = {'id':'9','code':9,'imageKey':'9','series':'1515','surfaceProcess':'anodized','colorId':'black'}
        validate_surface_config({**base,'lines':[line]},product_id='accessory')
        with self.assertRaises(ValueError):
            validate_surface_config({**base,'lines':[{**line,'series':'2020'}]},product_id='accessory')
        with self.assertRaises(ValueError):
            validate_surface_config({**base,'lines':[{**line,'series':None}]},product_id='accessory')
        for key in ('diy-profile-end-cap','diy-shelf-support','diy-12mm-board-shelf-support','diy-18mm-board-shelf-support'):
            coated = {**line,'id':key,'code':0,'imageKey':'','surfaceProcess':'water_based'}
            validate_surface_config({**base,'surfaceProcess':'water_based','lines':[coated]},product_id='accessory')
            with self.assertRaises(ValueError):
                validate_surface_config({**base,'lines':[{**coated,'surfaceProcess':'anodized'}]},product_id='accessory')

    def test_product_identity_and_nested_items_cannot_bypass_limits(self):
        bad=self.item('p5',self.board(width=2000));bad['config']['category']='marine_board'
        with self.assertRaises(ValueError):validate_surface_items([bad])
        for spoof in ({'product_id':'missing'},{'product_type':'MARINE_BOARD'}):
            with self.assertRaises(ValueError):validate_surface_items([{**self.item('p5',self.board()),**spoof}])
        with self.assertRaises(ValueError):validate_surface_items([self.item('p5',{**self.board(),'variantId':'2020'})])
        nested={'product_id':'p7','config':{'productionItems':[{'product':{'id':'p5','type':'ALUMINUM_PLATE'},'config':self.board()}]}}
        validate_surface_items([nested])
        nested['config']['productionItems'][0]['config']['width']=2000
        with self.assertRaises(ValueError):validate_surface_items([nested])

    def test_api_add_update_sync_and_orders_enforce_product_rules_atomically(self):
        good=self.item('p5',self.board(surfaceProcess='water_based',width=2000))
        self.assertEqual(self.client.post('/api/cart/items',headers=self.headers,json=good).status_code,200)
        cart=self.client.get('/api/cart',headers=self.headers).get_json(); item_id=cart['items'][0]['id']
        invalid=self.item('p5',self.board(width=2000))
        self.assertEqual(self.client.post('/api/cart/items',headers=self.headers,json=invalid).status_code,400)
        self.assertEqual(self.client.put('/api/cart/items/'+item_id,headers=self.headers,json={'config':invalid['config']}).status_code,400)
        self.assertEqual(self.client.put('/api/cart/sync',headers=self.headers,json={'items':[good,invalid]}).status_code,400)
        self.assertEqual(self.client.get('/api/cart',headers=self.headers).get_json(),cart)
        order={'items':[invalid],'recipient_name':'客户','phone':'13900000852','province':'上海','address_detail':'测试','subtotal':100,'shipping_fee':0,'total_amount':100}
        self.assertEqual(self.client.post('/api/orders',headers=self.headers,json=order).status_code,400)
        order['items']=[good]
        response=self.client.post('/api/orders',headers=self.headers,json=order)
        self.assertEqual(response.status_code,201,response.get_json())
        order_id=response.get_json()['order']['id']
        self.assertEqual(self.client.put('/api/orders/'+order_id,headers=self.headers,json={'items':[invalid]}).status_code,400)

    def test_ai_quotes_cart_snapshots_and_prices_share_product_rules(self):
        plate={'product':'aluminum_plate','color':'sapphire_blue','surfaceProcess':'water_based','width':2000,'height':1000,'thickness':2,'quantity':1}
        reply,q=quote_single(plate,'standard');self.assertIsNotNone(q,reply)
        self.assertEqual(q['unit_price'],1400)
        config=cart_configuration(plate,'standard')['config']
        self.assertEqual(config['surfaceProcess'],'water_based');self.assertEqual(config['colorNames']['cn'],'宝石蓝')
        with self.assertRaises(ValueError):cart_configuration({**plate,'surfaceProcess':'anodized'},'standard')
        marine={**plate,'product':'marine_board','color':'cream_white','width':1000,'height':600,'thickness':18,'marine_spec':'marine_bbb_plain'}
        cfg=cart_configuration(marine,'standard')['config'];self.assertEqual(cfg['surfaceProcessName'],'水性漆')
        natural={**marine,'color':'natural'};natural.pop('surfaceProcess')
        self.assertNotIn('surfaceProcess',cart_configuration(natural,'standard')['config'])
        frame={'product':'frame','frame_type':'aluminum','color':'black','surfaceProcess':'anodized','surfaceCutEnd':'natural','inner_width':2000,'inner_height':1000,'quantity':1}
        cfg=cart_configuration(frame,'standard')['config'];self.assertEqual(cfg['surfaceCutEnd'],'natural')
        self.assertEqual(quote_single(frame,'standard')[1]['unit_price'],300)
        self.assertEqual(apply_configuration(frame,cfg,1)['surfaceProcess'],'anodized')
        with self.assertRaises(ValueError):cart_configuration({**frame,'color':'red','surfaceCutEnd':'colored'},'standard')

    def test_ai_accessory_quote_and_knowledge_match_exceptions(self):
        two=next(a for a in ACCESSORIES if a['code']==2)
        row={'product':'accessory','accessory_key':two['key'],'color':'black','surfaceProcess':'anodized','quantity':2}
        cfg=cart_configuration(row,'standard')['config'];self.assertEqual(cfg['lines'][0]['surfaceProcess'],'anodized')
        one=next(a for a in ACCESSORIES if a['code']==1)
        with self.assertRaises(ValueError):cart_configuration({**row,'accessory_key':one['key']},'standard')
        answer=surface_process_advice('配件可以阳极氧化吗')['answer'];self.assertIn('9号1515',answer);self.assertIn('不支持砂纹',answer)
        self.assertIn('1500mm',surface_process_advice('宝石蓝铝板阳极氧化尺寸')['answer'])
        wood=surface_process_advice('海洋板奶白水性漆工艺')['answer'];self.assertIn('原木本色',wood);self.assertNotIn('喷砂',wood)
        self.assertIn('不提供',surface_process_advice('铝木框工艺是什么')['answer'])

if __name__=='__main__':unittest.main()
