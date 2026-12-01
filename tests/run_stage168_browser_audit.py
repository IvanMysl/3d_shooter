#!/usr/bin/env python3
"""Strict, independently logged, optional Chromium regressions for Stage168."""
from pathlib import Path
import subprocess,time,json,sys
ROOT=Path(__file__).resolve().parents[1]
checks=[
 ('19 full and broken Canvas bosses','browser_stage167_boss_gallery.py',65),
 ('19 monochrome mobile silhouettes','browser_stage167_small_screen_bosses.py',65),
 ('18 profiles of sector maps (desktop/mobile)','browser_stage164_endemic_smoke.py',70),
 ('Stage160 three-boss finale & save restore','browser_stage160_boss_spawn_recovery.py',100),
 ('Stage162 old save migrations','browser_stage162_save_upgrade.py',110),
 ('Stage137 PvP jetpacks isolated from solo','browser_stage137_pvp_jetpack_isolation.py',110),
]
results=[]
for title,script,timeout in checks:
 start=time.monotonic()
 print('START',title,flush=True)
 try:
  proc=subprocess.run([sys.executable,'tests/'+script],cwd=ROOT,capture_output=True,text=True,timeout=timeout)
  status='PASS' if proc.returncode==0 else 'FAIL';output=proc.stdout+'\n'+proc.stderr
 except subprocess.TimeoutExpired as e:
  status='TIMEOUT';output=str(e)
 seconds=round(time.monotonic()-start,3)
 results.append({'name':title,'script':script,'status':status,'seconds':seconds,'tail':output[-1200:]})
 (ROOT/'description/audits/STAGE168_BROWSER_AUDIT.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
 print(status,title,seconds,output[-190:].replace('\n','; '),flush=True)
print('FINAL',{'pass':sum(r['status']=='PASS' for r in results),'fail':sum(r['status']!='PASS' for r in results)},flush=True)
if any(r['status']!='PASS' for r in results):sys.exit(1)
