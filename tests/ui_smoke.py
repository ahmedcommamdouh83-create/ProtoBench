import json, sys, time
from playwright.sync_api import sync_playwright
OUT='/home/claude/bbsim/tests/ui_shots/'
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1600,'height':900})
    pg.on('console', lambda m: errs.append(('console',m.type,m.text)) if m.type in('error','warning') else None)
    pg.on('pageerror', lambda e: errs.append(('pageerror',str(e))))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('file:///home/claude/bbsim/index.html#/simulator')
    pg.wait_for_timeout(800)
    pg.screenshot(path=OUT+'01_initial.png')
    print('errors so far', errs)
    b.close()
