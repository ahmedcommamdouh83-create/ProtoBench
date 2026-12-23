import time
from playwright.sync_api import sync_playwright
OUT='/home/claude/bbsim/tests/review/'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=b.new_page(viewport={'width':1600,'height':950})
    pg.goto('file:///home/claude/bbsim/index.html#/simulator'); time.sleep(2)
    pg.evaluate("()=>{document.querySelectorAll('.modal-backdrop,.modal').forEach(e=>e.remove()); BB.UI.App.loadCircuit();}")
    time.sleep(1); pg.click('#btn-start'); time.sleep(0.5)
    pg.evaluate("()=>{document.querySelectorAll('.modal-backdrop,.modal').forEach(e=>e.remove());}")
    time.sleep(2)
    for bid,name in [('B13','r3_displays'),('B4','r4_counters'),('B1','r5_source'),('B12','r6_resistors')]:
        pg.evaluate(f"()=>{{const b=BB.UI.S.project.boards.find(x=>x.id==='{bid}'); BB.UI.Viewport.fit({{x:b.x-3,y:b.y-8,w:172,h:68}},0);}}")
        time.sleep(1.2); pg.screenshot(path=OUT+name+'.png', clip={'x':240,'y':72,'width':1040,'height':850})
    b.close()
