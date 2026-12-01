'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../src/17f-tactical-specialists.js'),'utf8');
const root=path.join(__dirname,'../src');
let checks=0,routeChecks=0,occupancy=0,pass=true;
const check=(v,msg)=>{assert.ok(v,msg);checks++;};
const g={t:20,p:{x:16,z:12,feetY:0},enemies:[]};
const env={console,Math,Number,game:g,tacticalTarget:e=>Number.isFinite(e.aiKnownAt)&&g.t-e.aiKnownAt<7.5?{x:e.aiKnownX,z:e.aiKnownZ,feetY:e.aiKnownY}:null,
 tacticalMedicNeedsSupport:e=>e.type==='medic'&&g.enemies.some(a=>a!==e&&!a.dead&&a.hp/a.maxhp<.7),
 tacticalCommandGoalLegal:(e,x,z)=>{routeChecks++;occupancy++;return pass&&x>=1&&x<=40&&z>=1&&z<=40&&
   !g.enemies.some(a=>a!==e&&!a.dead&&Math.hypot(a.x-x,a.z-z)<1.0);}};
vm.createContext(env);vm.runInContext(source,env);
const basic=['scout','shooter','brute','sniper','charger','medic','warden','artillery','raider'];
const endemic=['dockrat','riveter','rammer','forgeguard','railstalker','sapper','bastion','vaultkeeper','voidrunner','eclipseguard'];
const airborne=['drone','skyhunter','skyguard','stormray','kestrel','cinderwing','aegisfly','prismray','sickle','mantaray','zenith','nightjar'];
check(basic.length+endemic.length+airborne.length===31,'all species enumerated');
for(const type of [...basic,...endemic,...airborne]){
 const profile=env.tacticalSpeciesProfile({type});
 check(Array.isArray(profile)&&profile.length===3,`${type}: individual profile`);
 check(profile.every((v,i)=>i===0?typeof v==='string':Number.isFinite(v)&&v>=0),`${type}: finite parameters`);
 if(airborne.includes(type)){
  const band=env.tacticalAirBand({type});
  check(band.near>=2.5&&band.far>band.near+1.0&&band.far<=11.0,`${type}: sensible 3D pursuit band`);
 }else check(profile[0]!=='air',`${type}: ground profile not airborne`);
}
const bot=(type,id=1)=>({type,id,x:10,z:12,feetY:0,radius:.48,orbit:1,aiEnabled:true,aiVisible:true,
 aiKnownX:16,aiKnownZ:12,aiKnownY:0,aiKnownAt:g.t,aiTactic:'hold',hp:100,maxhp:100,
 attack:2,damage:14,speed:1.1,dead:false});
for(const type of [...basic,...endemic]){
 const e=bot(type);g.enemies=[e];e.aiSpeciesNext=0;pass=true;g.t+=1;e.aiKnownAt=g.t;
 const result=env.tacticalSpeciesHeading(e,g.t);
 if(['scout','shooter','sniper','charger','warden','artillery','raider','dockrat','riveter','rammer','forgeguard','railstalker','sapper','vaultkeeper','voidrunner','eclipseguard'].includes(type)){
  // Very low-risk specialists may simply hold their position depending on their role.
  check(result===null||result.target.aiMemory===true,`${type}: only a verified tactical goal`);
  if(result){
   check(Math.hypot(result.target.x-e.x,result.target.z-e.z)<3.5,`${type}: bounded local step`);
   check(Math.abs(Math.hypot(result.heading.dx,result.heading.dz)-1)<1e-9,`${type}: normalised`);
  }
 }else check(result===null,`${type}: support and heavy profiles preserve primary roles`);
 check(e.damage===14&&e.speed===1.1&&e.hp===100&&e.attack===2,`${type}: no hidden combat buffs`);
 e.aiVisible=false;
 check(env.tacticalSpeciesHeading(e,g.t)===null,`${type}: hidden player cannot guide manoeuvre`);
 check(!Number.isFinite(e.aiSpeciesGoalX),`${type}: lost LOS invalidates reserved goal`);
}
// A live goal is reused without costly path probes, and a global cap prevents
// a crowded phone scene running dozens of path searches in one frame.
g.t+=2;const solo=bot('sniper');solo.aiKnownAt=g.t;g.enemies=[solo];
const first=env.tacticalSpeciesHeading(solo,g.t);
check(!!first,'sniper searches for a physically reachable retreat');
const previous=routeChecks;
check(!!env.tacticalSpeciesHeading(solo,g.t+.1)&&routeChecks===previous,
 'reserved goal reused without physical replanning');
solo.aiVisible=false;
check(env.tacticalSpeciesHeading(solo,g.t+.11)===null,'lost sight cancels retreat');
pass=false;g.t+=2;const blocked=bot('sniper');blocked.aiKnownAt=g.t;g.enemies=[blocked];
check(env.tacticalSpeciesHeading(blocked,g.t)===null,'blocked world cannot invent a retreat');
pass=true;g.t+=2;const bots=[];g.enemies=bots;
for(let i=0;i<30;i++){
 const e=bot('sniper',i+100);e.x=10+(i%6)*.15;e.aiKnownAt=g.t;bots.push(e);
}
for(const e of bots)env.tacticalSpeciesHeading(e,g.t);
check(vm.runInContext('tacticalSpeciesScans',env)===2,'hard cap of two species searches per 500ms');
g.t+=2;
const heavy=bot('brute',301),support=bot('medic',302),far=bot('sniper',303);
far.aiKnownX=39;far.aiKnownAt=g.t;
for(const e of [heavy,support,far])e.aiKnownAt=g.t;
g.enemies=[heavy,support,far];
const beforeIdleScans=vm.runInContext('tacticalSpeciesScans',env);
for(const e of g.enemies)env.tacticalSpeciesHeading(e,g.t);
check(vm.runInContext('tacticalSpeciesScans',env)===beforeIdleScans,
 'heavy/support/out-of-range specialists do not waste mobile search budget');
const active=bot('sniper',304);active.aiKnownAt=g.t;g.enemies=[active];
check(!!env.tacticalSpeciesHeading(active,g.t),'eligible specialist still receives free search slot');
check(vm.runInContext('tacticalSpeciesScans',env)===1,
 'exactly one actual route search consumes exactly one slot');
check(routeChecks>0&&occupancy>0,'physical legal-goal checks exercised');
let collidePostStep=true;
env.enemyMove=(e,dx,dz)=>{e.x+=dx;e.z+=dz;};
env.worldSolidBodyCollision=()=>collidePostStep;
env.enemyBodyRadius=()=>.25;env.enemyBodyHeight=()=>2;
const rollback=bot('raider');rollback.aiSpeciesGoalX=12;rollback.aiSpeciesGoalZ=12;
const prevX=rollback.x,prevZ=rollback.z;
check(env.tacticalSpeciesMove(rollback,.22,.11,.24)===false,'unsafe corner step rolls back');
check(rollback.x===prevX&&rollback.z===prevZ,'rollback preserves physical position');
check(rollback.aiSpeciesGoalX===null&&rollback.aiSpeciesNext>g.t,'replan deferred after collision');
collidePostStep=false;
check(env.tacticalSpeciesMove(rollback,.22,.11,.24)===true,'free corridor advances normally');
check(rollback.x>prevX&&rollback.z>prevZ,'safe step is retained');
const safe=source.replace(/\/\/[^\n]*/g,'');
check(!/damagePlayer\(|\.damage\s*\*=|\.speed\s*\*=|save\.credits|Math\.random\(|moveEntity\(/.test(safe),
 'specialists cannot increase damage, speed, money or teleport');
console.log('STAGE181 SPECIES AI:',checks,'PASS;',routeChecks,'physical legal-route checks');
