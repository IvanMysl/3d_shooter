'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..'),src=f=>fs.readFileSync(path.join(ROOT,'src',f),'utf8');
const GL={ARRAY_BUFFER:34962,STATIC_DRAW:35044,createBuffer:()=>({}),bindBuffer:(_,b)=>GL.last=b,bufferData:(_,v)=>GL.last.data=v};
const c={Math,Number,Array,Float32Array,Map,Set,gl:GL,TAU:Math.PI*2,clamp:(x,a,b)=>Math.max(a,Math.min(b,x))};vm.createContext(c);
vm.runInContext(src('02-geometry.js').split('const ID=')[0],c);
vm.runInContext(src('07-robot-foundry-core.js'),c);
vm.runInContext(src('08-robot-foundry-rigs.js'),c);
vm.runInContext(src('09-robot-foundry-artifacts.js'),c);
const evalJS=s=>vm.runInContext(s,c);
const wings=evalJS('BOSS_WING_PROFILES'),crowns=evalJS('BOSS_CROWN_PROFILES'),glyphs=evalJS('BOSS_EMBLEMS');
let checks=0;function check(v,label){assert.ok(v,label);checks++;}
check(wings.length===19&&crowns.length===19&&glyphs.length===19,'all 19 authored profiles');
const shapes=new Set(),textures=new Set(),meshes=new Set();
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const area=p=>Math.abs(p.reduce((sum,a,i)=>sum+a[0]*p[(i+1)%p.length][1]-a[1]*p[(i+1)%p.length][0],0)*.5);
function intersects(a,b,c,d){
 const a1=cross(a,b,c),a2=cross(a,b,d),b1=cross(c,d,a),b2=cross(c,d,b);
 return a1*a2 < -1e-12 && b1*b2 < -1e-12;
}
for(let i=0;i<19;i++){
 const wing=wings[i],crown=crowns[i];
 check(wing.length>=5&&wing.length<=8&&crown.length>=3&&crown.length<=8,'profile lengths '+i);
 for(const [x,y] of wing)check(Number.isFinite(x)&&Number.isFinite(y)&&x>=.53&&x<=1.16&&y>=1.43&&y<=2.46,'wing in bounds '+i);
 for(const [x,y] of crown)check(Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x)<=.45&&y>=2.15&&y<=2.70,'crest in bounds '+i);
 check(area(wing)>.08,'nondegenerate wing '+i);
 for(let a=0;a<wing.length;a++)for(let b=a+2;b<wing.length;b++){
  if(a===0&&b===wing.length-1)continue;
  check(!intersects(wing[a],wing[(a+1)%wing.length],wing[b],wing[(b+1)%wing.length]),`wing non-self intersect ${i}/${a}/${b}`);
 }
 // Actual concave 3D extrusion: sum of positively oriented front face triangle
 // areas must equal authored polygon area, not merely fit its convex hull.
 const M=evalJS('robotMaker()'); c.maker=M;c.outline=wing;
 evalJS('maker.polyExact(outline,.3,.5,[1,1,1])');
 let faceArea=0;
 for(let off=0;off<M.v.length;off+=30){
  const v=[M.v.slice(off,off+3),M.v.slice(off+10,off+13),M.v.slice(off+20,off+23)];
  if(v.every(q=>Math.abs(q[2]-.5)<1e-6))faceArea+=Math.abs(cross(v[0],v[1],v[2]))*.5;
 }
 check(Math.abs(faceArea-area(wing))<1e-6,`GPU polygon exactly triangulated ${i}`);
 const full=evalJS(`buildBossSignature(${i})`),lite=evalJS(`buildBossSignature(${i},true)`);
 check(full.n>lite.n&&full.b.data.every(Number.isFinite)&&lite.b.data.every(Number.isFinite),'real full/lite meshes '+i);
 check(full.n<5000&&lite.n<2800,`vertex budget per boss ${i}`);
 shapes.add(JSON.stringify(wing)+'|'+JSON.stringify(crown));
 textures.add(crypto.createHash('sha256').update(`${i%5}:${(i%4)}:${JSON.stringify(glyphs[i])}`).digest('hex'));
 meshes.add(crypto.createHash('sha256').update(Buffer.from(full.b.data.buffer)).digest('hex'));
 check(evalJS(`bossSkinIndex({boss:true},${(i+1)*5})`)===i,'legacy save '+i);
}
check(shapes.size===19&&textures.size===19&&meshes.size===19,'19 unique identities');
check(evalJS('bossSkinIndex({boss:true,megaBoss:true},100)')===-1,'Leviathan separate');
check(evalJS("bossSkinIndex({boss:true,megaMinion:true,variant:3},100)")===3,'first ground guardian legacy');
check(evalJS("bossSkinIndex({boss:true,megaMinion:true,variant:4},100)")===11,'second ground guardian legacy');
check(src('11-fallback-render.js').includes('BOSS_WING_PROFILES[id]'),'Canvas mirrors GPU wing identity');
check(src('11-fallback-render.js').includes('BOSS_CROWN_PROFILES[id]'),'Canvas mirrors GPU crown identity');
check(src('11-fallback-render.js').includes('const pitch=.055+(id%4)*.009,style=id%5'),'Canvas texture varies by style');
console.log(JSON.stringify({stage:167,checks,uniqueSilhouettes:shapes.size,uniqueTextures:textures.size,uniqueGpuMeshes:meshes.size,legacyBosses:19,leviathanUnchanged:true}));
