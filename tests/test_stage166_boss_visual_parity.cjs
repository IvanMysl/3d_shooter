'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..'),src=name=>fs.readFileSync(path.join(ROOT,'src',name),'utf8');
const gl={ARRAY_BUFFER:34962,STATIC_DRAW:35044,createBuffer:()=>({}),bindBuffer:(_,b)=>{gl.current=b},bufferData:(_,a)=>{gl.current.data=a},uniform1f:()=>{},uniform3fv:()=>{}};
const c={Math,Number,Array,Float32Array,Map,Set,gl,glReady:false,TAU:Math.PI*2,
 clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),touchOnly:false,save:{settings:{quality:2}}};
vm.createContext(c);
const enemy=src('12-arsenal-and-game.js'),anchor='function enemyBehaviorRole(type){return ENDEMIC_GROUND[type]?.role||type;}';
vm.runInContext(enemy.slice(enemy.indexOf('const enemies='),enemy.indexOf(anchor)+anchor.length),c);
vm.runInContext(src('02-geometry.js').split('const ID=')[0],c);
for(const file of ['07-robot-foundry-core.js','08-robot-foundry-rigs.js','09-robot-foundry-artifacts.js'])vm.runInContext(src(file),c);
const evalJS=code=>vm.runInContext(code,c);
let assertions=0;function ok(v,label){assert.ok(v,label);assertions++;}
const glyphs=evalJS('BOSS_EMBLEMS');ok(glyphs.length===19,'19 authored glyphs');
const paths=new Set(),meshHashes=new Set();let minV=Infinity,maxV=0;
for(let i=0;i<19;i++){
 const glyph=glyphs[i],sig=JSON.stringify(glyph);paths.add(sig);
 ok(glyph.length>=1&&glyph.length<=7,'glyph count '+i);
 let segments=0;
 for(const line of glyph){
  ok(line.length>=2&&line.length<=12,'path segment count '+i);
  for(const [x,y] of line)ok(Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x)<=1&&Math.abs(y)<=1,'glyph geometry bounds '+i);
  segments+=line.length-1;
 }
 ok(segments>=4,'individual identifiable lines '+i);
 const full=evalJS(`buildBossSignature(${i},false)`),lite=evalJS(`buildBossSignature(${i},true)`);
 ok(full.n>lite.n,'damage and LOD geometry differ '+i);
 ok(full.b.data.every(Number.isFinite),'real GPU buffer finite '+i);
 meshHashes.add(crypto.createHash('sha256').update(Buffer.from(full.b.data.buffer)).digest('hex'));
 minV=Math.min(minV,full.n);maxV=Math.max(maxV,full.n);
 ok(evalJS(`bossSkinIndex({boss:true},${5*(i+1)})`)===i,'legacy checkpoint '+i);
}
ok(paths.size===19,'all 19 glyphs structurally unique');
ok(meshHashes.size===19,'all 19 embossed GPU meshes unique');
ok(evalJS('bossSkinIndex({boss:true,megaBoss:true},100)')===-1,'Leviathan unaffected');
for(const [hp,prot,maxprot,expected] of [[100,100,100,true],[100,40,100,false],[20,0,0,false],[50,0,0,true],[46,0,0,false]]){
 ok((evalJS(`bossArmorCondition({hp:${hp},maxhp:100,protection:${prot},maxProtection:${maxprot}})`)>0.46)===expected,'armor shared threshold');
}
ok(src('11-fallback-render.js').includes('for(const path of BOSS_EMBLEMS[id])'),'Canvas uses the exact same authored crests');
ok(src('11-fallback-render.js').includes('if(chestIntact)'),'Canvas really hides lost badge and notches');
ok(src('01-webgl-shaders.js').includes('uBossStyle>=0. && vEmit<.26'),'emissive armor preserved');
// Drive the actual drawEnemyModel using the normal and destroyed armor states.
c.floorHeight=()=>0;c.geom={cube:{id:'cube'},orb:{id:'orb'},ring:{id:'ring'},cylinder:{id:'cylinder'}};
c.u={uMatOverride:1,uRobotDamage:2,uBossStyle:3,uBossAccent:4};c.game={sector:5,t:3};c.draws=[];
c.draw=mesh=>c.draws.push(mesh);evalJS('initRobotFoundry()');
for(let i=0;i<19;i++)for(const armor of [100,40]){
 c.game.sector=5*(i+1);c.draws=[];
 c.e={x:0,z:0,boss:true,bossSkin:i,type:'boss',id:i+3,radius:1.03,
 hp:100,maxhp:100,protection:armor,maxProtection:100,spawn:1,robotYaw:0,
 robotEyeYaw:0,robotMotion:0,robotCycle:0,attack:1,color:[.7,.5,.2],flash:0,
 feetY:0,dead:false,stun:0};
 evalJS('drawEnemyModel(e,game,{x:4,z:0})');
 const desired=evalJS(`bossSignatures${armor===40?'Lite':''}[${i}]`);
 const forbidden=evalJS(`bossSignatures${armor===40?'':'Lite'}[${i}]`);
 ok(c.draws.includes(desired),`real ${armor===40?'destroyed':'intact'} boss drawing ${i}`);
 ok(!c.draws.includes(forbidden),`no mixed damage state ${i}`);
}
console.log(JSON.stringify({stage:166,assertions,emblems:paths.size,bossMeshes:meshHashes.size,fullVertices:{min:minV,max:maxV},testedIntactAndBroken:38,legacyBosses:19,leviathanUnchanged:true}));
