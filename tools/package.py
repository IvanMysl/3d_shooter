#!/usr/bin/env python3
"""Rebuild, run structural tests, refresh hashes and create one project ZIP.

Standard Python only. Playwright is optional, never required for packaging.
Run from any working directory:
  python tools/package.py --output ../NEON_RIFT_3D.zip
"""
from __future__ import annotations

import argparse
import hashlib
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Keep the top level focused on launching and developing the game.
# Historical reports, screenshots, data and documentation belong to description/.
INCLUDE_ROOT = ('index.html', 'dev.html', 'PACKAGE.bat', 'REBUILD.bat')
INCLUDE_DIRS = ('dist', 'src', 'styles', 'tools', 'tests', 'reference', 'description', 'assets')


def command(*parts: str) -> None:
    subprocess.run([sys.executable, *parts], cwd=ROOT, check=True)


def included() -> list[Path]:
    files = [ROOT / name for name in INCLUDE_ROOT]
    for folder in INCLUDE_DIRS:
        files.extend(p for p in (ROOT / folder).rglob('*')
                     if p.is_file() and '__pycache__' not in p.parts
                     and not p.name.startswith('.'))
    for file in files:
        if not file.is_file():
            raise FileNotFoundError(file)
    return sorted(set(files), key=lambda p: p.relative_to(ROOT).as_posix())


def make_sums(files: list[Path]) -> None:
    data = ''.join(hashlib.sha256(p.read_bytes()).hexdigest() + '  ' +
                   p.relative_to(ROOT).as_posix() + '\n' for p in files)
    (ROOT / 'SHA256SUMS.txt').write_text(data, encoding='utf-8')


def refresh_combat_reports() -> None:
    """Keep delivered 100-level / weapon tables synchronized with real code."""
    if not shutil.which('node'):
        return
    subprocess.run(['node', 'tools/export_stage175_balance.cjs'], cwd=ROOT,
                   check=True)
    for script, destination in (
        ('balance_audit.cjs', 'description/balance/BALANCE_LEVEL_BY_LEVEL_RU.md'),
        ('weapon_value_audit.cjs', 'description/balance/WEAPON_VALUE_AUDIT_RU.md'),
    ):
        result = subprocess.run(['node', f'tools/{script}', '--markdown'],
                                cwd=ROOT, check=True, capture_output=True,
                                text=True, encoding='utf-8')
        (ROOT / destination).write_text(result.stdout, encoding='utf-8')


def make_zip(output: Path, files: list[Path]) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    all_files = [ROOT / 'index.html', *sorted(
        (p for p in [*files, ROOT / 'SHA256SUMS.txt'] if p.name != 'index.html'),
        key=lambda p: p.relative_to(ROOT).as_posix())]
    with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED,
                         compresslevel=9, strict_timestamps=False) as z:
        for file in all_files:
            z.write(file, arcname=file.relative_to(ROOT).as_posix())
    with zipfile.ZipFile(output) as z:
        corrupt = z.testzip()
        if corrupt:
            raise RuntimeError('Broken archive member: ' + corrupt)
        names = z.namelist()
        if names[0] != 'index.html' or len(names) != len(set(names)):
            raise RuntimeError('Invalid ZIP launcher or duplicate paths')
        for path in files:
            rel = path.relative_to(ROOT).as_posix()
            if z.read(rel) != path.read_bytes():
                raise RuntimeError('ZIP content mismatch: ' + rel)
    print(f'ZIP OK: {output} ({len(all_files)} files, {output.stat().st_size:,} bytes)')


def main():
    ap = argparse.ArgumentParser(description='NEON RIFT: tested project ZIP')
    ap.add_argument('--output', type=Path,
                    default=ROOT.parent / 'NEON_RIFT_3D_MODULAR.zip')
    ap.add_argument('--browser-tests', action='store_true',
                    help='Optional: run Playwright Chromium smoke and stage regression tests')
    ap.add_argument('--full-history', action='store_true',
                    help='Also attempt historical stage snapshot suites (may include obsolete expectations)')
    args = ap.parse_args()
    command('tools/build.py')
    command('tools/build.py', '--check')
    # Discovery already includes test_integrity.py (10 tests) and test_original_baseline.py
    # (6 tests). Avoid executing the same mutating-copy tests twice.
    command('-m','unittest','discover','-s','tests','-p','test_*.py')
    if shutil.which('node'):
        # Stage160 authoritative regression: virtual paired posts and reliable three-boss spawn.
        # Old stage-specific snapshots remain in the archive for reference.
        # Stage196: run the dense-junction matrix in four bounded groups.
        dense_env={**os.environ}
        for k in ('FPS','N','ORDER','MIXED','MEMORY','SKIP_LIFECYCLE','ARM_END','HALF_WIDTH','THREE_STREAMS','CLOSED_EXIT','EXPECT_COMPACT','EXPECT_CLEARANCE','TRACE_COUNTS','CHECK_CLEARANCE_LIFECYCLE'):
            dense_env.pop(k,None)
        for mixed in ('0','1'):
            for memory in ('0','1'):
                subprocess.run(['node','tests/test_stage196_dense_reservation.cjs'],cwd=ROOT,check=True,
                               env={**dense_env,'MIXED':mixed,'MEMORY':memory,'SKIP_LIFECYCLE':'1'})
        subprocess.run(['node','tests/test_stage196_dense_reservation.cjs'],cwd=ROOT,check=True,
                       env={**dense_env,'FPS':'60','N':'8','ORDER':'forward','MIXED':'0','MEMORY':'1'})
        # Stage197: partially entered junctions and the missing-goal scan limit.
        for k in ('INBOUND_FACTOR','DIAGNOSTIC'):
            dense_env.pop(k,None)
        for mixed in ('0','1'):
            for memory in ('0','1'):
                subprocess.run(['node','tests/test_stage197_recovery.cjs'],cwd=ROOT,check=True,
                               env={**dense_env,'MIXED':mixed,'MEMORY':memory,'SKIP_LIFECYCLE':'1'})
        subprocess.run(['node','tests/test_stage197_recovery.cjs'],cwd=ROOT,check=True,
                       env={**dense_env,'FPS':'60','N':'8','ORDER':'forward','MIXED':'0','MEMORY':'1'})
        subprocess.run(['node','tests/test_stage197_scan_budget.cjs'],cwd=ROOT,check=True,env=dense_env)
        # Stage198: large-group recovery matrix and lifecycle controls.
        dense_env.pop('PLAN_ONLY',None)
        for mixed in ('0','1'):
            for memory in ('0','1'):
                subprocess.run(['node','tests/test_stage198_large_junction.cjs'],cwd=ROOT,check=True,
                               env={**dense_env,'MIXED':mixed,'MEMORY':memory,'SKIP_LIFECYCLE':'1'})
        for n in ('9','11'):
            subprocess.run(['node','tests/test_stage198_large_junction.cjs'],cwd=ROOT,check=True,
                           env={**dense_env,'N':n,'FPS':'60','ORDER':'reverse','MIXED':'1','MEMORY':'1','SKIP_LIFECYCLE':'1'})
        subprocess.run(['node','tests/test_stage198_large_junction.cjs'],cwd=ROOT,check=True,
                       env={**dense_env,'N':'12','FPS':'60','ORDER':'forward','MIXED':'0','MEMORY':'1'})
        # Stage199: long-walled crossings and the two-phase recovery lifecycle.
        for k in ('ARMS','LEGACY','SIGNATURE','EXPECT_NO_PLAN','LIFECYCLE','EXPECT_COMPACT','THREE_STREAMS','CLOSED_EXIT'):
            dense_env.pop(k,None)
        for n in ('5','6','8','10','12'):
            for mixed in ('0','1'):
                for memory in ('0','1'):
                    subprocess.run(['node','tests/test_stage199_long_apron.cjs'],cwd=ROOT,check=True,
                                   env={**dense_env,'N':n,'MIXED':mixed,'MEMORY':memory,
                                        **({'EXPECT_COMPACT':'1'} if n=='12' and memory=='1' else {})})
        for n in ('8','10','12'):
            subprocess.run(['node','tests/test_stage199_long_apron.cjs'],cwd=ROOT,check=True,
                           env={**dense_env,'N':n,'FPS':'60','ORDER':'forward','MIXED':'0','MEMORY':'1','PLAN_ONLY':'1','LIFECYCLE':'1',**({'EXPECT_COMPACT':'1'} if n=='12' else {})})
        for arm,width in (('2.35','.55'),('2.4','.6'),('2.6','.55')):
            for n in ('8','10'):
                subprocess.run(['node','tests/test_stage199_long_apron.cjs'],cwd=ROOT,check=True,
                               env={**dense_env,'ARM_END':arm,'HALF_WIDTH':width,'N':n,'FPS':'60','ORDER':'forward','MIXED':'1','MEMORY':'1'})
        subprocess.run(['node','tests/test_stage199_long_apron.cjs'],cwd=ROOT,check=True,
                       env={**dense_env,'ARMS':'2,2.2,2.35,2.6','N':'8','FPS':'60','ORDER':'reverse','MIXED':'1','MEMORY':'1'})
        # Stage200: three active inbound streams at a four-way crossing.
        for n in ('5','6','7','8','9'):
            for memory in (('0','1') if n in ('5','6','7') else ('1',)):
                subprocess.run(['node','tests/test_stage199_long_apron.cjs'],cwd=ROOT,check=True,
                               env={**dense_env,'N':n,'THREE_STREAMS':'1','MIXED':'1','MEMORY':memory,'FPS':'60','ORDER':'forward'})
            subprocess.run(['node','tests/test_stage199_long_apron.cjs'],cwd=ROOT,check=True,
                           env={**dense_env,'N':n,'THREE_STREAMS':'1','MIXED':'0','MEMORY':'1','FPS':'30','ORDER':'reverse'})
        for n in ('8','9'):
            subprocess.run(['node','tests/test_stage199_long_apron.cjs'],cwd=ROOT,check=True,
                           env={**dense_env,'N':n,'THREE_STREAMS':'1','MIXED':'1','MEMORY':'1','FPS':'120','ORDER':'reverse'})
            # Stage201: the remaining direct-goal cases now resolve.
            for mixed in ('0','1'):
                subprocess.run(['node','tests/test_stage199_long_apron.cjs'],cwd=ROOT,check=True,
                               env={**dense_env,'N':n,'THREE_STREAMS':'1','MIXED':mixed,'MEMORY':'0','EXPECT_CLEARANCE':'1'})
        subprocess.run(['node','tests/test_stage199_long_apron.cjs'],cwd=ROOT,check=True,
                       env={**dense_env,'N':'8','THREE_STREAMS':'1','CLOSED_EXIT':'1','MIXED':'1','MEMORY':'1','FPS':'60','ORDER':'forward','PLAN_ONLY':'1','EXPECT_NO_PLAN':'1'})
        # Stage201: exact planning-local geometry traces and bounded dense scans.
        subprocess.run(['node','tests/test_stage199_long_apron.cjs'],cwd=ROOT,check=True,
                       env={**dense_env,'N':'9','THREE_STREAMS':'1','MIXED':'1','MEMORY':'0','FPS':'60','ORDER':'forward','PLAN_ONLY':'1','EXPECT_CLEARANCE':'1','CHECK_CLEARANCE_LIFECYCLE':'1'})
        subprocess.run(['node','tests/test_stage201_sweep_trace.cjs'],cwd=ROOT,check=True,env=dense_env)
        # Stage202: bounded cardinal turns in a genuine three-arm junction.
        for k in ('MIRROR','BLOCK_OUTLET','CANCEL_TURN','DIAGONAL_GOAL'):
            dense_env.pop(k,None)
        for n in ('5','6'):
            for mixed in ('0','1'):
                for memory in ('0','1'):
                    subprocess.run(['node','tests/test_stage202_turn_junction.cjs'],cwd=ROOT,check=True,
                                   env={**dense_env,'N':n,'MIXED':mixed,'MEMORY':memory})
        for opt in ('CANCEL_TURN','BLOCK_OUTLET','DIAGONAL_GOAL'):
            subprocess.run(['node','tests/test_stage202_turn_junction.cjs'],cwd=ROOT,check=True,
                           env={**dense_env,'N':'6','MIXED':'1','MEMORY':'1','FPS':'60','ORDER':'forward','PLAN_ONLY':'1',opt:'1',**({'EXPECT_NO_PLAN':'1'} if opt!='CANCEL_TURN' else {})})
        # Stage203: lifecycle cleanup without any subsequent navigation call.
        subprocess.run(['node','tests/test_stage203_nav_lifecycle.cjs'],cwd=ROOT,check=True)
        subprocess.run(['node','tests/test_stage204_airborne_contacts.cjs'],cwd=ROOT,check=True)
        subprocess.run(['node','tests/test_stage205_flow_reuse.cjs'],cwd=ROOT,check=True)
        # Stage207: repaired historical acceptance fixtures, including live player contact.
        subprocess.run(['node','tests/test_stage25_priority_flight_idle.cjs'],cwd=ROOT,check=True)
        subprocess.run(['node','tests/test_stage111_real_navigation_intervals.cjs'],cwd=ROOT,check=True,env={**os.environ,'LEVELS':'2','WEBGL_LEVELS':'2'})
        for level in ('5','45','100'):
            subprocess.run(['node','tests/test_stage206_cold_navigation.cjs'],cwd=ROOT,check=True,env={**os.environ,'LEVELS':level,'SYNTH':'0'})
        subprocess.run(['node','tests/test_stage206_cold_navigation.cjs'],cwd=ROOT,check=True,env={**os.environ,'LEVELS':'0','SYNTH':'1'})
        for level in ('5','45','100'):
            subprocess.run(['node','tests/test_stage204_flow_field_work.cjs'],cwd=ROOT,check=True,env={**os.environ,'LEVELS':level})
        for current in ('test_stage195_move_snapshot.cjs',
                        'test_stage194_arrival_relief.cjs',
                        'test_stage193_intersection.cjs',
                        'test_stage192_traffic_fairness.cjs',
                        'test_stage191_group_traffic.cjs',
                        'test_stage190_search_work.cjs',
                        'test_stage189_traffic.cjs',
                        'test_stage189_chassis_routes.cjs',
                        'test_stage188_bounded_retries.cjs',
                        'test_stage187_safe_arrival.cjs',
                        'test_stage186_long_routes.cjs',
                        'test_stage186_stair_traffic.cjs',
                        'test_stage185_fair_city_navigation.cjs',
                        'test_stage184_city_navigation.cjs',
                        'test_stage183_navigation_budget.cjs',
                        'test_stage182_collision_radius.cjs',
                        'test_stage181_species_tactics.cjs',
                        'test_stage180_boss_phases.cjs',
                        'test_stage179_commander_tactics.cjs',
                        'test_stage178_cover_squads.cjs',
                        'test_stage177_tactical_intelligence.cjs',
                        'test_stage214_reward_draft.cjs',
                        'test_stage214_phase_b.cjs',
                        'test_stage214_runtime_calibration.cjs',
                        'test_stage214_actor_parity.cjs',
                        'test_stage174_boss_aerial_waves.cjs',
                        'test_stage173_checkpoint_recovery.cjs',
                        'test_stage172_boss_elevation.cjs',
                        'test_stage171_boss_rules.cjs',
                        'test_stage170_elevated_robot_attachments.cjs',
                        'test_stage169_mobile_debris_visibility.cjs',
                        'test_stage168_brdf_stability.cjs',
                        'test_stage167_authored_boss_geometry.cjs',
                        'test_stage166_boss_visual_parity.cjs',
                        'test_stage165_nineteen_boss_skins.cjs',
                        'test_stage164_render_hit_contract.cjs',
                        'test_stage164_true_projectiles.cjs',
                        'test_stage163_endemic_ecology_fast.cjs',
                        'test_stage163_visual_meshes.cjs',
                        'test_stage163_airborne_height.cjs',
                        'test_stage162_ceiling_atriums.cjs',
                        'test_stage161_low_decks.cjs',
                        'test_stage157_through_lanes.cjs',
                        'test_stage155_all_access_bridges.cjs',
                        'test_stage154_annex_routes.cjs',
                        'test_stage154_city_geometry.cjs',
                        'test_stage153_public_routes.cjs',
                        'test_stage138_jetpack_energy.cjs',
                        'test_stage155_visibility_sample.cjs',
                        'test_stage132_phase_orb.cjs',
                        'test_stage135_landing_dust.cjs'):
            subprocess.run(['node','tests/'+current],cwd=ROOT,check=True)
        subprocess.run(['node','tests/test_stage189_chassis_routes.cjs'],cwd=ROOT,check=True,env={**os.environ,'ELITE':'1','SECONDS':'240'})
        subprocess.run(['node','tests/test_stage186_stair_traffic.cjs'],cwd=ROOT,check=True,env={**os.environ,'CROWD':'opposing'})
        # Per-date-scoped batches avoid the execution timeout of one huge
        # 100-map test while still exercising every map, including the finale.
        for a,b in ((1,20),(21,40),(41,60),(61,80),(81,90),(91,99),(100,100)):
            levels=','.join(map(str,range(a,b+1)))
            subprocess.run(['node','tests/test_stage136_real_jetpacks.cjs'],
                           cwd=ROOT,check=True,env={**os.environ,'LEVELS':levels})
    if shutil.which('node'):
        subprocess.run(['node', 'tests/test_stage176_final_pvp_spawns.cjs'], cwd=ROOT, check=True)
    if args.full_history and shutil.which('node'):
        subprocess.run(['node', 'tests/test_stage153_public_routes.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage153_exchange_city.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage150_hab_rooms_cover.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage151_visibility.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage150_hab_rooms_cover.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage148_spiral_city.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage139_jetpack_thrust.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage139_ceiling_audit.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage138_jetpack_energy.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage135_landing_dust.cjs'], cwd=ROOT, check=True)
        for lo,hi in ((1,20),(21,40),(41,60),(61,80),(81,100)):
            subprocess.run(['node', 'tests/test_stage136_real_jetpacks.cjs'], cwd=ROOT, check=True,
                           env={**os.environ, 'LEVELS': ','.join(map(str,range(lo,hi+1)))})
        for first,last in ((1,10),(11,30),(31,50),(51,70),(71,85),(86,100)):
            subprocess.run(['node', 'tests/test_stage134_ceiling_teleports.cjs'],
                           cwd=ROOT, check=True,
                           env={**os.environ,'LEVELS':','.join(map(str,range(first,last+1)))})
        subprocess.run(['node', 'tests/test_stage133_phase_real_collision.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage132_phase_orb.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage132_real_map_teleport.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage121_shared_effect_lifecycle.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage120_pvp_effect_parity.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage119_pulse_fx.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage117_preview_worlds.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage115_network_catalog.cjs'], cwd=ROOT, check=True)
        for first in range(1, 101, 25):
            subprocess.run(['node', 'tests/test_stage115_catalog_spawns.cjs'], cwd=ROOT, check=True, env={**os.environ, 'LEVELS': ','.join(map(str, range(first, first+25)))})
        subprocess.run(['node', 'tests/test_stage114_vertical_actors.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage113_dynamic_contacts_guidance.cjs'], cwd=ROOT, check=True)
        for a,b in ((1,20),(21,40),(41,60),(61,80),(81,100)):
            subprocess.run(['node','tests/test_stage113_real_guidance.cjs'], cwd=ROOT, check=True,
                           env={**__import__('os').environ,'LEVELS':','.join(map(str,range(a,b+1)))})
        subprocess.run(['node', 'tests/test_stage112_continuous_contacts.cjs'], cwd=ROOT, check=True)
        for a,b in ((1,20),(21,40),(41,60),(61,80),(81,100)):
            subprocess.run(['node','tests/test_stage112_real_continuous_contacts.cjs'], cwd=ROOT, check=True,
                           env={**__import__('os').environ,'LEVELS':','.join(map(str,range(a,b+1)))})
        subprocess.run(['node', 'tests/test_stage111_physical_navigation_intervals.cjs'], cwd=ROOT, check=True)
        for a,b in ((1,20),(21,40),(41,60),(61,80),(81,100)):
            subprocess.run(['node','tests/test_stage111_real_navigation_intervals.cjs'], cwd=ROOT, check=True,
                           env={**__import__('os').environ,'LEVELS':','.join(map(str,range(a,b+1)))})
        subprocess.run(['node', 'tests/test_stage110_low_metal_contacts.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage109_terrain_body.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage108_bridge_stair_entry.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage107_deck_edge_vertical.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage106_opaque_stair_faces.cjs'], cwd=ROOT, check=True)
        for a,b in ((1,10),(11,20),(21,30),(31,40),(41,50),
                    (51,60),(61,70),(71,80),(81,90),(91,100)):
            subprocess.run(['node','tests/test_stage106_real_stair_seals.cjs'],
                           cwd=ROOT,check=True,
                           env={**__import__('os').environ,'FIRST':str(a),'LAST':str(b)})
        subprocess.run(['node', 'tests/test_stage105_robot_headroom.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage105_render_mesh_bounds.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage104_debris_world_collisions.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_combat_physics.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_area_damage.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_robot_hit_geometry.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_third_person.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_world_solids.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage6_precision.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage7_contact_motion.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage8_enemy_cover.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage9_enemy_navigation.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage9_world_navigation.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage10_enemy_crowds.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage11_spawn_safety.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage12_stair_access.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage13_controls_upgrades.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage14_developer_flight.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage15_flying_robots.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage16_smooth_models.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage17_visual_effects.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage18_dash_distance.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage19_operator_pause_armor.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage20_keybindings_flight.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage21_support_balance.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage22_economy_balance.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tools/balance_audit.cjs', '--check'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage23_deep_balance.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tools/weapon_value_audit.cjs', '--check'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage24_end_to_end_balance.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage25_priority_flight_idle.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage25_mobile_controls.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage26_emp_barrier_keymap.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage27_growth_save_migration.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage28_repair_shield_hangar.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage29_hangar_categories.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage30_mobile_pause_settings.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage31_pending_reward_navigation.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage32_update_save_guard.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage33_mp1_lobby.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage34_mp2_peer.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage35_mp3_movement.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage36_mp4_combat.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage37_mp5_rounds.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage38_mp6_abilities.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage39_mp7_smoothing.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage40_mp8_recovery.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage41_mp9_signal_mobile.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage42_metered_config.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage43_mp10_traffic_repair.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage44_atomic_repair_barrier.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage45_muzzle_fx.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage46_fps_muzzle_mobile.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage47_pvp_hit_fx.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage48_all_modes_hit_reaction.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage49_mobile_flight_arsenal.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage50_balcony_worlds.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage51_connected_galleries.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage52_shaped_upper_arenas.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage53_alternative_stairs.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage54_physical_midlevel_terraces.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage55_roofed_guardhouses.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage56_walkable_roof_escapes.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage57_autonomous_roof_navigation.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage58_physical_roof_battlements.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage59_physical_passage_gates.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage60_full_world_physics_audit.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage61_distinct_landmarks_boss_scale.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage62_six_unique_walking_worlds.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage63_four_distinct_industrial_arena_routes.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage64_physical_balcony_identities.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage65_eight_tactical_ground_routes.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage66_elevated_tactical_routes.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage67_monumental_boss_flight_arena.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage68_eighty_secondary_combat_yards.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage69_twenty_boss_ground_approaches.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage70_eighty_physical_canopy_silhouettes.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage71_twenty_physical_boss_siege_forts.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage71_medium_quality_physical_siege.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage72_eighty_real_defensive_gatehouses.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage73_one_hundred_physical_sentinels.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage74_one_hundred_real_ground_bastions.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage75_one_hundred_real_wall_suspended_gantries.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage76_one_hundred_real_armoured_firing_ports.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage77_wall_cell_sphere_collisions.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage77_world_sweep_regression.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage78_multiplayer_projectile_volumes.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage79_true_circular_wall_collision.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage80_physical_boss_courts.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage81_physical_ordinary_courts.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage82_physical_relay_forts.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage83_extraction_courts.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage83_baseline_preservation.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage84_mission_geography.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage85_mission_operations.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage86_equipment_physics.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage87_physical_archive_plinths.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage88_canvas_vertical_equipment.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage88_world_equipment_vertical.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage89_canvas_enemy_equipment_routes.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage90_canvas_steep_shortcut.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage90_actual_terrain_routes.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage101_upper_physics.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage101_real_upper_routes.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage100_physical_portal_contact.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage100_precision_loot_contact.cjs'], cwd=ROOT, check=True)
        for a,b in ((1,20),(21,40),(41,60),(61,80),(81,100)):
            levels=','.join(map(str,range(a,b+1)))
            subprocess.run(['node','tests/test_stage100_real_physical_extraction.cjs'],
                           cwd=ROOT,check=True,env={**__import__('os').environ,'LEVELS':levels})
        subprocess.run(['node', 'tests/test_stage99_loot_world_physics.cjs'], cwd=ROOT, check=True)
        for a,b in ((1,20),(21,40),(41,60),(61,80),(81,100)):
            levels=','.join(map(str,range(a,b+1)))
            subprocess.run(['node','tests/test_stage99_actual_loot_world.cjs'],
                           cwd=ROOT,check=True,env={**__import__('os').environ,'LEVELS':levels})
        subprocess.run(['node', 'tests/test_stage98_signal_surge_operations.cjs'], cwd=ROOT, check=True)
        for levels in ('13,17,23,27','33,37,43,47','53,57,63,67',
                       '73,77,83,87','93,97'):
            subprocess.run(['node','tests/test_stage98_actual_signal_surge.cjs'],
                           cwd=ROOT,check=True,env={**__import__('os').environ,'LEVELS':levels})
        subprocess.run(['node', 'tests/test_stage97_two_phase_operations.cjs'], cwd=ROOT, check=True)
        for levels in ('12,16,22','26,32,36','42,46,52','56,62,66','72,76,82','86,92,96'):
            subprocess.run(['node','tests/test_stage97_actual_two_phase_missions.cjs'],
                           cwd=ROOT, check=True, env={**__import__('os').environ,'LEVELS':levels})
        subprocess.run(['node', 'tests/test_stage96_checkpoint_actor_recovery.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage95_spawn_hulls_and_intel.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage95_actual_spawn_safety.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage94_physical_hazard_cover.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage94_real_hazard_cover.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage93_physical_interaction_and_targets.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage93_real_mission_interactions.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_stage89_actual_npc_equipment_routes.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tools/continuous_campaign_audit.cjs'], cwd=ROOT, check=True)
        subprocess.run(['node', 'tests/test_world_scenes.cjs'], cwd=ROOT, check=True)
    if args.browser_tests:
        dense_env={**os.environ}
        for k in ('FPS','N','REVERSE','MIXED','EXPIRE','DIAGNOSTIC','FACTOR'):
            dense_env.pop(k,None)
        for cfg in ({'FPS':'60'}, {'FPS':'60','MIXED':'1'},
                    {'FPS':'120','MIXED':'1','REVERSE':'1'}, {'FPS':'60','EXPIRE':'1'}):
            subprocess.run([sys.executable,'tests/browser_stage196_dense_cross.py'],cwd=ROOT,check=True,
                           env={**dense_env,'N':'8',**cfg})
        for cfg in ({'FPS':'60','MIXED':'1'}, {'FPS':'120','MIXED':'1','REVERSE':'1'}, {'FPS':'60','EXPIRE':'1'}):
            subprocess.run([sys.executable,'tests/browser_stage197_recovery.py'],cwd=ROOT,check=True,
                           env={**dense_env,'N':'8',**cfg})
        for cfg in ({'N':'10','FPS':'60','MIXED':'1'}, {'N':'12','FPS':'60','MIXED':'1'},
                    {'N':'12','FPS':'120','MIXED':'1','REVERSE':'1'}, {'N':'12','FPS':'60','MIXED':'1','EXPIRE':'1'}):
            subprocess.run([sys.executable,'tests/browser_stage198_large_junction.py'],cwd=ROOT,check=True,
                           env={**dense_env,**cfg})
        for k in ('ARM_END','HALF_WIDTH','EXPECT_COMPACT','THREE_STREAMS','CLOSED_EXIT','DIRECT_MODE','EXPECT_CLEARANCE','TRACE_COUNTS','CHECK_CLEARANCE_LIFECYCLE'):
            dense_env.pop(k,None)
        for cfg in ({'N':'8','FPS':'60','MIXED':'1'}, {'N':'10','FPS':'60','MIXED':'1'},
                    {'N':'8','FPS':'120','MIXED':'1','REVERSE':'1'}, {'N':'8','FPS':'60','EXPIRE':'1'},
                    {'N':'12','FPS':'60','MIXED':'1','EXPECT_COMPACT':'1'},
                    {'N':'12','FPS':'120','MIXED':'1','REVERSE':'1','EXPECT_COMPACT':'1'},
                    {'N':'12','FPS':'60','MIXED':'1','EXPIRE':'1','EXPECT_COMPACT':'1'},
                    {'N':'8','FPS':'60','MIXED':'1','THREE_STREAMS':'1'},
                    {'N':'9','FPS':'120','MIXED':'1','REVERSE':'1','THREE_STREAMS':'1'},
                    {'N':'8','FPS':'60','MIXED':'1','THREE_STREAMS':'1','DIRECT_MODE':'1'},
                    {'N':'9','FPS':'120','MIXED':'1','REVERSE':'1','THREE_STREAMS':'1','DIRECT_MODE':'1'}):
            subprocess.run([sys.executable,'tests/browser_stage199_long_apron.py'],cwd=ROOT,check=True,
                           env={**dense_env,**cfg})
        for cfg in ({'N':'6','FPS':'60','MIXED':'1'},
                    {'N':'6','FPS':'120','MIXED':'1','REVERSE':'1','DIRECT_MODE':'1'},
                    {'N':'6','FPS':'60','MIXED':'1','EXPIRE':'1'}):
            subprocess.run([sys.executable,'tests/browser_stage202_turn_junction.py'],cwd=ROOT,check=True,
                           env={**dense_env,**cfg})
        command('tests/browser_stage203_nav_lifecycle.py')
        # Real campaign (no synthetic walls). Both standalone and modular builds.
        for cfg in ({'LEVEL':'99','SEED':'161803','FPS':'30','MODE':'normal'},
                    {'LEVEL':'100','SEED':'456789','FPS':'60','MODE':'tour','RESUME':'1'}):
            live_env={**os.environ}
            for k in ('DIAGNOSTIC','PROFILE','FILES','RESUME','SECONDS_SIM','MODE','LEVEL','SEED','FPS'):
                live_env.pop(k,None)
            subprocess.run([sys.executable,'tests/browser_stage203_live_campaign.py'],cwd=ROOT,check=True,env={**live_env,**cfg})
        for level in ('5','45','95','100'):
            subprocess.run([sys.executable,'tests/browser_stage204_air_campaign.py'],cwd=ROOT,check=True,env={**live_env,'LEVEL':level,'FPS':'60'})
        subprocess.run([sys.executable,'tests/browser_stage205_flow_and_air.py'],cwd=ROOT,check=True,env={**live_env,'LEVEL':'100','FPS':'60','SECONDS_SIM':'15','MASS':'1'})
        # Stage207: short real-wave campaign matrix, no modified actor geometry.
        for a,b in ((1,20),(21,40),(41,60),(61,80),(81,100)):
            env={**os.environ,'LEVELS':','.join(map(str,range(a,b+1))),'SECONDS_SIM':'4','FPS':'30','SEED':'314159'}
            for key in ('SOFTWARE_GL','MOBILE','STAGE_SOURCE_ROOT'): env.pop(key,None)
            subprocess.run([sys.executable,'tests/browser_stage207_campaign_matrix.py'],cwd=ROOT,check=True,env=env)
        # Stage208: isolate tactical and equipment scene lifetimes.
        command('tests/browser_stage208_tactical_lifecycle.py')
        for a,b in ((1,20),(21,40),(41,60),(61,80),(81,99)):
            env={**os.environ,'PREVIOUS':','.join(map(str,range(a,b+1)))}
            env.pop('DIAGNOSTIC',None);env.pop('STAGE_SOURCE_ROOT',None)
            subprocess.run([sys.executable,'tests/browser_stage208_sector_isolation.py'],cwd=ROOT,check=True,env=env)
        command('tests/browser_stage208_battle_styles.py')
        # Stage209: impact evidence, survival, all boss variants and real finale.
        env={**os.environ,'CASES':'long,evidence,survival,policy,variants,leviathan','FILES':'index.html,dev.html'}
        for key in ('BASELINE','DIAGNOSTIC','STAGE_SOURCE_ROOT'): env.pop(key,None)
        subprocess.run([sys.executable,'tests/browser_stage209_damage_survival.py'],cwd=ROOT,check=True,env=env)
        # Stage210: original observation time, lost cover and simultaneous wounded actors.
        subprocess.run([sys.executable,'tests/browser_stage210_response_audit.py'],cwd=ROOT,check=True,env={**env,'CASES':'freshness,shelter,legacy,mass,distant-species'})
        # Stage211: exact aimed hull, bounded evasive movement and recovery.
        subprocess.run([sys.executable,'tests/browser_stage211_aim_dodge.py'],cwd=ROOT,check=True,env={**env,'CASES':'gating,aim-species,tracking,variants-aim,leviathan-aim,accessory,budget,mid-retreat'})
        # Stage212: live boss HUD lifetime and tactical map on every level.
        for form,mobile in (('index.html',False),('dev.html',True)):
            for a,b in ((1,25),(26,50),(51,75),(76,100)):
                env={**os.environ,'FORM':form,'LEVELS':','.join(map(str,range(a,b+1)))}
                env.pop('MOBILE',None)
                if mobile:env['MOBILE']='1'
                subprocess.run([sys.executable,'tests/browser_stage212_sector_map.py'],cwd=ROOT,check=True,env=env)
        command('tests/browser_stage212_input_modes.py')
        command('tests/browser_stage213_map_keys.py')
        for fps in ('30','60','120'):
            for reverse in (False,True):
                env={**os.environ,'FPS':fps};env.pop('REVERSE',None);env.pop('DIAGNOSTIC',None)
                if reverse:env['REVERSE']='1'
                subprocess.run([sys.executable,'tests/browser_stage194_arrival_relief.py'],cwd=ROOT,check=True,env=env)
        command('tests/browser_stage193_intersection.py')
        command('tests/browser_stage191_group_traffic.py')
        command('tests/browser_stage189_traffic.py')
        command('tests/browser_stage188_bounded_retries.py')
        command('tests/browser_stage187_safe_arrival.py')
        command('tests/browser_stage186_long_routes.py')
        command('tests/browser_stage184_city_navigation.py')
        command('tests/browser_stage185_fair_city_navigation.py')
        command('tests/browser_stage183_navigation.py')
        command('tests/browser_stage182_collision.py')
        command('tests/browser_stage181_specialist_ai.py')
        command('tests/browser_stage180_boss_phases.py')
        command('tests/browser_stage179_commander_tactics.py')
        command('tests/browser_stage178_cover_squads.py')
        command('tests/browser_stage177_tactical_intelligence.py')
        command('tests/browser_stage176_final_pvp_category.py')
        for current in ('browser_stage214_economy_candidate.py',
                        'browser_stage214_settlement_audit.py',
                        'browser_stage214_mission_flow.py',
                        'browser_stage214_fire_calibration.py',
                        'browser_stage214_backup_and_timing.py',
                        'browser_stage215_jetpack_prices.py',
                        'browser_stage174_boss_aircraft.py',
                        'browser_stage173_checkpoint_recovery.py',
                        'browser_stage172_boss_elevation.py',
                        'browser_stage171_streamed_guards.py',
                        'browser_stage171_boss_encounters.py',
                        'browser_stage170_deck_robot_attachments.py',
                        'browser_stage167_boss_gallery.py',
             'browser_stage167_small_screen_bosses.py',
             'browser_stage164_endemic_smoke.py',
             'browser_stage164_tactical_posts.py',
             'browser_stage162_high_atriums.py',
             'browser_stage162_save_upgrade.py',
             'browser_stage162_tactical_posts.py',
                        'browser_stage160_boss_spawn_recovery.py',
                        'browser_stage160_dormant_sentries.py',
                        'browser_stage158_combat_stress.py',
                        'browser_stage137_pvp_jetpack_isolation.py'):
            command('tests/'+current)
    if args.browser_tests and args.full_history:
        command('tests/browser_stage139_jetpack_thrust.py')
        command('tests/browser_stage138_jetpack_energy.py')
        command('tests/browser_stage137_pvp_jetpack_isolation.py')
        command('tests/browser_stage136_jetpacks.py')
        command('tests/browser_stage134_ceiling_teleports.py')
        command('tests/browser_stage133_phase_decks.py')
        command('tests/browser_stage132_phase_orb.py')
        command('tests/test_stage129_chat_keyboard_restore.py')
        command('tests/test_stage128_shared_chat_scroll.py')
        command('tests/test_stage127_chat_touch_scroll.py')
        command('tests/test_stage126_chat_composer_keyboard.py')
        command('tests/test_stage125_chat_keyboard_layout.py')
        command('tests/test_stage122_chat_browser.py')
        command('tests/browser_stage103_ground_chassis.py')
        command('tests/browser_stage110_low_metal.py')
        command('tests/browser_stage109_terrain_edges.py')
        command('tests/browser_stage108_bridge_stair_transitions.py')
        command('tests/browser_stage107_deck_edges.py')
        command('tests/browser_stage106_stair_occlusion.py')
        command('tests/browser_stage105_robot_headroom.py')
        command('tests/browser_stage101_upper_navigation.py')
        command('tests/browser_smoke.py')
        command('tests/browser_stage117_map_preview.py')
        command('tests/browser_stage116_map_families.py')
        command('tests/browser_stage115_menus_catalog.py')
        command('tests/browser_stage153_exchange_city.py')
        command('tests/browser_stage153_save_migration.py')
        command('tests/browser_stage151_mobile_culling.py')
        command('tests/browser_stage150_hab_rooms.py')
        command('tests/browser_stage150_ground_boss_cover.py')
        command('tests/browser_stage150_save_migration.py')
        command('tests/browser_stage115_all_menu_actions.py')
        command('tests/browser_stage114_save_recovery.py')
        command('tests/browser_stage113_dynamic_guidance.py')
        command('tests/browser_stage112_continuous_contacts.py')
        command('tests/browser_stage85_mission_routes.py')
        command('tests/browser_stage87_archive_plinths.py')
        command('tests/browser_stage88_canvas_vertical_equipment.py')
        command('tests/browser_stage89_canvas_robot_routes.py')
        command('tests/browser_stage92_physical_guidance.py')
        command('tests/browser_stage93_physical_mission_contacts.py')
        command('tests/browser_stage96_checkpoint_physics.py')
        command('tests/browser_stage100_physical_extraction.py')
        command('tests/browser_stage99_physical_loot.py')
        command('tests/browser_stage98_signal_surge.py')
        command('tests/browser_stage97_two_phase_operations.py')
        command('tests/browser_stage95_physical_spawn_target.py')
        command('tests/browser_stage94_physical_hazard_cover.py')
        command('tests/browser_stage1.py')
        command('tests/browser_stage2.py')
        command('tests/browser_stage3.py')
        command('tests/browser_stage4.py')
        command('tests/browser_stage5.py')
        command('tests/browser_stage6.py')
        command('tests/browser_stage7.py')
        command('tests/browser_stage8.py')
        command('tests/browser_stage9.py')
        command('tests/browser_stage10.py')
        command('tests/browser_stage11.py')
        command('tests/browser_stage12.py')
        command('tests/browser_stage13.py')
        command('tests/browser_stage14.py')
        command('tests/browser_stage15.py')
        command('tests/browser_stage48.py')
    # Stage175 reports describe the old economy and are retained as history.
    # Stage214 configuration parity tests above verify the current tables.
    files = included()
    make_sums(files)
    make_zip(args.output.resolve(), files)


if __name__ == '__main__':
    try:
        main()
    except (OSError, RuntimeError, subprocess.CalledProcessError) as exc:
        print(f'PACKAGE ERROR: {exc}', file=sys.stderr)
        sys.exit(1)
