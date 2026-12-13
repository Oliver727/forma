"""Verify that a production page can use its precache before going offline."""
from playwright.sync_api import TimeoutError as PlaywrightTimeout


def wait_for_offline_worker(page, base, *, excel=False):
    try:
        scope = page.evaluate("""() => new Promise(resolve => {
          let active;
          let scope;
          const timer = setTimeout(() => finish(null), 15000);
          function finish(result) {
            clearTimeout(timer);
            active?.removeEventListener('statechange', check);
            resolve(result);
          }
          function check() {
            if (active?.state === 'activated') finish(scope);
          }
          navigator.serviceWorker.ready.then(registration => {
            active = registration.active;
            scope = registration.scope;
            active?.addEventListener('statechange', check);
            check();
          });
        })""")
        if scope is None:
            raise PlaywrightTimeout('No activated Service Worker after waiting for ready.')
        assert scope == base, (scope, base)

        claimed = page.evaluate("""() => {
          const worker = navigator.serviceWorker;
          if (worker.controller) return true;
          return new Promise(resolve => {
            const timer = setTimeout(check, 750);
            worker.addEventListener('controllerchange', check, { once: true });
            function check() {
              clearTimeout(timer);
              worker.removeEventListener('controllerchange', check);
              resolve(Boolean(worker.controller));
            }
          });
        }""")
        if not claimed:
            assert page.evaluate('navigator.onLine'), 'The page must stay online until its worker takes control.'
            print('Worker activated without claiming this document; reloading once while online.', flush=True)
            response = page.reload()
            assert response and response.ok

        script = page.wait_for_function("""() => {
          const controller = navigator.serviceWorker.controller;
          return controller?.state === 'activated' && controller.scriptURL;
        }""", polling=100, timeout=5000).json_value()
        assert script == base + 'sw.js', script
    except PlaywrightTimeout as error:
        state = page.evaluate("""async () => {
          const worker = navigator.serviceWorker;
          const registration = await worker?.getRegistration();
          const stateOf = item => item && { state: item.state, scriptURL: item.scriptURL };
          return { url: location.href, online: navigator.onLine, scope: registration?.scope,
            installing: stateOf(registration?.installing), waiting: stateOf(registration?.waiting),
            active: stateOf(registration?.active), controller: stateOf(worker?.controller),
            caches: await caches.keys() };
        }""")
        raise AssertionError(f'Service Worker did not become ready and control the page: {state}') from error

    result = page.evaluate("""async ({ base, excel }) => {
      const required = [new URL('index.html', base).href,
        ...Array.from(document.querySelectorAll('script[type="module"][src]'), script => script.src),
        ...Array.from(document.querySelectorAll('link[rel="stylesheet"][href]'), link => link.href)];
      const names = (await caches.keys()).filter(name => name.startsWith('workbox-precache-'));
      const requests = (await Promise.all(names.map(async name => (await caches.open(name)).keys()))).flat();
      const paths = new Set(requests.map(({ url }) => {
        const resource = new URL(url);
        return resource.origin + resource.pathname;
      }));
      const excelAsset = [...paths].find(url => url.startsWith(base + 'assets/excel-') && url.endsWith('.js'));
      const missing = required.filter(url => !paths.has(url));
      if (excel && !excelAsset) missing.push('Excel dynamic bundle');
      return { missing, excelAsset: excelAsset ?? null };
    }""", {'base': base, 'excel': excel})
    assert not result['missing'], f'Precache missing: {result["missing"]}'
    return result['excelAsset']
