"""Isolated desktop/mobile visual and responsive verification, using synthetic fixtures."""
import argparse
import json
import re
from datetime import timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from analysis import data_for_analysis
from e2e import BASE, CHANNEL, MONDAY, find_button

VIEWS = [(375, 667, 1), (390, 844, 3), (430, 932, 1), (440, 763, 3), (440, 956, 3), (768, 1024, 1),
         (1366, 768, 1), (1920, 1080, 2), (3840, 2160, 1)]
ROUTES = [('today', '今日训练'), ('training', '训练计划'), ('challenges', '每日挑战'), ('trends', '训练趋势'), ('settings', '设置')]


def fixture(page):
    records = data_for_analysis()
    for session in records['strengthSessions']:
        if session['id'] == 'draft':
            session['plan']['exercises'][0]['exercise']['sets'] = 3
            records['strengthSets'] = [item for item in records['strengthSets'] if item['sessionId'] != 'draft']
            for index in range(3):
                records['strengthSets'].append({
                    'id': f'visual-draft-{index + 1}', 'sessionId': 'draft', 'exerciseId': 'push-up',
                    'round': index + 1, 'side': 'both', 'weightKg': 0, 'note': '',
                })
    page.evaluate("""async (records) => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('forma');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction(Object.keys(records), 'readwrite');
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
        for (const [table, values] of Object.entries(records))
          for (const value of values) tx.objectStore(table).put(value);
      });
      db.close();
    }""", records)
    page.reload()


def layout(page, key):
    measure = page.evaluate("""() => ({
      viewport: [innerWidth, innerHeight],
      scale: devicePixelRatio,
      scrollWidth: document.documentElement.scrollWidth,
      page: Math.round(document.querySelector('.page-content').getBoundingClientRect().width),
      rail: Math.round(document.querySelector('.sidebar').getBoundingClientRect().width),
      heading: parseFloat(getComputedStyle(document.querySelector('h1')).fontSize),
      hero: Math.round(document.querySelector('.hero')?.getBoundingClientRect().height ?? 0),
      body: parseFloat(getComputedStyle(document.body).fontSize)
    })""")
    if measure['scrollWidth'] > measure['viewport'][0]:
        raise AssertionError(f'{key} horizontal overflow {measure}')
    return measure


def mobile_interaction(page):
    page.goto(BASE + '#today')
    pushup = page.locator('.challenge-overview-row').filter(has=find_button(page, '查看俯卧撑详情'))
    quick = find_button(pushup, '俯卧撑按目标登记一组')
    expect(pushup).to_contain_text('建议等待')
    assert quick.bounding_box()['width'] >= 44 and quick.bounding_box()['height'] >= 44
    progress = page.locator('.progress-ring').get_attribute('aria-label')
    quick.tap()
    expect(pushup).to_contain_text('3 组')
    expect(page.get_by_role('status').filter(has_text='已登记 俯卧撑 1 组')).to_be_in_viewport()
    expect(page.locator('.progress-ring')).to_have_attribute('aria-label', progress)
    expect(page.locator('.progress-legend')).to_contain_text('5 组 · 自由安排')
    find_button(page, '撤销登记').tap()
    expect(pushup).to_contain_text('2 组')
    expect(page.get_by_role('status').filter(has_text='已撤销 俯卧撑 的登记')).to_be_in_viewport()
    find_button(page, '关闭登记反馈').tap()

    find_button(page, '查看站姿提踵详情').tap()
    detail = page.get_by_role('dialog', name='站姿提踵')
    find_button(detail, '主动休息').tap()
    expect(find_button(detail, '取消休息')).to_be_visible()
    find_button(detail, '关闭').tap()
    page.goto(BASE + '#challenges')
    calf = page.locator('.challenge-card').filter(has=page.get_by_role('heading', name='站姿提踵', exact=True))
    expect(calf.get_by_text('主动休息', exact=True)).to_be_visible()
    find_button(calf, '站姿提踵按目标登记一组').tap()
    expect(calf.get_by_text('建议等待', exact=True)).to_be_visible()
    find_button(page, '撤销登记').tap()
    expect(calf.get_by_text('主动休息', exact=True)).to_be_visible()
    find_button(page, '关闭登记反馈').tap()

    plank = page.locator('.challenge-card').filter(has=page.get_by_role('heading', name='平板支撑', exact=True))
    expect(plank.get_by_text('90–120 秒', exact=True)).to_be_visible()
    expect(plank.get_by_role('progressbar')).to_have_attribute('value', '0')
    find_button(plank, '平板支撑快速开始计时').tap()
    timer = page.get_by_role('dialog', name='平板支撑')
    expect(find_button(timer, '停止并填入')).to_be_visible()
    page.evaluate("""() => {
      Object.defineProperty(visualViewport, 'height', { configurable: true, value: 510 });
      visualViewport.dispatchEvent(new Event('resize'));
    }""")
    footer = timer.locator('.dialog-footer')
    expect(footer.get_by_role('button', name='保存这一组')).to_be_visible()
    page.wait_for_function("""() => {
      const { bottom } = document.querySelector('.dialog-footer').getBoundingClientRect();
      return bottom <= visualViewport.height + visualViewport.offsetTop + 1;
    }""", timeout=2000)
    page.evaluate("delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize'))")
    find_button(timer, '关闭').tap()

    page.goto(BASE + '#training')
    sunday = page.get_by_role('group', name='本周训练安排').get_by_role('button', name=re.compile('周日'))
    sunday.tap()
    expect(sunday).to_have_attribute('aria-pressed', 'true')
    find_button(page, '查看所选计划').tap()
    expect(page.get_by_role('dialog', name='主动恢复日')).to_be_visible()
    page.keyboard.press('Escape')

    page.goto(BASE + '#training/draft')
    active = page.locator('.set-suggested')
    reps = active.get_by_label('实际次数', exact=True)
    weight = active.get_by_label('实际重量（kg）', exact=True)
    expect(reps).to_have_attribute('inputmode', 'numeric')
    expect(weight).to_have_attribute('inputmode', 'decimal')
    find_button(active, '采用计划目标').tap()
    initial = int(reps.input_value() or '0')
    find_button(active, '增加次数 1 次').tap()
    expect(reps).to_have_value(str(initial + 1))
    find_button(active, '增加负重 0.5 kg').tap()
    expect(weight).to_have_value('0.5')
    find_button(active, '完成此组').tap()
    expect(page.get_by_text('上一组已登记', exact=True)).to_be_visible()
    expect(page.locator('.set-suggested')).to_contain_text('第 2 组')

    page.goto(BASE + '#trends')
    picker = page.get_by_role('combobox', name='查看动作')
    picker.tap()
    picker.fill('核心')
    core = page.get_by_role('listbox').get_by_role('group', name='核心')
    core.get_by_role('option', name='侧桥 Side plank').tap()
    expect(picker).to_have_value('侧桥')
    expect(picker).to_have_attribute('aria-expanded', 'false')
    print('PASS touch workflow, rest rollback, reduced viewport sheet, workout entry and searchable movements', flush=True)


def main(output, sample=False):
    output.mkdir(parents=True, exist_ok=True)
    results = {}
    views = [(390, 844, 3), (1920, 1080, 2)] if sample else VIEWS
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=CHANNEL)
        for width, height, scale in views:
            name = f'{width}x{height}'
            context = browser.new_context(viewport={'width': width, 'height': height},
                                          device_scale_factor=scale, is_mobile=width < 500,
                                          has_touch=width <= 768, color_scheme='light', timezone_id='Asia/Singapore')
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.clock.set_fixed_time(MONDAY + timedelta(hours=1))
            page.goto(BASE)
            expect(page.get_by_role('heading', level=1)).to_be_visible()
            fixture(page)
            if width < 500:
                expect(page.get_by_role('navigation', name='移动端主导航')).to_be_visible()
            for route, heading in ROUTES:
                page.goto(BASE + '#' + route)
                expect(page.get_by_role('heading', level=1, name=re.compile(heading))).to_be_visible()
                results[f'{name}-{route}'] = layout(page, f'{name}-{route}')
                if not sample or route in ['today', 'training', 'challenges', 'trends', 'settings']:
                    page.screenshot(path=output / f'{name}-{route}.png', animations='disabled', scale='css')
            find_button(page, '数据备份与恢复').click() if find_button(page, '数据备份与恢复').count() else page.get_by_role('button', name=re.compile('^数据备份与恢复')).click()
            expect(page.get_by_role('dialog', name='数据备份与恢复')).to_be_visible()
            if width in [390, 1920]:
                page.screenshot(path=output / f'{name}-settings-dialog.png', animations='disabled', scale='css')
            page.keyboard.press('Escape')
            page.goto(BASE + '#training/draft')
            expect(page.get_by_role('heading', level=1, name=re.compile('上肢 A 测试'))).to_be_visible()
            results[f'{name}-session'] = layout(page, f'{name}-session')
            page.screenshot(path=output / f'{name}-session.png', animations='disabled', scale='css')
            page.goto(BASE + '#today')
            find_button(page, '查看俯卧撑详情').click()
            expect(page.get_by_role('dialog', name='俯卧撑')).to_be_visible()
            if width in [390, 1920]:
                page.screenshot(path=output / f'{name}-challenge-dialog.png', animations='disabled', scale='css')
            page.keyboard.press('Escape')
            page.emulate_media(color_scheme='dark')
            expect(page.locator('html')).to_have_attribute('data-theme', 'dark')
            for route, heading in ROUTES if width in [390, 1920] else [('challenges', '每日挑战')]:
                page.goto(BASE + '#' + route)
                expect(page.get_by_role('heading', level=1, name=re.compile(heading))).to_be_visible()
                results[f'{name}-{route}-dark'] = layout(page, f'{name}-{route}-dark')
                if width in [390, 1920] and route == 'challenges':
                    page.screenshot(path=output / f'{name}-challenges-dark.png', animations='disabled', scale='css')
            if width == 390 and not sample:
                page.emulate_media(color_scheme='light', reduced_motion='reduce')
                mobile_interaction(page)
            assert not errors, errors
            context.close()
            print(f'PASS {name} CSS viewport @ {scale}x', flush=True)
        browser.close()
    (output / 'measurements.json').write_text(json.dumps(results, indent=2), encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path)
    parser.add_argument('--sample', action='store_true')
    args = parser.parse_args()
    main(args.output, args.sample)
