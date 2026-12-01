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
let checks=0;function ok(x,msg){assert.ok(x,msg);checks++;}

const ev=s=>vm.runInContext(s,c);let calls=0;const edge=c.enemyNavEdge;c.enemyNavEdge=(...a)=>{calls++;return edge(...a);};
// Independent original Stage203 loop, same real edge predicate; compare every cell.
function original(){const n=c.mapSize,p=c.game.p,px=Math.max(0,Math.min(n-1,Math.floor(p.x))),pz=Math.max(0,Math.min(n-1,Math.floor(p.z))),val=new Int16Array(n*n);val.fill(32767);const qx=new Int16Array(n*n),qz=new Int16Array(n*n);let head=0,tail=0;val[pz*n+px]=0;qx[tail]=px;qz[tail++]=pz;while(head<tail){const x=qx[head],z=qz[head++],d=val[z*n+x]+1;for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){const X=x+dx,Z=z+dz;if(X<1||Z<1||X>=n-1||Z>=n-1||c.mapCells[Z][X])continue;if(!c.enemyNavEdge(x,z,X,Z))continue;const ix=Z*n+X;if(d>=val[ix])continue;val[ix]=d;qx[tail]=X;qz[tail++]=Z;}}return val;}
let before=0,after=0,fields=0;const levels=(process.env.LEVELS||'5,45,100').split(',').map(Number);
for(const level of levels){c.game={sector:level,t:0,p:{x:2.5,z:2.5,feetY:0},enemies:[],nodes:[],devices:[],nodesDestroyed:0,mission:{type:'purge'}};c.buildMap(level);
 const n=c.mapSize,spots=[];for(let z=2;z<n-2;z++)for(let x=2;x<n-2;x++)if(c.mapCells[z][x]===0&&!c.collide(x+.5,z+.5,.26))spots.push({x:x+.5,z:z+.5});
 for(const pos of [spots[Math.floor(spots.length*.2)],spots[Math.floor(spots.length*.5)],spots[Math.floor(spots.length*.8)]]){
  c.game.p=pos;ev('enemyNavMask=null');calls=0;const ref=original();before+=calls;ev('enemyNavMask=null');calls=0;c.rebuildNavigation();after+=calls;const got=c.navField;
  ok(got.length===ref.length,'field length');for(let j=0;j<ref.length;j++)ok(got[j]===ref[j],`field changed at ${level}:${j}`);fields++;console.log("field",level,fields,calls);
 }
}
ok(after<before,'skip non-improving geometry queries');console.log(JSON.stringify({fields,checks,before,after,reduction:1-after/before}));
