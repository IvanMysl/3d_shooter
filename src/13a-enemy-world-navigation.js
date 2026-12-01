// STAGE 9 — Navigation uses the same rendered 3D solids as the projectile engine.
// The flow-field remains inexpensive and shared; an enemy-specific local sensor
// avoids rails, posts and thin separators without a per-robot A* each frame.
// Overpasses retain the established ramp-target logic of enemyHeading().
let enemyNavMask=null,enemyNavEdges=null,enemyNavMaskWorld=null,enemyNavMaskMap=null,enemyNavMaskEquipment=null;
let enemyNavMaskDestroyed=-1,enemyNavMaskWorldCount=-1,
 enemyNavMaskHeights=null,enemyNavMaskGame=null;
// Stage105 — physical height must bound the VISIBLE, scaled robot mesh.
// These numbers are the actual maximum Y values of the full-detail meshes
// built by robotMaker()/buildRobotBody() in 08-robot-foundry-rigs.js. A 1.31x
// brute is over 3m tall; the old 2.13m collider let it walk THROUGH beams.
// The boss is drawn at a fixed 1.75x scale and its rigid body reaches 4.60m.
// Antennas of an elite rig are also visible physical parts of its silhouette.
const ROBOT_MESH_TOP=Object.freeze({scout:1.412,charger:1.500,shooter:2.307,
 brute:2.307,sniper:2.518,medic:2.027,warden:2.307,artillery:2.307,
 raider:2.307,boss:2.627});
function enemyBodyHeight(e){
 if(e.megaBoss)return 8.9;
 const scale=e.megaBoss?2.5:e.boss?1.75:Math.max(.76,Math.min(1.31,(Number(e.radius)||.48)/.51));
 if(e.airborne)return Math.max(2.05,2.12*scale);
 const kind=e.boss?'boss':(typeof enemyBehaviorRole==='function'?enemyBehaviorRole(e.type):e.type);
 const mesh=Math.max(ROBOT_MESH_TOP[kind]||2.307,e.type==='rammer'?1.75:0);
 const eliteMesh=e.boss||e.elite?
  (kind==='scout'||kind==='charger'?1.693:kind==='medic'?1.843:2.573):0;
 // Extra 6cm for the articulated/bobbing upper body; no fake ducking.
 return Math.max(1.68,(Math.max(mesh,eliteMesh)*scale)+(kind==='medic'?.19:.06));
}
// Stage182: one physical footprint for planning, sweeps and occupancy.
// Keep the established larger boss movement radius and small-body minimum;
// a ground actor must never use a narrower circle merely because it changes tactic.
function enemyBodyRadius(e){
 if(e.megaBoss)return 5.5;
 const raw=Number(e.radius),nominal=Number.isFinite(raw)&&raw>0?raw:.48;
 return e.airborne?Math.max(.22,Math.min(.67,nominal*.78)):
  Math.max(.22,nominal*(e.boss?.50:.45));
}
function enemyMovementRadius(e,r){
 const physical=enemyBodyRadius(e);
 return Number.isFinite(r)&&r>physical?r:physical;
}
// STAGE 10 — dynamic actors are not world-mesh boxes. Give each living robot
// a modest physical footprint, and separate crowds only when their vertical
// body intervals overlap. This is deliberately local (maximum 14 regular
// enemies) and does not dirty the static flow-field on every moving frame.
function enemyCrowdRadius(e,r=0){
 if(e?.megaBoss)return Math.max(r,5.5);
 const nominal=Math.max(.24,Number(e?.radius)||.48);
 // Airframes use a wider physical hull than the old crowd proxy. Both
 // participants must contribute that same hull, regardless of who moves.
 return Math.max(r,e?.airborne?enemyBodyRadius(e):0,Math.min(e?.boss?.90:.69,nominal*(e?.boss?.77:.69)));
}
function enemyCrowdAllows(e,x,z,r=0){
 const baseFeet=Number.isFinite(e.feetY)?e.feetY:floorHeight(e.x,e.z);
 const pose=worldActorMovePlan(x,z,Math.max(r,enemyBodyRadius(e)),baseFeet,!e.airborne,true);
 if(!pose)return false;
 return worldActorBlockers(e,r,false,true).every(o=>worldActorPairClear(e.x,e.z,x,z,baseFeet,pose.feet,enemyBodyHeight(e),o,o.radius));
}
function enemyCanOccupy(e,x,z,r=enemyBodyRadius(e)){
 r=enemyMovementRadius(e,r);
 if(!Number.isFinite(x)||!Number.isFinite(z)||collide(x,z,r))return false;
 const feet=Number.isFinite(e.feetY)?e.feetY:floorHeight(e.x,e.z);
 const pose=worldActorMovePlan(x,z,r,feet,!e.airborne,true);
 if(!pose)return false;
 return !worldSolidBodyCollision(x,z,r,pose.feet,enemyBodyHeight(e))&&
   enemyCrowdAllows(e,x,z,r);
}
// Stage111: a navigation node is a real reachable standing pose, not
// a body placed at the terrain altitude inside a 12cm steel threshold.
const groundStandardProfile=Object.freeze({radius:.26,height:1.68,key:'26:168'});
function navStandingFeet(x,z,profile,base=null){
 const r=profile.radius;
 const feet=base===null?worldTerrainFootprint(x,z,r):base;
 const pose=worldActorMovePlan(x,z,r,feet,true,true);
 return pose&&!worldSolidBodyCollision(x,z,r,pose.feet,profile.height)?pose.feet:null;
}
// Stage206: a synchronous field build shares exact canonical standing poses.
// Never keep these values between calls: even in-place geometry changes must
// be observed by the next cold build. Float64 preserves the original feet.
let groundNavStandingMemo=null;
function groundNavStandingFeet(x,z){
 const memo=groundNavStandingMemo;
 if(!memo)return navStandingFeet(x+.5,z+.5,groundStandardProfile);
 const k=z*mapSize+x;
 if(!memo.seen[k]){
  const feet=navStandingFeet(x+.5,z+.5,groundStandardProfile);
  memo.seen[k]=1;memo.feet[k]=feet===null?NaN:feet;
 }
 const feet=memo.feet[k];return Number.isNaN(feet)?null:feet;
}
function withGroundNavStandingMemo(fn){
 const previous=groundNavStandingMemo;
 groundNavStandingMemo={seen:new Uint8Array(mapSize*mapSize),feet:new Float64Array(mapSize*mapSize)};
 try{return fn();}finally{groundNavStandingMemo=previous;}
}
// On a cardinal edge, each circle-vs-rectangle overlap is a single exact
// interval. Probe every interval (and boundary), including short corner
// contacts between the old fixed .125/.25m sample positions. No new geometry.
function navPhysicalEdge(x,z,X,Z,profile,base=null){
 if(x<1||z<1||X<1||Z<1||x>=mapSize-1||z>=mapSize-1||X>=mapSize-1||Z>=mapSize-1||
    Math.abs(X-x)+Math.abs(Z-z)!==1||mapCells[z]?.[x]!==0||mapCells[Z]?.[X]!==0)return false;
 const r=profile.radius,h=profile.height,ax=Math.min(x,X)+.5,az=Math.min(z,Z)+.5;
 const alongX=x!==X,along=alongX?ax:az,across=alongX?az:ax;
 const sx=alongX?1:0,sz=alongX?0:1,events=[0,1],seen=new Set();
 const add=(b,epsilon=1e-7)=>{
  const lo=alongX?b[0]:b[2],hi=alongX?b[3]:b[5];
  const crossLo=alongX?b[2]:b[0],crossHi=alongX?b[5]:b[3];
  const d=Math.max(crossLo-across,0,across-crossHi),q=r*r-epsilon-d*d;
  if(q<=0)return false;
  const reach=Math.sqrt(q),enter=lo-reach-along,leave=hi+reach-along;
  if(leave<=0||enter>=1)return false;
  if(enter>0)events.push(enter);if(leave<1)events.push(leave);return true;
 };
 // Broadphase is the swept circle's bounding rectangle, not the entire map.
 // Include height/deck tiles and local active equipment in both renderers.
 let complex=false;
 let flat=null;
 for(let j=Math.max(0,Math.floor(az-r));j<=Math.min(mapSize-1,Math.floor(az+sz+r));j++)
 for(let i=Math.max(0,Math.floor(ax-r));i<=Math.min(mapSize-1,Math.floor(ax+sx+r));i++){
  const ground=floorHeightAtCell(i,j),deck=deckAtCell(i,j),wall=mapCells[j]?.[i]!==0;
  if(flat===null)flat=ground;
  if(wall||deck>0||ground!==flat){if(add([i,0,j,i+1,0,j+1],wall?1e-9:1e-7))complex=true;}
  // In case the first tile was higher than a later tile, include all terrain
  // contacts, not only cells whose height differs from the first one.
  if(ground>0)add([i,0,j,i+1,0,j+1]);
  for(const list of [worldSolidCount?worldSolidGrid[j*mapSize+i]:null,worldEquipmentCell(i,j)]){
   if(!list)continue;
   for(const solid of list){if(seen.has(solid)||!worldEquipmentActive(solid))continue;
    seen.add(solid);if(add(solid.box))complex=true;
   }
  }
 }
 if(!complex&&base===null)return true;
 const standard=base===null&&profile===groundStandardProfile&&groundNavStandingMemo;
 const a=standard?groundNavStandingFeet(Math.min(x,X),Math.min(z,Z)):navStandingFeet(ax,az,profile,base);
 const b=standard?groundNavStandingFeet(Math.max(x,X),Math.max(z,Z)):navStandingFeet(ax+sx,az+sz,profile,base);
 if(a===null||b===null)return false;
 // No local solids, wall, deck or changing terrain: the entire corridor is
 // constant height. This matters for the large Canvas mission flood fills.
 if(!complex)return Math.abs(a-b)<.00001;
 events.sort((a,b)=>a-b);
 const probes=[0];
 for(let i=1;i<events.length;i++){
  const previous=events[i-1],next=events[i];
  if(next-previous>1e-10){probes.push((previous+next)/2,next);}
 }
 // Both directions must be possible from the canonical node support. This
 // is deliberately conservative for stairs that need several stacked lifts.
 // At a given probe, identical incoming feet imply the exact same static
 // move/collision result in either direction. Different step histories must
 // still be evaluated separately. The memo lives only for this edge.
 const probeIn=[],probeOut=[];
 const walk=(from,to,reverse)=>{
  let feet=from;
  for(let i=0;i<probes.length;i++){
   const k=reverse?probes.length-1-i:i,t=probes[k];
   if(reverse&&probeIn[k]===feet){feet=probeOut[k];continue;}
   const px=ax+sx*t,pz=az+sz*t;
   const pose=worldActorMovePlan(px,pz,r,feet,true,true);
   if(!pose||worldSolidBodyCollision(px,pz,r,pose.feet,h))return false;
   if(!reverse){probeIn[k]=feet;probeOut[k]=pose.feet;}
   feet=pose.feet;
  }
  return Math.abs(feet-to)<.00001;
 };
 return walk(a,b,false)&&walk(b,a,true);
}
// Cached standard ground graph. Include deck/renderer identity in addition
// to mesh count and live equipment revisions; never reuse a stale route.
let enemyNavMaskDecks=null,enemyNavMaskGL=null;
function enemyNavTile(x,z){
 if(x<1||z<1||x>=mapSize-1||z>=mapSize-1||mapCells[z]?.[x]!==0)return false;
 const equipment=worldEquipmentGrid(),destroyed=Number(game?.nodesDestroyed)||0;
 if(!enemyNavMask||!enemyNavEdges||enemyNavMaskDestroyed!==destroyed||enemyNavMask.length!==mapSize*mapSize||
     enemyNavMaskWorld!==worldSolidGrid||enemyNavMaskWorldCount!==worldSolidCount||
     enemyNavMaskHeights!==heightCells||enemyNavMaskDecks!==deckCells||enemyNavMaskGL!==glReady||enemyNavMaskGame!==game||
     enemyNavMaskMap!==mapCells||enemyNavMaskEquipment!==equipment){
  enemyNavMask=new Int8Array(mapSize*mapSize);enemyNavEdges=new Int8Array(mapSize*mapSize*4);
  enemyNavMaskWorld=worldSolidGrid;enemyNavMaskMap=mapCells;enemyNavMaskEquipment=equipment;
  enemyNavMaskDestroyed=destroyed;enemyNavMaskWorldCount=worldSolidCount;
  enemyNavMaskHeights=heightCells;enemyNavMaskDecks=deckCells;enemyNavMaskGL=glReady;enemyNavMaskGame=game;
 }
 const index=z*mapSize+x;
 if(enemyNavMask[index]===0)enemyNavMask[index]=groundNavStandingFeet(x,z)===null?-1:1;
 return enemyNavMask[index]>0;
}
function enemyNavEdge(x,z,X,Z){
 if(Math.abs(x-X)+Math.abs(z-Z)!==1||!enemyNavTile(x,z)||!enemyNavTile(X,Z))return false;
 // Keep the explicit terrain step guard even when a test mutates a height
 // in-place; production terrain is replaced atomically when a map loads.
 if(Math.abs(floorHeightAtCell(x,z)-floorHeightAtCell(X,Z))>.245)return false;
 const dir=X>x?0:X<x?1:Z>z?2:3,key=(z*mapSize+x)*4+dir;
 if(!enemyNavEdges[key]){
  const clear=navPhysicalEdge(x,z,X,Z,groundStandardProfile);
  enemyNavEdges[key]=clear?1:-1;enemyNavEdges[(Z*mapSize+X)*4+(dir^1)]=enemyNavEdges[key];
 }
 return enemyNavEdges[key]===1;
}
// Stage112: mission routes use the operator's real .23m radius and 1.95m
// body height, not a scout's .26m / 1.68m proxy. Separate cache prevents
// player route queries from corrupting the shared NPC ground graph.
const playerNavProfile=Object.freeze({radius:.23,height:1.95,key:'23:195'});
let playerNavGraph=null;
// Stage208: the operator graph and mission/equipment indices also own a
// previous game reference. Discard them on scene exit, not on pause.
function campaignSceneGeometryLeave(){
 playerNavGraph=null;
 if(typeof worldEquipmentIndexCache!=='undefined')worldEquipmentIndexCache=null;
 if(typeof missionWaypointGroundCache!=='undefined')missionWaypointGroundCache=null;
 if(typeof missionGuideCache!=='undefined')missionGuideCache=null;
 if(typeof missionSitesCache!=='undefined')missionSitesCache=null;
 if(typeof missionUpperExitCache!=='undefined')missionUpperExitCache=null;
}
function campaignSceneGeometryPrune(){
 if((playerNavGraph&&playerNavGraph.revision[0]!==game)||
    (typeof worldEquipmentIndexCache!=='undefined'&&worldEquipmentIndexCache&&worldEquipmentIndexCache.game!==game)||
    (typeof missionWaypointGroundCache!=='undefined'&&missionWaypointGroundCache&&missionWaypointGroundCache.game!==game)||
    (typeof missionGuideCache!=='undefined'&&missionGuideCache&&missionGuideCache.game!==game))campaignSceneGeometryLeave();
}

function playerNavState(){
 const revision=[game,mapCells,heightCells,deckCells,glReady,worldSolidGrid,worldSolidCount,worldEquipmentGrid(),Number(game?.nodesDestroyed)||0,mapSize];
 if(!playerNavGraph||revision.some((v,i)=>v!==playerNavGraph.revision[i]))
  playerNavGraph={revision,tiles:new Int8Array(mapSize*mapSize),edges:new Int8Array(mapSize*mapSize*4)};
 return playerNavGraph;
}
function playerNavTile(x,z){
 if(x<1||z<1||x>=mapSize-1||z>=mapSize-1||mapCells[z]?.[x]!==0)return false;
 const graph=playerNavState(),idx=z*mapSize+x;
 if(!graph.tiles[idx])graph.tiles[idx]=navStandingFeet(x+.5,z+.5,playerNavProfile)===null?-1:1;
 return graph.tiles[idx]>0;
}
function playerNavEdge(x,z,X,Z){
 if(Math.abs(x-X)+Math.abs(z-Z)!==1||!playerNavTile(x,z)||!playerNavTile(X,Z))return false;
 if(Math.abs(floorHeightAtCell(x,z)-floorHeightAtCell(X,Z))>.245)return false;
 const graph=playerNavState(),dir=X>x?0:X<x?1:Z>z?2:3,idx=(z*mapSize+x)*4+dir;
 if(!graph.edges[idx]){
  graph.edges[idx]=navPhysicalEdge(x,z,X,Z,playerNavProfile)?1:-1;
  graph.edges[(Z*mapSize+X)*4+(dir^1)]=graph.edges[idx];
 }
 return graph.edges[idx]===1;
}
function enemyPathClear(e,tx,tz,targetFeet=null){
 if(!lineClear(e.x,e.z,tx,tz))return false;
 const span=Math.hypot(tx-e.x,tz-e.z),r=enemyBodyRadius(e);
 const matches=feet=>e.airborne||!Number.isFinite(targetFeet)||Math.abs(feet-targetFeet)<=.35;
 if(!(span>.0001))return matches(Number.isFinite(e.feetY)?e.feetY:floorHeight(e.x,e.z));
 const n=Math.max(1,Math.ceil(span/.24));
 let pose={feet:Number.isFinite(e.feetY)?e.feetY:floorHeight(e.x,e.z),grounded:!e.airborne};
 let x=e.x,z=e.z;
 // Exact contact intervals within local segments, including the endpoint.
 for(let i=1;i<=n;i++){
  const X=e.x+(tx-e.x)*i/n,Z=e.z+(tz-e.z)*i/n;
  pose=worldActorSweepPlan(x,z,X,Z,r,pose.feet,pose.grounded,true,enemyBodyHeight(e));
  if(!pose)return false;x=X;z=Z;
 }
 return matches(pose.feet);
}
// STAGE90 — Canvas shortcuts still have real raised terrain, even without a
// WebGL mesh or any dynamic equipment. The cheap shortcut may be used only
// when its *actual ground path* has no step beyond the walker's 0.245m limit.
// Sampling at the same 0.24m spacing as enemyPathClear keeps the result
// conservative without performing expensive per-sample 3D AABB queries.
// Flying/upper-deck robots need the full 3D check, never a ground-only shortcut.
function enemyFlatShortcutSafe(e,p){
 if(e.airborne)return false;
 const r=enemyBodyRadius(e),start=worldTerrainFootprint(e.x,e.z,r), feet=Number.isFinite(e.feetY)?e.feetY:start;
 if(Math.abs(feet-start)>.26)return false;
 if(Number.isFinite(p.feetY)&&Math.abs(p.feetY-floorHeight(p.x,p.z))>.26)return false;
 const dx=p.x-e.x,dz=p.z-e.z,span=Math.hypot(dx,dz),n=Math.max(1,Math.ceil(span/.24));
 let previous=start,x0=e.x,z0=e.z;
 for(let i=1;i<=n;i++){
  const X=e.x+dx*i/n,Z=e.z+dz*i/n;
  for(const t of worldMotionProbes(x0,z0,X,Z,r)){
   const x=x0+(X-x0)*t,z=z0+(Z-z0)*t,current=worldTerrainFootprint(x,z,r);
   if(collide(x,z,r)||Math.abs(current-previous)>.245||worldDeckBodyCollision(x,z,r,current,enemyBodyHeight(e)))return false;
   previous=current;
  }
  x0=X;z0=Z;
 }
 return true;
}
// Cached direct-route probe; near the target it is sampled frequently enough
// to react to movement, without testing dozens of boxes for every bot each tick.
// Keep large transient references OUT of the enumerable enemy object: saveRun
// serializes game.enemies verbatim. Weak keys also release discarded robots.
const enemyDirectRevisionCache=new WeakMap();
function enemyDirectRoute(e,p){
 if(!Number.isFinite(e.x)||!Number.isFinite(e.z)||
    !Number.isFinite(p.x)||!Number.isFinite(p.z)||
    !lineClear(e.x,e.z,p.x,p.z))return false;
 // A player standing on a real upper deck cannot be reached by a ground
 // robot via the *underpass* directly beneath it. Require stair/roof routing
 // until the robot has physically reached that elevation. Flying robots can
 // still use their own true 3D line-of-travel check.
 if(game?.sector!==100&&!e.airborne&&Number.isFinite(p.feetY)&&
    p.feetY>floorHeight(p.x,p.z)+.30&&
    Math.abs(p.feetY-(Number.isFinite(e.feetY)?e.feetY:floorHeight(e.x,e.z)))>.35)return false;
 // Stage89: a Canvas scene (or a WebGL scene with zero baked mesh boxes)
 // can STILL contain visible, solid reactor/station/archive housings. The
 // movement engine always checks those AABBs; do not skip them in the AI's
 // direct-route probe merely because the static world mesh is unavailable.
 // Preserve the cheap route on truly empty, flat maps.
 // Most nearby equipment is nowhere near THIS particular shortcut. Before
 // launching a swept multi-sample AABB test, use a conservative 1.5m
 // broadphase around the segment. That exceeds the largest NPC footprint +
 // current steel half-width, so it cannot hide a genuine body collision.
 const padding=1.5,loX=Math.min(e.x,p.x)-padding,hiX=Math.max(e.x,p.x)+padding,
  loZ=Math.min(e.z,p.z)-padding,hiZ=Math.max(e.z,p.z)+padding;
 const nearPath=o=>o&&o.x>=loX&&o.x<=hiX&&o.z>=loZ&&o.z<=hiZ;
 const hasNearbyEquipment=!!(game?.nodes?.some(n=>!n.dead&&nearPath(n))||
  game?.devices?.some(nearPath)||
  (game?.mission?.type==='recovery'&&game.mission.caches?.some(nearPath)));
 if(!worldSolidCount&&!isBalconySector()&&!hasNearbyEquipment&&
    enemyFlatShortcutSafe(e,p))return true;
 const now=Number(game?.t)||0;
 // A destroyed reactor physically disappears. Its former no-go route must
 // reopen immediately, even within the short memoization window.
 const destroyed=Number(game?.nodesDestroyed)||0;
 const revision=[mapCells,heightCells,deckCells,glReady,worldSolidGrid,worldSolidCount,worldEquipmentGrid(),destroyed,e.feetY,p.feetY,enemyBodyRadius(e),enemyBodyHeight(e),!!e.airborne];
 const previousRevision=enemyDirectRevisionCache.get(e);
 if(previousRevision&&revision.every((v,i)=>v===previousRevision[i])&&e.navSeenUntil>now&&e.navSeenX!==undefined&&e.navSeenDestroyed===destroyed&&
    e.x===e.navSeenX&&e.z===e.navSeenZ&&
    p.x===e.navGoalX&&p.z===e.navGoalZ)return !!e.navSeenClear;
 const clear=enemyPathClear(e,p.x,p.z,p.feetY);
 e.navSeenX=e.x;e.navSeenZ=e.z;e.navGoalX=p.x;e.navGoalZ=p.z;
 e.navSeenClear=clear;e.navSeenUntil=now+.22+(e.id%5)*.017;
 e.navSeenDestroyed=destroyed;enemyDirectRevisionCache.set(e,revision);
 return clear;
}
// Stage183: each call has ONE horizontal travel budget. A partly successful
// sweep must not grant a second full movement allowance. The weak state is
// transient (never serialized); use attempted metres rather than frames so
// the avoidance preference does not expire twice as fast at 120 FPS.
const enemyAvoidanceState=new WeakMap();
// Stage189: two ordinary walkers trying to exchange positions in a narrow
// passage must not both repeatedly reverse. Grant one actor a temporary,
// bounded yielding manoeuvre; all steps still use the normal swept physics.
// Only observed ally movement intents are used; no player position or goal.
const cityTrafficIntent=new WeakMap(),cityTrafficPair=new WeakMap(),cityTrafficCooldown=new WeakMap();
function cityTrafficEligible(e){return game?.sector===100&&!e.airborne&&!e.boss&&!e.megaBoss&&!e.guardPostId&&
 !e.dead&&e.hp>0&&Number.isFinite(e.feetY);}
// Stage192: bounded right-of-way credit is awarded for an actual yielding
// manoeuvre or a completed passage, never for motionless retries. Weak keys and game identity keep
// fairness local to the current run; this is not part of a checkpoint.
const cityTrafficCredit=new WeakMap();
function cityTrafficCreditOf(a,now){
 const c=cityTrafficCredit.get(a);return c?.game===game&&now>=c.time?c.value:0;
}
function cityTrafficYieldMove(pair,a,dx,dz,r){
 const x=a.x,z=a.z;moveEntity(a,dx,dz,r);
 const moved=Math.hypot(a.x-x,a.z-z);
 if(moved>0){pair.effort??=new Map();pair.effort.set(a,(pair.effort.get(a)||0)+moved);}
}
// Keep credit local to an opposing lane. Do not change right-of-way
// while fresh transverse intents compete at the same junction.
function cityTrafficCrossing(e,o,ux,uz,now,members){
 const x=(e.x+o.x)*.5,z=(e.z+o.z)*.5;
 return game.enemies.some(a=>{
  if(a===e||a===o||members?.includes(a)||!cityTrafficEligible(a)||Math.abs(a.feetY-e.feetY)>.12||Math.hypot(a.x-x,a.z-z)>3)return false;
  const i=cityTrafficIntent.get(a);
  return i?.game===game&&now>=i.time&&now-i.time<=.20&&Math.abs(i.ux*ux+i.uz*uz)<.75;
 });
}
// Stage193: temporarily drain transverse traffic out of an active crossing.
// Only an observed, opposed transverse pair on the same floor is eligible.
const cityCrossWait=new WeakMap(),cityCrossGoal=new WeakMap();
function cityCrossAttach(pair,now){
 if(!pair.crossing||pair.group)return;
 const {yield:a,pass:b,ux,uz}=pair,x=(a.x+b.x)*.5,z=(a.z+b.z)*.5;
 // Remembered goals in the actual combat loop have a .70m stopping band.
 // A robot parking inside the exit bay may trap the yielding queue. Leave
 // such short approaches to the existing traffic protocol instead.
 const goal=cityCrossGoal.get(b);
 if(goal?.game===game&&now>=goal.time&&now-goal.time<=.20&&goal.memory&&
    (x-goal.x)*ux+(z-goal.z)*uz<2.20+enemyCrowdRadius(a)+enemyCrowdRadius(b)+.075+.70)return;
 const candidates=[];
 for(const o of game.enemies){
  if(o===a||o===b||!cityTrafficEligible(o)||cityTrafficPair.has(o)||cityDenseMember.has(o)||cityCrossGet(o,now)||Math.abs(o.feetY-a.feetY)>.12)continue;
  const i=cityTrafficIntent.get(o);if(!i||i.game!==game||now<i.time||now-i.time>.20||Math.abs(i.ux*ux+i.uz*uz)>.35)continue;
  const longitudinal=(o.x-x)*ux+(o.z-z)*uz,side=(o.x-x)*(-uz)+(o.z-z)*ux;
  if(Math.abs(longitudinal)>.85||Math.abs(side)>1.6||side*(i.ux*(-uz)+i.uz*ux)>=0)continue;
  const q=worldActorSweepPlan(o.x,o.z,x,z,enemyBodyRadius(o),o.feetY,true,true,enemyBodyHeight(o));
  if(!q||Math.abs(q.feet-o.feetY)>.045)continue;
  candidates.push({o,i,side});
 }
 const plus=candidates.find(v=>v.side>0),minus=candidates.find(v=>v.side<0);
 if(!plus||!minus||plus.i.ux*minus.i.ux+plus.i.uz*minus.i.uz>-.85)return;
 const waits=[];
 for(const v of [plus,minus]){
  const sign=Math.sign(v.side),clear= Math.max(1.25,enemyCrowdRadius(v.o)+Math.max(enemyCrowdRadius(a),enemyCrowdRadius(b))+.45);
  const delta=Math.max(0,clear-Math.abs(v.side));
  const w={pair,ux:v.i.ux,uz:v.i.uz,x:v.o.x-uz*sign*delta,z:v.o.z+ux*sign*delta,feet:v.o.feetY};
  const q=worldActorSweepPlan(v.o.x,v.o.z,w.x,w.z,enemyBodyRadius(v.o),w.feet,true,true,enemyBodyHeight(v.o));
  if(!q||Math.abs(q.feet-w.feet)>.045)return;
  waits.push([v.o,w]);
 }
 pair.crossWait=waits;
 for(const [o,w] of waits)cityCrossWait.set(o,w);
}
function cityCrossGet(e,now){
 const w=cityCrossWait.get(e);if(!w)return null;
 const p=w.pair;
 const fresh=a=>{const i=cityTrafficIntent.get(a);return i?.game===game&&now>=i.time&&now-i.time<=.20;};
 if(!fresh(p.yield)||!fresh(p.pass)||!cityTrafficEligible(e)||!game.enemies.includes(e)||p.game!==game||p.world!==worldSolidGrid||p.count!==worldSolidCount||p.destroyed!==(Number(game?.nodesDestroyed)||0)||now<p.start||now-p.start>14||Math.abs(e.feetY-w.feet)>.12||cityTrafficPair.get(p.yield)!==p||cityTrafficPair.get(p.pass)!==p||!cityTrafficEligible(p.yield)||!cityTrafficEligible(p.pass)||!game.enemies.includes(p.yield)||!game.enemies.includes(p.pass)){
  cityCrossWait.delete(e);return null;
 }
 return w;
}
function cityCrossMove(e,ux,uz,amount,r,now){
 const w=cityCrossGet(e,now);if(!w)return false;
 if(ux*w.ux+uz*w.uz<.65){cityCrossWait.delete(e);return false;}
 const dx=w.x-e.x,dz=w.z-e.z,d=Math.hypot(dx,dz);
 if(d>.025){const step=Math.min(amount,d);moveEntity(e,dx/d*step,dz/d*step,r);}
 return true;
}
function cityTrafficRelease(pair,now,completed=false){
 for(const [a,w] of pair.crossWait||[])if(cityCrossWait.get(a)===w)cityCrossWait.delete(a);
 const yielding=pair.group?.yielding||[pair.yield],passing=pair.group?.passing||[pair.pass];
 const served=yielding.filter(a=>completed||(pair.effort?.get(a)||0)>=.20);
 if(served.length&&!pair.credited&&pair.game===game&&!pair.crossing&&!cityTrafficCrossing(pair.yield,pair.pass,pair.ux,pair.uz,now,pair.group?.members)){
  pair.credited=true;
  const reward=(a,delta)=>cityTrafficCredit.set(a,{game,time:now,value:clamp(cityTrafficCreditOf(a,now)+delta,-8,8)});
  for(const a of served)reward(a,1);
  for(const a of passing)reward(a,-1);
 }
 for(const a of pair.group?.members||[pair.yield,pair.pass]){if(cityTrafficPair.get(a)===pair){cityTrafficPair.delete(a);cityTrafficCooldown.set(a,{game,until:now+.6});}}
}
// Stage191: extend a newly detected head-on pair to its physically connected
// same-direction queues. A yielding queue backs out as a unit; every actor
// still moves through the regular collision solver with its own step budget.
function cityTrafficGroup(pair,now){
 const {ux,uz}=pair,axis=(a,b)=>(a.x-b.x)*ux+(a.z-b.z)*uz,
  lateral=(a,b)=>(a.x-b.x)*(-uz)+(a.z-b.z)*ux;
 const used=new Set([pair.yield,pair.pass]);
 const collect=(head,sign)=>{const queue=[head];
  for(let tail=head;queue.length<8;){let next=null,best=Infinity;
   for(const o of game.enemies){if(used.has(o)||!cityTrafficEligible(o)||cityTrafficPair.has(o)||cityDenseMember.has(o)||cityCrossGet(o,now)||Math.abs(o.feetY-head.feetY)>.12)continue;
    const i=cityTrafficIntent.get(o);if(!i||i.game!==game||now-i.time>.20||now<i.time||sign*(i.ux*ux+i.uz*uz)<.90)continue;
    const back=-sign*axis(o,tail),sum=enemyCrowdRadius(o)+enemyCrowdRadius(tail);
    if(back<=0||back>sum+.65||Math.abs(lateral(o,tail))>sum*.55||back>=best)continue;
    const q=worldActorSweepPlan(o.x,o.z,tail.x,tail.z,enemyBodyRadius(o),o.feetY,true,true,enemyBodyHeight(o));
    if(!q||Math.abs(q.feet-o.feetY)>.045)continue;next=o;best=back;
   }if(!next)break;used.add(next);queue.push(next);tail=next;
  }return queue;
 };
 const yielding=collect(pair.yield,1),passing=collect(pair.pass,-1);
 if(used.size<=2)return;
 pair.group={yielding,passing,members:[...used],lane:{x:pair.pass.x,z:pair.pass.z},slots:new Map(),distance:new Map(),done:new Set()};
 for(const a of used)cityTrafficPair.set(a,pair);
}
function cityTrafficGroupValid(pair,now){
 const g=pair.group;
 if(pair.game!==game||pair.world!==worldSolidGrid||pair.count!==worldSolidCount||pair.destroyed!==(Number(game?.nodesDestroyed)||0)||now<pair.start||now-pair.start>20)return false;
 for(const a of g.members){
  if(!cityTrafficEligible(a)||!game.enemies.includes(a)||Math.abs(a.feetY-pair.yield.feetY)>.12)return false;
  // A passed member may stop requesting movement at its destination.
  // Only exempt it from freshness while it remains beyond the whole queue.
  if(g.passing.includes(a)&&cityTrafficGroupPassed(pair,a)){g.done.add(a);continue;}
  if(g.done.has(a))return false;
  const i=cityTrafficIntent.get(a),sign=g.yielding.includes(a)?1:-1;
  if(!i||i.game!==game||now-i.time>.20||now<i.time||sign*(i.ux*pair.ux+i.uz*pair.uz)<.65)return false;
 }
 return true;
}
function cityTrafficGroupPassed(pair,a){
 return pair.group.yielding.every(y=>(a.x-y.x)*pair.ux+(a.z-y.z)*pair.uz< -enemyCrowdRadius(a)-enemyCrowdRadius(y)-.075);
}
function cityTrafficGroupMove(pair,e,amount,r,now){
 const g=pair.group;
 if(!cityTrafficGroupValid(pair,now)){cityTrafficRelease(pair,now);return false;}
 if(g.passing.includes(e))return false;
 if(g.passing.every(a=>cityTrafficGroupPassed(pair,a))){cityTrafficRelease(pair,now,true);return false;}
 const {ux,uz}=pair,feet=e.feetY,h=enemyBodyHeight(e),blockers=worldActorBlockers(e,r,false,true),
  clearance=enemyCrowdRadius(e,r)+Math.max(...g.passing.map(a=>enemyCrowdRadius(a)))+.10,
  lateral=(e.x-g.lane.x)*(-uz)+(e.z-g.lane.z)*ux;
 const sweep=(x,z)=>{const q=worldActorSweepPlan(e.x,e.z,x,z,r,feet,true,true,h,blockers);return q&&Math.abs(q.feet-feet)<.045;};
 const move=(x,z)=>{const d=Math.hypot(x-e.x,z-e.z);if(d>.015){const step=Math.min(amount,d);cityTrafficYieldMove(pair,e,(x-e.x)/d*step,(z-e.z)/d*step,r);}};
 let slot=g.slots.get(e);
 if(slot){if(Math.hypot(slot.x-e.x,slot.z-e.z)<=.025)return true;
  if(sweep(slot.x,slot.z)){move(slot.x,slot.z);return true;}g.slots.delete(e);}
 if(Math.abs(lateral)>=clearance){g.slots.set(e,{x:e.x,z:e.z});return true;}
 for(const side of [1,-1]){const shift=side*clearance-lateral,x=e.x-uz*shift,z=e.z+ux*shift;
  if(Math.abs(shift)<=2*clearance&&sweep(x,z)){g.slots.set(e,{x,z});move(x,z);return true;}}
 // A blocked front member waits for its own tail to clear the retreat lane.
 const distance=g.distance.get(e)||0;if(distance>=8){cityTrafficRelease(pair,now);return false;}
 const step=Math.min(amount,8-distance),x=e.x-ux*step,z=e.z-uz*step;
 if(sweep(x,z)){const ax=e.x,az=e.z;cityTrafficYieldMove(pair,e,-ux*step,-uz*step,r);g.distance.set(e,distance+Math.hypot(e.x-ax,e.z-az));}
 return true;
}
function cityTrafficActive(e,ux,uz,amount,r,now){
 const pair=cityTrafficPair.get(e);if(!pair)return false;
 if(pair.group)return cityTrafficGroupMove(pair,e,amount,r,now);
 const a=pair.yield,b=pair.pass,other=e===a?b:a,intent=cityTrafficIntent.get(other);
 const forward=e===a?1:-1;
 if(pair.game!==game||pair.world!==worldSolidGrid||pair.count!==worldSolidCount||pair.destroyed!==(Number(game?.nodesDestroyed)||0)||!cityTrafficEligible(a)||!cityTrafficEligible(b)||!game.enemies.includes(other)||
    !intent||intent.game!==game||now-intent.time>.20||now<intent.time||now<pair.start||now-pair.start>14||
    forward*(ux*pair.ux+uz*pair.uz)<.65||Math.abs(a.feetY-b.feetY)>.12){cityTrafficRelease(pair,now);return false;}
 // A follower can enter the constriction after the first two actors paired.
 // Probe at most four times per simulated second, before a passing slot is
 // committed; transfer already-spent retreat distance to the group.
 if(!pair.crossWait?.some(([o,w])=>cityCrossWait.get(o)===w)&&!pair.slot&&pair.distance<1.5&&now>=(pair.nextGroupProbe??pair.start+.25)){
  pair.nextGroupProbe=now+.25;cityTrafficGroup(pair,now);
  if(pair.group){pair.group.distance.set(a,pair.distance);return cityTrafficGroupMove(pair,e,amount,r,now);}
 }
 const along=(b.x-a.x)*pair.ux+(b.z-a.z)*pair.uz;
 const cross=Math.abs((b.x-a.x)*pair.uz-(b.z-a.z)*pair.ux);
 const clearance=enemyCrowdRadius(a)+enemyCrowdRadius(b)+.075;
 if(along< -clearance){cityTrafficRelease(pair,now,true);return false;}
 // The passing actor advances normally but skips its reversing detour if
 // blocked by the yielding actor (handled after the primary step below).
 if(e!==a)return false;
 const feet=e.feetY,h=enemyBodyHeight(e),blockers=worldActorBlockers(e,r,false,true);
 const sweep=(x,z)=>{const q=worldActorSweepPlan(e.x,e.z,x,z,r,feet,true,true,h,blockers);return q&&Math.abs(q.feet-feet)<.045;};
 if(pair.slot){
  const dx=pair.slot.x-e.x,dz=pair.slot.z-e.z,d=Math.hypot(dx,dz);
  if(d<=.035)return true; // wait until the other actor has passed
  if(sweep(pair.slot.x,pair.slot.z)){const step=Math.min(amount,d);cityTrafficYieldMove(pair,e,dx/d*step,dz/d*step,r);return true;}
  pair.slot=null;
 }
 // Look for a real same-height passing bay on either side. The offset is
 // relative to the other actor's current lane, not a hard-coded body size.
 if(cross>=clearance&&along>=0){pair.slot={x:e.x,z:e.z};return true;}
 for(const side of [1,-1]){
  const lateral=(e.x-b.x)*(-pair.uz)+(e.z-b.z)*pair.ux;
  const shift=side*clearance-lateral;
  const x=e.x-pair.uz*shift,z=e.z+pair.ux*shift;
  if(Math.abs(shift)<=2*clearance&&sweep(x,z)){
   pair.slot={x,z};const d=Math.hypot(x-e.x,z-e.z);if(d>.035){const step=Math.min(amount,d);cityTrafficYieldMove(pair,e,(x-e.x)/d*step,(z-e.z)/d*step,r);}return true;
  }
 }
 // No passing bay yet: retreat, but never for an unbounded distance/time.
 if(pair.distance>=6){cityTrafficRelease(pair,now);return false;}
 const step=Math.min(amount,6-pair.distance),x=e.x-pair.ux*step,z=e.z-pair.uz*step;
 if(!sweep(x,z)){cityTrafficRelease(pair,now);return false;}
 const oldX=e.x,oldZ=e.z;cityTrafficYieldMove(pair,e,-pair.ux*step,-pair.uz*step,r);
 pair.distance+=Math.hypot(e.x-oldX,e.z-oldZ);return true;
}
// A verified yielding slot can temporarily leave the straight goal ray.
// Keep the underlying requested travel direction during that manoeuvre,
// instead of letting the planner stop/turn and cancel the pair at a corner.
// Only the caller's known same-floor goal is consulted. A changed goal or
// a stale/dead counterpart immediately restores the ordinary planner.
// Stage196: conservative reservation for a dense, straight, same-floor
// junction. Only observed distinct goals are used. Reserve a complete
// feasible schedule before moving anyone; ordinary traffic remains fallback.
const cityDenseGoal=new WeakMap(),cityDenseMember=new WeakMap(),cityDenseScan=new WeakMap(),cityDenseHeavy=new WeakMap(),cityDenseActive=new WeakMap();
function cityDenseSegmentDistance(p,a,b){
 const dx=b.x-a.x,dz=b.z-a.z,len=dx*dx+dz*dz,t=len?clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/len,0,1):0;
 return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t);
}
function cityDenseRelease(s){for(const a of s.members)if(cityDenseMember.get(a)===s)cityDenseMember.delete(a);cityDenseActive.get(s.game)?.delete(s);}
function cityDensePrune(g,now){const plans=cityDenseActive.get(g);if(plans)for(const s of plans)if(!cityDenseValid(s,now))cityDenseRelease(s);}
function cityDenseValid(s,now){
 if(s.game!==game||s.world!==worldSolidGrid||s.count!==worldSolidCount||s.destroyed!==(Number(game?.nodesDestroyed)||0)||now<s.start||now-s.start>(s.members.length>8?75:55))return false;
 for(const a of s.members){
  if(!cityTrafficEligible(a)||!game.enemies.includes(a)||a.stun>0||cityTrafficPair.has(a)||cityCrossWait.has(a)||Math.abs(a.feetY-s.feet)>.045||(enemyCrowdRadius(a)!==s.radii.get(a)||enemyBodyRadius(a)!==s.body.get(a)||enemyBodyHeight(a)!==s.heights.get(a)))return false;
  const g=cityDenseGoal.get(a),p=s.goals.get(a);
  if(!s.done.has(a)&&(!g||g.game!==game||now<g.time||now-g.time>.22))return false;
  if(g?.game===game&&now>=g.time&&now-g.time<=.22&&(Math.hypot(g.x-p.x,g.z-p.z)>.12||Math.abs(g.feet-p.feet)>.045||g.memory!==p.memory))return false;
  const q=s.poses.get(a);
  const act=s.batches[s.index]?.find(v=>v.a===a&&!v.done);
  if(act){if(now-(act.progress??s.batchStart)>2||cityDenseSegmentDistance(a,act.from,act.q)>.12)return false;}
  else if(Math.hypot(a.x-q.x,a.z-q.z)>.12)return false;
 }
 return true;
}
function cityDenseBuild(e,now){
 // Bound the scan even when no plausible junction exists. A failed full
 // geometric plan is retried only after a longer delay.
 const last=cityDenseScan.get(e),heavy=cityDenseHeavy.get(game);
 if(last?.game===game&&now>=last.time&&now-last.time<.10)return null;
 if(heavy!==undefined&&now>=heavy&&now-heavy<.75)return null;
 if(game.enemies.length<5)return null;
 // Thirteen eligible neighbors already prove this reservation is outside
 // its supported size. Preserve array order and exact radius comparisons,
 // but do not scan the remainder of a crowded battle just to reject it.
 const collectNearby=radius=>{const found=[];game.enemies.some(a=>{
  if(cityTrafficEligible(a)&&Math.abs(a.feetY-e.feetY)<.045&&Math.hypot(a.x-e.x,a.z-e.z)<radius)found.push(a);
  return found.length>12;
 });return found;};
 let nearby=collectNearby(9);
 // Stage198: a larger queue can span slightly more than the old scan radius.
 // Retain the established small-group behaviour; extend only dense queues.
 if(nearby.length>8&&nearby.length<=12)nearby=collectNearby(10.5);
 if(nearby.length<5||nearby.length>12){cityDenseScan.set(e,{game,time:now});return null;}
 // Stage197: even incomplete goal registration must consume the light scan.
 cityDenseScan.set(e,{game,time:now});
 if(nearby.some(a=>{const g=cityDenseGoal.get(a);return !g||g.game!==game||now<g.time||now-g.time>.20;}))return null;
 const eligible=nearby.filter(a=>!a.stun&&!cityTrafficPair.has(a)&&!cityCrossGet(a,now)&&!cityDenseMember.has(a)).map(a=>({a,g:cityDenseGoal.get(a)})).filter(({a,g})=>g?.game===game&&now>=g.time&&now-g.time<=.20&&Math.abs(g.feet-a.feetY)<.045&&Math.hypot(g.x-a.x,g.z-a.z)>3.2);
 if(eligible.length!==nearby.length)return null;
 const large=eligible.length>8,armLimit=large?5:4.5,feet=e.feetY;
 let candidates=eligible.map(({a,g})=>({a,g,axis:Math.abs(g.x-a.x)>Math.abs(g.z-a.z)?0:1})).filter(({a,g,axis})=>Math.abs(axis?g.x-a.x:g.z-a.z)<.16);
 let h=candidates.find(v=>!v.axis),v=candidates.find(v=>v.axis),cx=v?.g.x,cz=h?.g.z,turning=false;
 const pos=(axis,t,l=0)=>axis?{x:cx+l,z:cz+t}:{x:cx+t,z:cz+l};
 const arm=(a,axis)=>axis?a.z-cz:a.x-cx,lat=(a,axis)=>axis?a.x-cx:a.z-cz;
 const straightOK=candidates.length===nearby.length&&h&&v&&candidates.every(v=>Math.abs(lat(v.a,v.axis))<=.16&&Math.abs(lat(v.g,v.axis))<=.16&&Math.abs(arm(v.a,v.axis))>=.85&&Math.abs(arm(v.a,v.axis))<=armLimit&&Math.abs(arm(v.g,v.axis))>=2.7&&Math.abs(arm(v.g,v.axis))<=armLimit&&arm(v.a,v.axis)*arm(v.g,v.axis)<0);
 if(!straightOK){
  if(eligible.length>6)return null; // verified range for turn reservations
  // Stage202: recognise an unambiguous cardinal three-arm turn junction.
  // Infer the shared centre from observed lane coordinates, not the player.
  // Do not search arbitrary angled/offset intersections or guess a lane.
  const points=eligible.flatMap(({a,g})=>[a,g]);
  const axes=k=>[...new Set(points.map(p=>p[k]))].filter(t=>points.filter(p=>Math.abs(p[k]-t)<.08).length>=2);
  const matches=[];
  for(const X of axes('x'))for(const Z of axes('z')){
   const lane=(p,min)=>{const dx=p.x-X,dz=p.z-Z;if(Math.abs(dz)<.08&&Math.abs(dx)>=min&&Math.abs(dx)<=armLimit)return [0,dx];if(Math.abs(dx)<.08&&Math.abs(dz)>=min&&Math.abs(dz)<=armLimit)return [1,dz];return null;};
   const list=[];for(const {a,g} of eligible){const i=lane(a,.85),o=lane(g,2.7);if(!i||!o||(i[0]===o[0]&&Math.sign(i[1])===Math.sign(o[1])))break;list.push({a,g,axis:i[0],t:i[1],outAxis:o[0],end:o[1]});}
   if(list.length!==eligible.length||!list.some(v=>v.axis!==v.outAxis))continue;
   const ins=new Set(list.map(v=>v.axis+':'+Math.sign(v.t))),outs=new Set(list.map(v=>v.outAxis+':'+Math.sign(v.end)));
   if(ins.size!==3||new Set([...ins,...outs]).size!==3)continue;
   matches.push({X,Z,list});
  }
  if(matches.length!==1)return null;
  ({X:cx,Z:cz,list:candidates}=matches[0]);turning=true;
 }else for(const v of candidates){v.t=arm(v.a,v.axis);v.end=arm(v.g,v.axis);v.outAxis=v.axis;}
 const members=candidates.map(v=>v.a),goals=new Map(candidates.map(v=>[v.a,v.g]));
 const streamCount=new Set(candidates.map(v=>v.axis+':'+Math.sign(v.t))).size;
 if(streamCount<3||!members.includes(e))return null;
 const canReplanArrivals=streamCount===3&&candidates.every(v=>!v.g.memory);
 const recovery=candidates.some(v=>Math.abs(v.t)<2.4);
 // Recovery is restricted to inbound, lane-aligned bodies with a known
 // opposite exit. Never guess the orientation of a robot in the centre.
 if(!recovery&&candidates.some(v=>Math.hypot(v.g.x-v.a.x,v.g.z-v.a.z)<=4))return null;
 cityDenseHeavy.set(game,now);
 // Do not take over an ordinary open square: require actual narrow arms
 // and a physically open centre for each profile.
 // Identical directed static sweeps across actors with the same hull are
 // interchangeable within this synchronous planning call only. Preserve
 // the logical probe budget and the ordering of candidate paths. Never
 // cache dynamic blockers or share entries between worlds or plans.
 const staticMemo=new Map(),staticTraceMemo=new Map();
 const staticOK=(a,p,q)=>{
  const radius=enemyBodyRadius(a),height=enemyBodyHeight(a);
  const key=[p.x,p.z,q.x,q.z,radius,height].join(',');
  if(staticMemo.has(key))return staticMemo.get(key);
  const r=worldActorSweepPlan(p.x,p.z,q.x,q.z,radius,feet,true,true,height,[],staticTraceMemo);
  const ok=!!r&&Math.abs(r.feet-feet)<.045;staticMemo.set(key,ok);return ok;
 };
 for(const v of candidates){const a=v.a,sign=Math.sign(v.t),mid=pos(v.axis,sign*1.15);if(!staticOK(a,pos(v.axis,sign*2.26),pos(v.axis,0))||staticOK(a,mid,pos(v.axis,sign*1.15,.85))||staticOK(a,mid,pos(v.axis,sign*1.15,-.85)))return null;}
 if(turning)for(const v of candidates){const a=v.a,sign=Math.sign(v.end),axis=v.outAxis,mid=pos(axis,sign*1.15);if(!staticOK(a,pos(axis,0),pos(axis,sign*2.26))||staticOK(a,mid,pos(axis,sign*1.15,.85))||staticOK(a,mid,pos(axis,sign*1.15,-.85)))return null;}
 // Keep the established plan first. A long-walled crossing uses a separate
 // two-phase schedule only after that plan fails and the old apron is
 // physically inaccessible. Both attempts share one 600-sweep budget.
 let probes=0,compactParking=false,arrivalClearance=false;
 const staticProbe=(a,p,q)=>{if(probes>=600)return false;probes++;return staticOK(a,p,q);};
 const makeSchedule=(apron,extended)=>{
 for(const v of candidates)delete v.park;
 const poses=new Map(members.map(a=>[a,{x:a.x,z:a.z}])),actions=[];const memo=new Map();
 // Keep a single baseline snapshot per actor, using precisely the same
 // actor inclusion and clearance rules as the ordinary collision solver.
 const snapshots=new Map(members.map(a=>[a,{actors:game.enemies.filter(o=>o!==a&&!o.dead&&!(Number.isFinite(o.hp)&&o.hp<=0)&&Number.isFinite(o.x)&&Number.isFinite(o.z)),blockers:worldActorBlockers(a,enemyBodyRadius(a),false,true)}]));
 const clear=(a,p,q)=>{
  let cache=memo.get(a);if(!cache){cache=new Map();memo.set(a,cache);}
  const key=[p.x,p.z,q.x,q.z].join(',');if(cache.has(key))return cache.get(key);
  if(probes>=600)return false;probes++;
  const snap=snapshots.get(a),blockers=snap.blockers.map((o,i)=>{
   const q=poses.get(snap.actors[i]);return q?{...o,x:q.x,z:q.z,radius:o.radius+.055}:o;
  });
  const r=worldActorSweepPlan(p.x,p.z,q.x,q.z,enemyBodyRadius(a),feet,true,true,enemyBodyHeight(a),blockers,staticTraceMemo);const ok=!!r&&Math.abs(r.feet-feet)<.045;cache.set(key,ok);return ok;
 };
 const routeOK=(a,path)=>{let p=poses.get(a);for(const q of path){if(!clear(a,p,q))return false;p=q;}return true;};
 const add=(a,path,final=false)=>{let p=poses.get(a);const first=actions.length;
  for(const q of path){if(!extended||Math.hypot(q.x-p.x,q.z-p.z)>1e-8)actions.push({a,from:p,q,final:false});p=q;}
  if(final&&actions.length>first)actions[actions.length-1].final=true;
  poses.set(a,p);memo.clear();};
 // Park each inbound body off its own lane. Try both sides and offsets;
 // outermost first avoids an inbound queue blocking its own retreat.
 const ordered=[...candidates].sort((a,b)=>Math.abs(b.t)-Math.abs(a.t)||(a.a.id||0)-(b.a.id||0));
 for(const v of ordered){let parked=false;const preferred=ordered.some(u=>u!==v&&u.park&&u.axis===v.axis&&Math.sign(u.t)===Math.sign(v.t))?-1:1;
  // In a partially formed jam, an inbound actor first backs out along
  // its own arm, then moves sideways on an open apron. The entire retreat
  // is validated against virtual positions of already parked actors.
  const stations=extended?(Math.abs(v.t)<Math.max(2.4,apron)?[...new Set([2.45,2.8,3.2,3.8,4.3].map(t=>Math.max(t,apron)))].map(t=>Math.sign(v.t)*t):[v.t]):
   (Math.abs(v.t)<2.4?[2.45,2.8,3.2,3.8,4.3].map(t=>Math.sign(v.t)*t):[v.t]);
  for(const t of stations){for(const side of [preferred,-preferred]){for(const offset of (preferred===-1?[1.8,1.45,1.18,.92]:[.92,1.18,1.45,1.8])){
   const q=pos(v.axis,t,side*offset),path=t===v.t?[q]:[pos(v.axis,t),q];
   if(routeOK(v.a,path)){add(v.a,path);v.park=q;parked=true;break;}
  }if(parked)break;}if(parked)break;}if(!parked)return null;
 }
 // Schedule one crossing at a time; choose a viable path against virtual
 // parked/arrived bodies, including a side approach to an occupied exit.
 if(extended){
  const arrivalPaths=(v,p)=>{
   const stop=v.g.memory?.67:.16,band=v.g.memory?.70:.20;
   const out=[];
   for(const path of [[v.g],[pos(v.outAxis,v.end,lat(p,v.outAxis)),v.g]]){
    const before=path.length===1?p:path[path.length-2],d=Math.hypot(v.g.x-before.x,v.g.z-before.z);if(d<band+.025)continue;
    path[path.length-1]={x:v.g.x+(before.x-v.g.x)*stop/d,z:v.g.z+(before.z-v.g.z)*stop/d};
    if(!v.g.memory&&path.slice(0,-1).some((q,i)=>cityDenseSegmentDistance(v.g,i?path[i-1]:p,q)<band+.025))continue;
    out.push(path);
   }
   return out;
  };
  // Both exit parking preferences start from exactly the same verified inbound
  // parking layout. Keep this private snapshot; no live actor is moved.
  const parkedPoses=new Map(poses),parkedActions=actions.length;
  const finishSchedule=compact=>{
  const pending=[...ordered].sort((a,b)=>Math.abs(b.end)-Math.abs(a.end)||(a.a.id||0)-(b.a.id||0));
  while(pending.length){let found=false;
   for(let j=0;j<pending.length&&!found;j++){
    const v=pending[j],a=v.a,sign=Math.sign(v.t),outSign=Math.sign(v.end),entry=pos(v.axis,sign*apron),exit=pos(v.outAxis,outSign*apron),p=poses.get(a);
    const entries=[[entry],[pos(v.axis,sign*apron,lat(p,v.axis)),entry],[pos(v.axis,arm(p,v.axis)),entry]];
    const band=v.g.memory?.70:.20;
    for(const first of entries){for(const side of [1,-1]){for(const offset of (compact?[.92,1.18,1.45,1.8,2.15]:[1.8,2.15,1.45,1.18,.92])){for(const t of [Math.max(apron,Math.abs(v.end)+.65),Math.max(apron,Math.abs(v.end)),apron]){
     const q=pos(v.outAxis,outSign*t,side*offset),path=[...first,pos(v.axis,sign*.9),...(turning?[pos(v.axis,0)]:[]),pos(v.outAxis,outSign*.9),exit,pos(v.outAxis,outSign*apron,side*offset),q];
     if(Math.hypot(q.x-v.g.x,q.z-v.g.z)<band+.025||(!v.g.memory&&path.some((q,i)=>cityDenseSegmentDistance(v.g,i?path[i-1]:p,q)<band+.025)))continue;
     if(routeOK(a,path)&&arrivalPaths(v,q).some(path=>path.every((pt,i)=>staticProbe(a,i?path[i-1]:q,pt)))){add(a,path);pending.splice(j,1);found=true;break;}
    }if(found)break;}if(found)break;}if(found)break;}
   }if(!found)return null;
  }
  // Keep the already verified crossing. Only a failed three-stream direct
  // arrival phase may retry from this exact virtual layout.
  const arrivalPoses=canReplanArrivals?new Map(poses):null,arrivalActions=actions.length;
  const pathsWithClearance=(v,p)=>{
   const paths=arrivalPaths(v,p);
   for(const angle of [0,Math.PI/4,Math.PI/2,3*Math.PI/4,Math.PI,-3*Math.PI/4,-Math.PI/2,-Math.PI/4])for(const d of [.45,.75]){
    const ux=Math.cos(angle),uz=Math.sin(angle),pre={x:v.g.x+d*ux,z:v.g.z+d*uz},q={x:v.g.x+.16*ux,z:v.g.z+.16*uz};
    if(cityDenseSegmentDistance(v.g,p,pre)>.225)paths.push([pre,q]);
   }
   // Rank, never assume legality: all selected segments still pass the
   // same continuous physical checks. Favor clearance from other known
   // final goals to avoid blocking the last arrival with a parked body.
   const score=path=>{const q=path[path.length-1];return Math.min(...candidates.filter(u=>u!==v).map(u=>Math.hypot(q.x-u.g.x,q.z-u.g.z)-enemyCrowdRadius(v.a)-enemyCrowdRadius(u.a)));};
   return paths.map(path=>({path,score:score(path)})).sort((a,b)=>b.score-a.score).map(v=>v.path);
  };
  const finishArrivals=preferred=>{
  const arrivals=[...ordered].sort((a,b)=>((b===preferred)-(a===preferred))||Math.abs(b.end)-Math.abs(a.end)||(a.a.id||0)-(b.a.id||0));
  while(arrivals.length){let found=false;
   for(let j=0;j<arrivals.length&&!found;j++){
    const v=arrivals[j],a=v.a,p=poses.get(a);
    for(const path of (preferred?pathsWithClearance(v,p):arrivalPaths(v,p)))if(routeOK(a,path)){add(a,path,true);arrivals.splice(j,1);found=true;break;}
   }if(!found)return arrivals[0];
  }
  return null;
  };
  const blocked=finishArrivals(null);
  if(blocked){
   if(!arrivalPoses||probes>=600)return null;
   actions.length=arrivalActions;for(const [a,p] of arrivalPoses)poses.set(a,p);memo.clear();
   if(finishArrivals(blocked))return null;
   arrivalClearance=true;
  }
  return actions;
  };
  if(!finishSchedule(false)){
   // Stage200: a remembered stopping circle can block an outer arrival
   // even after every robot has crossed. Retry with compact exit parking,
   // sharing the original probe budget and reusing the verified retreat.
   // Roll back all virtual crossing/arrival state before the second try.
   if(probes>=600||!candidates.some(v=>v.g.memory))return null;
   actions.length=parkedActions;for(const [a,p] of parkedPoses)poses.set(a,p);memo.clear();
   if(!finishSchedule(true))return null;
   compactParking=true;
  }
 }else{
 const pending=[...ordered].sort((a,b)=>Math.abs(b.end)-Math.abs(a.end)||(a.a.id||0)-(b.a.id||0));
 while(pending.length){let found=false;
  for(let j=0;j<pending.length&&!found;j++){
   const v=pending[j],a=v.a,sign=Math.sign(v.t),entry=pos(v.axis,sign*apron),exit=pos(v.axis,-sign*apron),p=v.park;
   const entries=[[entry],[pos(v.axis,sign*apron,lat(p,v.axis)),entry],[pos(v.axis,arm(p,v.axis)),entry]];
   const exits=[];for(const side of [1,-1])for(const offset of [.92,1.18])exits.push([pos(v.axis,-sign*apron,side*offset),pos(v.axis,v.end,side*offset),v.g]);if(!candidates.some(u=>u!==v&&u.axis===v.axis&&Math.sign(u.end)===Math.sign(v.end)))exits.push([v.g]);
   for(const first of entries){for(const tail of exits){
    const path=[...first,pos(v.axis,sign*.90),pos(v.axis,-sign*.90),exit,...tail],before=path[path.length-2],last=path[path.length-1],d=Math.hypot(last.x-before.x,last.z-before.z),stop=v.g.memory?.67:.16;
    if(d<stop+.025)continue;
    path[path.length-1]={x:last.x+(before.x-last.x)*stop/d,z:last.z+(before.z-last.z)*stop/d};
    // A remembered goal can cause the combat loop to stop before the last
    // leg. Reject paths that enter its stopping circle prematurely.
    const stopBand=v.g.memory?.70:.20;
    if(path.slice(0,-1).some((q,i)=>cityDenseSegmentDistance(v.g,i?path[i-1]:p,q)<stopBand+.025))continue;
    if(routeOK(a,path)){add(a,path,true);pending.splice(j,1);found=true;break;}
   }if(found)break;}
  }if(!found)return null;
 }
 }
 return actions;
 };
 let extended=false,actions=turning?null:makeSchedule(2.26,false);
 if(!actions&&probes<600){
  const apronOK=t=>candidates.every(v=>{
   const a=v.a,sign=Math.sign(v.t),p=pos(v.axis,sign*t);
   return staticProbe(a,p,pos(v.axis,0))&&[1,-1].every(side=>staticProbe(a,p,pos(v.axis,sign*t,side*.92)))&&(!turning||[1,-1].every(side=>staticProbe(a,pos(v.outAxis,Math.sign(v.end)*t),pos(v.outAxis,Math.sign(v.end)*t,side*.92))));
  });
  if(turning||!apronOK(2.26)){
   const apron=(turning?[2.26,2.45,2.65,2.85,3.05,3.25,3.45]:[2.45,2.65,2.85,3.05,3.25,3.45]).find(apronOK);
   if(apron!==undefined){extended=true;actions=makeSchedule(apron,true);}
  }
 }
 if(!actions)return null;
 // Nonintersecting segments may execute in parallel if every preceding
 // conflicting segment has already been scheduled in an earlier batch. The
 // bounding rectangles are expanded by crowd radii and endpoint tolerance;
 // separation on either axis proves disjoint swept cylinders for all times.
 const independent=(a,b)=>{if(a.a===b.a)return false;const gap=enemyCrowdRadius(a.a)+enemyCrowdRadius(b.a)+.12;
  return ['x','z'].some(k=>Math.max(a.from[k],a.q[k])+gap<Math.min(b.from[k],b.q[k])||Math.max(b.from[k],b.q[k])+gap<Math.min(a.from[k],a.q[k]));};
 const batches=[],scheduled=[];for(const act of actions){let at=0;for(const b of scheduled)if(!independent(act,b))at=Math.max(at,b.batch+1);act.batch=at;(batches[at]??=[]).push(act);scheduled.push(act);}
 const s={game,world:worldSolidGrid,count:worldSolidCount,destroyed:Number(game?.nodesDestroyed)||0,feet,extended,compactParking,arrivalClearance,turning,start:now,batchStart:now,members,goals,batches,probes,index:0,done:new Set(),radii:new Map(members.map(a=>[a,enemyCrowdRadius(a)])),body:new Map(members.map(a=>[a,enemyBodyRadius(a)])),heights:new Map(members.map(a=>[a,enemyBodyHeight(a)])),poses:new Map(members.map(a=>[a,{x:a.x,z:a.z}]))};
 for(const a of members)cityDenseMember.set(a,s);let active=cityDenseActive.get(game);if(!active){active=new Set();cityDenseActive.set(game,active);}active.add(s);return s;
}
function cityDenseHeading(e,p,now){
 if(!cityTrafficEligible(e)||!Number.isFinite(p.x)||!Number.isFinite(p.z)||!Number.isFinite(p.feetY)){const old=cityDenseMember.get(e);if(old)cityDenseRelease(old);return null;}
 cityDenseGoal.set(e,{game,time:now,x:p.x,z:p.z,feet:p.feetY,memory:!!p.aiMemory});
 let s=cityDenseMember.get(e);if(s&&!cityDenseValid(s,now)){cityDenseRelease(s);s=null;}
 if(!s)s=cityDenseBuild(e,now);if(!s)return null;
 const act=s.batches[s.index]?.find(v=>v.a===e&&!v.done);
 if(!act)return {dx:0,dz:0,cityStep:0};
 act.request=now;
 const dx=act.q.x-e.x,dz=act.q.z-e.z,d=Math.hypot(dx,dz);
 return {dx:d?dx/d:0,dz:d?dz/d:0,cityStep:d,...(s.extended&&p.aiMemory&&!act.final?{cityTransit:true}:{})};
}
function cityDenseMove(e,ux,uz,amount,r,now){
 const s=cityDenseMember.get(e);if(!s)return false;
 if(!cityDenseValid(s,now)){cityDenseRelease(s);return false;}
 const batch=s.batches[s.index],act=batch?.find(v=>v.a===e&&!v.done);
 if(!act||act.request!==now||r!==s.body.get(e)){cityDenseRelease(s);return false;}
 const dx=act.q.x-e.x,dz=act.q.z-e.z,d=Math.hypot(dx,dz);
 if(d>1e-8&&(dx*ux+dz*uz)/d<.98){cityDenseRelease(s);return false;}
 const x=e.x,z=e.z,step=Math.min(amount,d);
 if(d>1e-8)moveEntity(e,dx/d*step,dz/d*step,r);
 if(Math.hypot(e.x-x,e.z-z)>1e-7)act.progress=now;
 const goal=s.goals.get(e);
 if(Math.hypot(act.q.x-e.x,act.q.z-e.z)<.012||(act.final&&Math.hypot(goal.x-e.x,goal.z-e.z)<(goal.memory?.70:.20))){s.poses.set(e,{x:e.x,z:e.z});if(act.final)s.done.add(e);act.done=true;if(batch.every(v=>v.done)){s.index++;s.batchStart=now;if(s.index===s.batches.length)cityDenseRelease(s);}}
 return true;
}

function cityTrafficHeading(e,p){
 const dense=cityDenseHeading(e,p,Number(game?.t)||0);if(dense)return dense;
 if(cityTrafficEligible(e)&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&Number.isFinite(p.feetY))
  cityCrossGoal.set(e,{game,time:Number(game?.t)||0,x:p.x,z:p.z,memory:!!p.aiMemory});
 const wait=cityCrossGet(e,Number(game?.t)||0);
 if(wait){const dx=p.x-e.x,dz=p.z-e.z,d=Math.hypot(dx,dz);
  if(Number.isFinite(p.feetY)&&Math.abs(p.feetY-e.feetY)<=.35&&d>=.2&&(dx*wait.ux+dz*wait.uz)>=.65*d)return {dx:wait.ux,dz:wait.uz,cityStep:d};
  cityCrossWait.delete(e);
 }
 const pair=cityTrafficPair.get(e);if(!pair)return null;
 const now=Number(game?.t)||0;
 if(!cityTrafficEligible(e)||pair.game!==game){cityTrafficRelease(pair,now);return null;}
 if(pair.group){
  const g=pair.group;
  if(!cityTrafficGroupValid(pair,now)){cityTrafficRelease(pair,now);return null;}
  if(g.passing.every(a=>cityTrafficGroupPassed(pair,a))){cityTrafficRelease(pair,now,true);return null;}
  if(g.passing.includes(e)&&cityTrafficGroupPassed(pair,e)){g.done.add(e);return null;}
  const sign=g.yielding.includes(e)?1:-1,dx=p.x-e.x,dz=p.z-e.z,d=Math.hypot(dx,dz);
  if(!Number.isFinite(p.feetY)||Math.abs(p.feetY-e.feetY)>.35||d<.2||sign*(dx*pair.ux+dz*pair.uz)<.55*d){cityTrafficRelease(pair,now);return null;}
  return {dx:sign*pair.ux,dz:sign*pair.uz,cityStep:d};
 }
 const other=e===pair.yield?pair.pass:pair.yield,intent=cityTrafficIntent.get(other);
 if(!cityTrafficEligible(other)||!game.enemies.includes(other)||!intent||intent.game!==game||now-intent.time>.20||now<intent.time||now-pair.start>14||now<pair.start||
    pair.world!==worldSolidGrid||pair.count!==worldSolidCount||pair.destroyed!==(Number(game?.nodesDestroyed)||0)||Math.abs(e.feetY-other.feetY)>.12){cityTrafficRelease(pair,now);return null;}
 const sign=e===pair.yield?1:-1,dx=p.x-e.x,dz=p.z-e.z,d=Math.hypot(dx,dz);
 if(!Number.isFinite(p.feetY)||Math.abs(p.feetY-e.feetY)>.35||d<.2||sign*(dx*pair.ux+dz*pair.uz)<.65*d){cityTrafficRelease(pair,now);return null;}
 return {dx:sign*pair.ux,dz:sign*pair.uz,cityStep:d};
}
function cityTrafficStart(e,ux,uz,r,now){
 if(!cityTrafficEligible(e)||!game.enemies||cityTrafficPair.has(e)||cityDenseMember.has(e))return;
 const cooldown=cityTrafficCooldown.get(e);if(cooldown?.game===game&&now<cooldown.until)return;
 for(const o of game.enemies){
  if(o===e||!cityTrafficEligible(o)||cityTrafficPair.has(o)||cityDenseMember.has(o)||cityCrossGet(o,now)||Math.abs(e.feetY-o.feetY)>.12)continue;
  const ci=cityTrafficCooldown.get(o);if(ci?.game===game&&now<ci.until)continue;
  const intent=cityTrafficIntent.get(o);if(!intent||intent.game!==game||now-intent.time>.20||now<intent.time||ux*intent.ux+uz*intent.uz>-.90)continue;
  const dx=o.x-e.x,dz=o.z-e.z,d=Math.hypot(dx,dz),sum=enemyCrowdRadius(e,r)+enemyCrowdRadius(o);
  if(d>sum+.13||d<1e-7||(dx*ux+dz*uz)/d<.88)continue;
  // Activate only for genuinely constricted traffic, not ordinary open
  // ground where the inexpensive existing avoidance can pass normally.
  const h=enemyBodyHeight(e),feet=e.feetY,look=sum+.075;
  const connection=worldActorSweepPlan(e.x,e.z,o.x,o.z,r,feet,true,true,h);
  if(!connection||Math.abs(connection.feet-feet)>.045)continue;
  const sideFree=sign=>{const p=worldActorSweepPlan(e.x,e.z,e.x-uz*look*sign,e.z+ux*look*sign,r,feet,true,true,h);return p&&Math.abs(p.feet-feet)<.045;};
  if(sideFree(1)||sideFree(-1))continue;
  const i=game.enemies.indexOf(e),j=game.enemies.indexOf(o);
  const crossing=cityTrafficCrossing(e,o,ux,uz,now);
  const creditE=crossing?0:cityTrafficCreditOf(e,now),creditO=crossing?0:cityTrafficCreditOf(o,now);
  const yieldActor=creditE!==creditO?(creditE<creditO?e:o):Number.isFinite(e.id)&&Number.isFinite(o.id)&&e.id!==o.id?(e.id>o.id?e:o):(i>j?e:o);
  const pair={game,world:worldSolidGrid,count:worldSolidCount,destroyed:Number(game?.nodesDestroyed)||0,yield:yieldActor,pass:yieldActor===e?o:e,ux:yieldActor===e?ux:intent.ux,uz:yieldActor===e?uz:intent.uz,start:now,distance:0,slot:null,crossing};
  cityTrafficPair.set(e,pair);cityTrafficPair.set(o,pair);cityTrafficGroup(pair,now);cityCrossAttach(pair,now);return;
 }
}
// Stage194: a settled investigator can finish its last short approach if
// its hull obstructs a freshly blocked ally on the same floor. Never chase
// beyond the remembered goal or move a stationary combat/guard actor.
function cityTrafficFinishArrival(e,p,dt,now){
 if(!cityTrafficEligible(e)||!p?.aiMemory||!Number.isFinite(p.feetY)||Math.abs(p.feetY-e.feetY)>.045||
    cityTrafficPair.has(e)||cityDenseMember.has(e)||cityCrossGet(e,now))return false;
 const dx=p.x-e.x,dz=p.z-e.z,d=Math.hypot(dx,dz),r=enemyBodyRadius(e),h=enemyBodyHeight(e);
 if(!(d>.025&&d<=.70)||!(dt>0&&e.speed>0))return false;
 for(const o of game.enemies){
  if(o===e||!cityTrafficEligible(o)||o.stun>0||Math.abs(o.feetY-e.feetY)>.12)continue;
  const i=cityTrafficIntent.get(o),sum=enemyCrowdRadius(e)+enemyCrowdRadius(o);
  if(i?.game!==game||now<i.time||now-i.time>.20||!i.blocked||Math.hypot(o.x-e.x,o.z-e.z)>sum+.20)continue;
  const ox=o.x-e.x,oz=o.z-e.z;
  if(dx*ox+dz*oz>=0)continue;
  // Prove the nearby hull actually intersects the blocked ally's requested
  // direction; a robot stalled against an unrelated wall is not a reason.
  const probe=.35,blocker={x:e.x,z:e.z,feet:e.feetY,height:h};
  if(worldActorPairClear(o.x,o.z,o.x+i.ux*probe,o.z+i.uz*probe,o.feetY,o.feetY,enemyBodyHeight(o),blocker,sum-.006))continue;
  const q=worldActorSweepPlan(e.x,e.z,p.x,p.z,r,e.feetY,true,true,h);
  if(!q||Math.abs(q.feet-e.feetY)>.045)continue;
  const step=Math.min(d,e.speed*dt);moveEntity(e,dx/d*step,dz/d*step,r);return true;
 }
 return false;
}
function enemyMove(e,dx,dz,r=enemyBodyRadius(e)){
 if(!Number.isFinite(dx)||!Number.isFinite(dz))return;
 r=enemyMovementRadius(e,r);
 const amount=Math.hypot(dx,dz);
 if(!Number.isFinite(amount)||!(amount>1e-8))return;
 const ux=dx/amount,uz=dz/amount;
 const now=Number(game?.t)||0;
 if(cityTrafficEligible(e)){
  if(cityDenseMove(e,ux,uz,amount,r,now))return;
  cityTrafficIntent.set(e,{game,time:now,ux,uz});
  if(cityCrossMove(e,ux,uz,amount,r,now))return;
  if(cityTrafficActive(e,ux,uz,amount,r,now))return;
 }
 const beforeX=e.x,beforeZ=e.z;
 const spent=moveEntity(e,dx,dz,r,true);
 const advanced=Math.hypot(e.x-beforeX,e.z-beforeZ);
 if(cityTrafficEligible(e))cityTrafficIntent.get(e).blocked=advanced<amount*.67;
 let state=enemyAvoidanceState.get(e);
 if(advanced>=amount*.67){
  if(state){state.failed=0;state.clear+=advanced;if(state.clear>=.45)enemyAvoidanceState.delete(e);}
  return;
 }
 const remaining=Math.max(0,amount-spent);
 if(remaining<=1e-8)return;
 if(cityTrafficEligible(e)){
  cityTrafficStart(e,ux,uz,r,now);
  // Never grant a second budget; a newly paired yielding actor starts its
  // retreat on its next movement request, the passing actor simply waits.
  if(cityTrafficPair.has(e)&&!cityTrafficPair.get(e).group?.done.has(e))return;
 }
 // Keep the side when a detour is working. A substantial change in requested
 // direction starts a new manoeuvre (retreat, orbit, next stair waypoint).
 if(!state||state.ux*ux+state.uz*uz<.25){
  state={side:e.orbit===-1?-1:1,ux,uz,failed:0,clear:0};
  enemyAvoidanceState.set(e,state);
 }
 state.clear=0;state.ux=ux;state.uz=uz;
 const side=state.side,feet=Number.isFinite(e.feetY)?e.feetY:floorHeight(e.x,e.z);
 const blockers=worldActorBlockers(e,r,false,true),height=enemyBodyHeight(e);
 // An unoccupied endpoint alone does not prove a corridor is clear: thin
 // walls and rails can lie in between. Probe a complete physical sweep.
 const look=Math.max(remaining,Math.min(.58,Math.max(.29,r*.9)));
 const candidates=[side*Math.PI/2,side*Math.PI/3,-side*Math.PI/2,
                   -side*Math.PI/3,side*Math.PI*.8,-side*Math.PI*.8,Math.PI].map(a=>({a,
  vx:ux*Math.cos(a)-uz*Math.sin(a),vz:ux*Math.sin(a)+uz*Math.cos(a),
  score:Math.cos(a)*.46+((a>0?1:-1)===side?.23:0)}));
 candidates.sort((a,b)=>b.score-a.score);
 const clear=(v,d)=>worldActorSweepPlan(e.x,e.z,e.x+v.vx*d,e.z+v.vz*d,r,feet,!e.airborne,!e.airborne,height,blockers);
 // Stop at the first viable candidate in preference order. Do not run all
 // seven long sweeps for every blocked robot on a mobile frame.
 const best=candidates.find(v=>clear(v,look))||
  (look>remaining+1e-8?candidates.find(v=>clear(v,remaining)):null);
 if(best){
  const x=e.x,z=e.z;
  moveEntity(e,best.vx*remaining,best.vz*remaining,r);
  if(Math.hypot(e.x-x,e.z-z)>remaining*.28){
   // Do not turn a pure reverse into a new arbitrary side preference.
   if(Math.abs(best.a)<Math.PI-.001)state.side=best.a>=0?1:-1;
   state.failed=0;return;
  }
 }
 state.failed+=amount;
 if(state.failed>=.55){state.side=-side;state.failed=0;}
}

// Stage184: the final city has many floors at the SAME X/Z, registered as
// physical solids rather than deckCells. A bounded incremental local search
// retains the actual support altitude at each node. No omniscient target:
// the caller passes the same observed/remembered goal as ordinary navigation.
const CITY_NAV_STEP=.49,CITY_NAV_LIMIT=2400,CITY_NAV_NODES=4800,CITY_NAV_FRAME=24,CITY_NAV_SLICE=6,CITY_NAV_LONG_LIMIT=3600,CITY_NAV_LONG_NODES=7200,CITY_ARRIVAL_FRAME=24;
let cityNavStates=new WeakMap(),cityNavRevision=null,cityNavTick=null,cityNavWork=0,cityArrivalWork=0,cityNavWaiting=new Set(),cityNavLegs=new WeakMap(),cityArrivalStates=new WeakMap(),cityArrivalQueue=new Map(),cityArrivalReserved=new Map(),cityArrivalUnreserved=CITY_ARRIVAL_FRAME;
// Stage203: a sector transition or a return to the menu must not retain the
// previous map/game through cityNavRevision, or leave unfinished work in
// strong queues when nobody will ever call cityNavRefresh again.
function cityNavReset(){
 for(const s of cityNavWaiting){s.cancelled=true;s.edgeMemo?.clear();}
 cityNavRevision=null;cityNavStates=new WeakMap();cityNavLegs=new WeakMap();cityArrivalStates=new WeakMap();
 cityArrivalQueue.clear();cityArrivalReserved.clear();cityArrivalUnreserved=CITY_ARRIVAL_FRAME;
 cityNavTick=null;cityNavWork=0;cityArrivalWork=0;cityNavWaiting.clear();
}
function cityNavigationLeave(){
 const previous=cityNavRevision?.[0];
 for(const g of new Set([previous,game]))if(g)for(const s of cityDenseActive.get(g)||[])cityDenseRelease(s);
 cityNavReset();
}
// Only prune strong pending references. Do not advance the search clock,
// reserve new slots, or erase an inactive but resumable live search.
function cityNavEndFrame(g){
 if(!cityNavWaiting.size&&!cityArrivalQueue.size&&!cityArrivalReserved.size)return;
 const now=Number(g.t)||0,live=new Set(g.enemies);
 const invalid=a=>!live.has(a)||a.dead||a.hp<=0;
 for(const s of cityNavWaiting){
  const a=s.owner,obsolete=invalid(a)||s.r!==enemyBodyRadius(a)||s.h!==enemyBodyHeight(a);
  if(obsolete||s.cancelled||s.failed||s.route||now-s.requested>.15||now<s.requested){
   cityNavWaiting.delete(s);
   if(obsolete){s.cancelled=true;s.edgeMemo?.clear();if(cityNavStates.get(a)===s)cityNavStates.delete(a);}
  }
 }
 const invalidFan=(a,s)=>invalid(a)||!s||s.r!==enemyBodyRadius(a)||s.h!==enemyBodyHeight(a)||cityArrivalStates.get(a)!==s||s.goal||!s.candidates||now-s.last>.15||now<s.last;
 for(const [a,s] of cityArrivalQueue)if(invalidFan(a,s))cityArrivalQueue.delete(a);
 for(const [a,n] of cityArrivalReserved)if(!n||invalidFan(a,cityArrivalStates.get(a))){cityArrivalReserved.delete(a);cityArrivalUnreserved+=n;}
}
function cityNavRefresh(){
 const rev=[game,mapCells,heightCells,deckCells,worldSolidGrid,worldSolidCount,worldEquipmentGrid(),Number(game?.nodesDestroyed)||0,glReady];
 if(!cityNavRevision||rev.some((v,i)=>v!==cityNavRevision[i])){
  cityNavReset();cityNavRevision=rev;
 }
 const now=Number(game?.t)||0,tick=Math.floor(now*60+1e-7);
 if(cityNavTick!==tick){
  cityNavTick=tick;cityNavWork=0;cityArrivalWork=0;
  // One-shot FIFO reservations for interrupted arrival fans. Unused slots
  // expire at the next bucket; never retain inactive or dead actors.
  cityArrivalReserved.clear();cityArrivalUnreserved=CITY_ARRIVAL_FRAME;
  const live=cityArrivalQueue.size||cityNavWaiting.size?new Set(game?.enemies||[]):null;
  for(const [owner,state] of cityArrivalQueue){
   if(!live.has(owner)||owner.dead||owner.hp<=0||state.r!==enemyBodyRadius(owner)||state.h!==enemyBodyHeight(owner)||cityArrivalStates.get(owner)!==state||state.goal||!state.candidates||now-state.last>.15||now<state.last){cityArrivalQueue.delete(owner);continue;}
   if(!cityArrivalUnreserved)continue;
   const n=Math.min(cityArrivalUnreserved,state.candidates.length-state.cursor);
   cityArrivalQueue.delete(owner);
   if(n>0){cityArrivalReserved.set(owner,n);cityArrivalUnreserved-=n;}
  }
  // Deferred requests are serviced FIFO before the next iteration's early
  // actors. A request is one-shot; a live caller must renew it to stay queued.
  for(const s of cityNavWaiting){
   if(s.cancelled||!live.has(s.owner)||s.owner?.dead||s.owner?.hp<=0||s.r!==enemyBodyRadius(s.owner)||s.h!==enemyBodyHeight(s.owner)||s.failed||s.route||now-s.requested>.15||now<s.requested){cityNavWaiting.delete(s);continue;}
   if(CITY_NAV_FRAME-cityNavWork<(s.long?3:1))break;
   cityNavWaiting.delete(s);cityNavRunSlice(s);
  }
 }
 return now;
}
function cityNavHeapPush(heap,node){
 let i=heap.length;heap.push(node);
 while(i){const p=(i-1)>>1;if(heap[p].f<=node.f)break;heap[i]=heap[p];i=p;}
 heap[i]=node;
}
function cityNavHeapPop(heap){
 const first=heap[0],tail=heap.pop();if(!heap.length)return first;
 let i=0;
 while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1].f<heap[j].f)j++;
  if(heap[j].f>=tail.f)break;heap[i]=heap[j];i=j;}
 heap[i]=tail;return first;
}
function cityNavRunSlice(s){
 const cost=s.long?3:1,budget=Math.floor(Math.min(CITY_NAV_SLICE,CITY_NAV_FRAME-cityNavWork)/cost);
 if(!budget)return;
 s.stamp=cityNavTick;
 cityNavWork+=cost*cityNavExpand(s,budget);
}
function cityNavForget(e){
 const s=cityNavStates.get(e);if(s){s.cancelled=true;cityNavWaiting.delete(s);s.edgeMemo?.clear();}
 cityNavStates.delete(e);
}
function cityStandingPose(x,z,y,r,h){
 return !collide(x,z,r)&&!worldSolidBodyCollision(x,z,r,y,h)&&Math.abs(worldActorGround(x,z,r,y)-y)<=.045;
}
function cityNavBegin(e,p){
 const feet=Number.isFinite(e.feetY)?e.feetY:floorHeight(e.x,e.z),r=enemyBodyRadius(e),h=enemyBodyHeight(e);
 const long=Math.hypot(p.x-e.x,p.z-e.z)>13;
 // A larger chassis may not occupy the known player's exact pose. Accept
 // a nearby verified standing node only if a normal player-sized body can
 // traverse the final gap on that same floor; never accept a lower floor.
 const approachOnly=(!cityStandingPose(p.x,p.z,p.feetY,r,h))&&cityStandingPose(p.x,p.z,p.feetY,.23,1.68);
 const state={owner:e,long,x:e.x,z:e.z,feet,tx:p.x,tz:p.z,ty:p.feetY,r,h,approachOnly,heap:[],best:new Map(),expanded:0,route:null,index:0,failed:false,failedOrigins:[],stamp:null,seenX:p.x,seenZ:p.z,seenY:p.feetY,seenAt:Number(game?.t)||0,requested:-Infinity};
 const root={ix:0,iz:0,x:e.x,z:e.z,y:feet,g:0,parent:null,key:'0,0,'+Math.round(feet*1000)};
 root.f=cityNavEstimate(root,state);state.best.set(root.key,root);cityNavHeapPush(state.heap,root);return state;
}
function cityNavEstimate(n,s){return (s.long?2.1:1.25)*Math.hypot(n.x-s.tx,n.z-s.tz)+2.4*Math.abs(n.y-s.ty);}
function cityNavSweep(s,a,x,z){
 // The exact contact-interval sweep is shared with movement. Segment length
 // is below .5m for lattice edges; no stepping through a wall or falling.
 return worldActorSweepPlan(a.x,a.z,x,z,s.r,a.y,true,true,s.h);
}
// Stage190: a long link and a later cardinal expansion often traverse the
// identical directed edge. Cache only static search edges, never live motion
// or a blocker-dependent sweep. Exact coordinates and starting altitude are
// required (no rounded pose aliases); the state owns the chassis profile.
// The navigation revision discards all states when the world changes.
const CITY_NAV_EDGE_MEMO_LIMIT=2048;
function cityNavSearchSweep(s,a,x,z){
 if(!s.long)return cityNavSweep(s,a,x,z);
 const memo=s.edgeMemo||(s.edgeMemo=new Map());
 const key=a.x+','+a.z+','+a.y+','+x+','+z;
 if(memo.has(key))return memo.get(key);
 const q=cityNavSweep(s,a,x,z);
 if(memo.size>=CITY_NAV_EDGE_MEMO_LIMIT)memo.delete(memo.keys().next().value);
 memo.set(key,q);return q;
}
// Distant routes use physically verified multi-cell links on flat ground.
// Intermediate poses are retained for the original short-step follower.
function cityNavExpand(s,budget){
 let work=0;
 const limit=s.long?CITY_NAV_LONG_LIMIT:CITY_NAV_LIMIT,nodes=s.long?CITY_NAV_LONG_NODES:CITY_NAV_NODES;
 const margin=s.long?12:6;
 const inBounds=(x,z)=>x>=1&&z>=1&&x<mapSize-1&&z<mapSize-1&&
  x>=Math.min(s.x,s.tx)-margin&&x<=Math.max(s.x,s.tx)+margin&&z>=Math.min(s.z,s.tz)-margin&&z<=Math.max(s.z,s.tz)+margin;
 const add=(n,ix,iz,x,z,y,cost,via=null)=>{
  const key=ix+','+iz+','+Math.round(y*1000),g=n.g+cost;
  if(s.best.has(key)&&s.best.get(key).g<=g+1e-8)return;
  if(!s.best.has(key)&&s.best.size>=nodes)return;
  const a={ix,iz,x,z,y,key,g,parent:n,via};a.f=g+cityNavEstimate(a,s);s.best.set(key,a);cityNavHeapPush(s.heap,a);
 };
 while(work<budget&&s.heap.length&&s.expanded<limit){
  const n=cityNavHeapPop(s.heap);work++;
  if(s.best.get(n.key)!==n)continue;
  s.expanded++;
  if(Math.hypot(n.x-s.tx,n.z-s.tz)<=(s.approachOnly?.85:.57)&&Math.abs(n.y-s.ty)<=(s.approachOnly?.12:.35)){
   const finalPose=s.approachOnly?worldActorSweepPlan(n.x,n.z,s.tx,s.tz,.23,n.y,true,true,1.68):cityNavSweep(s,n,s.tx,s.tz);
   if(finalPose&&Math.abs(finalPose.feet-s.ty)<=(s.approachOnly?.12:.35)&&
      (!s.approachOnly||cityStandingPose(n.x,n.z,n.y,s.r,s.h))){
    const chain=[];for(let a=n;a.parent;a=a.parent)chain.push(a);
    s.route=[];for(const a of chain.reverse()){
     if(a.via)s.route.push(...a.via);
     s.route.push({x:a.x,z:a.z,y:a.y});
    }
    s.heap=[];s.best.clear();s.edgeMemo?.clear();return work;
   }
  }
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const ix=n.ix+dx,iz=n.iz+dz,x=s.x+ix*CITY_NAV_STEP,z=s.z+iz*CITY_NAV_STEP;
   if(!inBounds(x,z))continue;
   const pose=cityNavSearchSweep(s,n,x,z);if(!pose)continue;
   const y=pose.feet;add(n,ix,iz,x,z,y,CITY_NAV_STEP);
   if(!s.long||Math.abs(y-n.y)>.01||Math.abs(y)>.35)continue;
   let last={x,z,y},via=[last];
   for(let j=2;j<=3;j++){
    const X=s.x+(n.ix+dx*j)*CITY_NAV_STEP,Z=s.z+(n.iz+dz*j)*CITY_NAV_STEP;
    if(!inBounds(X,Z))break;
    const next=cityNavSearchSweep(s,last,X,Z);
    if(!next||Math.abs(next.feet-y)>.01)break;
    if(j===3)add(n,n.ix+dx*j,n.iz+dz*j,X,Z,next.feet,j*CITY_NAV_STEP,via.slice());
    last={x:X,z:Z,y:next.feet};via.push(last);
   }
  }
 }
 if(!s.heap.length||s.expanded>=limit){
  s.failed=true;s.failedAt=Number(game?.t)||0;s.heap=[];s.best.clear();s.edgeMemo?.clear();
  // A new lattice origin can make a narrow passage reachable. Remember
  // recent unsuccessful origins rather than forbidding every small move.
  s.failedOrigins.push({x:s.x,z:s.z,y:s.feet});
  if(s.failedOrigins.length>8)s.failedOrigins.shift();
 }
 return work;
}
// Tower anchors are generated from the same immutable geometry as the
// spiral stairs, not from player coordinates. They are only intermediate
// suggestions; the physical search must prove every leg independently.
function cityTowerAt(p){
 const c=FINAL_ARENA_SIZE/2;
 return FINAL_CITY_TOWERS.find(t=>Math.abs(p.x-c-t.dx)<=t.w/2+.1&&Math.abs(p.z-c-t.dz)<=t.d/2+.1)||null;
}
function cityTowerLanding(t,y){
 const c=FINAL_ARENA_SIZE/2;
 return {x:c+t.dx-2.45,z:c+t.dz+2.45,feetY:y,grounded:true};
}
function cityJourneyGoal(e,p){
 const distance=Math.hypot(p.x-e.x,p.z-e.z),source=cityTowerAt(e),dest=cityTowerAt(p);
 let leg=cityNavLegs.get(e);
 const arrived=q=>Math.hypot(q.x-e.x,q.z-e.z)<=.90&&Math.abs(q.feetY-e.feetY)<=.35;
 if(leg){
  // A changed destination may invalidate the entry; a retreat to the same
  // tower as the actor should not force it to descend first.
  const invalid=leg.kind==='entry'?dest!==leg.tower||p.feetY<=.65:
   dest===leg.tower||source!==leg.tower;
  if(invalid||arrived(leg.goal)){
   cityNavLegs.delete(e);cityNavForget(e);leg=null;
  }else{
   // A suggested stair/street anchor is not proof of connectivity. If
   // its bounded search failed, try the original known goal instead of
   // trapping the actor on an impossible intermediate leg forever.
   const s=cityNavStates.get(e),q=leg.goal;
   if(!leg.rejected&&s?.failed&&s.tx===q.x&&s.tz===q.z&&s.ty===q.feetY){
    leg.rejected=true;cityNavForget(e);
   }
   return leg.rejected?p:q;
  }
 }
 // A valid route to the actual goal may intentionally cross the first
 // few stair treads before leaving a tower. Do not mistake that progress
 // for a new upper-storey departure and send the actor back down again.
 const active=cityNavStates.get(e);
 if(!leg&&active?.route&&active.index<active.route.length&&
    Math.hypot(active.tx-p.x,active.tz-p.z)<=.85&&Math.abs(active.ty-p.feetY)<=.35&&
    active.r===enemyBodyRadius(e)&&active.h===enemyBodyHeight(e))return p;
 if(source&&source!==dest&&e.feetY>.65&&distance>30){
  const lower=Math.max(0,6*(Math.ceil((e.feetY-.35)/6)-1));
  leg={kind:'exit',tower:source,goal:cityTowerLanding(source,lower)};
 }else if(dest&&source!==dest&&p.feetY>.65&&Math.abs(e.feetY)<=.35&&distance>30){
  leg={kind:'entry',tower:dest,goal:cityTowerLanding(dest,0)};
 }
 if(leg){
  // Do not initiate an impossible anchor for a large chassis or new solid.
  const q=leg.goal;
  if(Math.abs(worldActorGround(q.x,q.z,enemyBodyRadius(e),q.feetY)-q.feetY)<=.35&&
     !worldSolidBodyCollision(q.x,q.z,enemyBodyRadius(e),q.feetY,enemyBodyHeight(e))){cityNavLegs.set(e,leg);return q;}
 }
 return p;
}
// Stage187: a known goal is not necessarily a legal stopping pose for this
// chassis. Near a same-storey goal occupied by an ally (or too narrow for
// this body), look for a nearby physically reachable stopping position.
// Do not use the live player position: p is the caller's known observation.
// The actual movement still checks EVERY actor, including the player.
function cityArrivalHeading(e,p){
 if(game?.sector!==100||e.airborne||e.megaBoss||p.grounded===false||
    ![e.x,e.z,e.feetY,p.x,p.z,p.feetY].every(Number.isFinite)||
    Math.abs(e.feetY-p.feetY)>.12||Math.hypot(e.x-p.x,e.z-p.z)>4)return null;
 const r=enemyBodyRadius(e),h=enemyBodyHeight(e),crowd=enemyCrowdRadius(e,r),y=p.feetY;
 if(Math.abs(worldActorGround(p.x,p.z,.23,y)-y)>.12||collide(p.x,p.z,.23)||
    worldSolidBodyCollision(p.x,p.z,.23,y,1.68))return null;
 const allies=[];
 for(const o of game.enemies||[]){
  if(o===e||o.dead||o.hp<=0||![o.x,o.z].every(Number.isFinite))continue;
  allies.push({owner:o,x:o.x,z:o.z,feet:Number.isFinite(o.feetY)?o.feetY:floorHeight(o.x,o.z),
   height:enemyBodyHeight(o),radius:crowd+enemyCrowdRadius(o)-.006});
 }
 const overlaps=(x,z,feet,o)=>feet+h>o.feet+.004&&feet<o.feet+o.height-.004&&
  Math.hypot(x-o.x,z-o.z)<o.radius+.035;
 const staticFree=(x,z)=>cityStandingPose(x,z,y,r,h);
 const narrow=!staticFree(p.x,p.z),occupied=allies.filter(o=>overlaps(p.x,p.z,y,o));
 if(!narrow&&!occupied.length){
  cityArrivalQueue.delete(e);cityArrivalStates.delete(e);
  return null;
 }
 const now=cityNavRefresh();let state=cityArrivalStates.get(e);
 const same=state&&state.r===r&&state.h===h&&now>=state.last&&
  Math.hypot(state.tx-p.x,state.tz-p.z)<=.18&&Math.abs(state.ty-y)<=.05;
 // A rapidly moving observation or repeated occupancy changes must not
 // launch a fresh candidate fan each frame. Never reuse its stale slot.
 if(state&&!same&&now>=state.last&&now<state.next){state.goal=null;state.candidates=null;cityArrivalQueue.delete(e);return null;}
 const free=(x,z)=>staticFree(x,z)&&!allies.some(o=>{
  if(overlaps(x,z,y,o))return true;
  const slot=cityArrivalStates.get(o.owner);
  return slot?.goal&&now>=slot.last&&now-slot.last<=.30&&
   overlaps(x,z,y,{...o,x:slot.goal.x,z:slot.goal.z,feet:slot.ty});
 });
 let keep=false;
 if(same){
  if(state.goal&&free(state.goal.x,state.goal.z)){
   const d=Math.hypot(e.x-state.goal.x,e.z-state.goal.z);
   if(d<state.progressD-.06||d<=.045){state.progressD=d;state.progressAt=now;}
   keep=d<=.045||now-state.progressAt<.65;
  }
  if(!keep&&now<state.next){state.goal=null;keep=true;}
 }
 // Resume an interrupted fan at its first untested candidate. Rebuild only
 // if the observation/body/origin changed enough to make the fan stale.
 const resume=same&&state.candidates&&state.cursor<state.candidates.length&&
  Math.hypot(e.x-state.originX,e.z-state.originZ)<=.25;
 if(keep&&!resume){state.last=now;}else if(!resume){
  state={tx:p.x,tz:p.z,ty:y,r,h,last:now,next:now+.35,goal:null};
  cityArrivalStates.set(e,state);
  // Prefer the current legal position if already near the blocked goal;
  // otherwise probe an ordered, bounded fan on two rings. No global A* here.
  const angle=Math.atan2(e.z-p.z,e.x-p.x),minRadius=Math.max(.58,...occupied.map(o=>o.radius+.12));
  const candidates=[];
  if(Math.hypot(e.x-p.x,e.z-p.z)<=Math.min(1.55,minRadius+.17))candidates.push({x:e.x,z:e.z});
  for(const radius of [Math.min(1.55,minRadius),Math.min(1.85,minRadius+.48)])
   for(const offset of [0,1,-1,2,-2,3,-3,4]){
    const a=angle+offset*Math.PI/4;candidates.push({x:p.x+Math.cos(a)*radius,z:p.z+Math.sin(a)*radius});
   }
  state.candidates=candidates;state.cursor=0;state.originX=e.x;state.originZ=e.z;
 }
 if((resume||!keep)&&state.candidates){
  state.last=now;
  while(state.cursor<state.candidates.length){
   const reserved=cityArrivalReserved.get(e)||0;
   if(!reserved&&!cityArrivalUnreserved){
    state.next=(cityNavTick+1)/60;cityArrivalQueue.set(e,state);break;
   }
   if(reserved)cityArrivalReserved.set(e,reserved-1);else cityArrivalUnreserved--;
   const q=state.candidates[state.cursor++];
   // A separate bounded candidate budget avoids a full fan of long local
   // sweeps for every member of a crowd in a single simulation bucket.
   // A budget-deferred actor retries next bucket; fully tested failures
   // and successful slots keep their normal cooldown/validity window.
   cityArrivalWork++;
   if(!free(q.x,q.z))continue;
   // The approach point must belong to the same local area as the known
   // target, not the other side of a wall or the deck below it.
   const toward=worldActorSweepPlan(q.x,q.z,p.x,p.z,.23,y,true,true,1.68);
   if(!toward||Math.abs(toward.feet-y)>.12)continue;
   const approach=worldActorSweepPlan(e.x,e.z,q.x,q.z,r,e.feetY,true,true,h,allies);
   if(!approach||Math.abs(approach.feet-y)>.045)continue;
   state.goal=q;state.progressD=Math.hypot(e.x-q.x,e.z-q.z);state.progressAt=now;cityNavForget(e);cityNavLegs.delete(e);break;
  }
  if(state.goal||state.cursor>=state.candidates.length){
   state.candidates=null;state.next=now+.35;cityArrivalQueue.delete(e);
   // Return unused reservations to the common pool in this bucket.
   cityArrivalUnreserved+=cityArrivalReserved.get(e)||0;cityArrivalReserved.delete(e);
  }
 }
 if(!state.goal)return null;
 const dx=state.goal.x-e.x,dz=state.goal.z-e.z,d=Math.hypot(dx,dz);
 return d<=.045?{dx:0,dz:0,cityStep:0}:{dx:dx/d,dz:dz/d,cityStep:d};
}
function cityLocalHeading(e,p){
 if(game?.sector!==100||e.airborne||!worldSolidCount||!Number.isFinite(p.feetY)||
    !Number.isFinite(p.x)||!Number.isFinite(p.z)||!Number.isFinite(e.feetY))return null;
 // An airborne player is not a valid standing node. Do not search for a
 // fictitious floor or change flight/combat logic. Remembered grounded goals
 // have no grounded flag, so use the actual support geometry instead.
 if(p.grounded===false||Math.abs(worldActorGround(p.x,p.z,.23,p.feetY)-p.feetY)>.35)return null;
 const now=cityNavRefresh();p=cityJourneyGoal(e,p);
 const differentFloor=Math.abs(e.feetY-p.feetY)>.65;
 const hold={dx:0,dz:0};
 let s=cityNavStates.get(e);
 
 // Keep a bounded, previously observed snapshot for a smoothly moving
 // goal. A jump, floor change, expired observation or exhausted search
 // still invalidates as before. Never consult the live player here.
 const drift=s?Math.hypot(s.tx-p.x,s.tz-p.z):Infinity;
 const continuous=s&&!s.failed&&drift<=2.5&&now>=s.seenAt&&now-s.seenAt<=.25&&
  Math.hypot(s.seenX-p.x,s.seenZ-p.z)<=.45;
 // Gradual stair observations may retain a snapshot for four normal risers;
 // a sudden elevation jump or a true storey change still invalidates it.
 const verticalDrift=s?Math.abs(s.ty-p.feetY):Infinity;
 const continuousHeight=continuous&&verticalDrift<=.90&&Math.abs(s.seenY-p.feetY)<=.24501;
 const changed=!s||(drift>.85&&!continuous)||(verticalDrift>.35&&!continuousHeight)||s.r!==enemyBodyRadius(e)||s.h!==enemyBodyHeight(e);
 const movedOrigin=s&&!s.route&&(Math.hypot(s.x-e.x,s.z-e.z)>.35||Math.abs(s.feet-e.feetY)>.35);
 const retryOrigin=movedOrigin&&(!s.failed||(now-(s.failedAt??now)>=1.2&&
  !s.failedOrigins.some(a=>Math.hypot(a.x-e.x,a.z-e.z)<=.35&&Math.abs(a.y-e.feetY)<=.35)));
 if(changed||retryOrigin){
  const recentFailures=!changed&&s?.failed?s.failedOrigins.slice():null;
  cityNavForget(e);
  s=cityNavBegin(e,p);if(recentFailures)s.failedOrigins=recentFailures;
  cityNavStates.set(e,s);
 }
 s.seenX=p.x;s.seenZ=p.z;s.seenY=p.feetY;s.seenAt=now;
 if(s.route){
  // Never skip an entire tread based on planar proximity alone. A path
  // drifting because of a crowd or local detour must be physically rechecked.
  while(s.index<s.route.length){const w=s.route[s.index];
   if(Math.hypot(e.x-w.x,e.z-w.z)>.055||Math.abs(e.feetY-w.y)>.12)break;s.index++;
  }
  let w=s.route[s.index];
  if(!w){
   // Reaching the final safe node is not a failed route. If the target
   // moved slightly behind a new obstruction, rebuild once from here.
   if(Math.hypot(e.x-p.x,e.z-p.z)>.90||differentFloor)cityNavForget(e);
   return hold;
  }
  const origin={x:e.x,z:e.z,y:e.feetY};
  const probe=q=>Math.hypot(q.x-e.x,q.z-e.z)<=.77?cityNavSweep(s,origin,q.x,q.z):null;
  let d=Math.hypot(w.x-e.x,w.z-e.z),pose=probe(w);
  if(!pose||Math.abs(pose.feet-w.y)>.12){
   // A legal local avoidance may have carried the actor past an old
   // waypoint. Rejoin at most three subsequent verified nodes, never
   // jumping floors or accepting an endpoint without a full sweep.
   let joined=false;
   for(let j=Math.min(s.index+3,s.route.length-1);j>s.index;j--){
    const q=s.route[j],next=probe(q);
    if(!next||Math.abs(next.feet-q.y)>.12)continue;
    s.index=j;w=q;d=Math.hypot(w.x-e.x,w.z-e.z);joined=true;break;
   }
   if(!joined){cityNavForget(e);return hold;}
  }
  // Movement remains through enemyMove (with its original speed and budget).
  return d>1e-8?{dx:(w.x-e.x)/d,dz:(w.z-e.z)/d,cityStep:d}:hold;
 }
 if(s.failed)return differentFloor||e.feetY>floorHeight(e.x,e.z)+.35?hold:null;
 s.requested=now;
 if(s.stamp!==cityNavTick&&CITY_NAV_FRAME-cityNavWork>=(s.long?3:1)){
  cityNavWaiting.delete(s);cityNavRunSlice(s);
  // An exhausted static search stays exhausted until the origin, target,
  // body profile or physical world changes. No periodic search storm.
 }
 if(s.stamp!==cityNavTick&&!s.failed&&!s.route)cityNavWaiting.add(s);
 // Do not walk into the same wall while a route is being built. This also
 // prevents invalidating the search origin each frame. Budget shared globally.
 return hold;
}
