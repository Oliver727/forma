"""Forma browser acceptance tests. Run against npm run preview with an isolated profile."""
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
import re
import tempfile

from playwright.sync_api import expect, sync_playwright


BASE = os.getenv('FORMA_TEST_URL', 'http://127.0.0.1:4173/forma/')
CHANNEL = os.getenv('FORMA_TEST_CHANNEL', 'chrome')
TZ = timezone(timedelta(hours=8))
MONDAY = datetime(2026, 12, 14, 9, 0, tzinfo=TZ)
TUESDAY = MONDAY + timedelta(days=1)


def find_button(target, label):
    return target.get_by_role('button', name=label, exact=True)


def visit(page, url=BASE, when=MONDAY):
    page.clock.set_fixed_time(when)
    page.goto(url)
    expect(page.get_by_role('heading', level=1)).to_be_visible()


def go(page, name):
    page.get_by_role('navigation', name='主导航', exact=True).get_by_role('link', name=name, exact=True).click()


def exercise(page, name):
    return page.locator('.session-exercise').filter(has=page.get_by_role('heading', name=name, exact=True))


def set_row(panel, round_number, side=None):
    title = f'第 {round_number} 组' + (f' · {side}' if side else '')
    return panel.locator('.set-summary,.set-entry').filter(has_text=re.compile(re.escape(title)))


def fill_set(row, reps, weight=None, rir=None):
    expand = find_button(row, '登记')
    if expand.count():
        expand.click()
    row.get_by_label('实际次数', exact=True).fill(str(reps))
    if weight is not None:
        row.get_by_label('实际重量（kg）', exact=True).fill(str(weight))
    if rir is not None:
        row.get_by_label('RIR', exact=True).fill(str(rir))
    find_button(row, '完成此组').click()
    expect(row.get_by_text(f'{reps} 次', exact=False)).to_be_visible()


def start(page):
    find_button(page, '开始训练').click()
    expect(page.get_by_role('dialog', name='上肢 A')).to_be_visible()
    find_button(page, '进入训练会话').click()
    expect(page.get_by_role('heading', level=1, name=re.compile('上肢 A'))).to_be_visible()


def challenge(page, name='俯卧撑'):
    find_button(page, '查看' + name + '详情').click()
    return page.get_by_role('dialog', name=name, exact=True)


def log_challenge(page, quantity, fatigue='轻松'):
    now = datetime.fromtimestamp(page.evaluate('Date.now()') / 1000, TZ)
    page.clock.set_fixed_time(now + timedelta(seconds=1))
    dialog = challenge(page)
    dialog.get_by_label('实际次数', exact=True).fill(str(quantity))
    dialog.get_by_label('主观疲劳').select_option(label=fatigue)
    find_button(dialog, '保存这一组').click()
    expect(dialog).not_to_be_visible()


def backup_dialog(page):
    go(page, '设置')
    page.get_by_role('button', name=re.compile('数据备份与恢复')).click()
    return page.get_by_role('dialog', name='数据备份与恢复')


def download_backup(page, dialog, path):
    with page.expect_download() as downloading:
        find_button(dialog, '导出 JSON 备份').click()
    downloading.value.save_as(path)
    return json.loads(path.read_text(encoding='utf-8'))


def overflow(page):
    assert page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth')


def check_fresh_backup(page, sandbox):
    dialog = backup_dialog(page)
    original = download_backup(page, dialog, sandbox / 'fresh.json')
    data = original['data']
    assert not data['sessions'] and not data['challengeLogs'] and not data['walks']
    file = dialog.get_by_label('选择 JSON 备份文件')
    confirm = find_button(dialog, '确认覆盖本地数据')
    for missing in [list(data), ['plans'], ['movements'], ['challenges']]:
        # A fresh installation has no history but still contains all three configuration tables.
        file.set_input_files(sandbox / 'fresh.json')
        expect(confirm).to_be_visible()
        incomplete = {**original, 'data': {**data, **{table: [] for table in missing}}}
        file.set_input_files({
            'name': 'incomplete.json', 'mimeType': 'application/json', 'buffer': json.dumps(incomplete).encode(),
        })
        expect(dialog.get_by_role('alert')).to_contain_text('备份缺少')
        expect(confirm).to_have_count(0)
    assert download_backup(page, dialog, sandbox / 'unchanged.json')['data'] == data
    page.keyboard.press('Escape')
    go(page, '今日')
    print('PASS fresh backup accepted, empty and incomplete configurations rejected without changing data', flush=True)


def test_workflow(playwright, sandbox):
    profile = sandbox / 'profile'
    browser = playwright.chromium.launch_persistent_context(
        profile, channel=CHANNEL, headless=True, viewport={'width': 1440, 'height': 940}, timezone_id='Asia/Singapore',
    )
    page = browser.pages[0]
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    visit(page)
    expect(page.get_by_text('0 / 2', exact=False)).to_be_visible()
    expect(page.get_by_role('img', name='已完成 0%')).to_be_visible()
    page.wait_for_function('navigator.serviceWorker.controller !== null')
    assert page.evaluate('navigator.serviceWorker.controller.scriptURL') == BASE + 'sw.js'
    manifest = page.request.get(BASE + 'manifest.webmanifest').json()
    assert manifest['start_url'] == manifest['scope'] == '/forma/'
    assert manifest['display'] == 'standalone'
    assert browser.new_cdp_session(page).send('Page.getInstallabilityErrors')['installabilityErrors'] == []
    overflow(page)
    check_fresh_backup(page, sandbox)

    start(page)
    pull = exercise(page, '引体向上')
    fill_set(set_row(pull, 1), 2, weight=0, rir=2)
    expect(page.get_by_label('剩余休息时间')).to_have_text('03:00')
    find_button(page, '暂停计时').click()
    expect(page.get_by_text('计时已暂停')).to_be_visible()
    find_button(page, '继续计时').click()
    find_button(page, '设置休息时长').click()
    page.get_by_label('休息秒数').fill('45')
    find_button(page, '应用时长').click()
    expect(page.get_by_label('剩余休息时间')).to_have_text('00:45')
    find_button(page, '跳过休息').click()
    expect(page.get_by_label('剩余休息时间')).to_have_text('00:00')
    find_button(pull, '添加训练组').click()
    expect(set_row(pull, 6)).to_be_visible()
    find_button(set_row(pull, 6), '删除第 6 组').click()
    expect(set_row(pull, 6)).not_to_be_visible()
    set_row(pull, 2).get_by_label('实际次数', exact=True).fill('1')
    find_button(page, '暂停会话').click()
    expect(find_button(page, '恢复会话')).to_be_visible()
    assert not errors, errors
    browser.close()

    browser = playwright.chromium.launch_persistent_context(
        profile, channel=CHANNEL, headless=True, viewport={'width': 1440, 'height': 940}, timezone_id='Asia/Singapore',
    )
    page = browser.pages[0]
    page.on('pageerror', lambda error: errors.append(str(error)))
    visit(page, BASE + '#training')
    find_button(page.locator('.resume-banner'), '继续训练').click()
    expect(find_button(page, '恢复会话')).to_be_visible()
    expect(set_row(exercise(page, '引体向上'), 2).get_by_label('实际次数', exact=True)).to_have_value('1')
    find_button(page, '恢复会话').click()
    fill_set(set_row(exercise(page, '书包单臂划船'), 1, '左侧'), 9, weight=10)
    expect(find_button(page, '暂停计时')).to_have_count(0)
    fill_set(set_row(exercise(page, '书包单臂划船'), 1, '右侧'), 11, weight=10)
    expect(page.get_by_label('剩余休息时间')).to_have_text('02:00')
    for side, expected in [('左侧', '9'), ('右侧', '11')]:
        row = set_row(exercise(page, '书包单臂划船'), 2, side)
        find_button(row, '登记').click()
        find_button(row, '沿用上一组').click()
        expect(row.get_by_label('实际次数', exact=True)).to_have_value(expected)
        expect(row.get_by_label('实际重量（kg）')).to_have_value('10')

    # Skip the earlier remaining draft groups to expose alternating superset order.
    for name in ['引体向上', '俯卧撑', '书包单臂划船', '侧平举']:
        panel = exercise(page, name)
        ids = panel.locator('.set-collapsed,.set-entry').evaluate_all('(elements) => elements.map((element) => element.id)')
        for entry_id in ids:
            entry = panel.locator('#' + entry_id)
            entry.get_by_role('button', name=re.compile('删除第')).click()
            expect(entry).to_have_count(0)
    expect(page.get_by_text(re.compile('前往下一组：弯举 · 第 1 组'))).to_be_visible()
    fill_set(set_row(exercise(page, '弯举'), 1), 11, weight=5)
    expect(find_button(page, '暂停计时')).to_have_count(0)
    expect(page.get_by_text(re.compile('前往下一组：过头臂屈伸 · 第 1 组'))).to_be_visible()
    fill_set(set_row(exercise(page, '过头臂屈伸'), 1), 12, weight=5)
    expect(page.get_by_label('剩余休息时间')).to_have_text('01:30')
    expect(page.get_by_text(re.compile('前往下一组：弯举 · 第 2 组'))).to_be_visible()
    find_button(page, '结束并保存训练').click()
    find_button(page, '确认结束并保存').click()
    expect(page.get_by_text('已保存', exact=True)).to_be_visible()
    fill = set_row(exercise(page, '弯举'), 1)
    find_button(fill, '修改').click()
    fill.get_by_label('实际次数', exact=True).fill('12')
    find_button(fill, '保存修改').click()
    expect(fill.get_by_text(re.compile('12 次'))).to_be_visible()
    print('PASS formal session, rest timer, set add/delete/correction, laterality, superset order, saved draft after browser exit', flush=True)

    go(page, '今日')
    expect(page.get_by_role('heading', name='今日训练.', exact=True)).to_be_visible()
    log_challenge(page, 5)
    log_challenge(page, 6, '适中')
    dialog = challenge(page)
    expect(dialog.get_by_text('2 组', exact=True)).to_be_visible()
    expect(find_button(dialog, '确认进阶')).not_to_be_visible()
    page.keyboard.press('Escape')
    log_challenge(page, 6)
    dialog = challenge(page)
    find_button(dialog, '确认进阶').click()
    expect(dialog.get_by_text('6 次 / 30 次', exact=True)).to_be_visible()
    dialog.get_by_text('进阶历史 · 1 次').click()
    expect(dialog.get_by_text('5 → 6')).to_be_visible()
    expect(find_button(dialog, '确认进阶')).not_to_be_visible()
    page.keyboard.press('Escape')

    dialog = challenge(page, '死虫式')
    dialog.get_by_label('左侧实际次数').fill('6')
    dialog.get_by_label('右侧实际次数').fill('7')
    find_button(dialog, '保存这一组').click()
    expect(dialog).not_to_be_visible()
    dialog = challenge(page, '单杠悬垂')
    find_button(dialog, '主动休息').click()
    expect(find_button(dialog, '取消休息')).to_be_visible()
    page.keyboard.press('Escape')
    dialog = challenge(page, '平板支撑')
    find_button(dialog, '开始计时').click()
    now = datetime.fromtimestamp(page.evaluate('Date.now()') / 1000, TZ)
    page.clock.set_fixed_time(now + timedelta(seconds=32))
    find_button(dialog, '停止并填入').click()
    expect(dialog.get_by_label('实际时长（秒）')).to_have_value('32')
    find_button(dialog, '保存这一组').click()
    expect(dialog).not_to_be_visible()

    find_button(page, '登记坡度走').click()
    dialog = page.get_by_role('dialog', name='坡度走')
    expect(dialog.get_by_label('速度（km/h）')).to_have_value('3')
    expect(dialog.get_by_label('坡度（%）')).to_have_value('12')
    dialog.get_by_label('实际时长（分钟）').fill('56.5')
    dialog.get_by_label('平均心率（选填）').fill('122')
    dialog.get_by_label('主观疲劳').select_option(label='适中')
    dialog.get_by_label('训练备注').fill('本地实测')
    find_button(dialog, '保存坡度走').click()
    expect(page.get_by_text('实际合计 56.5 分钟')).to_be_visible()
    print('PASS multiple challenge sets, fatigue-dependent progression and history, unilateral and timed challenge, planned/actual cardio', flush=True)

    go(page, '训练')
    find_button(page, '编辑 上肢 A').click()
    dialog = page.get_by_role('dialog', name='编辑 上肢 A')
    dialog.get_by_label('计划名称').fill('上肢 A 进阶')
    find_button(dialog, '1. 引体向上').click()
    dialog.get_by_label('计划组数').fill('6')
    dialog.get_by_label('计划重量（kg）').fill('2')
    dialog.get_by_label('动作难度 / 变式').fill('进阶动作')
    find_button(dialog, '保存计划').click()
    expect(dialog).not_to_be_visible()
    go(page, '趋势')
    page.get_by_role('button', name='查看 上肢 A 历史记录').click()
    expect(exercise(page, '引体向上').get_by_text('计划 5 组 · 1–2 次 · 自重', exact=True)).to_be_visible()
    page.clock.set_fixed_time(TUESDAY)
    page.reload()
    go(page, '训练')
    week = page.get_by_role('group', name='本周训练安排')
    for day, date in [('周一', '2026-12-14'), ('周三', '2026-12-16'), ('周二', '2026-12-15')]:
        week.get_by_role('button', name=re.compile(day)).click()
        find_button(page, '查看所选计划').click()
        plan = page.get_by_role('dialog')
        expect(plan).to_contain_text(date)
        for label in ['跳过正式训练', '进入训练会话']:
            expect(find_button(plan, label)).to_have_count(int(day == '周二'))
        page.keyboard.press('Escape')
    print('PASS weekly plan details use the selected date and restrict logging to today', flush=True)
    go(page, '今日')
    expect(page.get_by_role('heading', name='下肢 A', exact=True)).to_be_visible()
    expect(page.get_by_text('目标坡度', exact=True)).to_be_visible()
    expect(page.locator('.walk-metrics')).to_contain_text('40')
    expect(page.locator('.walk-metrics')).to_contain_text('9%')
    find_button(page, '开始训练').click()
    find_button(page, '跳过正式训练').click()
    expect(page.get_by_text('已跳过当日正式训练')).to_be_visible()
    find_button(page, '登记坡度走').click()
    find_button(page, '跳过坡度走').click()
    expect(page.get_by_role('img', name='无待完成任务')).to_be_visible()
    page.get_by_label('选择日期').fill('2026-12-16')
    expect(page.get_by_role('heading', name='活动度训练', exact=True)).to_be_visible()
    find_button(page, '调整当日安排').click()
    page.get_by_label('这一天的计划').select_option('lower-b')
    find_button(page, '保存当日安排').click()
    expect(page.get_by_role('heading', name='下肢 B', exact=True)).to_be_visible()
    page.get_by_label('选择日期').fill('2026-12-14')
    expect(page.get_by_role('heading', name='上肢 A', exact=True)).to_be_visible()
    expect(page.get_by_text('实际合计 56.5 分钟')).to_be_visible()
    print('PASS plan editing and immutable historical dates, automatic lower-body cardio, voluntary skipping', flush=True)

    dialog = backup_dialog(page)
    path = sandbox / 'forma-backup.json'
    payload = download_backup(page, dialog, path)
    assert len(payload['data']['sessions']) == 1
    assert len(payload['data']['challengeLogs']) == 5
    assert len(payload['data']['progressions']) == 1
    assert len(payload['data']['walks']) == 1
    assert any(plan['name'] == '上肢 A 进阶' for plan in payload['data']['plans'])
    assert payload['data']['sessions'][0]['plan']['name'] == '上肢 A'
    dialog.get_by_label('选择 JSON 备份文件').set_input_files({
        'name': 'invalid.json', 'mimeType': 'application/json', 'buffer': b'{"format":"forma-backup","version":999}',
    })
    expect(dialog.get_by_role('alert')).to_contain_text('不是有效的 Forma 备份')
    expect(find_button(dialog, '确认覆盖本地数据')).not_to_be_visible()
    page.keyboard.press('Escape')

    browser.set_offline(True)
    page.reload()
    go(page, '今日')
    expect(page.get_by_text('已跳过当日正式训练')).to_be_visible()
    go(page, '趋势')
    expect(page.get_by_role('heading', level=1, name=re.compile('训练趋势'))).to_be_visible()
    weekly = page.get_by_role('region', name='每周有效训练组数', exact=True)
    expect(weekly.locator('svg.recharts-surface')).to_be_visible()
    weekly.get_by_text('查看图表数据', exact=True).click()
    expect(weekly.get_by_role('cell', name='5 组', exact=True)).to_be_visible()
    go(page, '今日')
    log_challenge(page, 7, '适中')
    page.reload()
    expect(page.get_by_text('已登记 1 组', exact=True)).to_be_visible()
    dialog = backup_dialog(page)
    dialog.get_by_label('选择 JSON 备份文件').set_input_files(path)
    expect(dialog.get_by_text('已通过格式验证')).to_be_visible()
    find_button(dialog, '确认覆盖本地数据').click()
    expect(page.get_by_role('heading', level=1, name=re.compile('设置'))).to_be_visible()
    dialog = backup_dialog(page)
    restored = download_backup(page, dialog, sandbox / 'restored.json')
    assert restored['data'] == payload['data'], 'Round-trip restore changed data'
    page.keyboard.press('Escape')
    find_button(page, '深色').click()
    expect(page.locator('html')).to_have_attribute('data-theme', 'dark')
    page.reload()
    expect(page.locator('html')).to_have_attribute('data-theme', 'dark')
    find_button(page, '浅色').click()
    expect(page.locator('html')).to_have_attribute('data-theme', 'light')
    find_button(page, '跟随系统').click()
    page.emulate_media(color_scheme='dark')
    expect(page.locator('html')).to_have_attribute('data-theme', 'dark')
    assert not errors, errors
    browser.close()
    print('PASS JSON round trip and rejection, offline logging and refresh, trend chunk, theme persistence and /forma/ PWA', flush=True)


def test_touch_and_seed(playwright):
    engine = playwright.chromium.launch(channel=CHANNEL)
    for device in ['iPhone 13', 'Pixel 7']:
        phone = engine.new_context(**playwright.devices[device], timezone_id='Asia/Singapore')
        page = phone.new_page()
        visit(page, when=MONDAY + timedelta(days=6))
        expect(page.get_by_role('heading', name='主动恢复日', exact=True)).to_be_visible()
        expect(page.get_by_role('img', name='无待完成任务')).to_be_visible()
        overflow(page)
        find_button(page, '查看俯卧撑详情').tap()
        dialog = page.get_by_role('dialog', name='俯卧撑')
        dialog.get_by_label('实际次数').fill('5')
        find_button(dialog, '保存这一组').tap()
        expect(page.get_by_text('已登记 1 组', exact=True)).to_be_visible()
        nav = page.get_by_role('navigation', name='移动端主导航', exact=True)
        for name in ['训练', '挑战', '趋势', '设置', '今日']:
            nav.get_by_role('link', name=name, exact=True).tap()
            expect(page.get_by_role('heading', level=1)).to_be_visible()
            overflow(page)
        phone.close()
    engine.close()
    print('PASS fresh recovery day, iPhone/Pixel touch interactions and all responsive routes', flush=True)


def test_migration(playwright):
    engine = playwright.chromium.launch(channel=CHANNEL)
    context = engine.new_context(timezone_id='Asia/Singapore')
    page = context.new_page()
    page.goto(BASE + 'favicon.png')
    page.evaluate("""() => new Promise((resolve, reject) => {
      const request = indexedDB.open('forma', 10);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('preferences', { keyPath: 'key' }).put({ key: 'theme', value: 'dark' });
        for (const name of ['strengthSessions','challengeLogs','walkLogs']) request.result.createObjectStore(name, { keyPath: 'id' });
        request.transaction.objectStore('walkLogs').put({
          id: 'legacy-walk', localDate: '2026-12-14', updatedAt: '2026-12-14T01:00:00.000Z',
          durationSeconds: 1200, inclinePercent: 8, speedKph: 3,
        });
        request.transaction.objectStore('challengeLogs').put({
          id: 'legacy-challenge', challengeId: 'push-up', localDate: '2026-12-14',
          updatedAt: '2026-12-14T01:00:00.000Z', status: 'done', unit: '次',
        });
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => { request.result.close(); resolve(); };
    })""")
    visit(page)
    expect(page.locator('html')).to_have_attribute('data-theme', 'dark')
    expect(page.get_by_text('实际合计 20 分钟')).to_be_visible()
    expect(page.get_by_role('heading', name='上肢 A', exact=True)).to_be_visible()
    expect(page.get_by_text('已登记 1 组', exact=True)).to_be_visible()
    dialog = challenge(page)
    expect(dialog.get_by_text('完成量未登记', exact=True)).to_be_visible()
    expect(dialog.get_by_text('疲劳未登记', exact=True)).to_be_visible()
    page.keyboard.press('Escape')
    find_button(page, '查看坡度走').click()
    expect(page.get_by_text('疲劳未登记', exact=True)).to_be_visible()
    engine.close()
    print('PASS migration from v1 preserving existing theme and cardio, seeding only configuration', flush=True)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='forma-acceptance-', ignore_cleanup_errors=True) as directory, sync_playwright() as playwright:
        sandbox = Path(directory).resolve()
        assert sandbox.parent == Path(tempfile.gettempdir()).resolve()
        test_workflow(playwright, sandbox)
        test_touch_and_seed(playwright)
        test_migration(playwright)
