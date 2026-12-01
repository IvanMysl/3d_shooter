// STAGE178 — physically verified cover, bounded peek windows and local fireteams.
// No new combat damage, artificial armour or supernatural knowledge of the
// player's coordinates. Every tactical destination is reached by enemyMove,
// whose swept body collision and floor/deck constraints stay authoritative.
const TACTICAL_COVER_ROLES=Object.freeze(['shooter','sniper','warden','artillery','medic']);
let tacticalCoverBudgetScene=null,tacticalCoverBudgetSlot=-1,tacticalCoverBudgetCount=0;
const TACTICAL_COVER_SCAN_CAP=2; // at most two expensive cover searches per .5s
function tacticalSquadLane(e,now){
 const legacy=((Number(e.id)||0)%3)-1;
 if(!game?.enemies?.includes(e)||e.boss||e.airborne||e.guardPostId)return legacy;
 const memory=tacticalTarget(e,now);
 if(!memory)return legacy;
 // Only allies with their own current, local contact may coordinate. A
 // disconnected soldier cannot join an omniscient global shared plan.
 const squad=game.enemies.filter(a=>!a.dead&&!a.boss&&!a.airborne&&!a.guardPostId&&
  a.aiEnabled&&tacticalTarget(a,now)&&
  Math.hypot(a.x-e.x,a.z-e.z)<=8.5&&
  Math.abs((a.feetY||0)-(e.feetY||0))<1.5&&
  Math.hypot(a.aiKnownX-memory.x,a.aiKnownZ-memory.z)<3.5);
 if(squad.length<2)return legacy;
 squad.sort((a,b)=>(a.id||0)-(b.id||0));
 const index=squad.indexOf(e);
 if(index<0)return legacy;
 // Anchor holds the fire lane, the next two members take opposite flanks.
 // More than three members alternate between support and staggered flanks.
 const lane=[0,-1,1,0,-1,1][index%6];
 e.aiSquadTask=lane===0?'anchor':lane<0?'left':'right';
 e.aiSquadLeader=squad[0].id;
 return lane;
}
// Medics must interrupt even an ALREADY ACTIVE shelter manoeuvre when a
// nearby teammate urgently needs assistance, not merely avoid new cover.
function tacticalMedicNeedsSupport(e){
 const role=typeof enemyBehaviorRole==='function'?enemyBehaviorRole(e.type):e.type;
 if(role!=='medic')return false;
 return !!game?.enemies?.some(a=>a!==e&&!a.dead&&a.maxhp>0&&
  a.hp/a.maxhp<=.73&&Math.hypot(a.x-e.x,a.z-e.z)<10&&
  Math.hypot(a.x-e.x,a.z-e.z)>2);
}
function tacticalCoverEligible(e,now){
 if(!e?.aiEnabled||!e.aiVisible||e.airborne||e.boss||e.guardPostId||
   e.buildingGuard||e.bossCoreGuard||e.dead||e.stun>0)return false;
 const role=typeof enemyBehaviorRole==='function'?enemyBehaviorRole(e.type):e.type;
 if(!TACTICAL_COVER_ROLES.includes(role))return false;
 // Triage is a higher-priority job than finding private shelter. Otherwise
 // the new cover planner would starve Stage177 medic support behaviour.
 if(tacticalMedicNeedsSupport(e))return false;
 if(!Number.isFinite(e.aiLastSightAt)||now-e.aiLastSightAt>.60)return false;
 const known=tacticalTarget(e,now);
 if(!known||Math.abs((e.feetY||0)-(known.feetY||0))>4.5)return false;
 const range=Math.hypot(known.x-e.x,known.z-e.z);
 return range>=4&&range<=Math.min(18,(Number(e.range)||18)+4);
}
function tacticalCoverProbe(e,x,z){
 // A disposable object avoids modifying the actual actor's path cache while
 // probing a second route, or changing its physics state before moving.
 return {...e,x,z,feetY:e.feetY};
}
function tacticalCoverRoute(e,point){
 return tacticalPositionOK(e,point.x,point.z)&&
  enemyDirectRoute(e,{x:point.x,z:point.z,feetY:e.feetY});
}
function tacticalCoverPeek(e,c,known){
 const cActor=tacticalCoverProbe(e,c.x,c.z);
 const dx=known.x-c.x,dz=known.z-c.z,mag=Math.hypot(dx,dz)||1;
 const ux=dx/mag,uz=dz/mag;
 const points=[
  [c.x+ux*1.25,c.z+uz*1.25],
  [c.x-uz*1.35,c.z+ux*1.35],
  [c.x+uz*1.35,c.z-ux*1.35],
  [c.x+ux*1.0-uz*.85,c.z+uz*1.0+ux*.85],
  [c.x+ux*1.0+uz*.85,c.z+uz*1.0-ux*.85]
 ];
 if(Math.hypot(e.x-c.x,e.z-c.z)<2.65)points.push([e.x,e.z]);
 for(const [x,z] of points){
  if(!tacticalPositionOK(e,x,z))continue;
  const peek={x,z,feetY:e.feetY};
  if(!enemyDirectRoute(cActor,peek))continue;
  if(!enemyCombatClear(tacticalCoverProbe(e,x,z),known,1.18,1.05))continue;
  return {x,z};
 }
 return null;
}
function tacticalFindCover(e,now){
 if(!tacticalCoverEligible(e,now))return null;
 if(tacticalCoverBudgetScene!==game){
  tacticalCoverBudgetScene=game;tacticalCoverBudgetSlot=-1;tacticalCoverBudgetCount=0;
 }
 const slot=Math.floor(now*2);
 if(slot!==tacticalCoverBudgetSlot){tacticalCoverBudgetSlot=slot;tacticalCoverBudgetCount=0;}
 if(tacticalCoverBudgetCount>=TACTICAL_COVER_SCAN_CAP)return null;
 tacticalCoverBudgetCount++;
 const known=tacticalTarget(e,now);
 // Search local, reachable cover only. Never seek a fortification through a
 // wall, a non-walkable ledge or another building's inaccessible floor.
 let best=null;
 const base=Math.atan2(known.z-e.z,known.x-e.x);
 for(const radius of [1.8,3.15])for(let i=0;i<10;i++){
  const angle=base+(i+.5)*Math.PI*2/10;
  const x=e.x+radius*Math.cos(angle),z=e.z+radius*Math.sin(angle);
  if(!tacticalCoverRoute(e,{x,z}))continue;
  // A cover point must *actually* interrupt a 3D projectile sightline.
  if(enemyCombatClear(tacticalCoverProbe(e,x,z),known,1.18,1.05))continue;
  // Do not stack several bodies behind the same thin shelter.
  if(game.enemies.some(a=>a!==e&&!a.dead&&
    (Math.hypot(a.x-x,a.z-z)<.95||
     Number.isFinite(a.aiCoverX)&&Math.hypot(a.aiCoverX-x,a.aiCoverZ-z)<1.65)))continue;
  const c={x,z},peek=tacticalCoverPeek(e,c,known);
  if(!peek)continue;
  const toPlayer=Math.hypot(known.x-x,known.z-z);
  if(toPlayer<2.6)continue;
  const score=radius*.32+Math.hypot(x-peek.x,z-peek.z)*.30+
   Math.abs(toPlayer- Math.min(Number(e.range)||8,11))*.045;
  if(!best||score<best.score)best={...c,peekX:peek.x,peekZ:peek.z,score};
 }
 return best;
}
function tacticalClearCover(e){
 e.aiCoverX=null;e.aiCoverZ=null;e.aiPeekX=null;e.aiPeekZ=null;
 e.aiCoverUntil=0;e.aiPeekActive=false;e.aiPeekStarted=0;
 e.aiPeekCooldown=0;
}
function tacticalMaintainCover(e,now){
 if(tacticalMedicNeedsSupport(e)){tacticalClearCover(e);return false;}
 if(!Number.isFinite(e.aiCoverX)||!Number.isFinite(e.aiCoverZ)||
    !Number.isFinite(e.aiPeekX)||!Number.isFinite(e.aiPeekZ))return false;
 const known=tacticalTarget(e,now);
 if(!known||now>=e.aiCoverUntil||
   Math.hypot(known.x-(Number(e.aiCoverThreatX)||known.x),
              known.z-(Number(e.aiCoverThreatZ)||known.z))>4.0||
   !tacticalPositionOK(e,e.aiCoverX,e.aiCoverZ)||
   !tacticalPositionOK(e,e.aiPeekX,e.aiPeekZ)){
  tacticalClearCover(e);return false;
 }
 // The old cover might become unreachable after a reactor was destroyed,
 // a drawbridge changed or an equipment object moved.
 const destination=e.aiPeekActive?{x:e.aiPeekX,z:e.aiPeekZ}:
  {x:e.aiCoverX,z:e.aiCoverZ};
 if(!enemyDirectRoute(e,{...destination,feetY:e.feetY})){
  tacticalClearCover(e);return false;
 }
 e.aiPlanUntil=now+1.2;
 return true;
}
function tacticalCoverHeading(e,known,seen,now){
 // This runs before the throttled planner. A medic must not keep peeking at
 // an enemy while a teammate is bleeding in the same room.
 if(tacticalMedicNeedsSupport(e)){tacticalClearCover(e);e.aiPlanUntil=0;return null;}
 if(!Number.isFinite(e.aiCoverX)||!Number.isFinite(e.aiCoverZ))return null;
 if(!known||now>=e.aiCoverUntil){tacticalClearCover(e);return null;}
 const atCover=Math.hypot(e.x-e.aiCoverX,e.z-e.aiCoverZ)<.52;
 const atPeek=Math.hypot(e.x-e.aiPeekX,e.z-e.aiPeekZ)<.57;
 if(e.aiPeekActive){
  // Immediately return to protection after a shot. Do not keep an immobile
  // robot exposed during its whole reload interval.
  if((atPeek&&e.attack>.45)||now-e.aiPeekStarted>2.4){
   e.aiPeekActive=false;e.aiPeekCooldown=now+.65;
  }
 }else if(atCover&&now>=(e.aiPeekCooldown||0)&&e.attack<.38){
  e.aiPeekActive=true;e.aiPeekStarted=now;
 }
 const goal=e.aiPeekActive?{x:e.aiPeekX,z:e.aiPeekZ,feetY:e.feetY,aiMemory:true}:
  {x:e.aiCoverX,z:e.aiCoverZ,feetY:e.feetY,aiMemory:true};
 e.aiGoalX=goal.x;e.aiGoalZ=goal.z;
 e.aiTactic=e.aiPeekActive?'peek':'cover';
 // Keep all locomotion behind the existing physical controller. Re-check
 // routes at planning intervals; never force a direct move through walls.
 const dx=goal.x-e.x,dz=goal.z-e.z,mag=Math.hypot(dx,dz);
 const heading=mag<.28?{dx:0,dz:0}:{dx:dx/mag,dz:dz/mag};
 return {target:goal,heading,seen:!!seen};
}
