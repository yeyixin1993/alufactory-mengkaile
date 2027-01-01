"""Locate a complete local build for both Flask and the offline PDF worker."""
import os
from pathlib import Path
import re


PUBLISHED_UI = Path('/www/mengkaile-frontend')


def order_ui_dist():
    backend = Path(__file__).resolve().parent
    configured = os.environ.get('ORDER_PDF_DIST')
    # The desktop publisher updates this directory, not the checkout's dist.
    candidates = [PUBLISHED_UI] + ([Path(configured)] if configured else []) + [
        backend / 'admin' / 'order-ui', backend.parent / 'dist', backend / 'dist',
    ]
    for root in candidates:
        try:
            for page in ('index.html', 'order-pdf.html'):
                html = (root / page).read_text(encoding='utf-8')
                scripts = re.findall(r'<script[^>]+src="([^"]+)"', html)
                if not scripts or not all((root / url.lstrip('/')).is_file() for url in scripts):
                    break
            else:
                return root.resolve()
        except (OSError, UnicodeError):
            continue
    raise FileNotFoundError('Order UI missing or incomplete. Install admin/order-ui or set ORDER_PDF_DIST.')


if __name__ == '__main__':
    print(order_ui_dist())
