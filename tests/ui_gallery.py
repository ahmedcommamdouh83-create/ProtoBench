import sys, json
from playwright.sync_api import sync_playwright
OUT='/home/claude/bbsim/tests/ui_shots/'
SETUP = """
(() => {
  const p = BB.Project.create(); const P = p.parts;
  p.boards.push({id:'B2',x:0,y:70});
  const add=(o)=>P.push(Object.assign({rot:0,props:{}},o));
  // row 1 (B1): ICs
  add({id:'U1',type:'74LS192',board:'B1',px:2,py:10,label:'SEC UNITS'});
  add({id:'U2',type:'NE555',board:'B1',px:14,py:10,label:'1 Hz'});
  add({id:'U3',type:'74LS00',board:'B1',px:21,py:10,rot:0});
  add({id:'DS1',type:'SEG7_CA',board:'B1',px:32,py:12,props:{color:'red'},label:'HT'});
  add({id:'DS2',type:'SEG7_CC',board:'B1',px:39,py:12,props:{color:'green'}});
  add({id:'SW1',type:'DIPSW4',board:'B1',px:47,py:10,props:{on:[true,false,true,false]},label:'SET'});
  add({id:'RN1',type:'SIP9',board:'B1',px:2,py:4});
  add({id:'R1',type:'RES',board:'B1',px:15,py:4,props:{value:330,span:3}});
  add({id:'R2',type:'RES',board:'B1',px:20,py:4,props:{value:4700,span:4}});
  add({id:'R3',type:'RES',board:'B1',px:26,py:3,rot:90,props:{value:1e6,span:3}});
  add({id:'R4',type:'RES',board:'B1',px:28,py:3,rot:270,props:{value:2.2,span:3}});
  add({id:'U4',type:'74LS47',board:'B1',px:55,py:10,rot:0,label:'rot0'});
  // row 2 (B2): small parts
  add({id:'C1',type:'CAP_CER',board:'B2',px:2,py:4,props:{value:1e-7}});
  add({id:'C2',type:'CAP_ELEC',board:'B2',px:6,py:4,props:{value:1e-5}});
  add({id:'LED1',type:'LED',board:'B2',px:10,py:4,props:{color:'red'}});
  add({id:'LED2',type:'LED',board:'B2',px:14,py:4,props:{color:'green'}});
  add({id:'D1',type:'DIODE',board:'B2',px:18,py:4});
  add({id:'BTN1',type:'BUTTON',board:'B2',px:25,py:10,props:{label:'SET HOUR'}});
  add({id:'BTN2',type:'BUTTON',board:'B2',px:30,py:10,props:{pressed:true}});
  add({id:'SW2',type:'SPDT',board:'B2',px:35,py:4,props:{pos:0,label:'SPEED'}});
  add({id:'SW3',type:'SPDT',board:'B2',px:41,py:4,props:{pos:1,label:'12H|24H'}});
  add({id:'POT1',type:'POT',board:'B2',px:47,py:4,props:{value:100000,pos:0.68}});
  add({id:'Q1',type:'NPN',board:'B2',px:53,py:4});
  add({id:'BZ1',type:'BUZZER',board:'B2',px:4,py:12,rot:90});
  add({id:'U5',type:'74LS74',board:'B2',px:12,py:10,rot:0});
  add({id:'U6',type:'74LS14',board:'B2',px:60,py:10,rot:180});
  BB.UI.App.loadProject(BB.Project.normalize(p));
})()
"""
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1600,'height':900})
    errs=[]
    pg.on('console', lambda m: errs.append((m.type,m.text)) if m.type in('error','warning') else None)
    pg.on('pageerror', lambda e: errs.append(('pageerror',str(e))))
    pg.goto('file:///home/claude/bbsim/index.html#/simulator'); pg.wait_for_timeout(400)
    pg.evaluate(SETUP)
    for name,(x,y,w,h) in {'g1':(0,0,85,55),'g2':(80,0,85,55),'g3':(0,70,85,55),'g4':(80,70,85,55)}.items():
        pg.evaluate(f"BB.UI.Viewport.fit({{x:{x},y:{y},w:{w},h:{h}}},4)"); pg.wait_for_timeout(200)
        pg.screenshot(path=OUT+f'40_gallery_{name}.png')
    print(errs); print(pg.evaluate("JSON.stringify(BB.Netlist.build(BB.UI.S.project).staticErrors.length)"))
    b.close()
