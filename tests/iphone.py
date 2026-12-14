"""iPhone 16 Pro Max WebKit checks and a separate Chromium history fixture."""
import re

from playwright.sync_api import expect, sync_playwright

from e2e import CHANNEL, find_button, overflow, visit


def reachable(page, button):
    expect(button).to_be_in_viewport(ratio=1)
    box = button.bounding_box()
    nav = page.locator('.mobile-nav').bounding_box()
    assert box['height'] >= 44 and box['width'] >= 44 and box['y'] + box['height'] <= nav['y'], (box, nav)
    assert button.evaluate("""button => {
        const {x, y, width, height} = button.getBoundingClientRect()
        return button.contains(document.elementFromPoint(x + width / 2, y + height / 2))
    }""")


def phone_workflow(page):
    visit(page)
    overflow(page)
    reachable(page, find_button(page, '开始训练'))
    find_button(page, '开始训练').tap()
    find_button(page, '进入训练会话').tap()
    row = page.locator('.set-suggested')
    expect(row).to_be_visible()
    page.wait_for_function("document.getAnimations().every(animation => animation.playState !== 'running')")
    overflow(page)
    ready = find_button(row, '完成此组')
    reachable(page, ready)
    find_button(row, '采用计划目标').tap()
    find_button(row, '增加次数 1 次').tap()
    expect(row.get_by_label('实际次数', exact=True)).to_have_value('2')
    row.locator('.set-more').tap()
    row.get_by_label('RIR').fill('2')
    row.locator('.set-more').tap()
    ready.tap()
    expect(page.get_by_text('上一组已登记')).to_be_visible()
    expect(page.get_by_text('2 次 · 自重 · RIR 2')).to_be_visible()
    expect(row).to_contain_text('第 2 组')
    reachable(page, ready)
    find_button(row, '沿用上一组').tap()
    expect(row.get_by_label('实际次数', exact=True)).to_have_value('2')
    expect(row.get_by_label('RIR')).to_have_value('')
    find_button(page, '结束并保存训练').tap()
    ending = page.get_by_role('dialog', name='提前结束训练？')
    expect(ending).to_contain_text('还有 26 组未完成')
    find_button(ending, '继续训练').tap()
    expect(row.get_by_label('实际次数', exact=True)).to_have_value('2')
    for control, expected in [('增加休息 15 秒', '03:15'), ('减少休息 15 秒', '03:00')]:
        target = find_button(page, control)
        reachable(page, target)
        target.tap()
        expect(page.get_by_label('剩余休息时间')).to_have_text(expected)
    find_button(page, '设置休息时长').tap()
    page.get_by_label('休息秒数').fill('45')
    find_button(page, '应用时长').tap()
    expect(page.get_by_label('剩余休息时间')).to_have_text('00:45')
    for name, heading in [('今日', '今日训练'), ('训练', '训练计划'), ('挑战', '每日挑战'), ('趋势', '训练趋势'), ('设置', '设置')]:
        page.locator('.mobile-nav').get_by_role('link', name=name).tap()
        expect(page.get_by_role('heading', level=1, name=re.compile(heading))).to_be_visible()
        overflow(page)
        if name == '挑战':
            card = page.locator('.challenge-card').first
            card.locator('summary').tap()
            expect(card.get_by_text('今日实测总量')).to_be_visible()


def long_history(page):
    # Count reads in the browser so this check does not depend on machine speed.
    page.add_init_script("""
        window.scans = []
        const original = IDBObjectStore.prototype.getAll
        IDBObjectStore.prototype.getAll = function(...args) {
            if (!args[0]) window.scans.push(this.name)
            return original.apply(this, args)
        }
        const indexGetAll = IDBIndex.prototype.getAll
        IDBIndex.prototype.getAll = function(...args) {
            if (this.objectStore.name === 'strengthSessions' && this.name === 'status' &&
                args[0]?.lower === 'completed') window.scans.push('completed')
            return indexGetAll.apply(this, args)
        }
    """)
    visit(page)
    find_button(page, '开始训练').tap()
    find_button(page, '进入训练会话').tap()
    expect(page.locator('.set-suggested')).to_be_visible()
    page.evaluate("""async () => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('forma')
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      const tx = db.transaction(['strengthSessions', 'strengthSets', 'challengeLogs'], 'readwrite')
      const sessions = tx.objectStore('strengthSessions'), sets = tx.objectStore('strengthSets')
      const logs = tx.objectStore('challengeLogs')
      const active = sessions.getAll()
      active.onsuccess = () => {
        const session = active.result[0]
        const rows = sets.getAll()
        rows.onsuccess = () => {
          const {runningSince, ...base} = session
          for (let day = 1; day <= 1200; day++) {
            const at = runningSince - day * 86400000
            const id = 'history-' + day
            const localDate = new Date(at).toISOString().slice(0, 10)
            sessions.add({...base, id, localDate, startedAt: at, finishedAt: at, updatedAt: at, status: 'completed'})
            for (const set of rows.result) {
              sets.add({...set, id: id + set.id, sessionId: id, reps: 2, weightKg: day === 1 ? 5 : 2, completedAt: at})
            }
            for (let i = 0; i < 10; i++) {
              logs.add({id: id + '-' + i, challengeId: 'push-up', localDate, at: at + i, value: 5, unit: 'reps'})
            }
          }
        }
      }
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error)
      })
      db.close()
    }""")
    page.reload()
    row = page.locator('.set-suggested')
    expect(find_button(row, '采用上次重量')).to_be_visible()
    assert 'strengthSets' not in page.evaluate('window.scans')
    page.evaluate('window.scans.length = 0')
    find_button(row, '采用上次重量').tap()
    expect(row.get_by_label('实际重量（kg）')).to_have_value('5')
    row.get_by_label('实际次数', exact=True).fill('2')
    find_button(row, '完成此组').tap()
    expect(page.locator('.set-summary').get_by_text('2 次 · 5 kg', exact=True)).to_be_visible()
    scans = page.evaluate('window.scans')
    assert not {'strengthSessions', 'strengthSets', 'challengeLogs', 'completed'}.intersection(scans), scans
    page.locator('.mobile-nav').get_by_role('link', name='今日').tap()
    expect(page.get_by_text('已实际登记 1 组')).to_be_visible()
    assert 'strengthSets' not in page.evaluate('window.scans')
    print('PASS 1,200 past sessions, 32,400 sets, 12,000 challenge logs. Latest weight and set entry without history scans.')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.webkit.launch()
        for height in (763, 956):
            device = {**pw.devices['iPhone 16 Pro Max'], 'viewport': {'width': 440, 'height': height}}
            page = browser.new_page(**device, timezone_id='Asia/Singapore', color_scheme='dark' if height == 956 else 'light')
            phone_workflow(page)
            print(f'PASS WebKit 440x{height} @3x, tap targets, set entry, rest controls, all main routes', flush=True)
            page.close()
        browser.close()
        # Use the same Chromium channel as the release tests for bulk fixture insertion.
        browser = pw.chromium.launch(channel=CHANNEL)
        long_history(browser.new_page(**device, timezone_id='Asia/Singapore'))
        browser.close()
