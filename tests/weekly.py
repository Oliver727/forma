"""Weekly GPT round trip. Use only synthetic sessions in a fresh context."""
import json
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from e2e import CHANNEL, exercise, fill_set, find_button, go, overflow, set_row, start, visit


def weekly(page, root):
    def click(name):
        find_button(page, name).click()

    def export():
        with page.expect_download() as download:
            click('下载 JSON')
        path = root / 'week.json'
        download.value.save_as(path)
        return json.loads(path.read_text(encoding='utf-8'))

    def preview(data):
        page.locator('.week-tools textarea').fill('```json\n' + json.dumps(data, ensure_ascii=False) + '\n```')
        click('预览变化')

    visit(page)
    start(page)
    pull = exercise(page, '引体向上')
    set_row(pull, 1).get_by_label('本组备注').fill('私密训练记录')
    fill_set(set_row(pull, 1), 2, 0, 1)
    click('结束并保存训练')
    click('确认结束并保存')
    expect(page.get_by_role('region', name='训练完成总结')).to_be_visible()
    go(page, '今日')
    expect(page.locator('.hero')).to_be_visible()
    go(page, '训练')
    click('GPT 周计划')
    week = export()
    assert week['format'] == 'forma-week' and week['weekOf'] == '2026-12-14'
    assert len(week['results']) == 1 and '私密训练记录' not in str(week)
    actual = week['results'][0]['exercises'][0]
    assert actual['sets'][0]['rir'] == 1 and actual['sets'][0]['reps'] == 2
    assert actual['plannedRestSeconds'] == 180
    click('上一周')
    past = export()
    assert past['weekOf'] == '2026-12-07' and past['results'] == []
    click('下一周')
    page.locator('.week-summary input').uncheck()
    assert 'results' not in export()
    click('导入新计划')
    rows = week['plans'][0]['exercises']
    assert rows[0]['restSeconds'] == 180 and len(week['plans']) == 6
    for invalid in [None, -5, 0.5, 3601]:
        if invalid is None:
            del rows[0]['restSeconds']
        else:
            rows[0]['restSeconds'] = invalid
        preview(week)
        expect(page.get_by_role('alert')).to_contain_text('restSeconds')
    rows[0]['restSeconds'] = 165
    week['plans'][0]['days'] = [2]
    preview(week)
    expect(page.get_by_role('alert')).to_contain_text('同一天')
    week['plans'][0]['days'] = [1]
    rows.pop()
    rows.append(dict(name='新动作', english='New movement', sets=2, unit='reps', min=8, max=12,
                     weightKg=5, unilateral=False, restSeconds=105))
    preview(week)
    diff = page.locator('.week-diff')
    for label in ['移除', '反向卷腹', '新增', '新动作', '105 秒', '180 → 165 秒']:
        expect(diff).to_contain_text(label)
    click('返回修改')
    click('导出周计划')
    assert export()['plans'][0]['exercises'][0]['restSeconds'] == 180
    click('导入新计划')
    path = root / 'input.json'
    path.write_text(json.dumps(week, ensure_ascii=False), encoding='utf-8')
    page.locator('input[type=file]').set_input_files(path)
    click('预览变化')
    click('确认更新计划')
    click('完成')
    page.reload()
    click('GPT 周计划')
    updated = export()
    assert updated['results'] == week['results']
    new = updated['plans'][0]['exercises']
    assert new[0]['restSeconds'] == 165 and new[-1]['restSeconds'] == 105
    assert new[-1]['movementId'] and new[-1]['id']
    click('关闭')
    card = page.locator('.plan-card').filter(has=page.get_by_role('heading', name='上肢 A', exact=True))
    find_button(card, '查看计划').click()
    click('进入训练会话')
    fill_set(set_row(exercise(page, '引体向上'), 1), 1)
    expect(page.get_by_label('剩余休息时间')).to_have_text('02:45')
    click('返回训练计划')
    click('查看建议休息时长')
    expect(page.locator('.week-diff')).to_contain_text('165 → 180 秒')
    click('确认更新计划')
    click('完成')
    page.locator('.resume-banner').get_by_role('button').click()
    expect(page.get_by_label('剩余休息时间')).to_have_text('02:45')
    fill_set(set_row(exercise(page, '引体向上'), 2), 2)
    expect(page.get_by_label('剩余休息时间')).to_have_text('02:45')
    find_button(set_row(exercise(page, '引体向上'), 2), '删除第 2 组').click()
    click('确认删除')
    expect(find_button(page, '暂停计时')).to_have_count(0)
    overflow(page)
    print('PASS weekly JSON, date filtering, log privacy, invalid input, file/paste, add/remove, rest and history isolation')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        browser = pw.chromium.launch(channel=CHANNEL)
        page = browser.new_page(timezone_id='Asia/Singapore')
        page.set_default_timeout(7000)
        weekly(page, Path(tmp))
        browser.close()
