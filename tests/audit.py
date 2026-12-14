"""v0.3.1 browser audit and independent Excel inspection."""
import re
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

from analysis import chart_row, data_for_analysis
from e2e import BASE, CHANNEL, MONDAY, challenge, exercise, find_button, go, overflow, set_row, visit
from pwa_ready import wait_for_offline_worker


FRIDAY = MONDAY + timedelta(days=4)


def seed(page):
    sample = data_for_analysis()
    sample['strengthSets'][0]['note'] = '=SUM(1,2)'
    previous = next(item for item in sample['strengthSessions'] if item['id'] == 'previous')
    sample['days'] = [{
        'date': '2026-12-10', 'strengthPlan': previous['plan'], 'walkRest': True, 'challengeRest': ['hang'],
    }]
    page.evaluate("""async entries => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('forma');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise((resolve, reject) => {
        const transaction = db.transaction(Object.keys(entries), 'readwrite');
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(transaction.error);
        for (const [table, values] of Object.entries(entries))
          for (const value of values) transaction.objectStore(table).put(value);
      });
      db.close();
    }""", sample)
    page.reload()
    expect(page.get_by_role('heading', level=1)).to_be_visible()


def excel_dialog(page):
    go(page, '设置')
    page.get_by_role('button', name=re.compile('^导出 Excel')).click()
    return page.get_by_role('dialog', name='导出 Excel')


def workbook(path):
    wb = load_workbook(path)
    assert wb.sheetnames == ['训练总览', '正式力量训练', '每日挑战', '挑战进阶历史', '坡度走', '训练计划']
    assert path.read_bytes().startswith(b'PK')
    for sheet in wb:
        assert sheet.freeze_panes == 'A2', sheet.title
        assert sheet.auto_filter.ref == f'A1:{sheet.cell(1, sheet.max_column).column_letter}{sheet.max_row}', sheet.title
        assert sheet.page_setup.paperSize == 9 and sheet.page_setup.fitToWidth == 1
        assert sheet.sheet_properties.pageSetUpPr.fitToPage
        assert '1:$1' in sheet.print_title_rows
        assert all(column.width >= 9 for column in sheet.column_dimensions.values())
        assert all(isinstance(value, str) and value for value in next(sheet.values))
    return wb


def history_xlsx(pw, sandbox):
    desktop = pw.chromium.launch_persistent_context(
        sandbox / 'offline-excel-profile', channel=CHANNEL, service_workers='allow',
        viewport={'width': 1440, 'height': 940}, timezone_id='Asia/Singapore',
    )
    page = desktop.pages[0]
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    visit(page)
    wait_for_offline_worker(page, BASE, excel=True)
    seed(page)
    excel_asset = wait_for_offline_worker(page, BASE, excel=True)
    desktop.set_offline(True)
    response = page.reload()
    assert response and response.ok and response.from_service_worker, 'Offline reload must come from the Service Worker.'
    assert not page.evaluate('navigator.onLine')
    dialog = excel_dialog(page)
    dialog.get_by_label('导出开始日期').fill('2026-12-10')
    dialog.get_by_label('导出结束日期').fill('2026-12-14')
    with page.expect_response(excel_asset) as bundle, page.expect_download() as result:
        find_button(dialog, '下载 Excel').click()
    assert bundle.value.ok and bundle.value.from_service_worker, 'The offline Excel bundle must come from the Service Worker.'
    path = sandbox / 'forma-audit.xlsx'
    assert result.value.suggested_filename.endswith('.xlsx')
    result.value.save_as(path)
    sheets = workbook(path)
    dates = {row[0].date().isoformat() for row in list(sheets['训练总览'].values)[1:]}
    assert dates == {'2026-12-10', '2026-12-11', '2026-12-14'}, dates
    reps = list(sheets['正式力量训练'].values)
    assert any(row[8] == 13 and row[9] == 0 and row[11] == 0 for row in reps[1:])
    note = next(cell for row in sheets['正式力量训练'].iter_rows() for cell in row if cell.value == '=SUM(1,2)')
    assert note.data_type == 's'
    assert any(row[3] == '主动休息' and row[2] == '单杠悬垂' for row in list(sheets['每日挑战'].values)[1:])
    assert any(row[4:6] == (5, 6) for row in list(sheets['挑战进阶历史'].values)[1:])
    assert any(row[5:7] == (20, 120) for row in list(sheets['坡度走'].values)[1:])
    assert all(isinstance(row[1], datetime) for row in list(sheets['坡度走'].values)[1:] if row[2] == '完成')
    sources = {row[0] for row in list(sheets['训练计划'].values)[1:]}
    assert sources == {'当日快照', '会话快照', '当前模板'}
    sheets.close()
    print('PASS offline Excel download, six named sheets, date boundaries and real values, filters, widths, frozen header and A4 in openpyxl', flush=True)
    page.keyboard.press('Escape')

    go(page, '今日')
    find_button(page, '历史日历').click()
    calendar = page.get_by_role('dialog', name='训练历史日历')
    find_button(calendar, '上个月').click()
    expect(calendar.get_by_text('2026 年 11 月')).to_be_visible()
    calendar.get_by_role('button', name='下个月', exact=True).click()
    calendar.get_by_role('button', name=re.compile('^2026-12-10')).click()
    history = page.get_by_role('region', name='当日训练记录', exact=True)
    expect(history.get_by_text('跳过坡度走', exact=True)).to_be_visible()
    expect(history.get_by_text('单杠悬垂 · 主动休息', exact=True)).to_be_visible()
    expect(history.get_by_text('30 分钟 · 4 km/h · 10%', exact=True)).to_be_visible()
    find_button(history, '查看计划快照').click()
    detail = page.get_by_role('dialog', name='上肢 A 测试', exact=True)
    expect(detail.get_by_text('俯卧撑', exact=True)).to_be_visible()
    expect(find_button(detail, '编辑计划')).to_have_count(0)
    page.keyboard.press('Escape')

    find_button(history, '查看挑战').click()
    dialog = page.get_by_role('dialog', name='俯卧撑', exact=True)
    find_button(dialog, '修改').click()
    edit = page.get_by_role('dialog', name='修改挑战记录')
    edit.get_by_label('实际次数').fill('9')
    find_button(edit, '保存修改').click()
    expect(dialog.get_by_text('9 次', exact=True)).to_be_visible()
    page.keyboard.press('Escape')
    go(page, '趋势')
    find_button(page, '每日挑战').click()
    expect(chart_row(page, '每日实际完成总量', '2026-12-10').get_by_role('cell')).to_have_text('9 次')

    go(page, '今日')
    find_button(history, '查看挑战').click()
    find_button(dialog, '删除挑战记录').click()
    confirm = page.get_by_role('dialog', name='删除挑战记录？')
    find_button(confirm, '取消').click()
    expect(dialog.get_by_text('9 次', exact=True)).to_be_visible()
    find_button(dialog, '删除挑战记录').click()
    find_button(confirm, '确认删除').click()
    expect(dialog.get_by_text('此日暂无训练组。')).to_be_visible()
    page.keyboard.press('Escape')
    expect(history.get_by_text('俯卧撑', exact=True)).to_have_count(0)

    find_button(history, '查看会话').click()
    expect(page.get_by_role('region', name='训练完成总结')).to_be_visible()
    first = set_row(exercise(page, '俯卧撑'), 1)
    find_button(first, '修改').click()
    first.get_by_label('实际次数').fill('22')
    find_button(first, '保存修改').click()
    expect(first.get_by_text('22 次', exact=False)).to_be_visible()
    second = set_row(exercise(page, '俯卧撑'), 2)
    find_button(second, '删除第 2 组').click()
    deletion = page.get_by_role('dialog', name='删除这一组？')
    find_button(deletion, '取消').click()
    expect(second).to_be_visible()
    find_button(second, '删除第 2 组').click()
    find_button(deletion, '确认删除').click()
    expect(second).to_have_count(0)
    find_button(page, '返回历史').click()
    find_button(history, '查看有氧').click()
    walk = page.get_by_role('dialog', name='坡度走', exact=True)
    find_button(walk, '修改').click()
    walk.get_by_label('实际时长（分钟）').fill('25')
    find_button(walk, '保存坡度走').click()
    expect(history.get_by_text('25 分钟 · 4 km/h · 10%', exact=True)).to_be_visible()
    expect(history.get_by_text('跳过坡度走', exact=True)).to_be_visible()
    find_button(history, '撤销跳过坡度走').click()
    find_button(page.get_by_role('dialog', name='撤销休息记录？'), '确认撤销').click()
    expect(history.get_by_text('跳过坡度走', exact=True)).to_have_count(0)
    find_button(history, '查看有氧').click()
    find_button(walk, '删除坡度走记录').click()
    find_button(walk, '确认删除').click()
    expect(walk.get_by_text('此日期暂无有氧记录。', exact=True)).to_be_visible()
    page.keyboard.press('Escape')
    expect(history.get_by_text('25 分钟 · 4 km/h · 10%', exact=True)).to_have_count(0)
    go(page, '挑战')
    find_button(page, '配置 俯卧撑').click()
    rule = page.get_by_role('dialog', name='调整目标 · 俯卧撑')
    rule.get_by_label('建议间隔（小时）').fill('8')
    find_button(rule, '保存挑战设置').click()
    expect(page.get_by_text('间隔 8 小时', exact=True)).to_be_visible()
    assert not errors, errors
    desktop.close()
    print('PASS calendar, archived plan snapshot, confirmed edit/delete/undo history and reactive trend updates', flush=True)


def set_clock(page, value):
    page.clock.set_fixed_time(value)
    page.evaluate("window.dispatchEvent(new Event('focus'))")


def timed_registration(pw, sandbox):
    profile = sandbox / 'timers'
    opts = {'channel': CHANNEL, 'viewport': {'width': 1440, 'height': 920}, 'timezone_id': 'Asia/Singapore'}
    context = pw.chromium.launch_persistent_context(profile, **opts)
    page = context.pages[0]
    visit(page, when=FRIDAY)
    quick = find_button(page, '俯卧撑按目标登记一组')
    quick.click()
    expect(page.get_by_text('已登记 1 组', exact=True)).to_be_visible()
    quick.click()
    expect(page.get_by_text('已登记 1 组', exact=True)).to_be_visible()
    set_clock(page, FRIDAY + timedelta(seconds=2))
    quick.click()
    expect(page.get_by_text('已登记 2 组', exact=True)).to_be_visible()
    set_clock(page, FRIDAY + timedelta(seconds=3))
    find_button(page, '平板支撑快速开始计时').click()
    plank = page.get_by_role('dialog', name='平板支撑', exact=True)
    expect(find_button(plank, '停止并填入')).to_be_visible()
    page.keyboard.press('Escape')
    go(page, '趋势')
    set_clock(page, FRIDAY + timedelta(seconds=13))
    go(page, '今日')
    plank = challenge(page, '平板支撑')
    expect(page.get_by_label('挑战已计时长')).to_have_text('00:10')
    background = context.new_page()
    background.bring_to_front()
    cdp = context.new_cdp_session(page)
    cdp.send('Page.setWebLifecycleState', {'state': 'frozen'})
    cdp.send('Page.setWebLifecycleState', {'state': 'active'})
    page.bring_to_front()
    background.close()
    set_clock(page, FRIDAY + timedelta(seconds=33, milliseconds=500))
    expect(page.get_by_label('挑战已计时长')).to_have_text('00:30')
    find_button(plank, '停止并填入').click()
    set_clock(page, FRIDAY + timedelta(seconds=65))
    expect(plank.get_by_label('实际时长（秒）')).to_have_value('30')
    find_button(plank, '继续计时').click()
    expect(find_button(plank, '停止并填入')).to_be_visible()
    page.reload()
    set_clock(page, FRIDAY + timedelta(seconds=71))
    plank = challenge(page, '平板支撑')
    expect(page.get_by_label('挑战已计时长')).to_have_text('00:36')
    context.close()

    context = pw.chromium.launch_persistent_context(profile, **opts)
    page = context.pages[0]
    visit(page, when=FRIDAY + timedelta(seconds=80))
    plank = challenge(page, '平板支撑')
    expect(page.get_by_label('挑战已计时长')).to_have_text('00:45')
    find_button(plank, '保存这一组').click()
    expect(plank).not_to_be_visible()
    expect(page.get_by_text('已登记 3 组', exact=True)).to_be_visible()
    print('PASS one-click challenge and duplicate protection, navigation, background/freeze, pause/resume, reload and browser exit for stopwatch', flush=True)

    find_button(page, '开始训练').click()
    find_button(page, '进入训练会话').click()
    left = set_row(exercise(page, '保加利亚分腿蹲'), 1, '左侧')
    find_button(left, '采用计划目标').click()
    expect(left.get_by_label('实际次数', exact=True)).to_have_value('8')
    expect(left.get_by_label('实际重量（kg）')).to_have_value('0')
    left.get_by_label('实际重量（kg）').fill('4')
    find_button(left, '完成此组').click()
    expect(left.get_by_text('8 次 · 4 kg', exact=True)).to_be_visible()
    right = set_row(exercise(page, '保加利亚分腿蹲'), 1, '右侧')
    expect(right.get_by_text('当前训练组', exact=True)).to_be_visible()
    page.wait_for_function("""() => {
      const row = document.querySelector('.set-suggested');
      if (!row) return false;
      const box = row.getBoundingClientRect();
      return box.top >= 0 && box.top < innerHeight * .62;
    }""")
    expect(page.get_by_text('换侧继续', exact=True)).to_be_visible()
    expect(find_button(page, '暂停计时')).to_have_count(0)
    find_button(right, '采用计划目标').click()
    find_button(right, '完成此组').click()
    expect(page.get_by_label('剩余休息时间')).to_have_text('02:30')
    find_button(page, '最小化组间休息计时器').click()
    set_clock(page, FRIDAY + timedelta(seconds=100, milliseconds=200))
    expect(page.get_by_label('剩余休息时间')).to_have_text('02:10')
    find_button(page, '展开组间休息计时器').click()
    find_button(page, '暂停计时').click()
    expect(find_button(page, '继续计时')).to_be_visible()
    page.reload()
    set_clock(page, FRIDAY + timedelta(seconds=120))
    expect(page.get_by_label('剩余休息时间')).to_have_text('02:10')
    find_button(page, '继续计时').click()
    expect(find_button(page, '暂停计时')).to_be_visible()
    set_clock(page, FRIDAY + timedelta(seconds=130, milliseconds=100))
    expect(page.get_by_label('剩余休息时间')).to_have_text('02:00')
    timed = set_row(exercise(page, '平板支撑'), 1)
    find_button(timed, '开始动作计时').click()
    set_clock(page, FRIDAY + timedelta(seconds=161, milliseconds=400))
    expect(timed.get_by_label('动作已计时长')).to_have_text('00:31')
    find_button(timed, '完成此组').click()
    expect(timed.get_by_text('31 秒 · 自重')).to_be_visible()
    find_button(page, '结束并保存训练').click()
    find_button(page, '确认结束并保存').click()
    expect(page.get_by_role('region', name='训练完成总结')).to_be_visible()
    set_clock(page, FRIDAY + timedelta(seconds=163))
    go(page, '训练')
    card = page.locator('.plan-card').filter(has=page.get_by_role('heading', name='下肢 B', exact=True))
    find_button(card, '查看计划').click()
    find_button(page, '进入训练会话').click()
    left = set_row(exercise(page, '保加利亚分腿蹲'), 1, '左侧')
    expect(exercise(page, '保加利亚分腿蹲').get_by_text(re.compile('上一次成绩'))).to_be_visible()
    find_button(left, '采用上次重量').click()
    expect(left.get_by_label('实际重量（kg）')).to_have_value('4')
    print('PASS planned entry, previous weight, auto-scroll next set, compact countdown, timed set and completed session summary', flush=True)

    timed = set_row(exercise(page, '平板支撑'), 1)
    duration = timed.get_by_label('实际时长（秒）')
    find_button(timed, '登记').click()
    find_button(timed, '采用计划目标').click()
    expect(duration).to_have_value('30')
    find_button(timed, '开始动作计时').click()
    expect(find_button(timed, '暂停动作计时')).to_be_visible()
    set_clock(page, FRIDAY + timedelta(seconds=175))
    find_button(timed, '暂停动作计时').click()
    expect(duration).to_have_value('12')
    find_button(timed, '继续动作计时').click()
    expect(find_button(timed, '暂停动作计时')).to_be_visible()
    set_clock(page, FRIDAY + timedelta(seconds=195))
    find_button(page, '暂停会话').click()
    expect(find_button(page, '恢复会话')).to_be_visible()
    expect(timed.get_by_label('动作已计时长')).to_have_text('00:32')
    expect(duration).to_have_value('32')
    page.reload()
    expect(duration).to_have_value('32')
    find_button(page, '恢复会话').click()
    find_button(timed, '完成此组').click()
    expect(timed.get_by_text('32 秒 · 自重')).to_be_visible()

    timed = set_row(exercise(page, '平板支撑'), 2)
    find_button(timed, '开始动作计时').click()
    expect(find_button(timed, '暂停动作计时')).to_be_visible()
    set_clock(page, FRIDAY + timedelta(seconds=205))
    find_button(timed, '暂停动作计时').click()
    duration = timed.get_by_label('实际时长（秒）')
    expect(duration).to_be_editable()
    duration.fill('9')
    find_button(page, '暂停会话').click()
    expect(find_button(page, '恢复会话')).to_be_visible()
    page.reload()
    expect(duration).to_have_value('9')
    find_button(page, '恢复会话').click()
    find_button(timed, '完成此组').click()
    expect(timed.get_by_text('9 秒 · 自重')).to_be_visible()
    context.close()
    print('PASS session pause persists elapsed time and preserves manual corrections to paused sets', flush=True)


def mobile(pw):
    browser = pw.chromium.launch(channel=CHANNEL)
    for model in ['iPhone 13', 'Pixel 7']:
        context = browser.new_context(**pw.devices[model], timezone_id='Asia/Singapore')
        page = context.new_page()
        visit(page, when=FRIDAY)
        find_button(page, '历史日历').tap()
        page.get_by_role('button', name=re.compile('^2026-12-18')).tap()
        find_button(page, '俯卧撑按目标登记一组').tap()
        expect(page.get_by_text('已登记 1 组', exact=True)).to_be_visible()
        overflow(page)
        find_button(page, '开始训练').tap()
        find_button(page, '进入训练会话').tap()
        first = set_row(exercise(page, '保加利亚分腿蹲'), 1, '左侧')
        find_button(first, '采用计划目标').tap()
        expect(first.get_by_label('实际次数', exact=True)).to_have_value('8')
        overflow(page)
        context.close()
    browser.close()
    print('PASS v0.3.1 calendar and one-tap registration on iPhone and Android touch emulation', flush=True)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='forma-audit-', ignore_cleanup_errors=True) as directory, sync_playwright() as pw:
        sandbox = Path(directory).resolve()
        assert sandbox.parent == Path(tempfile.gettempdir()).resolve()
        history_xlsx(pw, sandbox)
        timed_registration(pw, sandbox)
        mobile(pw)
