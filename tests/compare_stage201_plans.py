#!/usr/bin/env python3
"""Compare Stage201 junction plan signatures and operation counts to Stage200.
Usage: python tests/compare_stage201_plans.py /path/to/extracted/stage200
"""
import argparse
import concurrent.futures
import itertools
import os
from pathlib import Path
import re
import subprocess

ROOT=Path(__file__).resolve().parents[1]

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline',type=Path)
    parser.add_argument('--workers',type=int,default=2,choices=(1,2,3,4))
    args=parser.parse_args()
    baseline=args.baseline.resolve()
    if not (baseline/'src/13a-enemy-world-navigation.js').is_file():
        parser.error('baseline must be extracted Stage200')
    clean=dict(os.environ)
    for key in ('ARMS','ARM_END','HALF_WIDTH','LEGACY','LIFECYCLE','DIAGNOSTIC','EXPECT_NO_PLAN','EXPECT_COMPACT','THREE_STREAMS','CLOSED_EXIT','INBOUND_FACTOR','STAGE_SOURCE_ROOT','TRACE_COUNTS','EXPECT_CLEARANCE','CHECK_CLEARANCE_LIFECYCLE'):
        clean.pop(key,None)
    cases=[]
    for geom,n,mixed,memory,order in itertools.product(('short','long'),(5,6,8,10,12),(0,1),(0,1),('forward','reverse')):
        env=dict(N=str(n),MIXED=str(mixed),MEMORY=str(memory),ORDER=order)
        if geom=='short':env.update(ARM_END='2',HALF_WIDTH='.5',LEGACY='1')
        if geom=='long' and n==12 and memory:env['EXPECT_COMPACT']='1'
        cases.append((f'{geom}-{n}-{mixed}-{memory}-{order}',env))
    for n,memory,order in itertools.product((5,6,7,8,9),(0,1),('forward','reverse')):
        env=dict(N=str(n),MIXED='1',MEMORY=str(memory),ORDER=order,THREE_STREAMS='1')
        if n>=8 and not memory:env['NEW_CLEARANCE']='1'
        cases.append((f'three-{n}-{memory}-{order}',env))
    for n,order in itertools.product((8,9),('forward','reverse')):
        cases.append((f'three-same-{n}-{order}',dict(N=str(n),MIXED='0',MEMORY='0',ORDER=order,THREE_STREAMS='1',NEW_CLEARANCE='1')))
    for n in (8,10):
        for arm,width in (('2.35','.55'),('2.4','.6'),('2.6','.55')):
            cases.append((f'variant-{n}-{arm}-{width}',dict(N=str(n),MIXED='1',MEMORY='1',ORDER='forward',ARM_END=arm,HALF_WIDTH=width)))
    cases.append(('asymmetric',dict(N='8',MIXED='1',MEMORY='1',ORDER='reverse',ARMS='2,2.2,2.35,2.6')))
    cases.append(('closed-exit',dict(N='8',MIXED='1',MEMORY='1',ORDER='forward',THREE_STREAMS='1',CLOSED_EXIT='1',EXPECT_NO_PLAN='1')))
    def run(case):
        label,env=case
        env=dict(env);clearance=env.pop('NEW_CLEARANCE',None)
        outputs=[]
        for source in (baseline,ROOT):
            out=subprocess.run(['node','tests/test_stage199_long_apron.cjs'],cwd=ROOT,env={**clean,**env,**({'EXPECT_NO_PLAN':'1'} if clearance and source==baseline else {'EXPECT_CLEARANCE':'1'} if clearance else {}),'FPS':'60','PLAN_ONLY':'1','SIGNATURE':'1','TRACE_COUNTS':'1','STAGE_SOURCE_ROOT':str(source)},capture_output=True,text=True,check=True,timeout=60).stdout
            physical=int(re.search(r'physical sweeps (\d+)',out)[1])
            work=tuple(map(int,re.search(r'TRACE WORK (\d+) (\d+)',out).groups()))
            normalized=re.sub(r'physical sweeps \d+','physical sweeps',out)
            normalized=re.sub(r'TRACE WORK \d+ \d+\n','',normalized)
            outputs.append((normalized,(physical,*work)))
        old,new=outputs
        if clearance:
            if not re.search(r'PLAN ONLY \d+ 0 0 false',old[0]) or not re.search(r'PLAN ONLY (\d+) \1 \d+ true',new[0]):raise AssertionError(f'new plan not exercised: {label}')
            return label,old[1],new[1],True
        if old[0]!=new[0]:raise AssertionError(f'plan mismatch: {label}\n{old[0]}\n{new[0]}')
        if any(n>o for o,n in zip(old[1],new[1])):raise AssertionError(f'operation count increased: {label} {old[1]} -> {new[1]}')
        return label,old[1],new[1],False
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        results=list(pool.map(run,cases))
    for label,old,new,clearance in results:print(label,old,new,'NEW PLAN' if clearance else 'IDENTICAL')
    same=[r for r in results if not r[3]];changed=[r for r in results if r[3]]
    old=tuple(sum(r[1][i] for r in same) for i in range(3));new=tuple(sum(r[2][i] for r in same) for i in range(3))
    assert all(n<o for o,n in zip(old,new))
    print(f'STAGE201 PLAN IDENTITY {len(same)}/{len(same)} PASS; NEW CLEARANCE {len(changed)}/{len(changed)} PASS')
    print('TOTAL physical sweeps, pose calculations, boundary enumeration',old,'->',new)

if __name__=='__main__':main()
