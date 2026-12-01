#!/usr/bin/env python3
"""Stage176: the authored Leviathan finale is a separate PvP choice, not a canyon."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_smoke import load


def run(browser, filename, width):
    mobile = width < 700
    context=browser.new_context(viewport={'width':width,'height':844 if mobile else 768},
        is_mobile=mobile,has_touch=mobile)
    try:
        page=context.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        load(page,filename)
        page.locator('#multiplayerMenu').click()
        page.locator('#mpOpenHost').click()
        families=page.locator('.mpMapFamily')
        assert families.count()==19
        ordinary=page.locator('.mpMapFamily:not(.mpMapFamilyFinale)')
        assert ordinary.count()==18
        assert sum(ordinary.nth(i).locator('input[name="mpMap"]').count() for i in range(18))==99
        finale=families.nth(18)
        assert finale.get_attribute('data-family')=='19'
        assert 'ФИНАЛЬНАЯ АРЕНА ЛЕВИАФАНА' in finale.locator('summary').text_content()
        assert finale.locator('input[name="mpMap"]').count()==1
        assert finale.locator('input[name="mpMap"]').get_attribute('value')=='sector-100'
        assert page.locator('input[name="mpMap"]').count()==100
        assert '18 семейств + отдельная' in page.locator('.mpMapHint').text_content()
        finale.locator('summary').click()
        finale.locator('input[name="mpMap"]').check()
        assert finale.get_attribute('class').find('mpMapFamilySelected')!=-1
        assert page.locator('#mpMapSelected').text_content()=='100 · НЕБЕСНЫЙ МЕГОГОРОД ЛЕВИАФАНА'
        assert page.locator('#mpMapFamilies').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        button=finale.locator('button[data-preview-map="sector-100"]')
        button.scroll_into_view_if_needed();button.click(timeout=30000)
        page.wait_for_function("window.__neonTest.getState()?.sector===100 && document.body.classList.contains('mpMapPreview')",timeout=60000)
        state=page.evaluate("""()=>({game:window.__neonTest.getState(),map:window.__neonTest.mapInfo(),
            nodes:window.__neonTest.nodes().length,saveAllowed:window.__neonTest.saveNow()})""")
        assert state['game']['sector']==100,state
        assert state['map']['size']==109,state
        assert state['game']['enemies']==0 and state['nodes']==0 and not state['game']['portalReady'],state
        assert state['saveAllowed'] is False,state
        page.locator('#pauseBtn').click()
        assert not page.locator('body').evaluate("e=>e.classList.contains('mpMapPreview')")
        assert page.locator('input[value="sector-100"]').is_checked()
        assert finale.evaluate('e=>e.open')
        assert not errors, errors
        print(f'{filename} {width}px: finale separate 19th group, real level100 geometry, empty PvP, preview exit PASS',flush=True)
    finally:context.close()

if __name__=='__main__':
    with sync_playwright() as p:
        opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}
        if Path('/usr/bin/chromium').is_file():opts['executable_path']='/usr/bin/chromium'
        browser=p.chromium.launch(**opts)
        try:
            for filename in os.environ.get('FILES','index.html,dev.html').split(','):
                for width in map(int,os.environ.get('WIDTHS','1365,390').split(',')):
                    run(browser,filename,width)
        finally:browser.close()
