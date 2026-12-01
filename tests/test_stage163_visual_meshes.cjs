'use strict';
// Check the exact CPU-generated WebGL1 vertex format for all 18 endemic types.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const R=path.resolve(__dirname,'..'),src=f=>fs.readFileSync(path.join(R,'src',f),'utf8');
let current=null;const gl={ARRAY_BUFFER:34962,STATIC_DRAW:35044,createBuffer:()=>({}),
 bindBuffer:(_target,b)=>{current=b},bufferData:(_target,data)=>{current.data=data}};
const c={Math,Number,Array,Float32Array,Int16Array,Map,Set,gl,glReady:false,
 TAU:Math.PI*2,hypot:Math.hypot,save:{settings:{quality:2}},touchOnly:false,
 clamp:(v,a,b)=>Math.min(b,Math.max(a,v))};vm.createContext(c);
const raw=src('12-arsenal-and-game.js'),fn='function enemyBehaviorRole(type){return ENDEMIC_GROUND[type]?.role||type;}';
vm.runInContext(raw.slice(raw.indexOf('const enemies='),raw.indexOf(fn)+fn.length),c);
vm.runInContext(src('02-geometry.js').split('const ID=')[0],c);
for(const f of ['07-robot-foundry-core.js','08-robot-foundry-rigs.js','09-robot-foundry-artifacts.js'])vm.runInContext(src(f),c);
const get=e=>vm.runInContext(e,c);
let checks=0,totalVertices=0;const seen=new Set();
function inspect(mesh,type,label){
 assert(mesh?.b?.data instanceof Float32Array,'missing WebGL buffer '+type);
 const arr=mesh.b.data;assert(arr.length===mesh.n*10&&mesh.n%3===0&&mesh.n>0,'triangle layout '+type);
 let minX=100,maxX=-100,minY=100,maxY=-100;
 let colorSum=[0,0,0];for(let k=0;k<arr.length;k+=10){
  for(let i=0;i<10;i++)assert(Number.isFinite(arr[k+i]),'nonfinite '+type+' '+i);
  const n=Math.hypot(arr[k+3],arr[k+4],arr[k+5]);assert(Math.abs(n-1)<.035,'invalid normal '+type);
  minX=Math.min(minX,arr[k]);maxX=Math.max(maxX,arr[k]);minY=Math.min(minY,arr[k+1]);maxY=Math.max(maxY,arr[k+1]);
  colorSum[0]+=arr[k+6];colorSum[1]+=arr[k+7];colorSum[2]+=arr[k+8];
 }
 assert(maxX-minX>.35&&maxY-minY>.16,'mesh silhouette degenerate '+type);
 const signature=[arr.length,Math.round(minX*100),Math.round(maxX*100),
  ...colorSum.map(x=>Math.round(x/mesh.n*100))].join(':');
 if(label==='full'){assert(!seen.has(signature),'duplicate rendered geometry '+type);seen.add(signature)}
 totalVertices+=mesh.n;checks++;return mesh.n;
}
for(const type of get('Object.keys(ENDEMIC_GROUND)'))inspect(get('buildEndemicGroundSkin('+JSON.stringify(type)+')'),type,'full');
for(const type of get('Object.keys(ENDEMIC_AIR)')){
 const full=inspect(get('buildEndemicAirframe('+JSON.stringify(type)+',false)'),type,'full');
 const lite=inspect(get('buildEndemicAirframe('+JSON.stringify(type)+',true)'),type,'lite');
 assert(lite<full,'mobile/remote LOD not reduced '+type);checks++;
}
assert(seen.size===18,'missing distinct silhouettes');checks++;
console.log(JSON.stringify({stage:163,checks,uniqueMeshes:seen.size,vertexCount:totalVertices}));
