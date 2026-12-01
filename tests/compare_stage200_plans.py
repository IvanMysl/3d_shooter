#!/usr/bin/env python3
"""Compare 76 established four-stream schedules against an extracted Stage199.
Usage: python tests/compare_stage200_plans.py /path/to/extracted/stage199
No packages or browser needed. Node.js is required.
"""
import argparse
import concurrent.futures
import itertools
import os
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('baseline', type=Path)
    parser.add_argument('--workers', type=int, default=2, choices=(1, 2, 3, 4))
    args = parser.parse_args()
    base = args.baseline.resolve()
    if not (base / 'src/13a-enemy-world-navigation.js').is_file():
        parser.error('baseline must be an extracted Stage199 project')
    cases = [c for c in itertools.product(('short', 'long'), (5, 6, 8, 10, 12),
                                          (0, 1), (0, 1), ('forward', 'reverse'))
             if not (c[0] == 'long' and c[1] == 12 and c[3])]
    clean = dict(os.environ)
    for key in ('ARMS', 'ARM_END', 'HALF_WIDTH', 'LEGACY', 'LIFECYCLE', 'DIAGNOSTIC',
                'EXPECT_NO_PLAN', 'EXPECT_COMPACT', 'THREE_STREAMS', 'CLOSED_EXIT',
                'INBOUND_FACTOR', 'STAGE_SOURCE_ROOT'):
        clean.pop(key, None)

    def run(case):
        geom, n, mixed, memory, order = case
        env = dict(clean, N=str(n), MIXED=str(mixed), MEMORY=str(memory), FPS='60',
                   ORDER=order, PLAN_ONLY='1', SIGNATURE='1')
        if geom == 'short':
            env.update(ARM_END='2', HALF_WIDTH='.5', LEGACY='1')
        outputs = []
        for source in (base, ROOT):
            result = subprocess.run(['node', 'tests/test_stage199_long_apron.cjs'],
                                    cwd=ROOT, env=dict(env, STAGE_SOURCE_ROOT=str(source)),
                                    capture_output=True, text=True, check=True, timeout=60)
            outputs.append(result.stdout)
        if outputs[0] != outputs[1]:
            raise AssertionError(f'Plan mismatch: {case}\n{outputs[0]}\n{outputs[1]}')
        return True

    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        results = list(pool.map(run, cases))
    print(f'STAGE200 PLAN IDENTITY {sum(results)}/{len(cases)} PASS')


if __name__ == '__main__':
    main()
