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
            for page in ('/api/order-ui/', '/api/order-ui/order-pdf.html'):
                with client.get(page) as response:
                    self.assertEqual(response.status_code, 200)
                    scripts = re.findall(r'<script[^>]+src="([^"]+)"', response.text)
                self.assertTrue(scripts)
                for script in scripts:
                    url = urljoin(page, script)
                    self.assertTrue(url.startswith('/api/order-ui/assets/'), url)
                    with client.get(url) as asset:
                        self.assertEqual(asset.status_code, 200)
            for invalid in ('../config.py', 'assets/../../config.py', 'order.json'):
                self.assertEqual(client.get('/api/order-ui/' + invalid).status_code, 404)
