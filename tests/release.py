"""Verify the published app or a production preview from a clean browser."""
import json
import re
import tempfile
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from playwright.sync_api import expect, sync_playwright

from e2e import BASE, CHANNEL, find_button, visit


def verify_release():
    version = json.loads((Path(__file__).resolve().parents[1] / 'package.json').read_text(encoding='utf-8'))['version']
    root = urlsplit(BASE)
    assert root.path == '/forma/'
    routes = [('today', '今日训练'), ('training', '训练计划'), ('challenges', '每日挑战'),
              ('trends', '训练趋势'), ('settings', '设置')]
    with tempfile.TemporaryDirectory(prefix='forma-release-') as profile, sync_playwright() as pw:
        context = pw.chromium.launch_persistent_context(profile, channel=CHANNEL, headless=True, timezone_id='Asia/Singapore')
        errors, failed_responses, requests = [], [], []
        context.on('request', lambda request: requests.append(request.url))
        context.on('response', lambda response: failed_responses.append(response.url) if response.status >= 400 else None)
        page = context.pages[0]
        page.on('pageerror', lambda error: errors.append(str(error)))
        visit(page)
        expect(page.get_by_text(f'Forma v{version}', exact=True)).to_be_visible()
        assert page.evaluate('isSecureContext')
        page.wait_for_function('navigator.serviceWorker.controller !== null')
        assert page.evaluate('navigator.serviceWorker.controller.scriptURL') == BASE + 'sw.js'
        assert page.evaluate('async () => (await navigator.serviceWorker.ready).scope') == BASE
        installability = context.new_cdp_session(page).send('Page.getInstallabilityErrors')['installabilityErrors']
        assert not installability, installability

        manifest = page.request.get(BASE + 'manifest.webmanifest').json()
        assert manifest['name'] == manifest['short_name'] == 'Forma'
        assert manifest['start_url'] == manifest['scope'] == manifest['id'] == '/forma/'
        assert manifest['display'] == 'standalone'
        apple_icon = page.locator('link[rel="apple-touch-icon"]').get_attribute('href')
        favicon = page.locator('link[rel="icon"]').get_attribute('href')
        hero = page.locator('.hero-photo').get_attribute('src')
        assert [(item['sizes'], item['purpose']) for item in manifest['icons']] == [
            ('192x192', 'any'), ('512x512', 'any'), ('512x512', 'maskable'),
        ]
        dimensions = [(urljoin(BASE, item['src']), [int(side) for side in item['sizes'].split('x')]) for item in manifest['icons']]
        dimensions += [(urljoin(BASE, apple_icon), [180, 180]), (urljoin(BASE, favicon), [48, 48]), (urljoin(BASE, hero), [1120, 747])]
        for url, expected in dimensions:
            assert url.startswith(BASE)
            actual = page.evaluate("""async (url) => {
              const image = new Image();
              image.src = url;
              await image.decode();
              return [image.naturalWidth, image.naturalHeight];
            }""", url)
            assert actual == expected, (url, actual)
        for file, mime in [('sw.js', 'javascript'), ('manifest.webmanifest', 'json')]:
            response = page.request.get(BASE + file)
            assert response.ok and mime in response.headers['content-type'], response.headers

        for route, heading in routes:
            page.goto(BASE + '#' + route)
            response = page.reload()
            assert response.ok, (route, response.status)
            expect(page.get_by_role('heading', level=1, name=re.compile(heading))).to_be_visible()
        assert any(url.startswith(BASE + 'assets/') and url.endswith('.css') for url in requests)
        assert any(url.startswith(BASE + 'assets/') and url.endswith('.js') for url in requests)
        assert not [url for url in requests if urlsplit(url).scheme in ('http', 'https') and not url.startswith(BASE)]
        assert not failed_responses, failed_responses

        page.goto(BASE + '#today')
        find_button(page, '俯卧撑按目标登记一组').click()
        expect(page.get_by_text('已登记 1 组', exact=True)).to_be_visible()
        page.close()
        context.set_offline(True)
        offline = context.new_page()
        offline.on('pageerror', lambda error: errors.append(str(error)))
        visit(offline, BASE + '#today')
        expect(offline.get_by_text('已登记 1 组', exact=True)).to_be_visible()
        find_button(offline, '徒手深蹲按目标登记一组').click()
        expect(offline.get_by_text('已登记 2 组', exact=True)).to_be_visible()
        offline.reload()
        expect(offline.get_by_text('已登记 2 组', exact=True)).to_be_visible()
        for route, heading in routes[1:]:
            offline.goto(BASE + '#' + route)
            expect(offline.get_by_role('heading', level=1, name=re.compile(heading))).to_be_visible()
        assert not errors, errors
        context.close()
    print(f'PASS {BASE} v{version}: assets, app icons, installation eligibility, all five deep links, offline restart, and persisted training')


if __name__ == '__main__':
    verify_release()
