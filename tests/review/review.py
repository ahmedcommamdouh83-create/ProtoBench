import time, json
from playwright.sync_api import sync_playwright
OUT='/home/claude/bbsim/tests/review/'
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':1600,'height':950})
    pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file:///home/claude/bbsim/index.html#/simulator'); time.sleep(2)
    # dismiss any modal, load circuit
    pg.evaluate("()=>{document.querySelectorAll('.modal-backdrop,.modal').forEach(e=>e.remove()); BB.UI.App.loadCircuit(); BB.UI.App.fitAll();}")
    time.sleep(1.5); pg.screenshot(path=OUT+'r1_overview.png')
    info=pg.evaluate("()=>({parts:BB.UI.S.project.parts.length, wires:BB.UI.S.project.wires.length, boards:BB.UI.S.project.boards.length})")
    print(info)
    pg.click('#btn-start'); time.sleep(1)
    pg.evaluate("()=>{document.querySelectorAll('.modal-backdrop,.modal').forEach(e=>e.remove());}")
    pg.evaluate("()=>BB.UI.SimControls.setScale(100)")
    time.sleep(6)
    pg.screenshot(path=OUT+'r2_running.png')
    st=pg.evaluate("()=>({state:BB.UI.S.sim.state, now:BB.UI.S.sim.now/1e9, diag:BB.UI.S.sim.diagnostics().map(d=>d.level+':'+d.msg).slice(0,10)})")
    print(st)
    # zoom into display board B13
    pg.evaluate("""()=>{const b=BB.UI.S.project.boards.find(x=>x.id==='B13'); const V=BB.UI.Viewport; if(V.zoomTo) V.zoomTo(b.x-5,b.y-5,175,65); else if(V.fitRect) V.fitRect({x:b.x-5,y:b.y-5,w:175,h:65});}""")
    time.sleep(1.5); pg.screenshot(path=OUT+'r3_displays.png')
    print(pg.evaluate("()=>Object.keys(BB.UI.Viewport)"))
    print('errors', errs[:10])
    b.close()
