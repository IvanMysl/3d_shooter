// Stage209: impact evidence and finite survival manoeuvres. All new state is
// scalar/plain data owned by the actor/projectile; no global player tracking.
// No health, damage, weapon range, firing rate or movement-speed buffs.
function tacticalDamageNotice(e,source,now){
 if(!e||e.dead||!Number.isFinite(now))return;
 const fresh=!Number.isFinite(e.aiDamageAt)||now-e.aiDamageAt>2.5||now<e.aiDamageAt;
 e.aiDamageAt=now;
 if(fresh){e.aiNextSense=0;e.aiPlanUntil=0;e.aiResponseRetry=0;
  e.aiPressureSampleAt=now;e.aiPressureSampleX=e.x;e.aiPressureSampleZ=e.z;e.aiPressureSampleY=e.feetY;e.aiPressureStalled=false;
 }
 if(!source||!Number.isFinite(source.x)||!Number.isFinite(source.z)||!Number.isFinite(source.feetY))return;
 // A direct impact gives an approximate bearing/sector of origin. A local
 // blast gives only the explosion location, NOT the shooter behind cover.
 const direct=source.kind==='shot'||source.kind==='pulse';
 const evidence=direct?{x:Math.floor(source.x)+.5,z:Math.floor(source.z)+.5,
  feetY:Math.round(source.feetY*2)/2}:source;
 e.aiImpactX=evidence.x;e.aiImpactZ=evidence.z;e.aiImpactY=evidence.feetY;
 e.aiImpactKind=direct?'shot':'blast';e.aiImpactAt=now;
 // Do not replace a fresher, real optical fix with a coarse bearing.
 const old=tacticalTarget(e,now);
 const launched=Number.isFinite(source.at)?Math.min(source.at,now):now;
 // A slow rocket must not erase a newer optical/radio/impact observation.
 const priorEvidence=tacticalObservationTime(e);
 if(direct&&(!old||!Number.isFinite(priorEvidence)||launched>=priorEvidence)&&
    !(old&&e.aiKnownSource==='seen'&&now-e.aiKnownAt<.55)){
  if(!tacticalRemember(e,evidence,now,'hit',launched))return;
  e.aiHitLaunchAt=launched;
  if(!old||Math.hypot(old.x-evidence.x,old.z-evidence.z)>2.5||Math.abs(old.feetY-evidence.feetY)>1.5){
   tacticalClearCover(e);e.aiPlanUntil=0;e.aiResponseGoalUntil=0;
   e.aiBossGoalUntil=0;e.aiPhaseGoalUntil=0;tacticalSpeciesClear(e);
  }
 }
}
function tacticalDamageThreat(e,now){
 const known=tacticalTarget(e,now);
 // A recent nearby explosion is a local hazard, not a remote player's fix.
 const localBlast=e.aiImpactKind==='blast'&&!e.aiVisible&&
  (!known||e.aiImpactAt>e.aiKnownAt);
 if(known&&!localBlast)return known;
 if(Number.isFinite(e.aiImpactAt)&&now>=e.aiImpactAt&&now-e.aiImpactAt<=3.2&&
    Number.isFinite(e.aiImpactX)&&Number.isFinite(e.aiImpactZ)&&Number.isFinite(e.aiImpactY))
  return {x:e.aiImpactX,z:e.aiImpactZ,feetY:e.aiImpactY,aiMemory:true,hazard:true};
 return known;
}
// Hysteresis prevents a medic's existing heal ticks from switching tactics
// every frame. Each defence window is followed by a mandatory combat window.
function tacticalSurvivalWindow(e,threat,now){
 const fraction=e.maxhp>0?e.hp/e.maxhp:1,prev=Number(e.aiSurvivalLevel)||0;
 const level=fraction<.20||prev===2&&fraction<.25?2:
  fraction<.40||prev>0&&fraction<.45?1:0;
 e.aiSurvivalLevel=level;
 if(!level||!threat){e.aiSurvivalUntil=0;e.aiSurvivalNext=0;e.aiSurvivalCommitted=false;return 0;}
 if(e.stun>0)return 0;
 if(level>prev&&prev>0){e.aiSurvivalUntil=0;e.aiSurvivalNext=0;}
 if(!Number.isFinite(e.aiSurvivalUntil)||!Number.isFinite(e.aiSurvivalNext)){
  e.aiSurvivalUntil=0;e.aiSurvivalNext=0;
 }
 if(now>=e.aiSurvivalUntil&&now>=e.aiSurvivalNext){
  const duration=level===2?(e.boss?2.8:3.2):(e.boss?1.6:2.0);
  e.aiSurvivalUntil=now+duration;e.aiSurvivalNext=e.aiSurvivalUntil+(e.boss?3.4:2.8);
  e.aiSurvivalCommitted=false;
  e.aiResponseGoalUntil=0;e.aiResponseRetry=0;
 }
 return now<e.aiSurvivalUntil?level:0;
}
function tacticalDamageStalled(e,now){
 if(!Number.isFinite(e.aiDamageAt)||now<e.aiDamageAt||now-e.aiDamageAt>3.5)return false;
 if(!Number.isFinite(e.aiPressureSampleAt)||now<e.aiPressureSampleAt){
  e.aiPressureSampleAt=now;e.aiPressureSampleX=e.x;e.aiPressureSampleZ=e.z;e.aiPressureSampleY=e.feetY;e.aiPressureStalled=false;
 }
 if(now-e.aiPressureSampleAt>=.85){
  e.aiPressureStalled=Math.hypot(e.x-e.aiPressureSampleX,e.z-e.aiPressureSampleZ,
   e.airborne?e.feetY-(Number.isFinite(e.aiPressureSampleY)?e.aiPressureSampleY:e.feetY):0)<.14;
  e.aiPressureSampleAt=now;e.aiPressureSampleX=e.x;e.aiPressureSampleZ=e.z;e.aiPressureSampleY=e.feetY;
 }
 return !!e.aiPressureStalled;
}
// Own independent, hard-capped local search budget. Weak key avoids retaining
// abandoned worlds and automatically isolates new games / restored saves.
const tacticalResponseBudgets=new WeakMap();
function tacticalResponseBudgetReset(scene){if(scene)tacticalResponseBudgets.delete(scene);}
function tacticalResponseBudget(e,now){
 const slot=Math.floor(now*2);let state=tacticalResponseBudgets.get(game);
 if(!state){state={slot,count:0,waiting:new Map()};tacticalResponseBudgets.set(game,state);}
 if(state.slot!==slot){state.slot=slot;state.count=0;}
 // FIFO among current requests. A bot that used a slot cannot starve the
 // same later bot every half-second. Old/dead waiters expire in .25 seconds.
 for(const [id,last] of state.waiting){if(now<last||now-last>.25)state.waiting.delete(id);}
 const id=e.id;
 if(!state.waiting.has(id)&&state.waiting.size>=64)return false;
 state.waiting.set(id,now);
 if(state.count>=2||state.waiting.keys().next().value!==id)return false;
 state.waiting.delete(id);state.count++;return true;
}
function tacticalResponseClear(e){
 if(!e.aiResponseMode&&!Number.isFinite(e.aiResponseGoalX))return;
 e.aiResponseGoalUntil=0;e.aiResponseGoalX=null;e.aiResponseGoalZ=null;
 e.aiResponseMode=null;e.aiResponseShelter=false;e.aiResponseAirY=null;
}
function tacticalResponseProfile(e){
 if(e.megaBoss)return 'leviathan';
 if(e.boss)return 'commander';
 if(e.airborne)return 'air';
 const role=enemyBehaviorRole(e.type);
 return ['scout','charger','raider'].includes(role)?'light':
  ['brute','warden','artillery'].includes(role)?'heavy':
  role==='sniper'?'sniper':role==='medic'?'medic':'ranged';
}
function tacticalResponseFind(e,threat,mode,level,now){
 const r=enemyBodyRadius(e),h=enemyBodyHeight(e),feet=e.feetY;
 if(!Number.isFinite(feet))return null;
 const profile=tacticalResponseProfile(e),gap=Math.hypot(threat.x-e.x,threat.z-e.z);
 const angle=gap>.05?Math.atan2(threat.z-e.z,threat.x-e.x):((Number(e.id)||0)%8)*Math.PI/4;
 const ux=Math.cos(angle),uz=Math.sin(angle),side=e.orbit===-1?-1:1;
 // Distances are reachable within an ordinary short manoeuvre at THIS speed.
 const reach=clamp((Number(e.speed)||.6)*(level===2?2.6:1.9),.85,3.2);
 const blockers=worldActorBlockers(e,r,false,true);
 const close=gap<Math.max(6,(Number(e.range)||10)*1.12);
 const retreat=mode==='survival'&&level===2&&close;
 const offsets=retreat?[[-1,0],[-.8,.6],[-.8,-.6],[-.35,1],[-.35,-1],[0,1],[0,-1],[.5,1],[.5,-1]]:
  [[0,1],[0,-1],[-.55,1],[-.55,-1],[.65,1],[.65,-1],[-1,0],[.8,.4],[.8,-.4]];
 // Nearby support is a real local ally, never the player's hidden location.
 const allies=game.enemies.filter(a=>a!==e&&!a.dead&&a.hp>a.maxhp*.45&&
  Math.abs((a.feetY||0)-feet)<1.6&&Math.hypot(a.x-e.x,a.z-e.z)<7);
 let best=null;
 // A smaller ring is a bounded fallback for cramped but escapable rooms.
 for(const scale of [1,.52]){
 if(best)break;
 for(const [forward,lateral] of offsets){
  const norm=Math.hypot(forward,lateral)||1;
  const x=e.x+(ux*forward-uz*lateral*side)*reach*scale/norm,
        z=e.z+(uz*forward+ux*lateral*side)*reach*scale/norm;
  if(x<1||z<1||x>=mapSize-1||z>=mapSize-1)continue;
  // Fixed sentries may dodge, but do not abandon their assigned floor/post.
  if(e.guardPostId&&e.guardHome){
   const leash=e.guardBridge?3.8:6.5;
   if(Math.hypot(x-e.guardHome.x,z-e.guardHome.z)>leash)continue;
  }
  const pose=worldActorSweepPlan(e.x,e.z,x,z,r,feet,!e.airborne,!e.airborne,h,blockers);
  if(!pose||Math.abs(pose.feet-feet)>.35)continue;
  if(game.enemies.some(a=>a!==e&&!a.dead&&Number.isFinite(a.aiResponseGoalX)&&
    now<(Number(a.aiResponseGoalUntil)||0)&&Math.abs((a.feetY||0)-feet)<1.5&&
    Math.hypot(a.aiResponseGoalX-x,a.aiResponseGoalZ-z)<enemyCrowdRadius(a)+enemyCrowdRadius(e)+.12))continue;
  const actor={x,z,feetY:pose.feet};
  const shelter=!enemyCombatClear(actor,threat,Math.min(h*.62,2.4),1.05);
  const delta=Math.hypot(threat.x-x,threat.z-z)-gap;
  // A light/sniper unit favours distance; a heavy unit favours physical cover
  // and lateral defence. Far targets never induce endless straight retreat.
  const spacing=retreat?(profile==='light'||profile==='sniper'||profile==='air'?1.1:.65)*delta:
    -.28*Math.abs(delta)-.22*Math.max(0,delta);
  let support=0;
  for(const a of allies){
   const d=Math.hypot(a.x-x,a.z-z),old=Math.hypot(a.x-e.x,a.z-e.z);
   if(d>1.2&&d<5.2&&d<old&&enemyCombatClear(actor,a,1.05,1.05)){
    const medic=enemyBehaviorRole(a.type)==='medic';
    support=Math.max(support,Math.min(1,old-d)*(medic?1.35:profile==='commander'||profile==='medic'||profile==='light'?.55:.25));
   }
  }
  // A tiny preference for the actor's existing orbit side prevents
  // symmetric equal-score choices oscillating solely with floating rounding.
  const score=(shelter?(level===2?5:3.7):0)+spacing+support+Math.abs(lateral)*.32+lateral*.09;
  if(!best||score>best.score)best={x,z,feetY:pose.feet,shelter,score};
 }
 }
 return best;
}
// A response has precedence over regular cover/role/boss guidance, but uses
// the same swept mover and a single ordinary movement budget. If no safe
// point exists, normal combat/pursuit remains available, never a forced move.
function tacticalDamageResponse(e,now,getAim=null){
 if(e.megaBoss)return null;
 if(!e.aiEnabled||e.dead||e.stun>0){tacticalAimClear(e);return null;}
 const threat=tacticalDamageThreat(e,now),level=tacticalSurvivalWindow(e,threat,now);
 const dodge=tacticalAimDodge(e,level,now,getAim);if(dodge)return dodge;
 if(!threat){tacticalResponseClear(e);return null;}
 const recent=Number.isFinite(e.aiDamageAt)&&now>=e.aiDamageAt&&now-e.aiDamageAt<3.5;
 const stalled=tacticalDamageStalled(e,now);
 const ranged= e.boss?19:Math.max(1.55,Number(e.range)||1.55);
 const gap=Math.hypot(threat.x-e.x,threat.z-e.z);
 // Out-of-sight impact normally pursues its remembered source. If physically
 // stuck / unable to reach the firing band, break the incoming fire line.
 const pressure=recent&&(threat.hazard||e.aiResponseMode==='under-fire'&&
   now<(Number(e.aiResponseGoalUntil)||0)||stalled&&(!e.aiVisible||gap>ranged||
   Math.abs(threat.feetY-e.feetY)>3.2));
 const mode=level?'survival':pressure?'under-fire':null;
 if(!mode){tacticalResponseClear(e);return null;}
 let valid=e.aiResponseMode===mode&&now<(Number(e.aiResponseGoalUntil)||0)&&
  Number.isFinite(e.aiResponseGoalX)&&Number.isFinite(e.aiResponseGoalZ)&&
  Math.hypot(threat.x-e.aiResponseThreatX,threat.z-e.aiResponseThreatZ)<3.5&&
  Math.abs(threat.feetY-e.aiResponseThreatY)<2.0;
 if(valid){
  const remaining=Math.hypot(e.aiResponseGoalX-e.x,e.aiResponseGoalZ-e.z);
  if(remaining>.28&&now-(Number(e.aiResponseProgressAt)||0)>.75){
   if(Math.hypot(e.x-e.aiResponseProgressX,e.z-e.aiResponseProgressZ)<.12)valid=false;
   e.aiResponseProgressAt=now;e.aiResponseProgressX=e.x;e.aiResponseProgressZ=e.z;
  }
  if(remaining<=.28){
   if(!e.aiResponseShelter)valid=false;
   else if(now>=(Number(e.aiResponseCoverCheckAt)||0)){
    // Cover may be destroyed or the observed attacker may have moved.
    // Recheck the held pose, not the hidden live pilot. Bound the ray cost.
    e.aiResponseCoverCheckAt=now+.20;
    if(enemyCombatClear(e,threat,Math.min(enemyBodyHeight(e)*.62,2.4),1.05))valid=false;
   }
  }
 }
 if(!valid){
  tacticalResponseClear(e);
  if(now<(Number(e.aiResponseRetry)||0))return null;
  if(!tacticalResponseBudget(e,now)){
   // Waiting for the bounded mobile budget must not spend the entire defence
   // window before this robot receives its first actual search.
   if(level&&!e.aiSurvivalCommitted){e.aiSurvivalUntil=0;e.aiSurvivalNext=0;}
   return null;
  }
  if(level)e.aiSurvivalCommitted=true;
  e.aiResponseRetry=now+.85+((Number(e.id)||0)%5)*.07;
  const goal=tacticalResponseFind(e,threat,mode,level,now);
  if(!goal)return null;
  // Supersede old peek/species goals rather than resume a stale tactic.
  tacticalClearCover(e);tacticalSpeciesClear(e);e.aiBossGoalUntil=0;e.aiPhaseGoalUntil=0;
  e.aiPlanUntil=0;e.aiGoalX=null;e.aiGoalZ=null;
  e.aiResponseMode=mode;e.aiResponseGoalX=goal.x;e.aiResponseGoalZ=goal.z;
  e.aiResponseCoverCheckAt=0;e.aiResponseShelter=goal.shelter;e.aiResponseThreatX=threat.x;e.aiResponseThreatZ=threat.z;e.aiResponseThreatY=threat.feetY;
  e.aiResponseGoalUntil=Math.min(now+3.2,level?e.aiSurvivalUntil:now+2.6);
  e.aiResponseProgressAt=now;e.aiResponseProgressX=e.x;e.aiResponseProgressZ=e.z;
  if(e.airborne)e.aiResponseAirY=e.feetY+((e.id%2)?1:-1)*(level===2?1.8:1.1);
 }
 const target={x:e.aiResponseGoalX,z:e.aiResponseGoalZ,feetY:e.feetY,aiMemory:true};
 const dx=target.x-e.x,dz=target.z-e.z,d=Math.hypot(dx,dz);
 // Explicitly update any old city reservation with the new known destination.
 // The normal traffic controller may yield; it never grants a second step.
 let heading=d<=.28?{dx:0,dz:0,cityStep:0}:{dx:dx/d,dz:dz/d,cityStep:d};
 if(!e.airborne&&typeof cityTrafficHeading==='function'&&d>.28){
  const traffic=cityTrafficHeading(e,target);if(traffic)heading=traffic;
 }
 e.aiTactic=mode==='survival'?(e.aiResponseShelter?'survival-cover':'survival-evade'):'under-fire-reposition';
 return {target,heading,seen:!!e.aiVisible,response:true,airY:e.aiResponseAirY};
}

// Stage211: optically exposed, wounded robots can react to the actual aim
// line. One lazy, unassisted nearest-hull query per enemy update, no firing
// prediction or hidden-position memory writes. Opaque walls/nodes/other
// robots stop the signal. This is a local evasion cue, not a new sight fix.
function tacticalAimSample(p){
 const o=v3(p.x,1.47+(p.feetY||0),p.z),d=aimFromOperator(o);
 if(![o.x,o.y,o.z,d.x,d.y,d.z].every(Number.isFinite))return null;
 const limit=80,hit=rayEnemy(o,d,limit);
 if(!hit||rayWall(o,d,hit.t)||rayNode(o,d,hit.t))return null;
 return {o,d,hit,limit};
}
function tacticalAimClear(e){
 if(!e.aiDodgeUntil&&!Number.isFinite(e.aiDodgeX))return;
 e.aiDodgeUntil=0;e.aiDodgeX=null;e.aiDodgeZ=null;e.aiDodgeY=null;
 if(e.aiTactic==='survival-aim-dodge'){e.aiTactic='engage';e.aiPlanUntil=0;}
}
// Probe both lateral directions, then short diagonal escapes. Prefer a
// full, physically valid segment that exits the very same damage hull in
// the least time; where that is impossible, maximize separation from the
// line of fire. Never grant a speed bonus or spend a second movement step.
function tacticalAimDodgeGoal(e,aim,now){
 const {o,d,limit}=aim,r=enemyBodyRadius(e),h=enemyBodyHeight(e),feet=e.feetY;
 const flat=Math.hypot(d.x,d.z),ux=flat>1e-5?d.x/flat:Math.sin(Number(e.robotYaw)||0),uz=flat>1e-5?d.z/flat:Math.cos(Number(e.robotYaw)||0);
 const speed=e.megaBoss?(e.hp<e.maxhp*.35?6:5.15):Number(e.speed)||0;
 if(!(speed>0)||!Number.isFinite(feet))return null;
 const reach=clamp(speed*.52,.24,3.2),blockers=worldActorBlockers(e,r,false,true);
 const side=(e.x-o.x)*(-uz)+(e.z-o.z)*ux,sign=Math.abs(side)>.0001?Math.sign(side):e.orbit===-1?-1:1;
 const center=Math.floor(mapSize/2)+.5;
 const ring=e.hp<e.maxhp*.35?19:17.5;
 const allowedRing=Math.max(2,Math.abs(Math.hypot(e.x-center,e.z-center)-ring)+.02);
 let best=null;
 const offsets=[[0,sign],[0,-sign],[.55,sign],[-.55,sign],[.55,-sign],[-.55,-sign]];
 // Full paths first; a shorter verified escape is useful beside a wall.
 for(const scale of [1,.42]){
  for(const [f,l] of offsets){
   const norm=Math.hypot(f,l),x=e.x+(ux*f-uz*l)*reach*scale/norm,z=e.z+(uz*f+ux*l)*reach*scale/norm;
   if(x<1||z<1||x>=mapSize-1||z>=mapSize-1)continue;
   if(e.guardPostId&&e.guardHome&&Math.hypot(x-e.guardHome.x,z-e.guardHome.z)>(e.guardBridge?3.8:6.5))continue;
   if(e.megaBoss&&Math.abs(Math.hypot(x-center,z-center)-ring)>allowedRing)continue;
   const pose=worldActorSweepPlan(e.x,e.z,x,z,r,feet,!e.airborne,!e.airborne,h,blockers);
   if(!pose||Math.abs(pose.feet-feet)>.35)continue;
   // Use the exact existing body/head/accessory proxies, translated to a
   // virtual pose (no mutations). Probe 4 fractions, only on a new dodge.
   let exit=Infinity;
   for(const q of [.25,.5,.75,1]){
    const virtual={...e,x:e.x+(x-e.x)*q,z:e.z+(z-e.z)*q,feetY:feet+(pose.feet-feet)*q};
    if(!robotRayHit(o,d,limit,virtual)){exit=reach*scale*q/speed;break;}
   }
   const separation=Math.abs((x-o.x)*(-uz)+(z-o.z)*ux)-Math.abs(side);
   // Avoid a pointless move TOWARD the aim unless it actually exits it.
   if(!Number.isFinite(exit)&&separation<=.015)continue;
   const score=Number.isFinite(exit)?10-exit+separation*.02:separation;
   if(!best||score>best.score)best={x,z,y:feet,score};
  }
  if(best&&best.score>=9)break;
 }
 // A flyer that cannot sidestep can climb or descend, if that entire
 // vertical segment is physically free. The ordinary vertical controller
 // still enforces all barriers and its normal speed limit every step.
 if(!best&&e.airborne){
  const step=e.megaBoss?2.0:.85;
  for(const dir of [1,-1]){
   const y=feet+dir*step,low=worldTerrainFootprint(e.x,e.z,r)+(e.megaBoss?.5:.13),high=ceilingHeight()-h-(e.megaBoss?.4:.08);
   if(y<low||y>high)continue;
   const barrier=dir>0?worldLowestContact(worldDeckHeadBarrier(e.x,e.z,r,feet+h,y+h),worldSolidHeadBarrier(e.x,e.z,r,feet+h,y+h)):
    worldHighestContact(worldDeckFeetBarrier(e.x,e.z,r,feet,y),worldSolidFeetBarrier(e.x,e.z,r,feet,y));
   if(barrier!==null||worldSolidBodyCollision(e.x,e.z,r,y,h)||Math.abs(worldActorVerticalLimit(e.x,e.z,feet,y,h,blockers)-y)>1e-8)continue;
   const virtual={...e,feetY:y};
   const clearance=!robotRayHit(o,d,limit,virtual);
   const t=(e.x-o.x)*d.x+(feet+h*.5-o.y)*d.y+(e.z-o.z)*d.z;
   const offset=feet+h*.5-o.y-d.y*t;
   const separation=Math.abs(offset+dir*step*(1-d.y*d.y))-Math.abs(offset);
   if(!clearance&&separation<=.015)continue;
   const score=(clearance?10:0)+separation;
   if(!best||score>best.score)best={x:e.x,z:e.z,y,score};
  }
 }
 return best;
}
function tacticalAimDodge(e,level,now,getAim){
 if(!level||e.stun>0||!getAim){tacticalAimClear(e);return null;}
 let active=now<(Number(e.aiDodgeUntil)||0)&&[e.aiDodgeX,e.aiDodgeZ,e.aiDodgeY].every(Number.isFinite);
 if(active){
  const d=Math.hypot(e.aiDodgeX-e.x,e.aiDodgeZ-e.z,e.aiDodgeY-e.feetY);
  if(d<=.035)active=false;
  // A blocked destination must be abandoned early rather than stalling.
  if(now-(Number(e.aiDodgeProgressAt)||0)>=.18){
   if(Math.hypot(e.x-e.aiDodgeProgressX,e.z-e.aiDodgeProgressZ,e.feetY-e.aiDodgeProgressY)<.035)active=false;
   e.aiDodgeProgressAt=now;e.aiDodgeProgressX=e.x;e.aiDodgeProgressZ=e.z;e.aiDodgeProgressY=e.feetY;
  }
 }
 if(!active){
  tacticalAimClear(e);
  if(now<(Number(e.aiDodgeRetry)||0))return null;
  const aim=getAim();if(!aim||aim.hit.enemy!==e)return null;
  const goal=tacticalAimDodgeGoal(e,aim,now);
  e.aiDodgeRetry=now+.12;
  if(!goal)return null;
  e.aiDodgeX=goal.x;e.aiDodgeZ=goal.z;e.aiDodgeY=goal.y;
  e.aiDodgeUntil=Math.min(now+.56,e.aiSurvivalUntil);
  e.aiDodgeProgressAt=now;e.aiDodgeProgressX=e.x;e.aiDodgeProgressZ=e.z;e.aiDodgeProgressY=e.feetY;
  e.aiSurvivalCommitted=true;
 }
 const target={x:e.aiDodgeX,z:e.aiDodgeZ,feetY:e.feetY,aiMemory:true};
 const dx=target.x-e.x,dz=target.z-e.z,dist=Math.hypot(dx,dz);
 let heading=dist>.025?{dx:dx/dist,dz:dz/dist,cityStep:dist}:{dx:0,dz:0,cityStep:0};
 if(!e.airborne&&dist>.025&&typeof cityTrafficHeading==='function'){
  const traffic=cityTrafficHeading(e,target);if(traffic)heading=traffic;
 }
 e.aiTactic='survival-aim-dodge';
 return {target,heading,seen:!!e.aiVisible,response:true,airY:e.aiDodgeY,aimDodge:true};
}
