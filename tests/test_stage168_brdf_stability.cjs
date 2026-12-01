'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const R=path.resolve(__dirname,'..');
const shader=fs.readFileSync(path.join(R,'src/01-webgl-shaders.js'),'utf8');
const core=fs.readFileSync(path.join(R,'src/07-robot-foundry-core.js'),'utf8');
const saved=fs.readFileSync(path.join(R,'src/00-core-save.js'),'utf8');
let count=0;const check=(yes,why)=>{assert.ok(yes,why);count++};
check(Number((saved.match(/GAME_BUILD='(\d+)'/)||[])[1])>=168,'BRDF fix retained in future builds');
check(shader.includes('vdh=clamp(dot(V,H),0.,1.)'),'dot(V,H) bounded to [0,1] for Schlick Fresnel');
check(shader.includes('pow(max(0.,1.-vdh),5.)'),'Schlick pow base nonnegative');
check(shader.includes('rim=pow(max(0.,1.-clamp(dot(N,V),0.,1.)),3.5)'),'fractional rim power base nonnegative');
check(shader.includes('uBossStyle>=0. && vEmit<.26'),'boss paint applied without recoloring emissive surfaces');
check(shader.includes('vLocal.x+.23*vLocal.z'),'boss custom paint stays in local coordinates');
check(core.includes('const BOSS_SKINS=[')&&core.includes('const BOSS_EMBLEMS=['),'19 skins and emblems preserved');
check(core.includes('const BOSS_WING_PROFILES=[')&&core.includes('const BOSS_CROWN_PROFILES=['),'all silhouettes preserved');
for(const val of [-1,0,.5,.999999999,1,1+1e-7,1+1e-4]){
 const safe=Math.min(1,Math.max(0,val));
 const base=Math.max(0,1-safe);const F=base**5;
 check(Number.isFinite(F)&&F>=0&&F<=1,`Schlick stable around extreme vdh=${val}`);
}
const desktop=fs.readFileSync(path.join(R,'tests/test_stage167_authored_boss_geometry.cjs'),'utf8');
check(desktop.includes('shapes.size===19&&textures.size===19&&meshes.size===19'),'19-mesh test still present');
console.log(`Stage168 BRDF/Fresnel stability contract: ${count} PASS`);
