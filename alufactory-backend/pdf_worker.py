"""Run as a dedicated service with the same instance directory and DB as Flask."""
import argparse
import os
from pathlib import Path
import time
from urllib.parse import urlsplit, unquote

from app.order_pdf_jobs import process_one


def render_pdf(payload, without_price, progress):
    from playwright.sync_api import sync_playwright

    dist = Path(os.environ.get('ORDER_PDF_DIST') or Path(__file__).resolve().parents[1] / 'dist').resolve()
    if not (dist / 'order-pdf.html').is_file():
        raise FileNotFoundError('Build the storefront and set ORDER_PDF_DIST')
    origin = 'http://127.0.0.1:3000'

    def local_asset(route):
        url = urlsplit(route.request.url)
        path = (dist / unquote(url.path).lstrip('/')).resolve()
        if (url.scheme + '://' + url.netloc == origin and path.is_relative_to(dist)
                and path.is_file() and (path.name == 'order-pdf.html' or
                path.suffix.lower() in ('.js', '.css', '.woff2', '.woff', '.png', '.jpg', '.jpeg', '.webp', '.svg'))):
            route.fulfill(path=path)
        else:
            route.abort()

    # One isolated session per edition. No network, auth cookies, local files
    # outside the distribution, or state left behind by another customer's order.
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get('ORDER_PDF_CHROME') or None, chromium_sandbox=True)
        try:
            page = browser.new_page(service_workers='block', java_script_enabled=True)
            page.route('**/*', local_asset)
            page.emulate_media(media='print')
            page.goto(origin + '/order-pdf.html', wait_until='load')
            progress(20 if without_price else 65)
            safe = page.evaluate('([job, priced]) => window.renderSheet(job, priced)', [payload, not without_price])
            progress(35 if without_price else 80)
            content = page.pdf(format='A4', prefer_css_page_size=True, print_background=True)
            if not content.startswith(b'%PDF-') or b'%%EOF' not in content[-1024:]:
                raise ValueError('Incomplete PDF')
            progress(45 if without_price else 90)
            return content, safe is True
        finally:
            browser.close()


if __name__ == '__main__':
    from wsgi import app
    parser = argparse.ArgumentParser()
    parser.add_argument('--once', action='store_true', help='Process at most one due order, then exit')
    args = parser.parse_args()
    while True:
        with app.app_context():
            worked = process_one(render_pdf)
        if args.once:
            break
        if not worked:
            time.sleep(1)
