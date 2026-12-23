import sys, json
from playwright.sync_api import sync_playwright
OUT='/home/claude/bbsim/tests/ui_shots/'
errs=[]; fails=[]
def check(n,c,i=''):
    print(('PASS ' if c else 'FAIL ')+n,i)
    if not c: fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1600,'height':900})
    pg.on('console', lambda m: errs.append((m.type,m.text)) if m.type in('error','warning') else None)
    pg.on('pageerror', lambda e: errs.append(('pageerror',str(e))))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('file:///home/claude/bbsim/index.html#/simulator'); pg.wait_for_timeout(500)
    def fit(x,y,w,h): pg.evaluate(f"BB.UI.Viewport.fit({{x:{x},y:{y},w:{w},h:{h}}},6)"); pg.wait_for_timeout(150)
    def part_xy(pid):
        return pg.evaluate(f"(()=>{{const g=document.querySelector('[data-pid=\"{pid}\"]');const r=g.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];}})()")
    # modal test on unpowered project
    pg.evaluate("BB.UI.App.loadProject(BB.Project.create())")
    pg.evaluate("(()=>{const p=BB.UI.S.project;p.parts.push({id:'U1',type:'74LS192',board:'B1',px:10,py:10,rot:0,props:{}});BB.UI.App.commit('x')})()")
    pg.click('#btn-start'); pg.wait_for_timeout(300)
    check('error modal shown on unpowered IC', pg.locator('#modal-root.open').count()==1, pg.locator('.modal-title').inner_text() if pg.locator('.modal-title').count() else '')
    pg.screenshot(path=OUT+'30_modal.png')
    pg.click('text=Fix first'); pg.wait_for_timeout(100)
    check('sim not running after Fix first', pg.evaluate("!BB.UI.S.sim"))
    # diag click focuses
    pg.locator('.diag.error').first.click(); pg.wait_for_timeout(200)
    check('diag click selects part', pg.evaluate("BB.UI.S.selection && BB.UI.S.selection.id")=='U1')
    pg.screenshot(path=OUT+'31_diag_focus.png')
    # main circuit
    # this interaction test uses the 13-board reference circuit (it has DIP switches to click)
    pg.add_script_tag(path='/home/claude/bbsim/js/circuit/clock_circuit_13boards.js')
    pg.evaluate("BB.UI.App.loadProject(JSON.parse(JSON.stringify(BB.Circuits.digitalClock13)))")
    pg.click('#btn-start'); pg.wait_for_timeout(300)
    if pg.locator('#modal-root.open').count(): pg.click('.modal-btns >> text=Run anyway')
    pg.select_option('#sim-scale','10')
    pg.wait_for_timeout(1500)
    check('lock badge shown', pg.locator('#lockbadge').is_visible())
    # delete is blocked while running
    n0=pg.evaluate("BB.UI.S.project.parts.length")
    pg.evaluate("BB.UI.App.select({kind:'part',id:'R1'})"); pg.keyboard.press('Delete'); 
    check('delete blocked while running', pg.evaluate("BB.UI.S.project.parts.length")==n0)
    # spdt toggle
    fit(0,0,165,55)
    x,y=part_xy('SW1'); before=pg.evaluate("BB.UI.S.project.parts.find(p=>p.id=='SW1').props.pos")
    pg.mouse.click(x,y); pg.wait_for_timeout(100)
    after=pg.evaluate("BB.UI.S.project.parts.find(p=>p.id=='SW1').props.pos")
    check('SPDT toggles on click', before!=after, f'{before}->{after}')
    pg.mouse.click(x,y)
    pg.screenshot(path=OUT+'32_run_b1.png')
    # button press/release
    fit(195,0,165,55)
    x,y=part_xy('BTN1')
    pg.mouse.move(x,y); pg.mouse.down(); pg.wait_for_timeout(100)
    check('button pressed on pointerdown', pg.evaluate("BB.UI.S.project.parts.find(p=>p.id=='BTN1').props.pressed")==True)
    pg.screenshot(path=OUT+'33_button_pressed.png')
    pg.mouse.up(); pg.wait_for_timeout(100)
    check('button released on pointerup', pg.evaluate("BB.UI.S.project.parts.find(p=>p.id=='BTN1').props.pressed")==False)
    pg.keyboard.down('Shift'); pg.mouse.click(x,y); pg.keyboard.up('Shift'); pg.wait_for_timeout(50)
    check('shift-click latches button', pg.evaluate("BB.UI.S.project.parts.find(p=>p.id=='BTN1').props.pressed")==True)
    pg.keyboard.down('Shift'); pg.mouse.click(x,y); pg.keyboard.up('Shift')
    # dip switch
    fit(390,0,165,55)
    x,y=part_xy('SW6'); l=pg.evaluate("(()=>{const p=BB.UI.S.project.parts.find(p=>p.id=='SW6');const q=BB.UI.PartRender.pinWorld(BB.UI.S.project,p,3);return BB.UI.Viewport.worldToClient(q.x,q.y)})()")
    before=pg.evaluate("JSON.stringify(BB.UI.S.project.parts.find(p=>p.id=='SW6').props.on)")
    pg.mouse.click(l['x'], l['y']-12); pg.wait_for_timeout(100)
    after=pg.evaluate("JSON.stringify(BB.UI.S.project.parts.find(p=>p.id=='SW6').props.on)")
    check('DIPSW slider toggles individually', before!=after and after.count('false')==1, before+' -> '+after)
    pg.screenshot(path=OUT+'34_dipsw.png')
    # pot wheel
    fit(0,0,165,55); x,y=part_xy('POT1'); p0=pg.evaluate("BB.UI.S.project.parts.find(p=>p.id=='POT1').props.pos")
    pg.mouse.move(x,y); pg.mouse.wheel(0,-300); pg.wait_for_timeout(100)
    p1=pg.evaluate("BB.UI.S.project.parts.find(p=>p.id=='POT1').props.pos")
    check('POT wheel changes pos', p1>p0, f'{p0}->{p1}')
    pg.mouse.move(x,y); pg.mouse.down(); pg.mouse.move(x+30,y-30,steps=4); pg.mouse.up()
    p2=pg.evaluate("BB.UI.S.project.parts.find(p=>p.id=='POT1').props.pos")
    check('POT drag changes pos', p2!=p1, f'{p1}->{p2}')
    # probe tooltip
    pg.keyboard.press('p'); pg.mouse.move(100,500); 
    hx=pg.evaluate("(()=>{const q=BB.Geometry.holeXY('TP10');return BB.UI.Viewport.worldToClient(q.x,q.y)})()")
    pg.mouse.move(hx['x'],hx['y']); pg.wait_for_timeout(100)
    tip=pg.inner_text('#probe-tip'); check('probe tooltip', '->' in tip or '\u2192' in tip, tip)
    st=pg.inner_text('#status-hole'); print('status:', st)
    pg.screenshot(path=OUT+'35_probe.png')
    pg.keyboard.press('v')
    # displays + leds
    fit(195,380,165,55); pg.wait_for_timeout(300); pg.screenshot(path=OUT+'36_displays.png')
    fit(390,190,165,55); pg.screenshot(path=OUT+'37_buzzer_board.png')
    # pause / resume / reset / stop
    pg.click('#btn-pause'); check('paused', pg.evaluate("BB.UI.S.sim.state")=='paused')
    pg.click('#btn-pause'); check('resumed', pg.evaluate("BB.UI.S.sim.state")=='running')
    pg.click('#btn-reset'); pg.wait_for_timeout(300)
    check('reset keeps running', pg.evaluate("BB.UI.S.sim.state")=='running')
    pg.click('#btn-stop'); check('stopped', pg.evaluate("!BB.UI.S.sim")); check('lock badge hidden', not pg.locator('#lockbadge').is_visible())
    print('ERRORS',errs); print('FAILS',fails)
    b.close()
