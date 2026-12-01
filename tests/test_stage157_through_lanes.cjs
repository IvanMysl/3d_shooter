'use strict';
// Stage157 linked corridors with full building access + new ground alleys with physical actor movement.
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
let checks=0,walks=0;const ok=(v,msg)=>{assert.ok(v,msg);checks++;};
c.buildMap(100);
const C=54.5,P=vm.runInContext('finalArenaPropBoxes()',c),towers=vm.runInContext('FINAL_CITY_TOWERS',c);
function walk(label,x,z,feet,points){
 let grounded=true;
 for(const [tx,tz] of points){
  for(let i=0;i<600&&Math.hypot(tx-x,tz-z)>.02;i++){
   const dx=tx-x,dz=tz-z,len=Math.hypot(dx,dz),f=Math.min(.06,len);
   const q=c.worldActorAdvance(x,z,x+dx/len*f,z+dz/len*f,.23,feet,grounded,false,1.95,[]);
   ok(q!==null,`${label} blocked at ${x.toFixed(3)},${z.toFixed(3)} / ${feet.toFixed(3)}`);
   x=q.x;z=q.z;feet=q.feet;grounded=q.grounded;walks++;
  }
  ok(Math.hypot(tx-x,tz-z)<.035,`${label} reached ${tx},${tz}`);
 }
 ok(grounded&&Number.isFinite(feet),`${label} grounded`);
 return feet;
}
// Ground-floor accessibility isn't proven merely by a free entry and a free
// staircase. Trace a continuous physical route between them with the same
// swept-body stepper as the real robot (no flying, teleporting or noclip).
function reachSpiral(label,spec,x,z,startZ){
 const spacing=.43,max=1800;
 const goalX=x-2.45,goalZ=z+2.45;
 const capX=spec.w/2-.65,capZ=spec.d/2-.65;
 const nodes=[[x,startZ,-1]],seen=new Set(['0,0']),queue=[0];
 let reached=-1;
 const key=(ix,iz)=>`${ix},${iz}`;
 // Search on an aligned grid rooted in the actually tested entry position.
 const dims=[Math.ceil((spec.w+.8)/spacing),Math.ceil((spec.d+.8)/spacing)];
 for(let qi=0;qi<queue.length&&queue.length<max;qi++){
  const idx=queue[qi],[X,Z,,ix=0,iz=0]=nodes[idx];
  if(Math.hypot(X-goalX,Z-goalZ)<.32){reached=idx;break;}
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const ax=ix+dx,az=iz+dz,k=key(ax,az);
   if(seen.has(k))continue;seen.add(k);
   const nx=x+ax*spacing,nz=startZ+az*spacing;
   if(Math.abs(nx-x)>capX||Math.abs(nz-z)>capZ)continue;
   const q=c.worldActorAdvance(X,Z,nx,nz,.23,0,true,false,1.95,[]);
   if(!q||Math.abs(q.feet)>.10)continue;
   nodes.push([q.x,q.z,idx,ax,az]);queue.push(nodes.length-1);
  }
 }
 ok(reached>=0,`${label}: complete ground entry -> helical stair route, explored ${queue.length} nodes`);
 // Re-trace parent chain; each accepted edge used real movement collision.
 let hops=0;for(let k=reached;k>=0;k=nodes[k][2])hops++;
 ok(hops>1,`${label}: traversed ${hops} physical waypoints`);
 return hops;
}
// Ten primary buildings: public outer entrance, open internal hall, and
// connected helical stair landing (full ascent separately verified).
let buildings=0;
for(const spec of towers){
 const x=C+spec.dx,z=C+spec.dz,side=spec.dz<0?1:-1;
 const outer=z+side*(spec.d/2+.65),inside=z+side*(spec.d/2-1.15);
 ok(!c.worldSolidBodyCollision(x,outer,.23,0,1.95),`${spec.id}: public door approach free`);
 const y=walk(spec.id+' ground entrance',x,outer,0,[[x,inside]]);
 ok(Math.abs(y)<.03,`${spec.id}: walk through open facade`);
 reachSpiral(spec.id,spec,x,z,inside);
 ok(P.some(p=>p.group==='spiral-'+spec.id&&p.kind==='stair'),`${spec.id}: real full-height internal spiral`);
 ok(!c.worldSolidBodyCollision(x-2.45,z+2.45,.23,0,1.95),`${spec.id}: stair start accessible`);
 const support=c.worldSolidStandingSupport(x-4.4,z+2.45,.23,spec.levels*6+.04);
 ok(Math.abs(support-spec.levels*6)<.08,`${spec.id}: roof is physical at ${spec.levels*6}m`);
 buildings++;
}
// Two transit stations, two exchange kiosks, two shipyard annexes.
for(const sign of [-1,1]){
 const z=C+sign*34;
 const y=walk((sign<0?'N':'S')+' transit ground entry',C,z+sign*8.3,0,[[C,z+sign*5.8]]);
 ok(Math.abs(y)<.03,'terminal concourse walkable');
 ok(Math.abs(c.worldSolidStandingSupport(C,z,.23,8.04)-8)<.045,'terminal roof solid');
 buildings++;
}
for(const [id,dx,dz] of [['WEST-EXCHANGE',-17,9],['EAST-EXCHANGE',17,-7]]){
 const x=C+dx,z=C+dz;
 ok(!c.worldSolidBodyCollision(x+2.4,z-4.55,.23,0,1.95),`${id}: exterior stair`);
 ok(!c.worldSolidBodyCollision(x,z+3.75,.23,5,1.95),`${id}: usable roof`);
 buildings++;
}
for(const [id,dx,dz,w,d,roof] of [['WEST-REPAIR',-16,-4,7,10,6],['EAST-CONTROL',24,-5,6,8,8]]){
 const x=C+dx,z=C+dz;
 const y=walk(id+' public entrance',x,z-d/2-.62,0,[[x,z-d/2+1.1]]);
 ok(Math.abs(y)<.03,`${id}: interior floor`);
 ok(Math.abs(c.worldSolidStandingSupport(x,z+.14,.23,roof+.04)-roof)<.05,`${id}: roof support ${roof}`);
 buildings++;
}
ok(buildings===16,`all 16 buildings have actual floor+roof access, got ${buildings}`);
// Bridge visual additions must NOT close any walking lanes.
const bridges=P.filter(p=>p.group?.startsWith('bridge-finish-'));
ok(bridges.length>=50&&bridges.length<120,'bounded illuminated bridge rail/truss architecture');
const groups=[...new Set(bridges.map(p=>p.group))];
ok(groups.length>=10,'independently bounded bridge districts');
// 12m cross-terminal gallery, with physically OPEN central entries to the
// bridge from both roof stairways. Cross it without bypassing the real physics.
for(const sign of [-1,1]){
 const z=C+sign*34;
 ok(!c.worldSolidBodyCollision(C-1,z+sign*1.90,.23,12,1.95),'gallery outside entry gap');
 const y=walk('gallery 12m north/south',C-1,z+sign*1.3,12,[[C+1,z],[C+5,z]]);
 ok(Math.abs(y-12)<.04,'gallery walking height stable');
 const upper=walk('boulevard 24m',C-4.6,z,24,[[C+4.6,z]]);
 ok(Math.abs(upper-24)<.04,'24m upper bridge unobstructed');
}
// 18m east/west sky streets run lengthwise along tower flanks.
for(const sign of [-1,1]){
 const x=C+sign*34;
 for(const [z0,z1] of [[C-22,C-14],[C+14,C+22]]){
  const y=walk('18m side-city bridge',x,z0,18,[[x,z1]]);
  ok(Math.abs(y-18)<.04,'side bridge support+walk');
 }
}
// Newly authored lower-deck alleys must have REAL walkable public entrances,
// clear retreat routes and physically effective cover, not decorative walls.
const alleySites=vm.runInContext('finalLowerAlleySitesCached',c),alleyGroups=P.filter(p=>p.group?.startsWith('lower-alley-'));
ok(alleySites.length>=20 && alleySites.length<=34,'at least 20 intentional new ground nooks');
ok(alleyGroups.length===alleySites.length*5+Math.ceil(alleySites.length/2),'defensive alleys plus reinforced through routes');
let inspected=0,loops=0,occlusions=0;
const rotate=(u,v,r)=>r===0?[u,v]:r===1?[-v,u]:r===2?[-u,-v]:[v,-u];
for(const site of alleySites){
 const point=(u,v)=>{const [dx,dz]=rotate(u,v,site.rotation);return [site.x+dx,site.z+dz];};
 const [startX,startZ]=point(0,-2.35),[insideX,insideZ]=point(0,-.25);
 ok(!c.worldSolidBodyCollision(startX,startZ,.23,0,1.95),`alley ${site.group} entrance clear`);
 ok(!c.worldSolidBodyCollision(insideX,insideZ,.23,0,1.95),`alley ${site.group} center clear`);
 let px=startX,pz=startZ,y=0,grounded=true;
 for(const [tx,tz] of [[insideX,insideZ],[startX,startZ]]){
  for(let j=0;j<150&&Math.hypot(tx-px,tz-pz)>.03;j++){
   const dx=tx-px,dz=tz-pz,dist=Math.hypot(dx,dz),step=Math.min(.055,dist);
   const q=c.worldActorAdvance(px,pz,px+dx/dist*step,pz+dz/dist*step,.23,y,grounded,false,1.95,[]);
   ok(q!==null,`${site.group} enter/exit swept physical step`);
   px=q.x;pz=q.z;y=q.feet;grounded=q.grounded;loops++;
  }
  ok(Math.hypot(tx-px,tz-pz)<.04,`${site.group} reachable ${tx.toFixed(1)},${tz.toFixed(1)}`);
 }
 ok(Math.abs(y)<.03&&grounded,`${site.group}: ground-level passage remains supported`);
 // The first full-height wall must block a horizontal shot.
 const wall=alleyGroups.find(q=>q.group===site.group&&q.kind==='facade');
 ok(!!wall,`${site.group}: real protective wall`);
 const b=wall.box,cx=(b[0]+b[3])/2,cz=(b[2]+b[5])/2;
 const horizontal=b[3]-b[0]>b[5]-b[2];
 const hit=c.rayWall({x:cx+(horizontal?0:-1.05),y:1.2,z:cz+(horizontal?-1.05:0)},
   {x:horizontal?0:1,y:0,z:horizontal?1:0},2.1);
 ok(!!hit&&hit.t<1.2,`${site.group}: cover truly blocks shots`);occlusions++;
 inspected++;
}
// Stage157: new through-lanes, two genuinely open exits on opposing ends.
// Verify entire centerline using the SAME actor collision stepper as gameplay,
// and confirm staggered walls block outgoing enemy shots. Check both directions.
const throughSites=vm.runInContext('finalThroughLaneSitesCached',c);
ok(throughSites.length>=10&&throughSites.length<=17,`at least ten distinct walk-through alleys, got ${throughSites.length}`);
let throughActorSteps=0,throughShots=0;
for(const site of throughSites){
 const rot=(u,v)=>site.rotation===0?[u,v]:site.rotation===1?[-v,u]:site.rotation===2?[-u,-v]:[v,-u];
 const point=(u,v)=>{const [dx,dz]=rot(u,v);return [site.x+dx,site.z+dz];};
 const [ax,az]=point(0,-2.08),[bx,bz]=point(0,2.08);
 const groupProps=P.filter(q=>q.group===site.group);
 ok(groupProps.length===6,`${site.group}: flank covers plus two solid walls`);
 for(const [fx,fz,tx,tz] of [[ax,az,bx,bz],[bx,bz,ax,az]]){
  ok(!c.worldSolidBodyCollision(fx,fz,.23,0,1.95),`${site.group}: clear street entrance`);
  const ay=walk(`${site.group} through-walk`,fx,fz,0,[[tx,tz]]);
  ok(Math.abs(ay)<.03,`${site.group}: full-height grounded passage`);
  throughActorSteps++;
 }
 const wall=groupProps.find(q=>q.kind==='facade');
 ok(!!wall,`${site.group}: solid flank wall`);
 const box=wall.box,cx=(box[0]+box[3])/2,cz=(box[2]+box[5])/2;
 const horiz=box[3]-box[0]>box[5]-box[2];
 const ray=c.rayWall({x:cx+(horiz?0:-1.05),y:1.25,z:cz+(horiz?-1.05:0)},
     {x:horiz?0:1,y:0,z:horiz?1:0},2.2);
 ok(ray&&ray.t<1.2,`${site.group}: real bullet stopping wall`);throughShots++;
}
// No second top surface on an existing deck and no forbidden changed map.
const byTop=new Map();for(const p of P){const v=p.box[4];if(!byTop.has(v))byTop.set(v,[]);byTop.get(v).push(p);}
for(const [y,items] of byTop)for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
 const a=items[i].box,b=items[j].box;
 const overlap=Math.max(0,Math.min(a[3],b[3])-Math.max(a[0],b[0])) * Math.max(0,Math.min(a[5],b[5])-Math.max(a[2],b[2]));
 ok(overlap<.0005,`coplanar deck surfaces at y=${y}, ${items[i].group}/${items[j].group}`);
}
const snap=c.worldSolidStats();ok(snap.boxes<7500&&snap.gridReferences<70000,'bounded game collision cost');
for(const n of [1,15,35,60,90,99]){c.buildMap(n);ok(c.ceilingHeight()<42,`unmodified level ${n}`);}
console.log(`Stage157 16 buildings and ${inspected} usable alleys ${checks} PASS; alleyActorSteps=${loops},throughSites=${throughSites.length},throughWalks=${throughActorSteps},throughOcclusion=${throughShots}, blockedShotChecks=${occlusions}, bridgeGroups=${groups.length}, physicalAABBs=${snap.boxes}, indexRefs=${snap.gridReferences}`);
