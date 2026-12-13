"""Install the previous production bundle and update it on the same isolated origin."""
import os
import json
import shutil
import tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from e2e import CHANNEL, backup_dialog, download_backup, find_button, log_challenge, visit


def update_test(previous: Path, previous_version: str):
    root_dir = Path(__file__).resolve().parents[1]
    current = root_dir / 'dist'
    current_version = json.loads((root_dir / 'package.json').read_text(encoding='utf-8'))['version']
    previous_label, current_label = 'Forma v' + previous_version, 'Forma v' + current_version
    active = {'directory': previous}

    class StaticPwa(SimpleHTTPRequestHandler):
        def translate_path(self, path):
            relative = urlsplit(path).path.removeprefix('/forma/').lstrip('/')
            destination = (active['directory'] / (relative or 'index.html')).resolve()
            if not destination.is_relative_to(active['directory']):
                return str(active['directory'] / 'missing')
            return str(destination)

        def end_headers(self):
            self.send_header('Cache-Control', 'no-store')
            super().end_headers()

        def log_message(self, *_args):
            pass

    assert all((dist / 'sw.js').is_file() and (dist / 'index.html').is_file() for dist in [previous, current])
    with ThreadingHTTPServer(('127.0.0.1', 0), StaticPwa) as server:
        address = f'http://127.0.0.1:{server.server_address[1]}/forma/'
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with tempfile.TemporaryDirectory(prefix='forma-update-') as path, sync_playwright() as pw:
                root = Path(path).resolve()
                assert root.parent == Path(tempfile.gettempdir()).resolve()
                browser = pw.chromium.launch(channel=CHANNEL)
                profile = browser.new_context(timezone_id='Asia/Singapore')
                page = profile.new_page()
                visit(page, address)
                expect(page.get_by_text(previous_label, exact=True)).to_be_visible()
                page.wait_for_function('navigator.serviceWorker.controller !== null')
                log_challenge(page, 6)
                old_dialog = backup_dialog(page)
                before = download_backup(page, old_dialog, root / 'previous.json')
                assert len(before['data']['challengeLogs']) == 1
                before_version = page.evaluate("async () => (await indexedDB.databases()).find(item => item.name === 'forma').version")
                page.keyboard.press('Escape')

                page.evaluate('window.beforeUpdateWorker = navigator.serviceWorker.controller')
                active['directory'] = current
                page.evaluate('async () => { const registration = await navigator.serviceWorker.ready; await registration.update() }')
                find_button(page, '更新应用').click(timeout=25000)
                page.wait_for_function('navigator.serviceWorker.controller !== window.beforeUpdateWorker')
                if previous_version == '0.3.0':
                    # An old client can activate a worker without reloading its app shell.
                    page.reload()
                expect(page.get_by_text(current_label, exact=True)).to_be_visible()
                after_version = page.evaluate("async () => (await indexedDB.databases()).find(item => item.name === 'forma').version")
                assert before_version == after_version == 20
                profile.set_offline(True)
                page.reload()
                expect(page.get_by_text(current_label, exact=True)).to_be_visible()
                new_dialog = backup_dialog(page)
                after = download_backup(page, new_dialog, root / 'updated.json')
                assert before['data'] == after['data']
                profile.close()

                # The patched client must reload itself even after its first registration.
                profile = browser.new_context(timezone_id='Asia/Singapore')
                page = profile.new_page()
                visit(page, address)
                expect(page.get_by_text(current_label, exact=True)).to_be_visible()
                page.wait_for_function('navigator.serviceWorker.controller !== null')
                next_bundle = root / 'next'
                shutil.copytree(current, next_bundle)
                with (next_bundle / 'sw.js').open('a', encoding='utf-8') as worker:
                    worker.write('\n// Audit revision for the next service worker.\n')
                page.evaluate('window.beforeUpdate = true')
                active['directory'] = next_bundle
                page.evaluate('async () => { const registration = await navigator.serviceWorker.ready; await registration.update() }')
                find_button(page, '更新应用').click(timeout=25000)
                page.wait_for_function('window.beforeUpdate === undefined')
                expect(page.get_by_text(current_label, exact=True)).to_be_visible()
                browser.close()
        finally:
            server.shutdown()
    print(f'PASS actual v{previous_version} to v{current_version} upgrade preserves backup data and offline availability; client reloads on a subsequent service worker update')


if __name__ == '__main__':
    update_test(Path(os.environ['FORMA_PREVIOUS_DIST']).resolve(), os.getenv('FORMA_PREVIOUS_VERSION', '0.3.1'))
