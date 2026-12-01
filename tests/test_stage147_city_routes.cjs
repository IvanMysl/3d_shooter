'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const ROOT=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(ROOT,'src',f),'utf8');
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
let n=0;function ok(x,msg){assert.ok(x,msg);n++;}
c.buildMap(100);const props=vm.runInContext('finalArenaPropBoxes()',c),towers=vm.runInContext('FINAL_CITY_TOWERS',c),stats=vm.runInContext('worldSolidStats()',c);
ok(c.mapSize===109&&c.ceilingHeight()===42,'size and ceiling');
ok(towers.length===10,'10 towers');
ok(props.length>=1700&&props.length<2200,'bounded city details');
ok(stats.boxes<3950&&stats.gridReferences<47500,'collision broad phase cap');
ok(props.filter(p=>p.kind==='stair').length===468,'260 real stair treads');
ok(props.filter(p=>p.kind==='canopy').length>=4,'covered sky bridges');
ok(props.some(p=>p.group==='ship-city-ground'),'actual ground services');
ok(props.some(p=>p.kind==='console'),'interior engineering objects');
ok(props.some(p=>p.kind==='sign'),'shipyard and floor lights');
// Exact same-coplanar-top detection, retained from the 144 regression.
const byTop=new Map();for(const p of props){let v=byTop.get(p.box[4]);if(!v)byTop.set(p.box[4],v=[]);v.push(p);}
for(const [y,a] of byTop)for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
 const b=a[i].box,d=a[j].box;
 ok(Math.max(0,Math.min(b[3],d[3])-Math.max(b[0],d[0]))*
   Math.max(0,Math.min(b[5],d[5])-Math.max(b[2],d[2]))<.0005,
   `coplanar top at ${y}: ${a[i].kind}/${a[j].kind}`);
}
// Walk all 10 staircases WITH THE SAME CHARACTER SWEEP used by the game,
// not just checking the visual geometry of a staircase in screenshots.
const CENTER=109/2;
for(const spec of towers){
 const x=CENTER+spec.dx,z=CENTER+spec.dz,run=13;
 let axis,door,far,mid,outward;
 if(spec.role==='citadel'){
  axis='x';mid=z+(spec.dz<0?spec.d/2+3.75:-spec.d/2-3.75);
  door=x+(spec.dx<0?2.35:-2.35);outward=spec.dx<0?-1:1;far=door+outward*run;
 }else{
  axis=spec.role==='shipyard'?'x':'z';
  door=axis==='x'?x+(spec.dx<0?spec.w/2:-spec.w/2):z+(spec.dz<0?spec.d/2:-spec.d/2);
  outward=axis==='x'?(spec.dx<0?1:-1):(spec.dz<0?1:-1);
  far=door+outward*run;mid=(axis==='x'?z:x)+(axis==='x'?2.35:(spec.dx<0?2.35:-2.35));
 }
 let pos=far+outward*.35,feet=0,grounded=true,moved=0;
 for(let i=0;i<180&&((pos-(spec.role==='citadel'?door+outward*.10:door-outward*.45))*outward>0);i++){
  const next=pos-outward*.10;
  const q=axis==='x'?c.worldActorAdvance(pos,mid,next,mid,.23,feet,grounded,false,1.95,[]):
   c.worldActorAdvance(mid,pos,mid,next,.23,feet,grounded,false,1.95,[]);
  ok(q,`stairs blocked ${spec.id} at ${i} pos ${pos} feet ${feet}`);
  pos=axis==='x'?q.x:q.z;feet=q.feet;grounded=q.grounded;moved++;
 }
 console.log('stair',spec.id,moved,feet,pos,door);ok(moved>125&&feet>5.95&&grounded,`stairs reach first floor ${spec.id}: ${feet}`);
 if(spec.role==='citadel'){
  // Turn from stair onto 6m landing and through the true façade opening.
  let approach=mid,finish=z+(spec.dz<0?spec.d/2-.45:-spec.d/2+.45);
  const direction=spec.dz<0?-1:1;
  for(let i=0;i<65&&(finish-approach)*direction>0;i++){
   const q=c.worldActorAdvance(pos,approach,pos,approach+direction*.10,.23,feet,grounded,false,1.95,[]);
   ok(q,`citadel switchback blocked ${spec.id} z=${approach} y=${feet}`);
   approach=q.z;feet=q.feet;grounded=q.grounded;
  }
  ok(Math.abs(feet-6)<.04&&grounded,'citadel switchback connects to level 6 '+spec.id);
 }
 const side=spec.dz>0?-1:1;
 for(let offset=-2;offset<2;offset+=.35){
  const probe=z+side*(spec.d/2+.5-offset);
  ok(!c.worldSolidBodyCollision(x,probe,.23,0,1.95),`ground floor door blocked ${spec.id}`);
 }
}
// Stage147 elevated protected U-turn stairwells; use the real actor sweep.
for(const spec of towers.filter(x=>x.role==='citadel')){
 const cx=CENTER+spec.dx,cz=CENTER+spec.dz;
 let X=cx-3.25,Z=cz-1.55,feet=6,grounded=true;
 const move=(newX,newZ,label)=>{
  const q=c.worldActorAdvance(X,Z,newX,newZ,.23,feet,grounded,false,1.95,[]);
  ok(q,`${spec.id} ${label} blocked at (${X},${Z}) y=${feet}`);
  X=q.x;Z=q.z;feet=q.feet;grounded=q.grounded;
 };
 for(let i=0;i<78;i++)move(X+.077, Z,'ascending first half');
 console.log('upper first',spec.id,X-cx,Z-cz,feet);
 ok(feet>=8.94,`${spec.id} reaches turning landing at 9m`);
 for(let i=0;i<41;i++)move(X,Z+.077,'turning landing');
 console.log('upper turn',spec.id,X-cx,Z-cz,feet);
 ok(Math.abs(feet-9)<.06,`${spec.id} crosses central landing`);
 for(let i=0;i<78;i++)move(X-.077,Z,'ascending second half');
 console.log('upper second',spec.id,X-cx,Z-cz,feet);
 ok(feet>=11.94,`${spec.id} reaches second floor at 12m`);
 // Transfer across the 12m ring before the next switchback.
 for(let i=0;i<41;i++)move(X,Z-.077,'transfer at 12m');
 ok(Math.abs(feet-12)<.06,`${spec.id} traverses actual second-floor ring`);
 for(let i=0;i<78;i++)move(X+.077,Z,'ascending to 15m');
 ok(feet>=14.94,`${spec.id} reaches 15m landing`);
 for(let i=0;i<41;i++)move(X,Z+.077,'turning at 15m');
 ok(Math.abs(feet-15)<.06,`${spec.id} crosses 15m landing`);
 for(let i=0;i<78;i++)move(X-.077,Z,'ascending to 18m');
 ok(feet>=17.94,`${spec.id} reaches third storey combat elevation 18m`);
 // From the interior stairwell to the new east-facing/south-facing outdoor
 // combat balcony, without ghost-walking through any facade or steel railing.
 const inward=spec.dz<0?1:-1, zInside=cz+inward*(spec.d/2-.6);
 for(let i=0;i<150&&Math.abs(Z-zInside)>.071;i++){
  move(X,Z+Math.sign(zInside-Z)*Math.min(.08,Math.abs(zInside-Z)),'along third-floor corridor');
 }
 for(let i=0;i<60&&Math.abs(X-cx)>.071;i++){
  move(X+Math.sign(cx-X)*Math.min(.08,Math.abs(cx-X)),Z,'to shooting aperture');
 }
 const zOut=cz+inward*(spec.d/2+2.2);
 for(let i=0;i<60&&Math.abs(Z-zOut)>.071;i++){
  move(X,Z+Math.sign(zOut-Z)*Math.min(.08,Math.abs(zOut-Z)),'onto lookout deck');
 }
 ok(Math.abs(feet-17.96)<.08&&grounded,`${spec.id} player lands on 18m balcony`);
 ok(Math.abs(X-cx)<.12&&Math.abs(Z-zOut)<.12,`${spec.id} balcony physically accessible`);

}
// The ground corridor remains connected from spawn to portal with the REAL
// 3D AABB collision grid, so no hidden barricade blocks completion.
const N=c.mapSize,queue=[18*N+54],mask=new Uint8Array(N*N);mask[queue[0]]=1;
for(let i=0;i<queue.length;i++){
 const k=queue[i],x=k%N,z=(k/N)|0;
 for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){
  const X=x+dx,Z=z+dz,u=Z*N+X;
  if(X<1||Z<1||X>=N-1||Z>=N-1||mask[u]||c.mapCells[Z][X]||c.worldSolidBodyCollision(X+.5,Z+.5,.23,0,1.95))continue;
  mask[u]=1;queue.push(u);
 }
}
ok(mask[96*N+54]&&mask[54*N+54], 'player can cross full ground city');
for(const lv of [1,15,35,60,90,99]){c.buildMap(lv);ok(c.ceilingHeight()<42,`other level ${lv} retains own ceiling`);}
console.log(`Stage147 sky-city routes ${n} PASS; props=${props.length} solids=${stats.boxes} grid=${stats.gridReferences} accessible=${queue.length}`);
