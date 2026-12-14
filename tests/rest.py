"""Check rest periods against a small edited plan using an isolated browser profile."""
from datetime import timedelta

from playwright.sync_api import expect, sync_playwright

from e2e import CHANNEL, MONDAY, exercise, fill_set, find_button, go, overflow, set_row, start, visit


def rest_workflow(page):
    def click(label):
        find_button(page, label).click()

    def at(seconds):
        page.clock.set_fixed_time(MONDAY + timedelta(seconds=seconds))
        page.evaluate("window.dispatchEvent(new Event('focus'))")

    def remaining(expected):
        expect(page.get_by_label('剩余休息时间')).to_have_text(expected)

    def options(expected):
        click('设置休息时长')
        field = page.get_by_label('休息秒数')
        expect(field).to_have_value(str(expected))
        return field

    visit(page)
    go(page, '训练')
    click('编辑 上肢 A')
    dialog = page.get_by_role('dialog', name='编辑 上肢 A')
    for name in ['侧平举', '反向卷腹']:
        find_button(dialog, '移除 ' + name).click()
    for index, (name, sets, seconds) in enumerate([
        ('引体向上', 3, 120), ('俯卧撑', 1, 0), ('书包单臂划船', 1, 60), ('弯举', 2, 30), ('过头臂屈伸', 2, 75)
    ], 1):
        find_button(dialog, f'{index}. {name}').click()
        dialog.get_by_label('计划组数').fill(str(sets))
        dialog.get_by_label('组间休息（秒）').fill(str(seconds))
    find_button(dialog, '保存计划').click()
    expect(dialog).not_to_be_visible()
    go(page, '今日')
    expect(page.locator('.hero')).to_be_visible()
    start(page)
    pull = exercise(page, '引体向上')
    options(120)
    click('取消')
    # Complete between clock ticks. Even the first rendered value must fit the planned duration.
    page.evaluate("""() => {
        window.labels = [];
        const node = document.querySelector('.rest-timer');
        new MutationObserver(() => window.labels.push(node.querySelector('.timer-number')?.textContent))
          .observe(node, {subtree:true, childList:true, characterData:true});
    }""")
    page.clock.set_fixed_time(MONDAY + timedelta(milliseconds=450))
    fill_set(set_row(pull, 1), 1)
    remaining('02:00')
    assert '02:01' not in page.evaluate('window.labels')
    for width in [320, 375, 390, 440, 768, 1280]:
        page.set_viewport_size({'width': width, 'height': 800})
        overflow(page)
    at(20.45)
    remaining('01:40')
    click('暂停会话')
    expect(find_button(page, '恢复会话')).to_be_visible()
    page.reload()
    at(40.45)
    remaining('01:40')
    click('恢复会话')
    expect(find_button(page, '暂停计时')).to_be_visible()
    at(50.45)
    remaining('01:30')
    click('暂停计时')
    expect(find_button(page, '继续计时')).to_be_visible()
    for width in [320, 375, 440, 1280]:
        page.set_viewport_size({'width': width, 'height': 800})
        overflow(page)
        assert page.locator('.rest-line').bounding_box()['height'] < 60
    click('增加休息 15 秒')
    remaining('01:45')
    click('暂停会话')
    click('恢复会话')
    expect(find_button(page, '继续计时')).to_be_enabled()
    at(100.45)
    remaining('01:45')
    click('减少休息 15 秒')
    remaining('01:30')
    options(120).fill('45')
    click('应用时长')
    remaining('00:45')
    click('继续计时')
    expect(find_button(page, '暂停计时')).to_be_visible()
    options(45).fill('95')
    at(145.45)
    expect(find_button(page, '应用时长')).to_be_disabled()
    click('取消')
    expect(page.get_by_text('休息结束', exact=True)).to_be_visible()
    fill_set(set_row(pull, 2), 1)
    remaining('02:00')
    options(120)
    click('60 秒')
    page.get_by_label('本次及后续组', exact=False).check()
    click('应用时长')
    remaining('01:00')
    page.reload()
    fill_set(set_row(pull, 3), 1)
    remaining('01:00')
    options(60)
    click('后续恢复计划')
    remaining('01:00')
    fill_set(set_row(exercise(page, '俯卧撑'), 1), 8)
    expect(find_button(page, '暂停计时')).to_have_count(0)
    options(60).fill('35')
    click('应用时长')
    expect(page.get_by_text('下次休息', exact=True)).to_be_visible()
    row = exercise(page, '书包单臂划船')
    fill_set(set_row(row, 1, '右侧'), 8)
    expect(page.get_by_text('换侧继续', exact=True)).to_be_visible()
    expect(find_button(page, '暂停计时')).to_have_count(0)
    fill_set(set_row(row, 1, '左侧'), 9)
    remaining('00:35')
    curl, extension = exercise(page, '弯举'), exercise(page, '过头臂屈伸')
    fill_set(set_row(extension, 1), 12)
    expect(page.get_by_text('继续超级组', exact=True)).to_be_visible()
    expect(find_button(page, '暂停计时')).to_have_count(0)
    fill_set(set_row(curl, 1), 12)
    remaining('01:15')
    options(75)
    click('取消')
    fill_set(set_row(curl, 2), 12)
    expect(find_button(page, '暂停计时')).to_have_count(0)
    fill_set(set_row(extension, 2), 12)
    expect(page.locator('.rest-timer,.rest-float,.next-set')).to_have_count(0)
    page.reload()
    expect(find_button(page, '结束并保存训练')).to_be_enabled()
    expect(page.locator('.rest-timer,.rest-float,.next-set')).to_have_count(0)
    print('PASS custom rest, subsecond display, session/manual pause, scope, reverse sides, supersets and final set')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=CHANNEL)
        page = browser.new_page(timezone_id='Asia/Singapore')
        page.set_default_timeout(6000)
        rest_workflow(page)
        browser.close()
