"""Browser test for the application shell: routing, components -> simulator, example projects, My Workspace.
Run: python3 tests/ui_shell_test.py   (needs Playwright + Chrome; same setup as the other ui_*.py tests)"""
import os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'index.html')
fails, errs = [], []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (('  ' + str(extra)) if extra else ''))
    if not cond: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1600, 'height': 940})
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    ev = lambda js, *a: pg.evaluate(js, *a)

    # --- routing
    pg.goto(URL); pg.wait_for_timeout(500)
    check('default route is home', ev("document.body.classList.contains('route-home')"))
    check('simulator not initialised on the landing page', ev("!BB.UI.App.ready"))
    for r in ['components', 'learn', 'projects', 'workspace', 'home']:
        pg.click('.nav-links a[data-route=%s]' % r); pg.wait_for_timeout(250)
        check('nav to ' + r, ev("document.body.classList.contains('route-%s')" % r) and pg.locator('#view-%s' % r).is_visible())
    pg.goto(URL + '#/learn/timer-555'); pg.wait_for_timeout(300)
    check('learn deep link', 'astable' in pg.locator('.article h2').inner_text())
    pg.goto(URL + '#/nonsense'); pg.wait_for_timeout(200)
    check('unknown route falls back to home', ev("document.body.classList.contains('route-home')"))

    # --- components: search + place in simulator
    pg.goto(URL + '#/components/74LS192'); pg.wait_for_timeout(300)
    check('component deep link selects part', pg.locator('.comp-it.on').get_attribute('data-type') == '74LS192')
    pg.fill('.comp-list input[type=search]', 'decoder'); pg.wait_for_timeout(150)
    types = pg.eval_on_selector_all('.comp-it', 'els => els.map(e => e.dataset.type)')
    check('component search filters', set(types) == {'74LS47', '74LS48', 'CD4511', '74LS138', '74HC138'}, types)
    pg.click('.comp-it[data-type="74LS47"]'); pg.wait_for_timeout(100)
    pg.click('text=Place in simulator'); pg.wait_for_timeout(700)
    if pg.locator('#modal-root.open').count(): pg.click('.modal-btns >> text=Start a new project'); pg.wait_for_timeout(500)
    check('simulator shown and initialised', ev("BB.UI.App.ready && document.body.classList.contains('route-simulator')"))
    check('placing armed', ev("!!(BB.UI.S.placing && BB.UI.S.placing.armed && BB.UI.S.placing.type === '74LS47')"))
    pg.keyboard.press('Escape')

    # --- open an example (fresh project, then edit it so it is dirty)
    pg.goto(URL + '#/projects'); pg.wait_for_timeout(300)
    pg.locator('.card', has_text='BCD to 7-segment').locator('button', has_text='Open').click(); pg.wait_for_timeout(600)
    check('example opened in simulator', ev("BB.UI.S.project.title").startswith('BCD to 7-segment') and ev("document.body.classList.contains('route-simulator')"))
    check('canvas fitted (zoom > 50%)', ev("BB.UI.Viewport.k / 4") > 0.5, ev("BB.UI.Viewport.k / 4"))
    check('not dirty after open', ev("!BB.UI.S.dirty"))
    ev("() => { const s = BB.UI.S; s.project.parts.find(p => p.id === 'RA').props.value = 470; BB.UI.App.commit('edit'); }")
    check('dirty after edit', ev("BB.UI.S.dirty"))
    check('unsaved marker in toolbar', 'not saved' in pg.locator('#proj-title').inner_text())

    # --- keyboard shortcuts must not act on other pages
    ev("BB.UI.App.select({kind:'part', id:'RA'})")
    pg.click('.nav-links a[data-route=home]'); pg.wait_for_timeout(200)
    pg.keyboard.press('Delete'); pg.wait_for_timeout(100)
    check('Delete on home page does not delete the selection', ev("BB.UI.S.project.parts.some(p => p.id === 'RA')"))

    # --- save to workspace (first save asks for a name)
    pg.click('.nav-links a[data-route=simulator]'); pg.wait_for_timeout(300)
    pg.click('#btn-ws-save'); pg.wait_for_timeout(200)
    check('save asks for a name', pg.locator('#modal-root.open').count() == 1)
    pg.fill('.modal-body input', 'My decoder'); pg.click('.modal-btns >> text=Save'); pg.wait_for_timeout(300)
    check('saved: wsId set and not dirty', ev("!!BB.UI.S.wsId && !BB.UI.S.dirty"))
    check('saved marker in toolbar', 'saved' in pg.locator('#proj-title').inner_text())
    pg.keyboard.press('Control+s'); pg.wait_for_timeout(200)
    check('Ctrl+S re-saves without asking', pg.locator('#modal-root.open').count() == 0 and ev("BB.UI.Workspace.list().length") == 1)

    # --- workspace page
    pg.click('.nav-links a[data-route=workspace]'); pg.wait_for_timeout(300)
    rows = pg.locator('.ws-table tr').count() - 1
    check('workspace lists the project', rows == 1 and 'My decoder' in pg.locator('.ws-table').inner_text())
    check('current project highlighted', pg.locator('.ws-table tr.current').count() == 1)
    pg.locator('.ws-actions button[title=Duplicate]').first.click(); pg.wait_for_timeout(250)
    check('duplicate', pg.locator('.ws-table tr').count() - 1 == 2 and '(copy)' in pg.locator('.ws-table').inner_text())
    copy_row = pg.locator('.ws-table tr', has_text='(copy)')
    copy_row.locator('button[title=Rename]').click(); pg.wait_for_timeout(150)
    pg.fill('.modal-body input', 'Decoder v2'); pg.click('.modal-btns >> text=Rename'); pg.wait_for_timeout(250)
    check('rename', 'Decoder v2' in pg.locator('.ws-table').inner_text())
    ev("() => { const s = BB.UI.S; s.project.parts.find(p => p.id === 'RB').props.value = 470; BB.UI.App.commit('edit'); }")
    pg.locator('.ws-table tr', has_text='Decoder v2').locator('button', has_text='Open').click(); pg.wait_for_timeout(250)
    check('opening another project with unsaved changes asks first', pg.locator('#modal-root.open').count() == 1)
    pg.click('.modal-btns >> text=Discard changes'); pg.wait_for_timeout(500)
    check('opened workspace copy', ev("BB.UI.S.project.title") == 'Decoder v2' and ev("!!BB.UI.S.wsId") and ev("document.body.classList.contains('route-simulator')"))
    check('copy kept the saved edit', ev("BB.UI.S.project.parts.find(p => p.id === 'RA').props.value") == 470)
    pg.click('.nav-links a[data-route=workspace]'); pg.wait_for_timeout(250)
    pg.locator('.ws-table tr', has_text='My decoder').locator('button[title=Delete]').click(); pg.wait_for_timeout(150)
    pg.click('.modal-btns >> text=Delete project'); pg.wait_for_timeout(250)
    check('delete', pg.locator('.ws-table tr').count() - 1 == 1 and 'My decoder' not in pg.locator('.ws-table').inner_text())

    # --- persistence across reload
    pg.reload(); pg.wait_for_timeout(500)
    check('workspace persists across reload', ev("BB.UI.Workspace.list().map(m => m.title)") == ['Decoder v2'])

    check('no console / page errors', not errs, errs)
    b.close()
print('FAILS', fails)
sys.exit(1 if fails else 0)
