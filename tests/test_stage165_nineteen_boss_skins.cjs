'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),path=require('node:path');
const R=path.resolve(__dirname,'..'),src=f=>fs.readFileSync(path.join(R,'src',f),'utf8');
const gl={ARRAY_BUFFER:34962,STATIC_DRAW:35044,createBuffer:()=>({}),bindBuffer:(_,b)=>{gl.current=b},
 bufferData:(_,data)=>{gl.current.data=data},uniform1f:()=>{},uniform3fv:()=>{}};
const c={Math,Number,Array,Float32Array,Map,Set,gl,glReady:false,TAU:Math.PI*2,
 clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),save:{settings:{quality:2}},touchOnly:false};
vm.createContext(c);
const enemy=src('12-arsenal-and-game.js'),anchor='function enemyBehaviorRole(type){return ENDEMIC_GROUND[type]?.role||type;}';
vm.runInContext(enemy.slice(enemy.indexOf('const enemies='),enemy.indexOf(anchor)+anchor.length),c);
vm.runInContext(src('02-geometry.js').split('const ID=')[0],c);
for(const f of ['07-robot-foundry-core.js','08-robot-foundry-rigs.js','09-robot-foundry-artifacts.js'])vm.runInContext(src(f),c);
const get=x=>vm.runInContext(x,c);
let tests=0;const check=(ok,msg)=>{assert.ok(ok,msg);tests++};
check(get('BOSS_SKINS.length')===19,'19 unique level skins');
const hashes=new Set(),palette=new Set(),fullVertexCounts=[];
for(let i=0;i<19;i++){
 const spec=get(`BOSS_SKINS[${i}]`);
 check(spec.base.length===3&&spec.mark.length===3,'RGB palette '+i);
 check([...spec.base,...spec.mark].every(v=>v>=0&&v<=1),'valid pigment '+i);
 palette.add(spec.base.map(v=>v.toFixed(3)).join('/'));
 const full=get(`buildBossSignature(${i},false)`),lite=get(`buildBossSignature(${i},true)`);
 check(full.n>lite.n,'high detail richer than lite '+i);
 for(const [mesh,label] of [[full,'full'],[lite,'lite']]){
  const arr=mesh?.b?.data;check(arr instanceof Float32Array&&arr.length===mesh.n*10&&mesh.n%3===0,`${i} ${label} GPU geometry`);
  check(arr.every(Number.isFinite),`${i} ${label} finite geometry`);
  let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let k=0;k<arr.length;k+=10)for(let j=0;j<3;j++){
   lo[j]=Math.min(lo[j],arr[k+j]);hi[j]=Math.max(hi[j],arr[k+j]);
  }
  check(lo[0]>-1.3&&hi[0]<1.3&&lo[1]>0.85&&hi[1]<3.0&&lo[2]>-.8&&hi[2]<1.05,`${i} ${label} plausible bounds`);
  if(label==='full'){
   hashes.add(crypto.createHash('sha256').update(Buffer.from(arr.buffer)).digest('hex'));
   fullVertexCounts.push(mesh.n);
  }
 }
 check(get(`bossSkinIndex({boss:true,bossSkin:${i}},100)`)===i,'restored new checkpoint skin '+i);
 check(get(`bossSkinIndex({boss:true},${5*(i+1)})`)===i,'upgrade old checkpoint skin '+i);
}
check(hashes.size===19,'all 19 unique complete 3D decals');
check(palette.size===19,'19 different colors');
check(get(`bossSkinIndex({boss:true,megaMinion:true,variant:3,legacyName:'ХРОНО-СТРАЖ'},100)`)===3,'final old chrono');
check(get(`bossSkinIndex({boss:true,megaMinion:true,variant:4,legacyName:'ПРОТОКОЛЬНЫЙ ТИТАН'},100)`)===11,'final old titan');
check(get('bossSkinIndex({boss:true,megaBoss:true},100)')===-1,'Leviathan unmodified');
check(get('bossSkinIndex({boss:false},55)')===-1,'regular enemy unmodified');
check(src('01-webgl-shaders.js').includes('uBossStyle>=0.'),'texture style per boss in GPU shader');
check(src('01-webgl-shaders.js').includes('vLocal.x+.23*vLocal.z'),'texture stable in local space');
check(src('11-fallback-render.js').includes('drawFallbackBossSignature(ctx,e)'),'fallback paint applied');
check(src('13-enemy-navigation-spawn.js').includes('bossSkin:boss?Math.max'),'new spawns assign skins');
console.log(JSON.stringify({build:165,checks:tests,uniqueBosses:hashes.size,palettes:palette.size,fullVertices:{min:Math.min(...fullVertexCounts),max:Math.max(...fullVertexCounts)},checkpointLegacy:true,leviathanUnmodified:true}));
// Exercise the REAL Stage165 renderer, not only isolated mesh constructors.
// The sample draw stub records the actual selected 3D buffers and uniforms.
c.floorHeight=()=>0;
c.geom={cube:{tag:'cube'},orb:{tag:'orb'},ring:{tag:'ring'},cylinder:{tag:'cylinder'}};
c.u={uMatOverride:1,uRobotDamage:2,uBossStyle:3,uBossAccent:4};
c.game={sector:5,t:2};c.draws=[];c.draw=(mesh)=>{c.draws.push(mesh)};
get('initRobotFoundry()');
for(let i=0;i<19;i++)for(const dist of [3,27]){
 c.game.sector=(i+1)*5;c.draws=[];
 const e={x:0,z:0,id:i+1,boss:true,type:'boss',bossSkin:i,radius:1.03,
  hp:1000,maxhp:1000,protection:800,maxProtection:800,spawn:1,
  robotYaw:0,robotEyeYaw:0,robotCycle:0,robotMotion:0,
  attack:1,color:[1,.4,.3],flash:0,feetY:0,dead:false,stun:0};
 get('drawEnemyModel')(e,c.game,{x:dist,z:0});
 const mesh=get(`((${dist}<20)?bossSignatures:bossSignaturesLite)[${i}]`);
 check(c.draws.includes(mesh),`real renderer draws correct ${dist<20?'full':'lite'} signature ${i}`);
 const wrong=get(`((${dist}<20)?bossSignatures:bossSignaturesLite)[${(i+1)%19}]`);
 check(!c.draws.includes(wrong),`real renderer never draws next skin ${i}`);
}
c.draws=[];
get('drawEnemyModel')({x:0,z:0,id:222,boss:true,megaBoss:true,dead:false,
 feetY:14,robotYaw:0,hp:9000,maxhp:9000,flash:0},c.game,{x:12,z:0});
check(c.draws.includes(get('finalLeviathanMesh')),'Leviathan actual renderer still selects unique mesh');
check(!c.draws.some(mesh=>get('bossSignatures').includes(mesh)),'Leviathan never gets ordinary boss decals');
console.log(JSON.stringify({build:165,rendererChecks:78,fullBossModels:19,liteBossModels:19,leviathanMesh:true}));
