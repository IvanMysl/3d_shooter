'use strict';
// Independent audit of the exact Stage164 renderer branch and precision ray-hit
// proxy. Previous Stage163 tests validated isolated meshes but DID NOT test
// whether the scene renderer attached an obsolete generic drone rig afterward.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const R=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(R,'src',f),'utf8');
const c={Math,Number,Array,Map,Set,Float32Array,console,
 clamp:(v,a,b)=>Math.max(a,Math.min(v,b)),floorHeight:()=>0,
 enemyBehaviorRole:t=>t,save:{settings:{quality:2}},touchOnly:false,
 gl:{uniform1f:()=>{}},u:{uMatOverride:1,uRobotDamage:2},RF:{dark:[.1,.1,.1]},
 geom:{orb:{tag:'muzzle-orb'},ring:{tag:'ring'},cube:{tag:'cube'}},
 game:{t:1.4},drawCalls:[]};
const defs=read('12-arsenal-and-game.js'),f='function enemyBehaviorRole(type){return ENDEMIC_GROUND[type]?.role||type;}';
vm.createContext(c);vm.runInContext(defs.slice(defs.indexOf('const enemies='),defs.indexOf(f)+f.length),c);
const hit=read('14-combat-raycast.js');
vm.runInContext(hit.slice(hit.indexOf('function robotAccessoryVolumes('),hit.indexOf('function robotAccessoryRay(')),c);
const art=read('09-robot-foundry-artifacts.js');
// The Stage164 isolated renderer fixture predates Stage165's visual-only boss helper.
c.bossSkinIndex=()=>-1;c.BOSS_SKINS=[];
vm.runInContext(art.slice(art.indexOf('function drawEnemyModel(')),c);
c.draw=(mesh,...args)=>{c.drawCalls.push({mesh, args})};
c.robotFoundry={drone:{body:{tag:'obsolete-core'},bodyLite:{tag:'obsolete-core-lite'},
 thruster:{tag:'obsolete-thruster'},muzzle:{tag:'obsolete-muzzle'},
 damage:{tag:'obsolete-damage'},reactor:{tag:'obsolete-reactor'}},
 shooter:{body:{tag:'base-ground'},bodyLite:{tag:'base-ground-lite'}}};
c.airRobotVariants={};c.airRobotVariantsLite={};c.endemicGroundMeshes={};
c.finalLeviathanMesh={tag:'leviathan'};
let count=0;const check=(v,m)=>{assert.ok(v,m);count++};
for(const type of vm.runInContext('Object.keys(ENDEMIC_AIR)',c)){
 const spec=vm.runInContext('ENDEMIC_AIR['+JSON.stringify(type)+']',c);
 const model={tag:'unique:'+type},lite={tag:'lite:'+type};
 c.airRobotVariants[type]=model;c.airRobotVariantsLite[type]=lite;
 for(const mobile of [false,true])for(const dist of [2,27]){
  c.drawCalls=[];c.touchOnly=mobile;
  const e={type,airborne:true,x:0,z:0,feetY:6,dead:false,id:11,radius:spec.radius,
   color:spec.color,hp:spec.hp*.30,maxhp:spec.hp,attack:.12,attackPulse:.15,
   flash:0,robotCycle:1,robotYaw:0,elite:true,spawn:1,robotMotion:.3};
  const p={x:dist,z:0};
  vm.runInContext('drawEnemyModel',c)(e,{t:1.4},p);
  const tags=c.drawCalls.map(x=>x.mesh?.tag);
  check(tags.includes((mobile?dist>=8:dist>=18)?'lite:'+type:'unique:'+type),'proper full/LOD '+type);
  check(!tags.some(x=>x?.startsWith('obsolete-')),'no duplicate drone parts '+type);
  check(!tags.includes('base-ground'),'not a humanoid '+type);
  if(!mobile&&dist<18)check(tags.includes('muzzle-orb'),'species muzzle '+type);
 }
 const e={type,airborne:true,radius:spec.radius};
 const volumes=vm.runInContext('robotAccessoryVolumes',c)(e);
 check(volumes.length===3,'three specialized hit proxies '+type);
 check(volumes.filter(v=>v.part==='wing').length===2,'pair of real wings '+type);
 check(volumes.every(v=>[v.x,v.y,v.z,v.rx,v.ry,v.rz].every(Number.isFinite)),'finite hit proxies '+type);
 const maxExtent=Math.max(...volumes.map(v=>Math.abs(v.x)+v.rx));
 check(maxExtent>=spec.radius/.51*1.01,'wing span approximated '+type);
}
// A legacy, non-endemic drone must still retain its old procedural thrusters.
c.drawCalls=[];c.touchOnly=false;
vm.runInContext('drawEnemyModel',c)({type:'drone',airborne:true,x:0,z:0,feetY:3,dead:false,
 id:77,radius:.48,color:[.2,.8,1],hp:94,maxhp:94,robotCycle:0,flash:0,
 robotMotion:0,robotYaw:0,attack:1,spawn:1},{t:2},{x:3,z:0});
check(c.drawCalls.some(v=>v.mesh?.tag==='obsolete-thruster'),'legacy drone appearance unchanged');
console.log(JSON.stringify({build:164,checks:count,airframes:8,legacyDrone:true}));
