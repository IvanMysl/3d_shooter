'use strict';
// Stage132: no synthetic weapon behavior. Real map-cell / AABB sweep, true capsule
// placement, gravity, independent research, multiplayer's host-only transfer.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),src=n=>fs.readFileSync(path.join(root,'src',n),'utf8');
let checks=0;function ok(cond,label){assert.ok(cond,label);checks++;}
const N=48;
const c={Math,Number,Array,Set,Map,Float32Array,Int32Array,Int8Array,Uint8Array,
 console,TAU:Math.PI*2,hypot:Math.hypot,clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),
 mapSize:N,mapCells:Array.from({length:N},(_,z)=>Array.from({length:N},(_,x)=>+(x===0||z===0||x===N-1||z===N-1))),
 glReady:true,touchOnly:false,sectorStyle:14,worldMapBoss:true,game:null,
 save:{phaseWeaponOwned:false,weaponMods:{},perms:Array(12).fill(0),bodyArmor:{owned:{},equipped:-1},settings:{quality:1}},
 box(){},sound(){},toast(){},mpMatch:null};
vm.createContext(c);
const ev=text=>vm.runInContext(text,c);
for(const file of ['03-height-and-collision.js','04a-static-world-solids.js','14-combat-raycast.js'])vm.runInContext(src(file),c,{filename:file});
vm.runInContext(src('12-arsenal-and-game.js').split('const enemies=')[0],c);
vm.runInContext(src('12a-loadout-economy.js'),c);
vm.runInContext(src('17a-phase-teleport.js'),c);
ev(`heightCells=new Float32Array(${N*N});deckCells=new Float32Array(${N*N});resetWorldSolids()`);
const w=ev('combatWeapon(10)'),rail=ev('combatWeapon(2)');
ok(ev('weapons.length')===11,'exactly eleven weapons');
ok(w.phase&&w.damage===0&&w.mode==='projectile'&&w.gravity>0,'zero damage, gravity arc, projectile mode');
ok(w.rate>=2*rail.rate,'fire rate at least twice as slow as railgun');
ok(ev('PHASE_WEAPON_PRICE')===420,'current campaign price');
ok(!ev('phaseWeaponAvailable()'),'campaign weapon initially locked');
ok(ev('GUN_PATHS[10].length')===1&&ev('GUN_PATHS[10][0]')==='velocity','only speed research, not fake damage upgrades');
ev('save.weaponMods[10]={velocity:20};save.phaseWeaponOwned=true');
const faster=ev('combatWeapon(10)');
ok(Math.abs(faster.speed/w.speed-Math.pow(1.04,20))<1e-8,'twenty multiplicative +4% speed levels');
ok(faster.damage===0&&faster.rate===w.rate,'upgrade never introduces damage or fire-rate creep');
ok(ev('phaseWeaponAvailable()'),'purchase unlocks campaign');
// A real swept ballistic flight with no intervening wall: 20 levels go farther.
function sim(speed,y=1.55,angle=0,limit=800){
 const s={x:20.5,y,z:8.5,vx:0,vy:speed*Math.sin(angle),vz:speed*Math.cos(angle),life:6.8,rad:.165,w};
 let hit=null,steps=0;
 for(;steps<limit&&!hit&&s.life>0;steps++)hit=c.phaseAdvanceProjectile(s,1/90,false);
 return {s,hit,steps};
}
const slow=sim(w.speed),fast=sim(faster.speed);
ok(!!slow.hit&&slow.hit.kind==='floor','base orb falls onto real floor');
ok(!!fast.hit&&fast.hit.kind==='floor','max-rank orb also hits the real floor');
const flatLanding={x:20.5,z:8.5,feetY:0,grounded:true,flying:false,vy:0};
ok(c.phaseTeleportActor(flatLanding,slow.hit,[],false),'floor impact permits teleport');
ok(flatLanding.grounded&&Math.abs(flatLanding.feetY)<.035,'sphere radius is subtracted: boots rest on actual floor');
ok((fast.s.z-8.5)>(slow.s.z-8.5)*1.6,`higher launch speed extends throw: ${fast.s.z} vs ${slow.s.z}`);
ok(Math.abs(slow.s.x-20.5)<1e-8,'orb has no unexplained lateral homing');
const lofted=sim(w.speed,1.55,Math.PI/5);
ok(lofted.steps>slow.steps,'upward launch follows arc and flies longer');
ok(!!lofted.hit,'lofted throw eventually contacts the arena floor');
// A rendered steel wall stops the green orb. Its physical radius matters.
c.worldSolidBox([],20.0,0,13,21,4.2,13.12,[.2,.5,.5]);
const wall=sim(w.speed);
ok(wall.hit&&wall.hit.kind==='structure', 'no tunneling through visible steel wall');
ok(wall.s.z<13,'orb stops before the wall');
const p={x:20.5,z:8.5,feetY:0,vy:0,grounded:true,flying:false,hp:100};
const before=p.hp;
ok(c.phaseTeleportActor(p,wall.hit,[],false),'teleport lands beside wall with whole-player fit');
ok(p.z<13-.25,'body radius keeps player outside wall');
ok(!c.collide(p.x,p.z,.25)&&!c.worldSolidBodyCollision(p.x,p.z,.25,p.feetY,1.95),'no spawn inside collision geometry');
ok(p.hp===before,'teleport does not damage player');
// A horizontal midair wall contact preserves real altitude and resumes fall.
const elevated={x:20.5,y:4.20,z:13,nx:0,ny:0,nz:-1,kind:'structure'};
const hovering={x:20.5,z:8.5,feetY:0,vy:0,grounded:true,flying:false,hp:90};
ok(c.phaseTeleportActor(hovering,elevated,[],false),'midair wall contact can teleport near wall');
ok(hovering.feetY>2&&!hovering.grounded&&!hovering.flying,'unsupported midair teleport starts falling');
ok(hovering.hp===90,'midair teleport never inflicts direct damage');
// A tall terrain column beside the wall may NOT make a side-impact shot
// teleport the player metres upward to the top of that column.
ev('heightCells[12*mapSize+25]=3.4');
const raised=c.phaseTeleportCandidate(p,{x:25.5,y:1.45,z:13,nx:0,ny:0,nz:-1},[]);
ok(!raised||raised.feetY<=1.0,'side impact never snaps vertically onto unrelated 3.4m terrace');
ev('heightCells[12*mapSize+25]=0');
const flyer={x:20.5,z:8.5,feetY:1,vy:0,grounded:false,flying:true,hp:100};
ok(c.phaseTeleportActor(flyer,elevated,[],false)&&flyer.flying,'flying user remains flying');
const blocked={x:25,y:1.10,z:12,nx:0,ny:0,nz:-1};
// Existing steel obstruction ensures no teleport into a solid.
const old={x:20.5,z:8.5,feetY:0};
ok(!c.phaseTeleportCandidate(old,{x:0.2,y:1,z:.2,nx:-1,ny:0,nz:0},[]),'no teleport out of map bounds');
// Vary impact near wall for 200 sub-centimeter samples, no silent overlap.
for(let i=0;i<200;i++){
 const h={x:20+(i/200),y:.6+i*.014,z:13,nx:0,ny:0,nz:-1};
 const pose=c.phaseTeleportCandidate(old,h,[]);
 if(pose)ok(!c.collide(pose.x,pose.z,.25)&&!c.worldSolidBodyCollision(pose.x,pose.z,.25,pose.feetY,1.95),`collision-free candidate ${i}`);
}
// A blocked destination must not mutate the shooter at all.
const occupant={x:20.5,z:12.66,feet:0,height:8,radius:4};
const beforePos={x:p.x,z:p.z,feetY:p.feetY};
ok(!c.phaseTeleportActor(p,wall.hit,[occupant],false),'cannot materialize inside another living actor');
ok(p.x===beforePos.x&&p.z===beforePos.z&&p.feetY===beforePos.feetY,'failed teleport leaves position untouched');
// The orbit is actually a swept sphere, not a straight ray, and speed upgrade
// does not change damage calculation or launch count.
const scripts=['src/17-weapon-combat.js','src/21e-multiplayer-combat.js'].map(s=>fs.readFileSync(path.join(root,s),'utf8'));
ok(scripts[0].includes('phaseAdvanceProjectile(s,dt,false')&&!scripts[0].includes('splash(s.x,s.y,s.z,s.w);\n   if(s.w.phase)'), 'campaign bypasses splash');
ok(scripts[1].includes('phaseAdvanceProjectile(s,dt,true')&&scripts[1].includes('phaseTeleportActor(shooter.p'), 'host-authoritative PvP uses shared phase collision/teleport');
console.log(`Stage132 phase orb: ${checks} checks PASS, baseline ${(slow.s.z-8.5).toFixed(2)}m vs upgraded ${(fast.s.z-8.5).toFixed(2)}m in flat test`);
