"""Run as a dedicated service with the same instance directory and DB as Flask."""
import argparse
import os
from pathlib import Path
import shutil
import signal
import time
from urllib.parse import urlsplit, unquote


def render_pdf(payload, without_price, progress):
    from playwright.sync_api import Error, sync_playwright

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
        configured = os.environ.get('ORDER_PDF_CHROME') or None
        try:
            browser = playwright.chromium.launch(executable_path=configured, chromium_sandbox=True)
        except Error as exc:
            # Playwright's versioned browser cache may be absent after a worker upgrade.
            if configured or "Executable doesn't exist" not in str(exc):
                raise
            candidates = ('google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser',
                          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
                          r'C:\Program Files\Google\Chrome\Application\chrome.exe')
            chrome = next((shutil.which(name) for name in candidates if shutil.which(name)), None)
            if not chrome:
                raise
            browser = playwright.chromium.launch(executable_path=chrome, chromium_sandbox=True)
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
    parser = argparse.ArgumentParser()
    parser.add_argument('--once', action='store_true', help='Process at most one due order, then exit')
    parser.add_argument('--local', action='store_true', help='Use run_local.py and its isolated SQLite database')
    args = parser.parse_args()
    if args.local:
        from run_local import app
    else:
        from wsgi import app
    from app.order_pdf_jobs import process_one
    while True:
        # page.evaluate can hang indefinitely on a failed renderer. Under
        # systemd terminate the whole worker before its 5-minute lease expires.
        if hasattr(signal, 'alarm'):
            signal.alarm(240)
        with app.app_context():
            worked = process_one(render_pdf)
        if hasattr(signal, 'alarm'):
            signal.alarm(0)
        if args.once:
            break
        if not worked:
            time.sleep(1)
