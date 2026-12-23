"""Browser test for the universal workbench: blank projects, boards, catalog placement, cross-board wiring,
save/reopen through My Workspace, visual-only parts, and the Digital Clock as an optional example.
Run: python3 tests/ui_workbench_test.py   (Playwright + Chrome, like the other ui_*.py tests)"""
import os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'index.html')
OUT = os.path.join(ROOT, 'tests', 'ui_shots') + os.sep
os.makedirs(OUT, exist_ok=True)
fails, errs = [], []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (('  ' + str(extra)) if extra else ''))
    if not cond: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1600, 'height': 940})
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    ev = lambda js: pg.evaluate(js)
    S = 'BB.UI.S.project'

    # ---- first run: blank, never the clock
    pg.goto(URL + '#/simulator'); pg.wait_for_timeout(600)
    check('first run opens a blank project', ev(S + ".parts.map(p=>p.type).join()") == 'PSU5V' and ev(S + ".boards.length") == 1 and ev(S + ".wires.length") == 0)
    check('no clock button in the toolbar', pg.locator('#btn-circuit').count() == 0 and pg.locator('#btn-examples').count() == 1)

    # ---- New project dialog: name + empty canvas
    pg.click('#btn-new'); pg.wait_for_timeout(150)
    check('new-project dialog', pg.locator('.modal-title').inner_text() == 'New project' and pg.locator('input[name=np-start]').count() == 3)
    pg.fill('#np-name', 'Traffic light'); pg.check('input[name=np-start][value=empty]'); pg.click('.modal-btns >> text=Create project'); pg.wait_for_timeout(300)
    check('empty canvas project', ev(S + ".title") == 'Traffic light' and ev(S + ".boards.length") == 0 and ev(S + ".parts.length") == 0)
    pg.click('#btn-new'); pg.wait_for_timeout(150); pg.fill('#np-name', 'Bench'); pg.click('.modal-btns >> text=Create project'); pg.wait_for_timeout(300)
    check('default start: one board + unwired supply', ev(S + ".boards.length") == 1 and ev(S + ".parts.map(p=>p.type).join()") == 'PSU5V' and ev(S + ".wires.length") == 0)

    # ---- multiple boards: add, no overlap, remove (with modal when not empty), undo
    for _ in range(3): pg.click('#btn-board'); pg.wait_for_timeout(80)
    check('four boards added', ev(S + ".boards.map(b=>b.id).join()") == 'B1,B2,B3,B4')
    check('boards do not overlap', not ev("BB.ProjectOps.boardsOverlap(" + S + ")"))
    check('view fitted to all boards', ev("(()=>{const r=document.getElementById('stage').getBoundingClientRect();const c=BB.UI.Viewport.worldToClient(BB.UI.S.project.boards[3].x+165,0);return c.x<=r.right+1})()"))
    ev("BB.ProjectOps.addPart(" + S + ",'LED',{board:'B4',px:5,py:5}); BB.UI.App.commit('t')")
    ev("BB.UI.Interaction.removeBoard('B4')"); pg.wait_for_timeout(150)
    check('removing a board with parts asks first', pg.locator('#modal-root.open').count() == 1 and 'B4' in pg.locator('.modal-title').inner_text())
    pg.click('.modal-btns >> text=Remove board'); pg.wait_for_timeout(150)
    check('board and its part removed', ev(S + ".boards.length") == 3 and not ev(S + ".parts.some(p=>p.type==='LED')"))
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(100)
    check('undo restores board and part', ev(S + ".boards.length") == 4 and ev(S + ".parts.some(p=>p.type==='LED')"))
    ev("BB.UI.App.select({kind:'board',id:'B4'})"); pg.wait_for_timeout(100)
    pg.click('#props-body >> text=Remove board'); pg.wait_for_timeout(120); pg.click('.modal-btns >> text=Remove board'); pg.wait_for_timeout(120)
    check('remove board from the properties panel', ev(S + ".boards.length") == 3)

    # ---- catalog in the library: groups, badges, values, jumper wire
    groups = pg.eval_on_selector_all('.lib-cat-h span', 'e => e.map(x => x.textContent)')
    check('library grouped like the catalog', groups == ['Power', 'Passive components', 'Semiconductors', 'Integrated circuits', 'Input', 'Output', 'Other'], groups)
    check('support badges shown', pg.locator('.lib-item .sup-vis').count() >= 10 and pg.locator('.lib-item .sup-sim').count() >= 40)
    pg.fill('#lib-search', '4017'); pg.wait_for_timeout(80)
    check('search finds CD4017', pg.locator('.lib-item[data-type="CD4017"]').count() == 1); pg.fill('#lib-search', '')
    pg.click('.lib-item[data-type="__wire"]'); check('jumper wire entry selects the wire tool', ev("BB.UI.S.tool") == 'wire'); pg.keyboard.press('v')

    # ---- place components by dragging from the library (incl. a value variant) onto B2
    def hole_xy(board, hole):
        return ev(f"(()=>{{const b=BB.UI.S.project.boards.find(b=>b.id=='{board}');const l=BB.Geometry.holeXY('{hole}');const c=BB.UI.Viewport.worldToClient(b.x+l.x,b.y+l.y);return [c.x,c.y];}})()")
    ev("BB.UI.Viewport.fit({x:190,y:-5,w:175,h:65},10)"); pg.wait_for_timeout(100)
    def drag(src, board, hole):
        item = pg.locator(src).first; item.scroll_into_view_if_needed(); bb = item.bounding_box()
        sx, sy = bb['x'] + 15, bb['y'] + bb['height'] / 2; tx, ty = hole_xy(board, hole)
        pg.mouse.move(sx, sy); pg.mouse.down(); pg.mouse.move(sx + 40, sy + 5, steps=3); pg.mouse.move(tx + 1, ty + 1, steps=8); pg.mouse.up(); pg.wait_for_timeout(120)
    n0 = ev(S + ".parts.length")
    drag('.lib-item[data-type="74HC00"]', 'B2', 'f10')
    check('74HC00 placed on B2 by drag', ev(S + ".parts.some(p=>p.type==='74HC00'&&p.board==='B2')"))
    pg.locator('.lib-item[data-type="RES"] .lib-vbtn').click(); pg.wait_for_timeout(80)
    drag('.lib-item[data-type="RES"] + .lib-vars .lib-var:has-text("4.7k")', 'B2', 'a30')
    check('resistor value variant placed (4.7 kΩ)', ev(S + ".parts.some(p=>p.type==='RES'&&p.props.value===4700&&p.board==='B2')"))
    drag('.lib-item[data-type="LM358"]', 'B2', 'f40')
    check('visual-only part placed like any other', ev(S + ".parts.some(p=>p.type==='LM358')") and ev(S + ".parts.length") == n0 + 3)
    ev("BB.UI.App.select({kind:'part',id:BB.UI.S.project.parts.find(p=>p.type==='LM358').id})"); pg.wait_for_timeout(80)
    check('properties explain visual-only support', pg.locator('#props-body .supnote').count() == 1 and 'not' in pg.locator('#props-body .supnote').inner_text().lower())
    rid = ev(S + ".parts.find(p=>p.type==='RES').id")
    ev("BB.UI.App.select({kind:'part',id:'" + rid + "'})"); pg.keyboard.press('Control+d'); pg.wait_for_timeout(100)
    check('duplicate component (Ctrl+D)', ev(S + ".parts.filter(p=>p.type==='RES').length") == 2)
    check('pins listed by number and name', pg.locator('#props-body .pintable tbody tr').count() == 2)

    # ---- cross-board circuit built through the real UI layer, then simulated
    ev("""(()=>{const p=BB.UI.S.project,O=BB.ProjectOps,W=(a,b,c)=>O.addWire(p,a,b,c);
      W({part:'PSU1',pin:1},{hole:'B1.TP1'},'red'); W({part:'PSU1',pin:2},{hole:'B1.TN1'},'black');
      W({hole:'B1.TP50'},{hole:'B3.TP1'},'red'); W({hole:'B1.TN50'},{hole:'B3.TN1'},'black');
      O.addPart(p,'SW_TOGGLE',{board:'B1',px:10,py:3}); W({hole:'B1.b11'},{hole:'B1.TN6'},'black'); W({hole:'B1.b15'},{hole:'B1.TP9'},'red');
      O.addPart(p,'RES',{board:'B3',px:20,py:3},{value:330,span:3}); O.addPart(p,'LED',{board:'B3',px:23,py:5},{span:1,color:'green'});
      W({hole:'B3.d25'},{hole:'B3.TN20'},'black'); W({hole:'B1.c13'},{hole:'B3.b21'},'yellow');
      BB.UI.App.commit('cross-board'); })()""")
    ledId = ev(S + ".parts.find(p=>p.type==='LED'&&p.board==='B3').id"); swId = ev(S + ".parts.find(p=>p.type==='SW_TOGGLE').id")
    pg.click('#btn-start'); pg.wait_for_timeout(300)
    if pg.locator('#modal-root.open').count(): pg.click('.modal-btns >> text=Run anyway'); pg.wait_for_timeout(200)
    check('simulation running', ev("BB.UI.S.sim && BB.UI.S.sim.state") == 'running')
    diags = ev("BB.UI.S.sim.diagnostics().map(d=>d.code)")
    check('visual-only part reported as not simulated', 'NOT_SIMULATED' in diags, diags[:6])
    check('LED on B3 off with switch at 0', ev(f"BB.UI.S.sim.partView('{ledId}').lit") is False)
    ev(f"BB.UI.App.fitAll()"); pg.wait_for_timeout(150)
    sw = ev(f"(()=>{{const r=document.querySelector('[data-pid=\"{swId}\"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}})()")
    pg.mouse.click(sw[0], sw[1]); pg.wait_for_timeout(200)
    check('clicking the toggle switch on B1 lights the LED on B3', ev(f"BB.UI.S.sim.partView('{ledId}').lit") is True)
    pg.screenshot(path=OUT + 'wb_cross_board.png')
    pg.click('#btn-stop'); pg.wait_for_timeout(100)

    # ---- save, reopen from My Workspace, compare
    before = ev("JSON.stringify(BB.UI.S.project)")
    pg.keyboard.press('Control+s'); pg.wait_for_timeout(150)
    pg.click('.modal-btns >> text=Save'); pg.wait_for_timeout(200)
    wsid = ev("BB.UI.S.wsId"); check('saved to My Workspace', bool(wsid))
    pg.click('#btn-new'); pg.wait_for_timeout(120); pg.click('.modal-btns >> text=Create project'); pg.wait_for_timeout(250)
    check('new project after saving is blank again', ev(S + ".parts.length") == 1 and ev(S + ".boards.length") == 1)
    pg.goto(URL + '#/workspace'); pg.wait_for_timeout(400)
    pg.locator('.ws-table tr', has_text='Bench').locator('button', has_text='Open').click(); pg.wait_for_timeout(500)
    check('reopened project identical', ev("JSON.stringify(BB.UI.S.project)") == before)
    check('reopened project still simulates the cross-board circuit', ev(f"""(()=>{{const s=new BB.Sim.Simulator(JSON.parse(JSON.stringify(BB.UI.S.project)));s.start(true);s.step(1e4);return s.partView('{ledId}').lit}})()""") is True)

    # ---- Digital Clock only as an optional example
    pg.click('#btn-examples'); pg.wait_for_timeout(200)
    titles = pg.eval_on_selector_all('.ex-item b', 'e => e.map(x => x.textContent)')
    check('examples menu lists the clock among others', len(titles) >= 9 and any('Digital clock' in t for t in titles), titles)
    pg.click('.ex-item[data-ex="clock"]'); pg.wait_for_timeout(700)
    check('Digital Clock opened as its own project', ev(S + ".boards.length") == 7 and ev(S + ".wires.length") == 458 and ev("BB.UI.S.wsId") is None)
    pg.click('#btn-start'); pg.wait_for_timeout(1500)
    check('Digital Clock runs without errors', ev("BB.UI.S.sim.state") == 'running' and not ev("BB.UI.S.sim.diagnostics().some(d=>d.level==='error')"))
    pg.click('#btn-stop')
    pg.reload(); pg.wait_for_timeout(600)
    if pg.locator('#modal-root.open').count(): pg.click('.modal-btns >> text=Start a new project'); pg.wait_for_timeout(300)
    check('choosing "Start a new project" after reload gives a blank project', ev(S + ".parts.length") == 1)

    # ---- home + components pages are not clock-centric
    pg.goto(URL + '#/home'); pg.wait_for_timeout(400)
    hero = pg.locator('.hero h1').inner_text()
    check('home hero is about building from scratch', 'empty board' in hero.lower() and 'clock' not in hero.lower(), hero)
    pg.goto(URL + '#/components/LCD1602'); pg.wait_for_timeout(300)
    check('components page shows support level', 'visual only' in pg.locator('.comp-detail .supnote').inner_text().lower())
    pg.goto(URL + '#/components/RES'); pg.wait_for_timeout(300)
    check('components page lists values', pg.locator('.var-btn').count() >= 8)
    check('no console / page errors', not errs, errs[:5])
    b.close()
print('FAILS', fails)
sys.exit(1 if fails else 0)
