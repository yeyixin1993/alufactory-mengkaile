"""Check the built storefront under the same-origin admin mount."""
from pathlib import Path
import re
import tempfile
import unittest
from urllib.parse import urljoin
from unittest.mock import patch

from app import create_app


class OrderUiTest(unittest.TestCase):
    def test_admin_mount(self):
        dist = Path(__file__).resolve().parents[2] / 'dist'
        if not (dist / 'order-pdf.html').exists():
            self.skipTest('Run npm run build first')
        with tempfile.TemporaryDirectory() as folder, patch.dict('os.environ', ORDER_PDF_DIST=str(dist)):
            client = create_app('testing', instance_path=folder).test_client()
            for page in ('/api/order-ui/', '/api/order-ui/order-pdf.html',
                         '/admin/order-ui/index.html', '/admin/order-ui/order-pdf.html'):
                with client.get(page) as response:
                    self.assertEqual(response.status_code, 200)
                    scripts = re.findall(r'<script[^>]+src="([^"]+)"', response.text)
                self.assertTrue(scripts)
                for script in scripts:
                    url = urljoin(page, script)
                    self.assertTrue(url.startswith(urljoin(page, 'assets/')), url)
                    with client.get(url) as asset:
                        self.assertEqual(asset.status_code, 200)
            for invalid in ('../config.py', 'assets/../../config.py', 'order.json'):
                self.assertEqual(client.get('/api/order-ui/' + invalid).status_code, 404)

    def test_missing_configured_dist_uses_backend_bundle(self):
        from order_ui_dist import order_ui_dist
        with tempfile.TemporaryDirectory() as tmp:
            backend = Path(tmp) / 'backend'
            bundle = backend / 'admin' / 'order-ui'
            (bundle / 'assets').mkdir(parents=True)
            for name in ('index.html', 'order-pdf.html'):
                (bundle / name).write_text('<script src="./assets/main.js"></script>')
            with patch('order_ui_dist.PUBLISHED_UI', backend / 'published'), patch('order_ui_dist.__file__', str(backend / 'order_ui_dist.py')), \
                    patch.dict('os.environ', ORDER_PDF_DIST=str(backend / 'missing')):
                with self.assertRaises(FileNotFoundError):
                    order_ui_dist()
                (bundle / 'assets/main.js').touch()
                self.assertEqual(order_ui_dist(), bundle.resolve())

                published = backend / 'published'
                import shutil
                shutil.copytree(bundle, published)
                self.assertEqual(order_ui_dist(), published.resolve())
