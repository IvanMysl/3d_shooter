#!/usr/bin/env python3
"""Actual shop button checks with isolated Storage shim (not disk persistence)."""
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
HOOK=r'''
window.audit215=()=>{
 let checks=0;const ok=(v,m)=>{if(!v)throw Error(m);checks++};
 const expected=[2400,4200,6000];
 const reset=(credits)=>{game=null;saveConflict=false;save.credits=credits;save.jetpacks={owned:[false,false,false],equipped:-1};save.bodyArmor={owned:{0:10},equipped:0,flightMods:{}};normalizeLoadoutSave();persist();hangar('jetpacks');};
 for(let i=0;i<3;i++){
  const price=expected[i];reset(price-1);
  const button=()=>document.querySelector(`[data-buy-pack="${i}"]`);
  ok(JETPACK_CATALOG[i].price===price,'catalog');ok(button().textContent.includes(String(price)),'display');ok(button().disabled,'insufficient disabled');button().click();ok(save.credits===price-1&&!save.jetpacks.owned[i],'insufficient no debit');
  reset(price);ok(!button().disabled,'exact affordable');button().click();ok(save.credits===0&&save.jetpacks.owned[i]&&save.jetpacks.equipped===i&&save.bodyArmor.equipped===-1,'purchase and equip');
  ok(save.jetpacks.owned.filter(Boolean).length===1,'direct purchase without earlier packs');ok(!button(),'no second buy');
  const disk=JSON.parse(localStorage.getItem(SAVE_KEY));ok(disk.credits===0&&disk.jetpacks.owned[i]&&disk.jetpacks.equipped===i,'journal');
  $('removeJetpack').click();ok(save.jetpacks.equipped===-1,'remove');document.querySelector(`[data-equip-pack="${i}"]`).click();ok(save.jetpacks.equipped===i&&save.credits===0,'free re-equip');
 }
 reset(0);save.jetpacks={owned:[true,true,true],equipped:2};normalizeLoadoutSave();persist();hangar('jetpacks');ok(!document.querySelector('[data-buy-pack]')&&save.jetpacks.equipped===2&&save.credits===0,'existing ownership not repriced');
 return checks;
};
'''
shim='''<script>window.requestAnimationFrame=()=>0;for(const key of ['localStorage','sessionStorage']){const m=new Map();Object.defineProperty(window,key,{value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear()}});}</script>'''
js=(ROOT/'dist/game.js').read_text();html=(ROOT/'index.html').read_text();i=js.rindex('})();');html=html.replace(js,js[:i]+HOOK+js[i:],1).replace('<head>','<head>'+shim,1)
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-webgl'])
 try:
  for mobile in [False,True]:
   p=b.new_page(viewport={'width':820 if mobile else 1280,'height':360 if mobile else 720},has_touch=mobile,is_mobile=mobile);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html,wait_until='load',timeout=90000);n=p.evaluate('audit215()');assert not errors,errors;print(f'PASS {n} conditions mobile={mobile}',flush=True);p.close()
 finally:b.close()
