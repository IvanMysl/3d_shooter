'use strict';
// Rebuild all 100 real sector layouts and record ceiling/flight architecture.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),src=n=>fs.readFileSync(path.join(root,'src',n),'utf8');
const c={Math,console,Float32Array,Int16Array,Int32Array,Int8Array,Uint8Array,TAU:Math.PI*2,
 hypot:Math.hypot,clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),rand:(a,b)=>a+Math.random()*(b-a),
 mapSize:0,mapCells:[],mapRooms:[],mapFeatures:[],legacyResumeSector:-1,legacyResumeDivisor:18,
 glReady:false,touchOnly:false,gl:{deleteBuffer(){}},worldMesh:null,worldChunks:[],meshStats:{},
 toMesh:v=>({b:{},n:v.length/10}),box:()=>{},quad:()=>{},rcolor:v=>v,
 save:{settings:{quality:0,audio:false},credits:0},sound:()=>{},burst:()=>{},saveRun:()=>{},
 '$':()=>({textContent:'',style:{}}),toast:()=>{},input:{jumpQueued:false},arsenalOpened:false,
 navField:null,navClock:0,game:null,
 themes:Array.from({length:18},()=>({wall:[.25,.29,.32],floor:[.15,.18,.2],accent:[.2,.8,.75]})),
 enemies:{},bossNames:['BOSS']};
vm.createContext(c);
for(const f of ['03-height-and-collision.js','04a-static-world-solids.js','04-map-generation.js','05-world-mesh.js'])
 vm.runInContext(src(f),c,{filename:f});
const levels=[],shapes=new Set();
for(let n=1;n<=100;n++){
 c.buildMap(n);
 const roof=+c.ceilingHeight().toFixed(2),plan=c.stage162SkyPlan(n),
  tiles=vm.runInContext('stage162SkySpecs',c),real=c.stage162HighProps(n);
 if(plan){
  assert.ok(tiles.length>=12,`skyline ${n} missing flight decks`);
  const sample=JSON.stringify(tiles.map(t=>[t.x,t.z,t.y]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]));
  shapes.add(sample);
  for(const t of tiles){
   assert.equal(c.mapCells[t.z][t.x],0);
   assert.ok(Math.abs(c.deckAtCell(t.x,t.z)-t.y)<.001);
   assert.ok(roof-t.y>2.3);
  }
 }
 levels.push({number:n,ceiling_m:roof,low:roof===4.25,boss:n%5===0,
   converted_from_low:!!plan,design:plan?.name||null,deck_tiles:tiles.length,
   upper_silhouette_solids:real.length});
}
const low=levels.filter(t=>t.low),high=levels.filter(t=>!t.low),converted=levels.filter(t=>t.converted_from_low);
assert.equal(low.length,30);assert.equal(high.length,70);assert.equal(converted.length,16);
assert.equal(low.filter(t=>t.number<=20).length,11);assert.ok(shapes.size>=8);
const data={build:162,total:levels.length,low_total:low.length,high_total:high.length,
 early_1_20_low:11,later_21_100_low:19,converted:converted.length,
 low_levels:low.map(t=>t.number),converted_levels:converted.map(t=>t.number),
 skyline_variants:shapes.size,levels};
fs.writeFileSync(path.join(root,'description/audits/STAGE162_CEILING_AUDIT.json'),JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify({low:low.length,high:high.length,converted:converted.length,distinctLayouts:shapes.size}));
