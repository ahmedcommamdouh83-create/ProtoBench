import json, tempfile, os
from playwright.sync_api import sync_playwright
OUT='/home/claude/bbsim/tests/ui_shots/'
errs=[]; fails=[]
def check(n,c,i=''):
    print(('PASS ' if c else 'FAIL ')+n,i)
    if not c: fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1600,'height':900}, accept_downloads=True)
    pg=ctx.new_page()
    pg.on('console', lambda m: errs.append((m.type,m.text)) if m.type in('error','warning') else None)
    pg.on('pageerror', lambda e: errs.append(('pageerror',str(e))))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('file:///home/claude/bbsim/index.html#/simulator'); pg.wait_for_timeout(500)
    ev=pg.evaluate
    ev("BB.UI.App.loadCircuit()"); pg.wait_for_timeout(400)      # the Digital Clock is an optional example now
    # perf: zoom/pan on 13 boards
    ev("BB.UI.App.fitAll()")
    t=ev("""(async()=>{const V=BB.UI.Viewport;let frames=0;const t0=performance.now();
      await new Promise(res=>{function f(){frames++; if(frames%2) V.zoomAt(800,450,1.04); else V.panBy(6,-4); if(performance.now()-t0<2000) requestAnimationFrame(f); else res();} requestAnimationFrame(f);});
      return frames/((performance.now()-t0)/1000);})()""")
    check('pan/zoom frame rate (13 boards, headless) > 20 fps', t>20, f'{t:.0f} fps')
    ev("BB.UI.App.fitAll()")
    # wheel zoom
    k0=ev("BB.UI.Viewport.k"); pg.mouse.move(800,450); pg.mouse.wheel(0,-200); pg.wait_for_timeout(100)
    check('wheel zoom in', ev("BB.UI.Viewport.k")>k0)
    # empty-space pan
    tx0=ev("BB.UI.Viewport.tx"); pg.mouse.move(300,800); pg.mouse.down(); pg.mouse.move(400,780,steps=4); pg.mouse.up()
    check('drag empty space pans', ev("BB.UI.Viewport.tx")!=tx0)
    # middle mouse pan
    tx0=ev("BB.UI.Viewport.tx"); pg.mouse.move(700,600); pg.mouse.down(button='middle'); pg.mouse.move(650,600,steps=4); pg.mouse.up(button='middle')
    check('middle-button pans', ev("BB.UI.Viewport.tx")!=tx0)
    # space+drag pan
    tx0=ev("BB.UI.Viewport.tx"); pg.keyboard.down('Space'); pg.mouse.move(700,500); pg.mouse.down(); pg.mouse.move(740,500,steps=4); pg.mouse.up(); pg.keyboard.up('Space')
    check('space+drag pans', ev("BB.UI.Viewport.tx")!=tx0)
    # fresh project for editing tests
    ev("BB.UI.App.loadProject(BB.Project.create())"); ev("BB.UI.Viewport.fit({x:-70,y:-5,w:245,h:65},10)")
    # board add, drag by edge, remove
    pg.click('#btn-board'); ev("BB.UI.Viewport.fit({x:-70,y:-5,w:440,h:140},10)"); pg.wait_for_timeout(100)
    bc=ev("(()=>{const b=BB.UI.S.project.boards[1];const c=BB.UI.Viewport.worldToClient(b.x+80,b.y+1.5);return [c.x,c.y,b.x,b.y];})()")
    pg.mouse.move(bc[0],bc[1]); pg.mouse.down(); pg.mouse.move(bc[0]+60,bc[1]+30,steps=6); pg.mouse.up(); pg.wait_for_timeout(100)
    nb=ev("BB.UI.S.project.boards[1]"); check('board dragged by its edge', nb['x']!=bc[2] or nb['y']!=bc[3], f"({bc[2]},{bc[3]})->({nb['x']},{nb['y']})")
    pg.screenshot(path=OUT+'50_two_boards.png')
    ev("BB.UI.Interaction.removeBoard('B2')"); check('board removed with confirm', ev("BB.UI.S.project.boards.length")==1)
    pg.keyboard.press('Control+z'); check('undo board removal', ev("BB.UI.S.project.boards.length")==2)
    ev("BB.UI.Interaction.removeBoard('B2')")
    # library search
    pg.fill('#lib-search','192'); n=pg.locator('.lib-item').count(); check('library search filters', n==1, str(n)); pg.fill('#lib-search','')
    # resistor props
    ev("BB.UI.S.project.parts.push({id:'R1',type:'RES',board:'B1',px:10,py:4,rot:0,props:{value:330,span:3}}); BB.UI.App.commit('t')")
    ev("BB.UI.App.select({kind:'part',id:'R1'})")
    pg.select_option('#props-body select >> nth=0', label=[o for o in ev("Array.from(document.querySelectorAll('#props-body select')[0].options).map(o=>o.text)") if o.startswith('4.7 k')][0])
    check('E-series dropdown sets value', ev("BB.UI.S.project.parts.find(p=>p.id=='R1').props.value")==4700)
    pg.fill('#props-body input[type=text] >> nth=3','2.2k'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    check('typed value parsed (2.2k)', ev("BB.UI.S.project.parts.find(p=>p.id=='R1').props.value")==2200, str(ev("BB.UI.S.project.parts.find(p=>p.id=='R1').props.value")))
    ev("BB.UI.S.project.parts.find(p=>p.id=='R1')").__class__
    pg.fill('#props-body input[type=number]','5'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    check('span property edit', ev("BB.UI.S.project.parts.find(p=>p.id=='R1').props.span")==5)
    pg.screenshot(path=OUT+'51_props_res.png')
    # duplicate
    pg.keyboard.press('Control+d'); check('duplicate part', ev("BB.UI.S.project.parts.filter(p=>p.type=='RES').length")==2)
    # wire end drag
    ev("BB.UI.S.project.wires.push({id:'W1',a:{hole:'B1.a5'},b:{hole:'B1.a20'},color:'green',points:[]}); BB.UI.App.commit('w'); BB.UI.App.select({kind:'wire',id:'W1'})")
    h=pg.locator('.handle.end').nth(1).bounding_box(); tx=ev("(()=>{const b=BB.UI.S.project.boards[0];const l=BB.Geometry.holeXY('a25');const c=BB.UI.Viewport.worldToClient(b.x+l.x,b.y+l.y);return [c.x,c.y]})()")
    pg.mouse.move(h['x']+h['width']/2,h['y']+h['height']/2); pg.mouse.down(); pg.mouse.move(tx[0],tx[1],steps=6); pg.mouse.up(); pg.wait_for_timeout(100)
    check('wire endpoint dragged to another hole', ev("BB.UI.S.project.wires[0].b.hole")=='B1.a25', ev("BB.UI.S.project.wires[0].b.hole"))
    # wire to occupied hole refused
    ev("BB.UI.S.project.wires.push({id:'W2',a:{hole:'B1.b5'},b:{hole:'B1.b30'},color:'blue',points:[]}); BB.UI.App.commit('w2'); BB.UI.App.select({kind:'wire',id:'W2'})")
    h=pg.locator('.handle.end').nth(1).bounding_box(); tx=ev("(()=>{const b=BB.UI.S.project.boards[0];const l=BB.Geometry.holeXY('a25');const c=BB.UI.Viewport.worldToClient(b.x+l.x,b.y+l.y);return [c.x,c.y]})()")
    pg.mouse.move(h['x']+h['width']/2,h['y']+h['height']/2); pg.mouse.down(); pg.mouse.move(tx[0],tx[1],steps=6); pg.mouse.up(); pg.wait_for_timeout(100)
    check('wire end onto occupied hole refused', ev("BB.UI.S.project.wires.find(w=>w.id=='W2').b.hole")=='B1.b30')
    # PSU wire from terminal; default colour suggestion
    pg.keyboard.press('Escape'); ev("BB.UI.App.select(null)"); pg.keyboard.press('w')
    pin=ev("(()=>{const p=BB.UI.S.project.parts.find(p=>p.type=='PSU5V');const q=BB.UI.PartRender.pinWorld(BB.UI.S.project,p,1);const c=BB.UI.Viewport.worldToClient(q.x,q.y);return [c.x,c.y]})()")
    rail=ev("(()=>{const b=BB.UI.S.project.boards[0];const l=BB.Geometry.holeXY('TP3');const c=BB.UI.Viewport.worldToClient(b.x+l.x,b.y+l.y);return [c.x,c.y]})()")
    pg.mouse.click(pin[0],pin[1]); pg.mouse.click(rail[0],rail[1])
    wl=ev("BB.UI.S.project.wires[BB.UI.S.project.wires.length-1]")
    check('PSU +5V terminal wire to + rail is red', wl['color']=='red' and wl['a'].get('part')=='PSU1', json.dumps(wl))
    pg.keyboard.press('v')
    # save: download event
    with pg.expect_download() as dl: pg.click('#btn-save')
    path=dl.value.path(); data=open(path).read(); check('Save downloads JSON', json.loads(data)['format']=='bbsim-1', dl.value.suggested_filename)
    # load via file input
    pg.click('#btn-clear'); check('clear workspace', ev("BB.UI.S.project.wires.length")==0)
    pg.set_input_files('#file-input', path); pg.wait_for_timeout(300)
    check('Load via file input restores', json.loads(ev("BB.UI.Storage.serialize()"))==json.loads(data))
    # bad file
    bad=tempfile.NamedTemporaryFile('w',suffix='.json',delete=False); bad.write('{"x":1}'); bad.close()
    pg.set_input_files('#file-input', bad.name); pg.wait_for_timeout(300)
    check('invalid file gives error toast', 'Could not load' in pg.locator('.toast').last.inner_text())
    # autosave restore offer on reload
    pg.wait_for_timeout(1000); pg.reload(); pg.wait_for_timeout(600)
    check('restore offered after reload', pg.locator('#modal-root.open').count()==1)
    pg.screenshot(path=OUT+'52_restore_modal.png')
    pg.click('text=Restore autosave'); pg.wait_for_timeout(200)
    check('autosave restored', ev("BB.UI.S.project.wires.length")>=1)
    print('ERRORS',errs); print('FAILS',fails)
    b.close()
