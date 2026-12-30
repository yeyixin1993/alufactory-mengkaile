"""Opt-in real-browser check. Build dist first and set ORDER_PDF_RENDER_TEST=1."""
import os
import tempfile
import time
import unittest

from app import create_app
from app.order_pdf_jobs import process_one
from app.models.user import Order, db
from app.work_orders import read_work_order


@unittest.skipUnless(os.getenv('ORDER_PDF_RENDER_TEST') == '1', 'requires built dist and Chromium')
class OrderPdfRenderTest(unittest.TestCase):
    def test_checkout_then_render_without_the_customer_page(self):
        import pypdfium2 as pdfium
        from pdf_worker import render_pdf

        with tempfile.TemporaryDirectory() as folder:
            app = create_app('testing', instance_path=folder)
            client = app.test_client()
            auth = client.post('/api/auth/register', json={
                'username': 'pdf-smoke', 'phone': '13900000215', 'password': 'test-password',
            }).json
            headers = {'Authorization': 'Bearer ' + auth['access_token']}
            items = [dict(product_id='p2', product_type='PROFILE', product_name='铝型材',
                          quantity=1, unit_price=25, total_price=25,
                          config=dict(variantId='2020', length=510 + i, colorId='natural', holes=[],
                                      tapping={'left': [False], 'right': [False]},
                                      remark=f'工件 MKL-{100 + i}')) for i in range(12)]
            start = time.monotonic()
            response = client.post('/api/orders', headers=headers, json={
                'items': items, 'recipient_name': '测试订单', 'phone': '13900000215', 'province': '上海',
                'address_detail': '测试路1号', 'shipping_method': '到付', 'total_amount': 300,
                'pdf_options': {'language': 'cn', 'include_304_screws': False}, 'remaining_cart_items': [],
            })
            self.assertEqual(response.status_code, 201, response.json)
            order = response.json['order']
            url = '/api/orders/' + order['id']
            self.assertEqual(client.get(url + '/pdf/status', headers=headers).json['status'], 'queued')
            print('Order saved and queued in %.3fs' % (time.monotonic() - start))
            errors = []

            def capture(*args):
                try:
                    return render_pdf(*args)
                except Exception as exc:
                    errors.append(exc)
                    raise

            with app.app_context():
                self.assertTrue(process_one(capture))
                if errors:
                    raise errors[0]
                approved = read_work_order(db.session.get(Order, order['id']))
            self.assertEqual(client.get(url + '/pdf/status', headers=headers).json['status'], 'ready')
            for no_price in [True, False]:
                with client.get(url + '/pdf?without_price=' + str(int(no_price)), headers=headers) as file:
                    self.assertEqual(file.status_code, 200)
                    raw = file.data
                pdf = pdfium.PdfDocument(raw)
                text = ''.join(page.get_textpage().get_text_bounded() for page in pdf)
                print('PDF without_price=%s pages=%d bytes=%d' % (no_price, len(pdf), len(raw)))
                pdf.close()
                self.assertIn(order['order_number'], text.replace('\r', '').replace('\n', ''))
                self.assertIn('测试订单', text)
                for i in range(12):
                    self.assertIn('MKL-' + str(100 + i), text)
                if no_price:
                    self.assertNotRegex(text, r'¥|￥|单价|300\.00')
                    self.assertEqual(approved, raw)
                else:
                    self.assertIn('300.00', text)
            print('Both archived PDFs ready in %.3fs' % (time.monotonic() - start))
