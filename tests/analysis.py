"""Analysis regression coverage using an isolated browser's IndexedDB."""
from datetime import datetime
import re

from playwright.sync_api import expect

from e2e import BASE, CHANNEL, overflow, visit


def stamp(day, hour=9):
    return int(datetime.fromisoformat(f'{day}T{hour:02}:00:00+08:00').timestamp() * 1000)


def movement(movement_id, title, unit='reps'):
    return {
        'movement': {'id': movement_id, 'name': title, 'english': movement_id, 'difficulty': ''},
        'exercise': {
            'id': movement_id, 'movementId': movement_id, 'sets': 3, 'unit': unit, 'min': None, 'max': None,
            'weightKg': 0, 'restSeconds': 90, 'unilateral': False, 'superset': '', 'note': '',
        },
    }


def data_for_analysis():
    rows = {
        'strengthSessions': [], 'strengthSets': [], 'challengeLogs': [], 'progressions': [], 'walkLogs': [],
    }
    push = movement('push-up', '俯卧撑')
    plank = movement('side-plank', '侧桥', 'seconds')
    unknown = movement('personal-row', '自定义划船')

    def session(identifier, day, scores, category='strength', status='completed'):
        at = stamp(day)
        movements = {item[0]['movement']['id']: item[0] for item in scores}
        item = {
            'id': identifier, 'localDate': day, 'startedAt': at, 'updatedAt': at, 'status': status,
            'planId': 'upper-a', 'elapsedSeconds': 2400, 'rest': None,
            'plan': {'id': 'upper-a', 'name': '上肢 A 测试', 'english': 'Upper A', 'type': category,
                     'loadAreas': ['upper'], 'exercises': list(movements.values())},
        }
        item['finishedAt' if status == 'completed' else 'runningSince'] = at
        rows['strengthSessions'].append(item)
        for index, (action, values) in enumerate(scores, 1):
            rows['strengthSets'].append({
                'id': f'{identifier}-{index}', 'sessionId': identifier, 'exerciseId': action['exercise']['id'],
                'side': 'both', 'round': index, 'note': '', 'completedAt': at + index, **values,
            })

    session('latest', '2026-12-14', [
        (push, {'reps': 13, 'weightKg': 0, 'rir': 0}),
        (push, {'reps': 10, 'weightKg': 0, 'rir': 2}),
        (push, {'reps': 6, 'weightKg': 12, 'rir': 1}),
        (push, {'reps': 16, 'weightKg': 2}),
        (push, {'reps': 40}),
        (plank, {'reps': 99, 'seconds': 45, 'weightKg': 0, 'rir': 9}),
        (unknown, {'reps': 9, 'weightKg': 0}),
    ])
    session('previous', '2026-12-10', [
        (push, {'reps': 18, 'weightKg': 0, 'rir': 2}),
        (push, {'reps': 8, 'weightKg': 10, 'rir': 0}),
    ])
    session('draft', '2026-12-14', [(push, {'reps': 991, 'weightKg': 19})], status='active')
    session('mobility-practice', '2026-12-14', [(plank, {'seconds': 500, 'weightKg': 0})], category='mobility')

    def challenge(identifier, day, action, value, target, fatigue, **additional):
        rows['challengeLogs'].append({
            'id': identifier, 'challengeId': action, 'localDate': day, 'at': stamp(day),
            'unit': 'sides' if action == 'dead-bug' else 'reps',
            'value': value, 'target': target, 'fatigue': fatigue, **additional,
        })

    challenge('earlier', '2026-12-10', 'push-up', 5, 5, 'moderate')
    challenge('milestone', '2026-12-14', 'push-up', 30, 6, 'easy')
    challenge('difficult', '2026-12-14', 'push-up', 8, 6, 'hard')
    challenge('side-1', '2026-12-14', 'dead-bug', 12, 6, 'easy', right=7)
    challenge('side-2', '2026-12-14', 'dead-bug', 6, 6, 'moderate', right=6)
    rows['progressions'].append({
        'id': 'raise', 'challengeId': 'push-up', 'at': stamp('2026-12-11'), 'localDate': '2026-12-11',
        'from': 5, 'to': 6, 'reason': 'increase', 'evidenceId': 'earlier',
    })

    def walk(identifier, day, minutes, speed, incline, **optional):
        rows['walkLogs'].append({
            'id': identifier, 'localDate': day, 'at': stamp(day), 'durationSeconds': minutes * 60,
            'speedKph': speed, 'inclinePercent': incline, 'note': '', **optional,
        })

    walk('current-1', '2026-12-14', 20, 3, 12, heartRate=120)
    walk('current-2', '2026-12-14', 40, 5, 6)
    walk('last-week', '2026-12-10', 30, 4, 10, heartRate=130)
    walk('old', '2026-05-01', 10, 2, 2)
    return rows


def chart_row(page, chart, date):
    section = page.get_by_role('region', name=chart, exact=True)
    if section.locator('details').get_attribute('open') is None:
        section.get_by_text('查看图表数据', exact=True).click()
    return section.get_by_role('row').filter(has=page.get_by_role('rowheader', name=date, exact=True))


def run_analysis(playwright):
    browser = playwright.chromium.launch(channel=CHANNEL)
    context = browser.new_context(viewport={'width': 1440, 'height': 940}, timezone_id='Asia/Singapore')
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    visit(page, BASE + '#trends')
    expect(page.get_by_text('此范围暂无数据', exact=True).first).to_be_visible()
    page.evaluate("""async (records) => {
      const db = await new Promise((resolve, reject) => {
        const open = indexedDB.open('forma');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      await new Promise((resolve, reject) => {
        const transaction = db.transaction([...Object.keys(records), 'challenges'], 'readwrite');
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(transaction.error);
        for (const [table, values] of Object.entries(records)) {
          for (const row of values) transaction.objectStore(table).put(row);
        }
        const challenges = transaction.objectStore('challenges');
        const request = challenges.get('push-up');
        request.onsuccess = () => challenges.put({ ...request.result, target: 6 });
      });
      db.close();
    }""", data_for_analysis())
    page.reload()
    expect(page.locator('.analysis-number').first).to_have_text('9 组')
    expect(page.get_by_text('未归类', exact=True)).to_be_visible()
    expect(chart_row(page, '每周有效训练组数', '2026-12-14')).to_contain_text('7 组')
    expect(page.get_by_text('2026-11-15 至 2026-12-14', exact=True)).to_be_visible()
    for preset, start in [('最近7天', '2026-12-08'), ('最近90天', '2026-09-16'), ('最近180天', '2026-06-18'), ('全部时间', '2026-05-01')]:
        page.get_by_role('button', name=preset, exact=True).click()
        expect(page.get_by_text(start + ' 至 2026-12-14', exact=True)).to_be_visible()

    picker = page.get_by_role('combobox', name='查看动作', exact=True)
    picker.click()
    picker.fill('俯卧撑')
    expect(page.get_by_role('listbox').get_by_role('group', name='胸部')).to_be_visible()
    page.get_by_role('option', name='俯卧撑 Push-up', exact=True).click()
    expect(picker).to_have_value('俯卧撑')
    best = page.get_by_role('definition').filter(has_text='18 次')
    expect(best).to_be_visible()
    comparison = page.get_by_role('region', name='最近两次训练数据比较')
    bodyweight_delta = comparison.get_by_role('row').filter(has_text='单组最佳次数')
    expect(bodyweight_delta).to_contain_text('13 次')
    expect(bodyweight_delta).to_contain_text('-5 次')
    page.get_by_role('button', name='负重', exact=True).click()
    expect(page.get_by_role('definition').filter(has_text='12 kg')).to_be_visible()
    expect(comparison.get_by_role('row').filter(has_text='单组最佳次数').get_by_role('cell')).to_have_text(['16 次 · 2 kg', '8 次 · 10 kg', '—'])
    expect(comparison.get_by_role('row').filter(has_text='外加负重容量')).to_contain_text('+24 kg·次')
    expect(chart_row(page, 'RIR 变化趋势', '2026-12-10').get_by_role('cell')).to_have_text('0')
    page.get_by_role('button', name='负重未填', exact=True).click()
    expect(page.get_by_role('heading', name='个人历史最佳', exact=True)).to_have_count(0)
    picker.click()
    picker.fill('Side plank')
    picker.press('ArrowDown')
    expect(page.get_by_role('option', name='侧桥 Side plank', exact=True)).to_be_visible()
    picker.press('Enter')
    expect(picker).to_have_value('侧桥')
    picker.press('ArrowDown')
    picker.press('Escape')
    expect(picker).to_have_attribute('aria-expanded', 'false')
    expect(page.get_by_role('definition').filter(has_text='45 秒')).to_be_visible()
    expect(page.get_by_role('heading', name='单组最佳次数', exact=True)).to_have_count(0)
    expect(page.get_by_role('heading', name='RIR 变化趋势', exact=True)).to_have_count(0)

    page.get_by_role('button', name='每日挑战', exact=True).click()
    expect(page.get_by_role('group', name='选择挑战动作').get_by_role('button')).to_have_count(6)
    expect(page.get_by_text('已达到阶段目标', exact=True)).to_be_visible()
    expect(page.get_by_role('progressbar', name='阶段进度百分比')).to_have_attribute('value', '100')
    expect(page.get_by_role('definition').filter(has_text='30 次').first).to_be_visible()
    expect(page.get_by_text('5 → 6 次', exact=True)).to_be_visible()
    expect(chart_row(page, '俯卧撑目标与实测', '2026-12-14')).to_contain_text('30 次')
    expect(chart_row(page, '每日实际完成总量', '2026-12-14')).to_contain_text('38 次')
    expect(chart_row(page, '疲劳程度变化', '2026-12-14').get_by_role('cell')).to_have_text(['1 组', '0 组', '1 组'])
    page.get_by_role('group', name='选择挑战动作').get_by_role('button', name=re.compile('死虫式')).click()
    expect(page.get_by_role('definition').filter(has_text='7 次/侧')).to_be_visible()
    expect(chart_row(page, '每日实际完成总量', '2026-12-14').get_by_role('cell')).to_have_text(['18 次', '13 次'])
    expect(page.get_by_role('progressbar', name='阶段进度百分比')).to_have_attribute('value', '46')

    page.get_by_role('button', name='有氧运动', exact=True).click()
    expect(chart_row(page, '每日有氧时长', '2026-12-14')).to_contain_text('60 分钟')
    expect(chart_row(page, '实际速度趋势', '2026-12-14')).to_contain_text('4.33 km/h')
    expect(chart_row(page, '实际坡度趋势', '2026-12-14')).to_contain_text('8 %')
    expect(chart_row(page, '平均心率趋势', '2026-12-14')).to_contain_text('120 bpm')
    expect(chart_row(page, '平均心率趋势', '2026-05-01')).to_contain_text('—')
    page.get_by_role('button', name='每周', exact=True).click()
    expect(chart_row(page, '每周有氧时长', '2026-12-07')).to_contain_text('30 分钟')
    page.get_by_role('button', name='自定义日期', exact=True).click()
    page.get_by_label('开始日期').fill('2026-12-13')
    page.get_by_label('结束日期').fill('2026-12-10')
    page.get_by_role('button', name='应用日期范围').click()
    expect(page.get_by_role('alert')).to_contain_text('请选择有效日期')
    page.get_by_label('开始日期').fill('2026-12-10')
    page.get_by_label('结束日期').fill('2026-12-13')
    page.get_by_role('button', name='应用日期范围').click()
    expect(page.get_by_text('2026-12-10 至 2026-12-13', exact=True)).to_be_visible()
    expect(page.get_by_role('region', name='坡度走实测数据').get_by_role('row')).to_have_count(2)
    for width in [320, 390, 440, 768, 1024, 440]:
        page.set_viewport_size({'width': width, 'height': 850})
        overflow(page)
        page.wait_for_function("""() => {
            const frames = [...document.querySelectorAll('.analysis-chart-frame')];
            return frames.length > 0 && frames.every(frame => {
                const width = frame.querySelector('svg.recharts-surface')?.getBoundingClientRect().width;
                return width > 0 && Math.abs(width - frame.clientWidth) <= 1;
            });
        }""", timeout=5000)
    assert not errors, errors
    browser.close()
    print('PASS analysis: inclusive date ranges, separate strength modes, PR and RIR, unilateral totals, phase feedback, time-weighted cardio and responsive data tables')


if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    with sync_playwright() as playwright:
        run_analysis(playwright)
