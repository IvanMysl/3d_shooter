// STAGE177 — bounded, deterministic tactical combat intelligence.
// Tactical decisions run at low frequency; locomotion and collision continue
// through the existing physically swept navigation and actor mover.
// No global knowledge of the player's current position is leaked to enemies
// that have lost both sight and a recent, local acoustic contact.
const TACTICAL_MEMORY_SECONDS=7.5;
const TACTICAL_VISION_RANGE=23;
const TACTICAL_SQUAD_RADIO_RANGE=11;
let tacticalFieldRevision=null,tacticalFieldCache=new Map(),
 tacticalFieldBudgetWindow=-1,tacticalFieldBuilds=0;
// Stage208: release scene-owned tactical caches and their strong game references.
// Pause keeps the current scene; only a new sector or an abandoned scene resets it.
function tacticalNavigationLeave(){
 if(typeof tacticalResponseBudgetReset==='function')tacticalResponseBudgetReset(game);
 tacticalFieldRevision=null;tacticalFieldCache.clear();
 tacticalFieldBudgetWindow=-1;tacticalFieldBuilds=0;
 tacticalCoverBudgetScene=null;tacticalCoverBudgetSlot=-1;tacticalCoverBudgetCount=0;
 tacticalCommandScene=null;tacticalCommandHalfSecond=-1;tacticalCommandCount=0;
 tacticalSpeciesScene=null;tacticalSpeciesWindow=-1;tacticalSpeciesScans=0;
}
function tacticalNavigationPrune(){
 if((tacticalFieldRevision&&tacticalFieldRevision[0]!==game)||
    (tacticalCoverBudgetScene&&tacticalCoverBudgetScene!==game)||
    (tacticalCommandScene&&tacticalCommandScene!==game)||
    (tacticalSpeciesScene&&tacticalSpeciesScene!==game))tacticalNavigationLeave();
}
// Observation time orders evidence; reception time controls memory lifetime.
// Legacy Stage209 checkpoints stored the launch time separately for direct hits.
function tacticalObservationTime(e){
 if(Number.isFinite(e.aiKnownEvidenceAt))return e.aiKnownEvidenceAt;
 if(e.aiKnownSource==='hit'&&Number.isFinite(e.aiHitLaunchAt))return e.aiHitLaunchAt;
 return Number.isFinite(e.aiKnownAt)?e.aiKnownAt:-Infinity;
}
function tacticalRemember(e,position,time,source='seen',observedAt=time){
 if(!e||!position||!Number.isFinite(position.x)||!Number.isFinite(position.z)||
    !Number.isFinite(time)||!Number.isFinite(observedAt)||observedAt>time)return false;
 if(observedAt<tacticalObservationTime(e))return false;
 e.aiKnownX=position.x;e.aiKnownZ=position.z;
 e.aiKnownY=Number.isFinite(position.feetY)?position.feetY:0;
 e.aiKnownAt=time;e.aiKnownSource=source;e.aiKnownEvidenceAt=observedAt;
 return true;
}
function tacticalTarget(e,now=Number(game?.t)||0){
 if(!e?.aiEnabled||!Number.isFinite(e.aiKnownX)||!Number.isFinite(e.aiKnownZ)||
    !Number.isFinite(e.aiKnownAt)||now-e.aiKnownAt>TACTICAL_MEMORY_SECONDS)return null;
 return {x:e.aiKnownX,z:e.aiKnownZ,feetY:e.aiKnownY,aiMemory:true};
}
function tacticalScan(e,p,g){
 e.aiEnabled=true;
 const now=Number(g.t)||0;
 if(now<(Number(e.aiNextSense)||0))return;
 // Stagger by ID to avoid raycast spikes when a wave wakes at once.
 e.aiNextSense=now+.25+((e.id||0)%5)*.047;
 const dx=p.x-e.x,dz=p.z-e.z,flat=Math.hypot(dx,dz);
 const range=e.megaBoss?76:e.boss?34:e.airborne?29:TACTICAL_VISION_RANGE;
 const height=Math.abs((Number(p.feetY)||0)-(Number(e.feetY)||0));
 const canSee=flat<=range&&height<=(e.megaBoss?76:e.airborne||e.boss?35:13)&&
   enemyCombatClear(e,p,e.megaBoss?4.75:e.boss?Math.min(2.4,enemyBodyHeight(e)*.62):e.airborne?1.05:1.18,1.05);
 e.aiVisible=canSee;
 if(canSee){
  if(Number.isFinite(e.aiLastSightAt)&&now>e.aiLastSightAt+.06){
   const elapsed=now-e.aiLastSightAt;
   e.aiTrackVX=clamp((p.x-((Number.isFinite(e.aiPreviousSightX)?e.aiPreviousSightX:p.x)))/elapsed,-8,8);
   e.aiTrackVZ=clamp((p.z-((Number.isFinite(e.aiPreviousSightZ)?e.aiPreviousSightZ:p.z)))/elapsed,-8,8);
  }
  e.aiLastSightAt=now;e.aiPreviousSightX=p.x;e.aiPreviousSightZ=p.z;
  tacticalRemember(e,p,now,'seen');
  if(now>=(Number(e.aiNextRadio)||0)){
   e.aiNextRadio=now+1.0+((e.id||0)%3)*.13;
   for(const ally of g.enemies){
    if(ally===e||ally.dead||ally.buildingGuard&&!ally.guardAwake)continue;
    if(Math.abs(ally.x-e.x)+Math.abs(ally.z-e.z)>TACTICAL_SQUAD_RADIO_RANGE*2)continue;
    if(Math.hypot(ally.x-e.x,ally.z-e.z)>TACTICAL_SQUAD_RADIO_RANGE)continue;
    tacticalRemember(ally,p,now,'radio');
   }
  }
 }else{
  const noise=g.aiNoise;
  // Shots have a limited local hearing radius, reduced by solid cover.
  if(noise&&now-noise.at<1.6){
   const r=Math.hypot(noise.x-e.x,noise.z-e.z);
   const maxRange=r<=10?10:18;
   if(r<=maxRange&&(r<=10||enemyCombatClear(e,noise,1.1,1.05)))
    tacticalRemember(e,noise,noise.at,'heard');
  }
 }
}
function tacticalMemoryField(p){
 if(!p||!game||!mapCells||typeof enemyNavEdge!=='function')return null;
 const size=mapSize,X=Math.floor(p.x),Z=Math.floor(p.z);
 if(X<1||Z<1||X>=size-1||Z>=size-1||mapCells[Z]?.[X]!==0)return null;
 const revision=[game,mapCells,heightCells,deckCells,glReady,worldSolidGrid,
  worldSolidCount,worldEquipmentGrid(),Number(game.nodesDestroyed)||0,size];
 if(!tacticalFieldRevision||revision.some((part,i)=>part!==tacticalFieldRevision[i])){
  tacticalFieldRevision=revision;tacticalFieldCache.clear();
 }
 const key=Z*size+X;
 if(tacticalFieldCache.has(key))return tacticalFieldCache.get(key);
 // Do not recompute dozens of 109x109 fields in a single mobile frame when
 // a wave loses contact. Two field builds per half-second is the hard cap.
 const window=Math.floor((Number(game.t)||0)*2);
 if(window!==tacticalFieldBudgetWindow){tacticalFieldBudgetWindow=window;tacticalFieldBuilds=0;}
 if(tacticalFieldBuilds>=2)return null;
 tacticalFieldBuilds++;
 const field=new Int16Array(size*size);field.fill(32767);
 const queue=new Int32Array(size*size);let head=0,tail=0;
 field[key]=0;queue[tail++]=key;
 while(head<tail){
  const cell=queue[head++],x=cell%size,z=(cell/size)|0,d=field[cell]+1;
  for(const [sx,sz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const xx=x+sx,zz=z+sz,at=zz*size+xx;
   if(xx<1||zz<1||xx>=size-1||zz>=size-1||mapCells[zz][xx]||
       d>=field[at]||!enemyNavEdge(x,z,xx,zz))continue;
   field[at]=d;queue[tail++]=at;
  }
 }
 // Bounded LRU. Enemy-specific physical chassis fields remain in the
 // established profile-aware navigation caches, not this standard field.
 if(tacticalFieldCache.size>=8)tacticalFieldCache.delete(tacticalFieldCache.keys().next().value);
 tacticalFieldCache.set(key,field);
 return field;
}
function tacticalPositionOK(e,x,z){
 if(!Number.isFinite(x)||!Number.isFinite(z)||x<1||z<1||x>=mapSize-1||z>=mapSize-1)return false;
 const feet=Number(e.feetY)||0;
 if(Math.abs(floorHeight(x,z)-feet)>.33&&deckHeight(x,z)<feet-.33)return false;
 return enemyCanOccupy(e,x,z);
}
function tacticalPlan(e,p,now){
 const role=typeof enemyBehaviorRole==='function'?enemyBehaviorRole(e.type):e.type;
 const ownX=e.x,ownZ=e.z,dx=p.x-ownX,dz=p.z-ownZ;
 const dist=Math.hypot(dx,dz)||1,ux=dx/dist,uz=dz/dist;
 // Stage209 owns the survival/counterattack cycle. The legacy fallback is
 // retained only for standalone older tactical modules.
 const wounded=e.hp<e.maxhp*.33&&!e.boss&&typeof tacticalDamageResponse!=='function';
 const reserve=e.guardPostId||e.buildingGuard;
 // Stage178: a real, physically tested fire-and-cover stance takes priority
 // over a generic orbit. Never evaluate cover against an unseen live player.
 if(typeof tacticalMaintainCover==='function'&&tacticalMaintainCover(e,now)){
  e.aiPlanUntil=now+1.2;return;
 }
 let plan='engage',goal=null;
 // A medic assists the most wounded ally it can physically reach, rather
 // than ignoring its triage role to circle the player.
 if(role==='medic'&&!reserve){
  let best=Infinity;
  for(const ally of game.enemies){
   if(ally===e||ally.dead||!(ally.maxhp>0)||ally.hp/ally.maxhp>.73)continue;
   const space=Math.hypot(ally.x-ownX,ally.z-ownZ);
   if(space<10&&space>2&&space<best){best=space;goal={x:ally.x,z:ally.z};}
  }
  if(goal)plan='support';
 }
 if(!goal&&!reserve&&!e.boss&&!e.airborne&&e.aiVisible&&
    typeof tacticalFindCover==='function'){
  const cover=tacticalFindCover(e,now);
  if(cover){
   e.aiCoverX=cover.x;e.aiCoverZ=cover.z;
   e.aiPeekX=cover.peekX;e.aiPeekZ=cover.peekZ;
   e.aiCoverUntil=now+7.0;e.aiCoverThreatX=e.aiKnownX;e.aiCoverThreatZ=e.aiKnownZ;
   e.aiPeekActive=false;
   e.aiPeekCooldown=now+.65;
   e.aiTactic='seek-cover';
   e.aiGoalX=cover.x;e.aiGoalZ=cover.z;
   e.aiPlanUntil=now+1.3;return;
  }
 }
 if(!goal&&!reserve&&wounded){
  plan='retreat';
  goal={x:ownX-ux*2.8+(-uz)*(e.orbit||1)*1.15,
        z:ownZ-uz*2.8+ux*(e.orbit||1)*1.15};
 }
 if(!goal&&!reserve&&e.aiVisible&&!e.boss&&!e.airborne&&
    ['shooter','sniper','raider','warden','artillery','medic'].includes(role)&&dist>3.7&&dist<17){
  // Different IDs adopt complementary left/hold/right sectors. Distinct
  // slots prevent every member of a squad from choosing the same flank.
  const lane=typeof tacticalSquadLane==='function'?tacticalSquadLane(e,now):((e.id||0)%3)-1;
  if(lane!==0){
   plan=lane<0?'flank-left':'flank-right';
   const coordinated=typeof tacticalCommandFlank==='function'?
     tacticalCommandFlank(e,p,lane,now):null;
   const lateral=2.9*(role==='sniper'?1.35:1);
   goal=coordinated||{x:ownX+ux*(dist>8?1.5:.5)-uz*lane*lateral,
         z:ownZ+uz*(dist>8?1.5:.5)+ux*lane*lateral};
  }else plan='hold';
 }
 if(goal){
  // A tactical point is only usable when the actor can actually get there
  // on its current surface. On blocked/upper-deck routes, leave control to
  // the verified multi-floor pathfinder; never teleport or force a fall.
  if(!tacticalPositionOK(e,goal.x,goal.z)||
      !enemyDirectRoute(e,{x:goal.x,z:goal.z,feetY:e.feetY}))goal=null;
 }
 e.aiTactic=plan;
 e.aiGoalX=goal?.x??null;e.aiGoalZ=goal?.z??null;
 e.aiPlanUntil=now+1.15+((e.id||0)%5)*.11;
}
function tacticalHeading(e,p,seen,now){
 if(!e.aiEnabled)return {target:p,heading:enemyHeading(e,p),seen:true};
 const known=tacticalTarget(e,now);
 // An obscured robot may deliberately stay behind a real obstacle and then
 // peek. It never peeks using the player's unseen current coordinates.
 if(typeof tacticalCoverHeading==='function'){
  const cover=tacticalCoverHeading(e,known,seen,now);
  if(cover)return cover;
 }
 if(!known)return {target:null,heading:{dx:0,dz:0},seen:false};
 if(!seen){
  e.aiTactic=e.aiKnownSource==='hit'?'pursue-impact':'investigate';
  // Do not use a direction field that targets the unseen, ACTUAL player.
  return {target:known,heading:enemyHeading(e,known),seen:false};
 }
 if(!Number.isFinite(e.aiPlanUntil)||e.aiPlanUntil<=now)
  tacticalPlan(e,p,now);
 const hasGoal=Number.isFinite(e.aiGoalX)&&Number.isFinite(e.aiGoalZ)&&
     Math.hypot(e.aiGoalX-e.x,e.aiGoalZ-e.z)>.57;
 const target=hasGoal?{x:e.aiGoalX,z:e.aiGoalZ,feetY:e.feetY,aiMemory:true}:p;
 const nav=hasGoal?(()=>{
  const dx=target.x-e.x,dz=target.z-e.z,mag=Math.hypot(dx,dz)||1;
  return {dx:dx/mag,dz:dz/mag};
 })():enemyHeading(e,p);
 return {target,heading:nav,seen:true};
}
function tacticalCanFire(e){return !e.aiEnabled||!!e.aiVisible;}
