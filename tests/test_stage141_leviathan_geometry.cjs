'use strict';
// Stage141: independent mesh/texture-proxy and on-screen collision verification.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const c={console,Math,TAU:Math.PI*2,hypot:Math.hypot,enemies:{boss:{color:[1,.44,.13]}},
  toMesh:v=>({v,n:v.length/10}),
  addTri(dst,a,b,p,n,col,em=0){for(const point of [a,b,p])dst.push(...point,...n,...col,em);}};
vm.createContext(c);
for(const name of ['07-robot-foundry-core.js','09-robot-foundry-artifacts.js']){
 vm.runInContext(fs.readFileSync(path.join(root,'src',name),'utf8'),c,{filename:name});
}
const result=vm.runInContext('buildFinalLeviathanMesh()',c),verts=result.v;
let pass=0,ok=(pred,msg)=>{assert.ok(pred,msg);pass++};
ok(result.n>1500,'rich baked nonhumanoid mesh');
ok(result.n<55000,'bounded polygon budget for mobile');
ok(verts.length%10===0,'interleaved WebGL1 vertices');
const xs=[],ys=[],zs=[],paints=new Set();
for(let i=0;i<verts.length;i+=10){
 const v=verts.slice(i,i+10);
 ok(v.every(Number.isFinite),'finite 3D vertex and materials');
 xs.push(v[0]);ys.push(v[1]);zs.push(v[2]);
 paints.add(v.slice(6,9).map(t=>t.toFixed(3)).join('|'));
}
const spans={x:Math.max(...xs)-Math.min(...xs),y:Math.max(...ys)-Math.min(...ys),z:Math.max(...zs)-Math.min(...zs)};
ok(spans.x>4.0,'wide manta wings');
ok(spans.y>3,'horned crest and underside');
ok(spans.z>2.5,'tail and beaked face');
ok(Math.max(...xs)*2.5<5.51,'right wing fits physical body radius');
ok(-Math.min(...xs)*2.5<5.51,'left wing fits physical body radius');
ok(Math.max(...ys)*2.5<8.9,'crest fits actual body height');
ok(paints.size>=15,'procedurally textured skin using vertex pigmentation');
const raySource=fs.readFileSync(path.join(root,'src','14-combat-raycast.js'),'utf8');
vm.runInContext(raySource.slice(raySource.indexOf('function robotAccessoryVolumes('),raySource.indexOf('function robotAccessoryRay(')),c);
const boss={boss:true,megaBoss:true,radius:5.4,x:0,z:0,feetY:15,robotYaw:0};
const proxies=vm.runInContext('robotAccessoryVolumes({boss:true,megaBoss:true,radius:5.4,x:0,z:0,feetY:15,robotYaw:0})',c);
ok(proxies.length>=7,'no humanoid limb proxies');
ok(proxies.some(p=>p.part==='leftWing')&&proxies.some(p=>p.part==='rightWing'),'both visible wings hittable');
ok(proxies.every(v=>v.y-v.ry>=0&&v.y+v.ry<=8.9),'wing/crown proxies within collision height');
console.log(`Stage141 leviathan vertex and hitboxes PASS: ${pass}, triangles=${Math.floor(result.n/3)}, unique skin pigments=${paints.size}, span=${JSON.stringify(spans)}`);
