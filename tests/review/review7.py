import time
from playwright.sync_api import sync_playwright
OUT='/home/claude/bbsim/tests/review/'
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':1600,'height':950})
    pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file:///home/claude/bbsim/index.html#/simulator'); time.sleep(2)
    pg.evaluate("()=>{document.querySelectorAll('.modal-backdrop,.modal').forEach(e=>e.remove()); BB.UI.App.loadCircuit(); BB.UI.App.fitAll();}")
    time.sleep(1.5)
    pg.click('#btn-start'); time.sleep(0.5)
    pg.evaluate("()=>{document.querySelectorAll('.modal-backdrop,.modal').forEach(e=>e.remove());}")
    pg.evaluate("()=>BB.UI.SimControls.setScale(100)"); time.sleep(4)
    pg.screenshot(path=OUT+'s1_overview.png')
    print(pg.evaluate("()=>({state:BB.UI.S.sim.state, diag:BB.UI.S.sim.diagnostics().length})"))
    for bid in ['B1','B2','B3','B6','B7']:
        pg.evaluate(f"()=>{{const b=BB.UI.S.project.boards.find(x=>x.id==='{bid}'); BB.UI.Viewport.fit({{x:b.x-3,y:b.y-8,w:172,h:68}},0);}}")
        time.sleep(1.2); pg.screenshot(path=OUT+f's_{bid}.png', clip={'x':240,'y':72,'width':1040,'height':850})
    print('errors', errs[:10])
    b.close()
