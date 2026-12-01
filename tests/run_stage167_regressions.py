#!/usr/bin/env python3
"""Time-bounded regression matrix for Stage167, logging each honest exit status."""
from pathlib import Path
import subprocess,time,json,sys,os
R=Path(__file__).resolve().parents[1]
checks=[
 ('Node Stage167 geometry','node tests/test_stage167_authored_boss_geometry.cjs',25),
 ('Node Stage166 visuals','node tests/test_stage166_boss_visual_parity.cjs',25),
 ('Node Stage165 materials','node tests/test_stage165_nineteen_boss_skins.cjs',25),
 ('Node Stage164 raycast','node tests/test_stage164_render_hit_contract.cjs',25),
 ('Node Stage164 projectiles','node tests/test_stage164_true_projectiles.cjs',25),
 ('Node Stage163 ecology','node tests/test_stage163_endemic_ecology_fast.cjs',25),
 ('Node Stage163 meshes','node tests/test_stage163_visual_meshes.cjs',25),
 ('Node Stage163 flight','node tests/test_stage163_airborne_height.cjs',25),
 ('Node Stage162 ceilings','node tests/test_stage162_ceiling_atriums.cjs',75),
 ('Browser Stage167 boss gallery','python tests/browser_stage167_boss_gallery.py',40),
 ('Browser Stage167 mobile silhouettes','python tests/browser_stage167_small_screen_bosses.py',40),
 ('Browser Stage164 maps','python tests/browser_stage164_endemic_smoke.py',70),
 ('Browser Stage160 bosses','python tests/browser_stage160_boss_spawn_recovery.py',90),
 ('Browser Stage162 save migrations','python tests/browser_stage162_save_upgrade.py',95),
 ('Browser Stage137 PvP jetpack isolation','python tests/browser_stage137_pvp_jetpack_isolation.py',80),
 ('Python unittest','python -m unittest discover -s tests -p "test_*.py"',80),
 ('Python package integrity','python tests/test_integrity.py',80),
]
results=[]
for name,cmd,tout in checks[int(os.environ.get("START_INDEX","0")):]:
 print('START',name,flush=True);start=time.monotonic()
 try:
  proc=subprocess.run(cmd,shell=True,cwd=R,text=True,capture_output=True,timeout=tout)
  status='PASS' if proc.returncode==0 else 'FAIL'
  output=(proc.stdout+'\n'+proc.stderr).strip()
 except subprocess.TimeoutExpired as exc:
  status='TIMEOUT';output=(exc.stdout or b'')+(exc.stderr or b'')
  if isinstance(output,bytes):output=output.decode('utf8','replace')
 duration=round(time.monotonic()-start,2)
 results.append({'test':name,'command':cmd,'status':status,'seconds':duration,'output':output[-2200:]})
 print(status,name,duration,'s',output[-180:].replace('\n','; '),flush=True)
 (R/'description/audits/STAGE167_REGRESSION_RESULTS.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
print('RESULTS', {s:sum(r['status']==s for r in results) for s in ('PASS','FAIL','TIMEOUT')},flush=True)
