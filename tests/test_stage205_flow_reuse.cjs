'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.env.STAGE_SOURCE_ROOT||path.resolve(__dirname,'..');
const src=n=>fs.readFileSync(path.join(root,'src',n),'utf8');
const N=22,grid=()=>Array.from({length:N},(_,z)=>Array.from({length:N},(_,x)=>x===0||z===0||x===N-1||z===N-1?1:0));
const c={Math,console,Number,Array,Set,Map,Int8Array,Int16Array,Int32Array,Uint8Array,Float32Array,
 mapSize:N,mapCells:grid(),glReady:false,game:null,mpMatch:null,navField:null,navClock:0,
 mapRooms:[],sectorStyle:0,TAU:Math.PI*2,hypot:Math.hypot,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),save:{settings:{audio:false}},input:{}};
vm.createContext(c);
for(const f of ['03-height-and-collision.js','04a-static-world-solids.js','13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js'])vm.runInContext(src(f),c,{filename:f});
const ev=s=>vm.runInContext(s,c);
c.game={p:{x:10.5,z:10.5,feetY:0},nodes:[],nodesDestroyed:0,devices:[],enemies:[],mission:{type:'purge'},t:0};
ev(`heightCells=new Float32Array(${N*N});deckCells=new Float32Array(${N*N});resetWorldSolids()`);
let checks=0,calls=0,baseline=0,optimized=0;
const edge=c.enemyNavEdge;c.enemyNavEdge=(...a)=>{calls++;return edge(...a);};
function check(v,msg){assert.ok(v,msg);checks++;}
function scheduled(){c.navClock=0;c.rebuildNavigation(true);check(c.navClock===.65,'unchanged cadence');}
function freshEquals(label){const f=c.navField;c.rebuildNavigation();check(c.navField!==f,'explicit rebuild remains unconditional');for(let i=0;i<f.length;i++)check(f[i]===c.navField[i],label+' '+i);}
c.rebuildNavigation();baseline=calls;
const initial=c.navField;
for(let i=0;i<40;i++){c.game.p.x=10+.1+(i%8)*.1;c.game.p.z=10.9-(i%8)*.1;c.game.p.feetY=i%3*3;calls=0;scheduled();optimized+=calls;check(c.navField===initial,'periodic rebuild of unchanged field');check(calls===0,'no repeated edge work');}
check(optimized===0,'no stationary edge queries');
function change(label,fn){const previous=c.navField;fn();calls=0;scheduled();check(c.navField!==previous,label+' invalidates');check(calls>0,label+' new edge work');freshEquals(label);}
change('new target tile',()=>{c.game.p.x=11.5;});
change('live obstacle',()=>c.registerWorldSolid(5.1,0,5.1,5.9,2.5,5.9));
change('world rebuild',()=>c.resetWorldSolids());
change('equipment addition',()=>c.game.nodes.push({x:6.5,z:6.5,dead:false}));
check(c.navField[6*N+6]===32767,'live reactor blocked');
change('reactor destruction',()=>{c.game.nodes[0].dead=true;c.game.nodesDestroyed++;});
check(c.navField[6*N+6]<32767,'dead reactor reopened');
change('mission archive replacement',()=>{c.game.mission={type:'recovery',caches:[{x:7.5,z:7.5}]};});
change('deck array replacement',()=>ev('deckCells=new Float32Array(deckCells)'));
change('terrain array replacement',()=>ev('heightCells=new Float32Array(heightCells)'));
change('renderer transition',()=>{c.glReady=true;});
change('map replacement',()=>{c.mapCells=grid();});
change('game replacement',()=>{c.game={...c.game,p:{...c.game.p}};});
change('field reset on load',()=>{c.navField=null;});
change('field restored from diagnostic',()=>{c.navField=new Int16Array(N*N);});
// A fresh graph remains available on the next explicit call, independent of the clock.
check(c.navFieldCurrent(),'current revision recognized');
console.log(JSON.stringify({checks,periodicRequests:40,beforeEdges:baseline*40,afterEdges:optimized,invalidationCases:13}));
