#!/usr/bin/env python3
"""Regression for real desktop M presses, repeats and lifecycle cancellation."""
from playwright.sync_api import sync_playwright
from browser_stage212_input_modes import page

def run(b):
    ctx,pg,errors=page(b,False)
    try:
        pg.evaluate('stage212Test.level(5)')
        state=lambda:pg.evaluate('stage212Test.info()')
        press=lambda:pg.keyboard.press('KeyM')
        wait=lambda:pg.wait_for_timeout(420)
        checks=0
        def check(ok,label):
            nonlocal checks
            assert ok,(label,state())
            checks+=1
        a=state()['mini'];press();check(not state()['active'] and state()['mini']==a,'single deferred');wait();check(not state()['active'] and state()['mini']!=a,'single toggles')
        a=state()['mini'];press();press();check(state()['active'] and state()['mini']==a,'double opens only');wait();check(state()['mini']==a,'no delayed toggle');press();check(not state()['active'],'M closes');wait();check(state()['mini']==a,'close does not toggle')
        press();press();pg.keyboard.press('Escape');check(not state()['active'] and state()['paused']=='playing','Escape closes without pause');wait();check(state()['mini']==a,'Escape no toggle')
        pg.keyboard.down('KeyM');pg.keyboard.down('KeyM');pg.keyboard.down('KeyM');wait();check(not state()['active'] and state()['mini']!=a,'held repeat ignored');a=state()['mini'];pg.keyboard.down('KeyM');wait();check(state()['mini']==a and not state()['active'],'repeat after timeout ignored');pg.keyboard.up('KeyM')
        press();wait();press();wait();check(state()['mini']==a and not state()['active'],'two slow taps')
        pg.keyboard.press('Shift+KeyM');check(state()['mini']!=a and not state()['active'],'Shift shortcut retained');a=state()['mini']
        pg.keyboard.press('Control+KeyM');wait();check(state()['mini']==a and not state()['active'],'modifier ignored')
        press();pg.evaluate('stage212Test.transition(10)');a=state()['mini'];wait();check(state()['mini']==a and not state()['active'],'sector cancels pending')
        press();pg.evaluate('stage212Test.reload()');a=state()['mini'];wait();check(state()['mini']==a and not state()['active'],'reload cancels pending')
        press();pg.evaluate('stage212Test.open()');check(state()['active'],'other opener works');a=state()['mini'];wait();check(state()['mini']==a,'open cancels pending');press()
        press();pg.keyboard.press('Escape');check(state()['paused']=='paused','pause');pg.locator('#unpause').click();a=state()['mini'];wait();check(state()['mini']==a and not state()['active'],'pause cancels pending')
        press();pg.evaluate('window.dispatchEvent(new Event("blur"))');check(state()['paused']=='paused','blur pauses');pg.locator('#unpause').click();a=state()['mini'];wait();check(state()['mini']==a and not state()['active'],'blur cancels pending')
        press();pg.evaluate('stage212Test.menu()');wait();check(not state()['active'],'menu cancels pending')
        assert not errors,errors
        print(f'Stage213 desktop keyboard: {checks} PASS, no page errors',flush=True)
    finally:ctx.close()
if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
        try:run(b)
        finally:b.close()
