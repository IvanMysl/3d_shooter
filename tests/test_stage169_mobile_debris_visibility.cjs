'use strict';
// Regression for Stage169: opaque 3D debris must not fade to BLACK rectangles.
// Exercises the actual shipping render block with a mocked GPU draw boundary.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const file=path.join(__dirname,'../src/10-first-person-render.js');
const source=fs.readFileSync(file,'utf8');
let passed=0;
const ok=(v,s)=>{assert.ok(v,s);passed++};
const start=source.indexOf('function robotDebrisVisual(');
const end=source.indexOf('function render(){',start);
ok(start>=0&&end>start,'pure visibility function in real renderer');
const func=source.slice(start,end);
const begin=source.indexOf('// Detached robot armor',end);
const finish=source.indexOf('// One GPU batch for all wall scars',begin);
ok(begin>0&&finish>begin,'real detached-armor drawing section exists');
const renderBlock=source.slice(begin,finish);
function fixture(shards,{quality=2,touchOnly=true}={}){
 const calls=[],state=[],c={Math,Number,Array,
  clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),hypot:Math.hypot,
  glReady:true,robotDebrisMesh:{mesh:'actual robot debris'},
  g:{robotDebris:shards},p:{x:0,z:0},
  save:{settings:{quality}},touchOnly,
  gl:{uniform1f:(u,v)=>state.push([u,v])},u:{uMatOverride:'override'},
  draw:(...args)=>calls.push(args)};
 vm.createContext(c);
 vm.runInContext(func+renderBlock,c,{filename:'10-first-person-render.js [live detached armor block]'});
 return {calls,state,c};
}
const actual={x:2,y:.42,z:1,rx:1.18,rz:2.6,size:.155,rested:false,
 color:[.31,.54,.67],glow:true};
let prev=Infinity;
for(const life of [3.4,1.7,.9,.6,.45,.3,.2,.12,.09,.06,.04,0]){
 const shard={...actual,life};
 const {calls,state,c}=fixture([shard]);
 ok(state.map(x=>x[1]).join(',')==='4,-1','material override restored, including empty render');
 if(life<=.055){ok(calls.length===0,`expired fragment ${life} not rendered`);continue;}
 const expected=c.robotDebrisVisual(shard);
 ok((expected===null)===(calls.length===0),`call count matches display visibility at ${life}`);
 if(!expected)continue;
 const a=calls[0];
 ok(a[0].mesh==='actual robot debris','true robot fragment mesh drawn, no sprite substitute');
 ok(Math.abs(a[4]-a[5])<1e-9&&Math.abs(a[5]-a[6])<1e-9,'uniform physical scale');
 ok(a[4]<=prev+1e-9,`scale never grows near expiration (${life})`);prev=a[4];
 ok(a[4]<=shard.size+.0001,'fragment never expands to giant black tile');
 ok(JSON.stringify(Array.from(a[8]))===JSON.stringify(shard.color),
  `pigment is not multiplied by life at ${life}`);
 ok(a[9]>=0&&a[9]<=.18001,'emissive brightness bounded');
 ok(shard.color.join(',')===actual.color.join(','),'original game state unmodified');
}
for(const rested of [false,true]){
 const a=fixture([{...actual,life:.21,rested}]).calls[0];
 ok(!!a,'late resting shard visible before disappearing');
 ok(a[4]>.01&&a[4]<.155,'shrinking replaces black tint fade');
}
const bad=[{...actual,life:NaN},{...actual,life:-.3},{...actual,life:.5,size:0},
 {...actual,life:.5,size:NaN}];
ok(fixture(bad).calls.length===0,'invalid/old data cannot emit GPU garbage');
const fallback=fixture([{...actual,life:.8,color:null}]).calls[0];
ok(fallback&&fallback[8].length===3&&Array.from(fallback[8]).every(Number.isFinite),
 'old checkpoint without shard palette uses finite fallbacks');
const many=Array.from({length:85},(_,i)=>({...actual,life:.35,x:i%13,z:i%7}));
for(const [quality,mobile,max] of [[0,true,8],[1,true,17],[2,true,17],[2,false,36]]){
 const {calls}=fixture(many,{quality,touchOnly:mobile});
 ok(calls.length<=max,`draw-call cap quality ${quality} mobile ${mobile}`);
 ok(calls.every(a=>a[8][0]>=.31-1e-9),'no black-tint piles at the draw-call cap');
}
const hidden=fixture([{...actual,life:.14,x:21,z:0}]);
ok(hidden.calls.length===0,'shards beyond 18m do not render');
// Canvas uses true alpha already, not the broken WebGL black-tint strategy.
const fallbackSource=fs.readFileSync(path.join(__dirname,'../src/11-fallback-render.js'),'utf8');
ok(/robotShard[\s\S]{0,2000}globalAlpha=clamp\(ob\.life\/.5/.test(fallbackSource),
 'Canvas fallback preserves alpha fade, no opaque black rectangle fallback');
console.log(`Stage169 opaque debris visual lifetime: ${passed} PASS`);
