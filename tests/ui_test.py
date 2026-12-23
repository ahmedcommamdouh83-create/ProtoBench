import json, sys
from playwright.sync_api import sync_playwright
OUT='/home/claude/bbsim/tests/ui_shots/'
errs=[]; results=[]
def check(name, cond, info=''):
    results.append((name, bool(cond), info)); print(('PASS ' if cond else 'FAIL ')+name, info)

with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1600,'height':900})
    pg.on('console', lambda m: errs.append((m.type,m.text)) if m.type in('error','warning') else None)
    pg.on('pageerror', lambda e: errs.append(('pageerror',str(e))))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('file:///home/claude/bbsim/index.html#/simulator'); pg.wait_for_timeout(500)
    pg.evaluate("BB.UI.App.loadProject(BB.Project.create())")
    pg.evaluate("BB.UI.Viewport.fit({x:-70,y:-5,w:245,h:65},10)")
    pg.wait_for_timeout(200)
    def hole_xy(board, hole):
        return pg.evaluate(f"(()=>{{const b=BB.UI.S.project.boards.find(b=>b.id=='{board}');const l=BB.Geometry.holeXY('{hole}');const c=BB.UI.Viewport.worldToClient(b.x+l.x,b.y+l.y);return [c.x,c.y];}})()")
    def np(): return pg.evaluate("BB.UI.S.project.parts.length")
    def nw(): return pg.evaluate("BB.UI.S.project.wires.length")

    # ---- drag IC from library onto board
    item=pg.locator('.lib-item[data-type="74LS192"]'); item.scroll_into_view_if_needed()
    bb=item.bounding_box(); sx,sy=bb['x']+30,bb['y']+10
    tx,ty=hole_xy('B1','f10')
    pg.mouse.move(sx,sy); pg.mouse.down(); pg.mouse.move(sx+60,sy+10,steps=4); pg.mouse.move(tx+2,ty+1,steps=10)
    pg.wait_for_timeout(100); pg.screenshot(path=OUT+'10_ghost_valid.png')
    pg.mouse.up(); pg.wait_for_timeout(100)
    check('IC placed by library drag', np()==2, pg.evaluate("JSON.stringify(BB.UI.S.project.parts.filter(p=>p.type=='74LS192').map(p=>[p.board,p.px,p.py]))"))
    # invalid ghost: drag another over the same location
    item=pg.locator('.lib-item[data-type="74LS00"]'); item.scroll_into_view_if_needed(); bb=item.bounding_box()
    pg.mouse.move(bb['x']+30,bb['y']+10); pg.mouse.down(); pg.mouse.move(tx+30,ty+1,steps=10); pg.wait_for_timeout(100)
    pg.screenshot(path=OUT+'11_ghost_invalid.png')
    pg.mouse.up(); pg.wait_for_timeout(100)
    check('overlapping placement refused', np()==2)
    # resistor via click-arm placement
    pg.fill('#lib-search','resistor'); pg.wait_for_timeout(100)
    pg.locator('.lib-item[data-type="RES"]').click()
    rx,ry=hole_xy('B1','b30'); pg.mouse.move(rx,ry,steps=5); pg.mouse.click(rx,ry)
    pg.fill('#lib-search',''); pg.evaluate('document.activeElement.blur()')
    check('resistor armed-click placed', np()==3)
    # rotate with R
    pg.evaluate('BB.UI.App.select({kind:"part",id:BB.UI.S.project.parts.find(p=>p.type=="RES").id})')
    rot0=pg.evaluate("BB.UI.S.project.parts.find(p=>p.type=='RES').rot")
    pg.keyboard.press('r'); pg.wait_for_timeout(80)
    rot1=pg.evaluate("BB.UI.S.project.parts.find(p=>p.type=='RES').rot")
    check('rotate resistor with R', rot0==0 and rot1==90, f'{rot0}->{rot1}')
    pg.keyboard.press('r'); pg.keyboard.press('r'); pg.keyboard.press('r')
    # ---- wire tool
    pg.keyboard.press('w')
    x1,y1=hole_xy('B1','a5'); x2,y2=hole_xy('B1','a20')
    pg.mouse.click(x1,y1); pg.mouse.move((x1+x2)/2,y1-40,steps=5); pg.wait_for_timeout(80); pg.screenshot(path=OUT+'12_wire_preview.png')
    pg.mouse.click(x2,y2)
    check('wire created', nw()==1)
    # occupied hole refusal
    pg.mouse.click(x1,y1)  # occupied by wire end
    toast=pg.locator('.toast').last.inner_text() if pg.locator('.toast').count() else ''
    check('occupied-hole refusal toast', 'occupied' in toast, toast)
    pg.keyboard.press('Escape')
    # bend point route
    x3,y3=hole_xy('B1','c8'); x4,y4=hole_xy('B1','c25'); bx,by=hole_xy('B1','c15')
    pg.mouse.click(x3,y3); pg.mouse.click(bx,by-60); pg.mouse.click(x4,y4)
    check('multi-segment wire with bend', pg.evaluate("BB.UI.S.project.wires.length==2 && BB.UI.S.project.wires[1].points.length==1"))
    pg.keyboard.press('v')
    # select by clicking and delete
    pg.mouse.click((x1+x2)/2, y1-0.0+ (-0)) 
    sel=pg.evaluate("BB.UI.S.selection")
    # click wire at arc apex: compute from path
    pt=pg.evaluate("(()=>{const p=document.querySelector('g[data-wid=\"W1\"] .wire-hit');const l=p.getTotalLength();const q=p.getPointAtLength(l/2);const m=p.getScreenCTM();return [q.x*m.a+m.e,q.y*m.d+m.f]})()")
    pg.mouse.click(pt[0],pt[1]); 
    check('wire selected by click', pg.evaluate("BB.UI.S.selection&&BB.UI.S.selection.kind=='wire'"), json.dumps(pg.evaluate("BB.UI.S.selection")))
    pg.screenshot(path=OUT+'13_wire_selected.png')
    pg.keyboard.press('Delete'); pg.wait_for_timeout(80)
    check('wire deleted with Del', nw()==1)
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(80)
    check('undo restores wire', nw()==2)
    pg.keyboard.press('Control+y'); pg.wait_for_timeout(80)
    check('redo deletes again', nw()==1)
    pg.keyboard.press('Control+z')
    # double-click to add bend / drag bend
    pt=pg.evaluate("(()=>{const p=document.querySelector('g[data-wid=\"W1\"] .wire-hit');const l=p.getTotalLength();const q=p.getPointAtLength(l*0.22);const m=p.getScreenCTM();return [q.x*m.a+m.e,q.y*m.d+m.f]})()")
    pg.mouse.dblclick(pt[0],pt[1]); pg.wait_for_timeout(100)
    check('dblclick inserts bend', pg.evaluate("BB.UI.S.project.wires.find(w=>w.id=='W1').points.length")==1)
    hnd=pg.locator('.handle.bend').first.bounding_box()
    pg.mouse.move(hnd['x']+hnd['width']/2,hnd['y']+hnd['height']/2); pg.mouse.down(); pg.mouse.move(hnd['x']+60,hnd['y']-30,steps=6); pg.mouse.up(); pg.wait_for_timeout(80)
    check('bend point dragged', pg.evaluate("(()=>{const q=BB.UI.S.project.wires.find(w=>w.id=='W1').points[0];return q.x})()") != 0)
    pg.screenshot(path=OUT+'14_bend_dragged.png')
    # colour change of selected wire
    pg.locator('#wire-colors .sw[data-c="blue"]').click(); pg.wait_for_timeout(80)
    check('wire colour change', pg.evaluate("BB.UI.S.project.wires.find(w=>w.id=='W1').color")=='blue')
    # move part by dragging
    pg.keyboard.press('Escape')
    u=pg.evaluate("BB.UI.S.project.parts.find(p=>p.type=='74LS192')")
    cx,cy=hole_xy('B1','f12'); 
    pg.mouse.move(cx,cy-12); 
    gx,gy=hole_xy('B1','f30')
    pg.mouse.move(cx,cy-12); pg.mouse.down(); pg.mouse.move(gx,gy-12,steps=8); pg.mouse.up(); pg.wait_for_timeout(100)
    u2=pg.evaluate("BB.UI.S.project.parts.find(p=>p.type=='74LS192')")
    check('IC moved by drag', u2['px']!=u['px'], f"{u['px']}->{u2['px']}")
    pg.screenshot(path=OUT+'15_after_move.png')
    # properties for IC
    pg.screenshot(path=OUT+'16_props_ic.png')
    # save/load roundtrip
    s=pg.evaluate("BB.UI.Storage.serialize()")
    pg.evaluate("BB.UI.App.loadProject(BB.Project.create())")
    check('cleared before load', np()==1)
    pg.evaluate("(s)=>BB.UI.App.loadProject(BB.UI.Storage.parse(s))", s)
    s2=pg.evaluate("BB.UI.Storage.serialize()")
    check('save/load roundtrip identical', json.loads(s)==json.loads(s2))
    # autosave
    pg.wait_for_timeout(900)
    check('autosave written', pg.evaluate("!!localStorage.getItem('bbsim.autosave.v1')"))
    # add board
    pg.click('#btn-board'); check('board added', pg.evaluate("BB.UI.S.project.boards.length")==2)
    pg.keyboard.press('Control+z'); check('undo board', pg.evaluate("BB.UI.S.project.boards.length")==1)
    print('ERRORS:', errs)
    b.close()
print('FAILS', [r for r in results if not r[1]])
