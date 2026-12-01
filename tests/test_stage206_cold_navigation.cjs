'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const ROOT=process.env.STAGE_SOURCE_ROOT||path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(ROOT,'src',f),'utf8');
const c={Math,console,Number,Set,Map,Array,Float32Array,Int8Array,Int16Array,Int32Array,Uint8Array,
 TAU:Math.PI*2,hypot:Math.hypot,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),rand:(a,b)=>a+(b-a)*.51,
 mapSize:0,mapCells:[],mapRooms:[],mapFeatures:[],legacyResumeSector:-1,legacyResumeDivisor:18,
 glReady:true,touchOnly:false,gl:{deleteBuffer(){}},worldMesh:null,worldChunks:[],meshStats:{},
 toMesh:v=>({b:{},n:v.length/10}),box(){},quad(){},rcolor:v=>v,
 save:{settings:{quality:1,audio:false,flightVertical:1}},sound(){},burst(){},toast(){},refreshFlightButtons(){},
 input:{keys:{},jumpHeld:false,jumpQueued:false,flyUp:false},arsenalOpened:false,navField:null,navClock:0,
 flightSpeedMultiplier:()=>1,normalizeFlightThrottle:()=>1,
 themes:Array.from({length:18},()=>({wall:[.25,.29,.32],floor:[.15,.18,.20],accent:[.2,.8,.75]})),
 enemies:{scout:{hp:100,radius:.48,speed:1,damage:5,range:10,color:[1,.5,.2],score:5}},
 bossNames:['boss'],robotPalette(){},game:null,mpMatch:null};
vm.createContext(c);
const loadout=read('12a-loadout-economy.js');
vm.runInContext(loadout.slice(loadout.indexOf('const JETPACK_CATALOG='),loadout.indexOf('const FLIGHT_MOD_MAX_LEVEL=')),c);
for(const f of ['03-height-and-collision.js','04a-static-world-solids.js','04-map-generation.js','05-world-mesh.js',
 '13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js','14-combat-raycast.js'])vm.runInContext(read(f),c,{filename:f});

vm.runInContext(fs.readFileSync(path.join(__dirname,'fixtures/stage205_cold_nav_reference.js'),'utf8'),c);
const ev=s=>vm.runInContext(s,c);
const names=['worldActorMovePlan','navPhysicalEdge','enemyNavTile','rebuildNavigation'];
const current=Object.fromEntries(names.map(n=>[n,c[n]]));
const prior=Object.fromEntries(names.map(n=>[n,c['stage205_'+n]]));
const standing=c.navStandingFeet,terrain=c.worldTerrainFootprint,collision=c.worldSolidBodyCollision;
let checks=0,work=null;function ok(v,msg){assert.ok(v,msg);checks++;}
c.navStandingFeet=(...a)=>{if(work)work.standing++;return standing(...a);};
c.worldTerrainFootprint=(...a)=>{if(work)work.terrain++;return terrain(...a);};
c.worldSolidBodyCollision=(...a)=>{if(work)work.collision++;return collision(...a);};
function select(ref){for(const n of names)c[n]=ref[n];const move=c.worldActorMovePlan;c.worldActorMovePlan=(...a)=>{if(work)work.pose++;return move(...a);};}
function cold(ref){select(ref);ev('enemyNavMask=null;enemyNavEdges=null');work={standing:0,terrain:0,collision:0,pose:0};const t=performance.now();c.rebuildNavigation();const ms=performance.now()-t;const ret={field:Array.from(c.navField),work,ms};work=null;return ret;}
let sumBefore={standing:0,terrain:0,collision:0,pose:0},sumAfter={...sumBefore},fields=0;
function compare(label){const a=cold(prior),b=cold(current);ok(a.field.length===b.field.length,label+' length');for(let i=0;i<a.field.length;i++)ok(a.field[i]===b.field[i],label+' cell '+i);for(const k in sumBefore){sumBefore[k]+=a.work[k];sumAfter[k]+=b.work[k];}fields++;console.log(JSON.stringify({label,before:a.work,after:b.work,msBefore:a.ms,msAfter:b.ms}));}
function init(level){c.game={sector:level,t:0,p:{x:2.5,z:2.5,feetY:0},enemies:[],nodes:[],devices:[],nodesDestroyed:0,mission:{type:'purge'}};c.buildMap(level);}
const levels=(process.env.LEVELS||'5,45,100').split(',').map(Number).filter(Boolean);
for(const level of levels){init(level);const n=c.mapSize,spots=[];for(let z=2;z<n-2;z++)for(let x=2;x<n-2;x++)if(c.mapCells[z][x]===0&&!c.collide(x+.5,z+.5,.26))spots.push({x:x+.5,z:z+.5});for(const fraction of [.2,.5,.8]){c.game.p=spots[Math.floor(spots.length*fraction)];compare('L'+level+' '+fraction);}}
if(process.env.SYNTH!=='0'){
 c.mapSize=18;c.mapCells=Array.from({length:18},(_,z)=>Array.from({length:18},(_,x)=>x===0||z===0||x===17||z===17?1:0));c.game={p:{x:5.5,z:6.5},t:0,nodes:[],devices:[],enemies:[],nodesDestroyed:0,mission:{type:'purge'}};
 ev('heightCells=new Float32Array(18*18);deckCells=new Float32Array(18*18);resetWorldSolids()');
 let seed=427891;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<80;i++){const x=2+rand()*14,z=2+rand()*14,y=[0,.12,.22,1.2,2.2][i%5];c.registerWorldSolid(x,y,z,x+.05+rand()*.7,y+.1+rand()*1.3,z+.05+rand()*.7);}
 ev('for(let i=0;i<heightCells.length;i++){if(i%11===0)heightCells[i]=.215;if(i%17===0)deckCells[i]=1.8;}');
 c.game.nodes.push({x:5.5,z:7.5,dead:false});compare('synthetic steel/steps/reactor');
 c.game.nodes[0].dead=true;c.game.nodesDestroyed++;c.registerWorldSolid(5.4,0,6.4,5.6,3,6.6);compare('in-place reactor and steel change');
 c.game.p={x:12.5,z:11.5};ev('heightCells[11*18+12]=.2');compare('in-place terrain change');
 // Direct edge calls outside a field scope, including nonstandard upper decks.
 let edges=0;for(const gl of [true,false]){c.glReady=gl;for(const profile of [{radius:.26,height:1.68},{radius:.48,height:3.1}])for(const base of [null,1.8])for(let z=2;z<15;z++)for(let x=2;x<15;x++)for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){select(prior);const a=c.navPhysicalEdge(x,z,x+dx,z+dz,profile,base);select(current);const b=c.navPhysicalEdge(x,z,x+dx,z+dz,profile,base);ok(a===b,'direct edge mismatch');edges++;}}
 console.log('direct physical edges',edges);
 // Memo is exception-safe, including nested scopes; no retained references.
 if(typeof c.withGroundNavStandingMemo==='function'){
  ok(ev('groundNavStandingMemo===null'),'no memo retained');
  assert.throws(()=>c.withGroundNavStandingMemo(()=>{throw Error('test');}),/test/);
  ok(ev('groundNavStandingMemo===null'),'exception restores scope');
  c.withGroundNavStandingMemo(()=>{const memo=ev('groundNavStandingMemo');c.withGroundNavStandingMemo(()=>ok(ev('groundNavStandingMemo')!==memo,'nested scope independent'));ok(ev('groundNavStandingMemo')===memo,'outer scope restored');});
  ok(ev('groundNavStandingMemo===null'),'outer scope released');
 }
}
for(const k of ['standing','terrain','collision','pose'])ok(sumAfter[k]<sumBefore[k],k+' work reduced');
console.log(JSON.stringify({fields,checks,before:sumBefore,after:sumAfter}));
