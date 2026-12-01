
// F restores the first damaged defense in strict order: hull, physical suit,
// energy barrier. No artificial cooldown; each action is paid from energy.
function restorePriorityDefense(p){
 const stages=[
  {key:'hp',max:'maxhp',perAction:permanentStat(49,PERM_COMPOUND.repairHull,save.perms[8]),cost:50,name:'КОРПУС'},
  {key:'bodyArmor',max:'bodyArmorMax',perAction:(p.bodyArmorMax||0)*permanentStat(.07,PERM_COMPOUND.repairSuit,save.perms[9]),cost:50,name:'КОСТЮМ'},
  {key:'armor',max:'maxArmor',perAction:(p.maxArmor||0)*permanentStat(.30,PERM_COMPOUND.repairBarrier,save.perms[10]),cost:40,name:'ЭНЕРГОБАРЬЕР'}
 ];
 for(const stage of stages){
  const limit=Math.max(0,Number(p[stage.max])||0),value=clamp(Number(p[stage.key])||0,0,limit),missing=limit-value;
  if(limit<=0||missing<=1e-5)continue;
  // F is atomic: restore the full advertised action (or all missing points),
  // or restore nothing. A small final remainder costs only its actual share.
  const added=Math.min(missing,stage.perAction);
  if(added<=1e-8)return false;
  const required=added/stage.perAction*stage.cost;
  if(p.energy+1e-6<required){toast('ВОССТАНОВЛЕНИЕ · НЕДОСТАТОЧНО ЭНЕРГИИ',.8);return false;}
  p.energy=Math.max(0,p.energy-required);
  p[stage.key]=Math.min(limit,value+added);
  if(stage.key==='armor')p.armorDelay=0;
  emitRepairFx(p.x,(p.feetY||0)+.9,p.z,stage.key);
  toast('✚ '+stage.name+' +'+Math.round(added*10)/10,.65);
  return stage.key;
 }
 toast('КОРПУС, КОСТЮМ И БАРЬЕР ПОЛНЫЕ',.8);
 return false;
}
function useAbility(type){const g=game;if(!g||g.state!=='playing')return;const p=g.p;
 if(type==='heal')return restorePriorityDefense(p);
 // Q is energy-limited rather than time-limited: deliberate presses can
 // fire immediately if enough battery charge remains.
 const ABILITY_COOLDOWNS={shield:5};
 const cooldowns=p.abilityCooldowns||(p.abilityCooldowns={});
 if(type==='shield'&&((p.shield||0)>0||(cooldowns.shield||0)>0)){toast((p.shield||0)>0?'ЗАЩИТНАЯ СФЕРА УЖЕ АКТИВНА':'ПЕРЕЗАРЯДКА · '+cooldowns.shield.toFixed(1)+' с',.65);return;}
 // Starter capacity of 100 permits one 52-energy pulse, not two in a row.
 // Later energy research improves the maximum burst rate naturally.
 let costs={dash:p.dashCost,pulse:52,shield:50,heal:50},cost=costs[type];
 if(!Number.isFinite(cost))return;
 if(p.energy<cost){toast('НЕДОСТАТОЧНО ЭНЕРГИИ',.8);return}
 p.energy-=cost;
 // Five seconds of genuine recharge AFTER the sphere expires. Storing the
 // combined timer keeps the existing per-frame update and old saves simple.
 // Temporary/permanent duration perks cannot produce nonstop invulnerability.
 cooldowns[type]=type==='shield'?(p.shieldDuration||3.5)+ABILITY_COOLDOWNS.shield:0;
 if(type==='dash'){
 const mx=input.mx,mz=input.mz,s=(Math.abs(mx)+Math.abs(mz)>0?p.yaw-Math.atan2(mx,mz):p.yaw);
 // The acquired phase-radius upgrade defines the hard upper bound. The
 // chosen distance only shortens this same safe, swept horizontal dash.
 // Neither pitch nor flight altitude is changed by the ability.
 const maximum=clamp(Number(p.dashRange)||DASH_DISTANCE_BASE,DASH_DISTANCE_BASE,DASH_DISTANCE_MAX);
 const configured=save.settings?.dashDistance;
 const range=configured==null?maximum:clamp(Number(configured)||maximum,DASH_DISTANCE_MIN,maximum);
 for(let left=range;left>1e-8;left-=.21){const step=Math.min(.21,left);moveEntity(p,Math.sin(s)*step,Math.cos(s)*step,.24);}
 // Without cooldown, long invulnerability windows would be exploitable.
 // The dash is now a displacement skill with only minimal transition safety.
 p.iframes=Math.max(p.iframes,.055);emitDashFx(p.x,(p.feetY||0)+.3,p.z)
}if(type==='pulse'){
  // Same physical silhouette and cover logic as explosive weapons.
  // In particular, contact-range targets cannot accidentally fall between
  // distance-to-center and hitbox checks, and elevated decks block a wave.
  const origin=v3(p.x,(p.feetY||0)+1.10,p.z);
  const radius=permanentStat(5.8,PERM_COMPOUND.pulseRadius,save.perms[6]);
  const power=permanentStat(1,PERM_COMPOUND.pulseDamage,save.perms[7])*p.shock;
  let count=0,blocked=0;
  for(const e of [...g.enemies]){
   if(e.dead||!robotNearArea(e,origin,radius))continue;
   const body=enemyBlastSamples(e,origin);
   if(body.hullDist>radius)continue;
   const exposure=areaVisibility(origin,body.points);
   if(exposure<=0){blocked++;continue;}
   hurtEnemy(e,66*power,{penetration:.82,source:{kind:'pulse',x:p.x,z:p.z,feetY:p.feetY||0,at:g.t}});
   if(!e.dead)e.stun=Math.max(e.stun||0,1.8);
   count++;
  }
  for(const n of g.nodes)if(!n.dead){
   const ny=(n.feetY||floorHeight(n.x,n.z))+.95;
   if(Math.hypot(n.x-origin.x,ny-origin.y,n.z-origin.z)<=radius+n.radius
      &&areaVisibility(origin,[v3(n.x,ny,n.z)])>0)
    damagePowerNode(n,45*power);
  }
  for(const b of g.bullets){
   if(Math.hypot(b.x-origin.x,b.y-origin.y,b.z-origin.z)>radius)continue;
   if(areaVisibility(origin,[v3(b.x,b.y,b.z)])>0)b.dead=true;
  }
  emitPulseFx(origin.x,origin.y,origin.z);
  toast('ЭМИ-ВОЛНА · '+radius.toFixed(1)+' м · '+count+' ЦЕЛЕЙ'+(blocked?' · УКРЫТО '+blocked:''),1.25);
 }if(type==='shield'){p.shield=p.shieldDuration;emitShieldFx(p.x,(p.feetY||0)+1,p.z)}}
// Stage172: ordinary large bosses can engage jetpack pilots on upper decks.
// A symmetric 70-degree cone is deliberately below a perfect vertical shot:
// flight remains useful for dodging, not an immunity to ground-boss fire.
function enemyFire(e,pattern=0){
 const BOSS_MAX_SHOT_PITCH=70*Math.PI/180;
 e.attackPulse=.19;
 const g=game,p=pattern===8&&e.lockTarget?e.lockTarget:g.p;
 // Modest airborne motion prediction is based exclusively on recent visible
 // samples, never player positions acquired from behind solid cover.
 const predictive=e.airborne&&e.aiEnabled&&e.aiVisible&&pattern!==8;
 const lead=predictive?Math.min(.72,.30+.035*Math.hypot(p.x-e.x,p.z-e.z)):0;
 const predictedX=p.x+(predictive?clamp((e.aiTrackVX||0)*lead,-2.1,2.1):0);
 const predictedZ=p.z+(predictive?clamp((e.aiTrackVZ||0)*lead,-2.1,2.1):0);
 const dx=predictedX-e.x,dz=predictedZ-e.z,base=Math.atan2(dx,dz);
 const count=pattern===9?3:pattern===10?2:([1,10,5,12,3,8,1,2][pattern]||1);
 const spread=pattern===2?.14:pattern===4?.08:pattern===7?.2:pattern===9?.14:pattern===10?.10:0;
 const eY=1.1+(Number.isFinite(e.feetY)?e.feetY:floorHeight(e.x,e.z));
 const targetY=1.05+(Number.isFinite(p.feetY)?p.feetY:(Number.isFinite(p.y)?p.y:0));
 const rise=targetY-eY,horizontal=Math.hypot(dx,dz),length3=Math.hypot(horizontal,rise)||1;
 for(let i=0;i<count;i++){
  let a=base;
  if(pattern===1||pattern===3||pattern===5)a=i*TAU/count+(pattern===3?g.t*.7:pattern===5?Math.PI/8:0);
  else if(pattern===2||pattern===4||pattern===7||pattern===9||pattern===10)a=base+(i-(count-1)/2)*spread;
  let speed=(e.boss?2.7:3.0)*g.p.slowBullets;
  if(pattern===8)speed*=1.5;if(pattern===6)speed*=.56;
  if(pattern===3)speed*=.88;if(pattern===7)speed*=1.45;
  if(pattern===9)speed*=1.23;if(pattern===10)speed*=1.14;
  // Airborne enemies already use full 3D aim. Preserve the original
  // ordinary ground-robot rules and improve ONLY the large ground bosses.
  // Previously their |vy| <= .60*horizontalSpeed meant at most ~31 degrees,
  // so a flying player could sit safely above even a nearby boss.
  const radial=pattern===1||pattern===3||pattern===5;
  const elevatedBoss=!!e.boss&&!e.megaBoss;
  const bossPitch=elevatedBoss?clamp(Math.atan2(rise,Math.max(.05,horizontal)),
    -BOSS_MAX_SHOT_PITCH,BOSS_MAX_SHOT_PITCH):0;
  // Radial attacks retain their old flat ring for ground targets, but form
  // an elevated ring when the pilot is genuinely above or below the boss.
  const pitch=elevatedBoss?(radial&&Math.abs(rise)<1.35?0:bossPitch):0;
  const vy=e.airborne?rise/length3*speed:elevatedBoss?Math.sin(pitch)*speed:
    (radial?0:clamp(rise/Math.max(.4,horizontal/speed),-speed*.60,speed*.60));
  const flatSpeed=e.airborne?horizontal/length3*speed:
    elevatedBoss?Math.cos(pitch)*speed:speed;
  // At steep angles the ground distance understates actual travel. Allow
  // aimed heavy shots time to reach high decks; keep radial salvos shorter
  // to avoid accumulating dozens of projectiles on mobile devices.
  const flightLife=elevatedBoss?Math.min(radial?9:13,
    Math.max(pattern===6?10:7,length3/Math.max(.25,speed)+.75)):
    (pattern===6?10:7);
  g.bullets.push({x:e.x,y:eY,z:e.z,vx:Math.sin(a)*flatSpeed,vy,
   vz:Math.cos(a)*flatSpeed,life:flightLife,
   radius:pattern===6?.27:e.boss?.13:.095,
   damage:e.damage*(pattern===6?1.5:pattern===7?.8:1),from:'enemy',col:e.color});
 }
 sound(100,.09,'sawtooth',.04);
}

// Stage 8: damage, healing and targeted attacks obey the same physical cover
// as projectiles. A mere two-dimensional distance is insufficient: a handrail,
// solid cabinet or stair riser may be between two otherwise adjacent actors.
// Trace at the actual torso height to avoid casting from inside the floor.
function enemyCombatClear(e,target,fromHeight=.96,toHeight=.96){
 const a=v3(e.x,(Number.isFinite(e.feetY)?e.feetY:floorHeight(e.x,e.z))+fromHeight,e.z);
 const b=v3(target.x,(Number.isFinite(target.feetY)?target.feetY:floorHeight(target.x,target.z))+toHeight,target.z);
 const vx=b.x-a.x,vy=b.y-a.y,vz=b.z-a.z,length=Math.hypot(vx,vy,vz);
 if(!(length>1e-6))return true;
 const hit=rayWall(a,v3(vx/length,vy/length,vz/length),length);
 return !hit||hit.t>=length-.045;
}
function enemyMeleeReach(e,p){
 return Math.abs((e.feetY||0)-(p.feetY||0))<1.2 &&
   enemyCombatClear(e,p,e.boss?1.20:.91,.95);
}
function bossGroundWaveReach(e,p){
 return enemyCombatClear(e,p,.44,.44);
}
// Airborne robots are independently simulated in all arenas. Their height is
// real physics state (not an animation-only offset), used by 3D projectiles,
// cover checks, ray hits and collision; never snap it to a ground support.
function updateFlyingRobot(e,p,dt,response=null){
 const time=Number(game?.t)||0;
 const r=enemyBodyRadius(e),height=enemyBodyHeight(e);
 const low=worldTerrainFootprint(e.x,e.z,r)+.13;
 const high=Math.max(low,ceilingHeight()-enemyBodyHeight(e)-.08);
 // Hover limits are TARGETS, not permission to teleport across a contact.
 const feet=Number.isFinite(e.feetY)?e.feetY:low;
 const variant=e.type,ecology=typeof ENDEMIC_AIR==='undefined'?null:ENDEMIC_AIR[variant];
 const offset=ecology?.offset??(variant==='skyguard'?2.55:variant==='stormray'?1.45:
    variant==='skyhunter'?2.05:1.35);
 const amplitude=ecology?.amplitude??(variant==='stormray'?.72:variant==='skyhunter'?.47:.27);
 const phase=time*(variant==='stormray'?2.05:1.23)+e.id*.73;
 // The vertical channel must obey the SAME LOS/memory contract as XY.
 // Previously a hidden pilot could still be tracked through floors by Y.
 const observed=e.aiEnabled&&typeof tacticalTarget==='function'?tacticalTarget(e,time):p;
 const observedFeet=observed&&Number.isFinite(observed.feetY)?observed.feetY:e.feetY;
 const target=clamp(response&&Number.isFinite(response.airY)?response.airY:
   (observed?observedFeet+offset:e.feetY)+(observed?Math.sin(phase)*amplitude:0),low,high);
 const speed=ecology?.vertical??(variant==='stormray'?3.9:variant==='skyhunter'?3.15:
   variant==='skyguard'?2.2:2.6);
 const desired=clamp(target-feet,-speed*dt,speed*dt);
 let next=feet+desired;
 if(next>feet){
  const barrier=worldLowestContact(worldDeckHeadBarrier(e.x,e.z,r,feet+height,next+height),
   worldSolidHeadBarrier(e.x,e.z,r,feet+height,next+height));
  if(barrier!==null)next=Math.min(next,barrier-height-.018);
 }else if(next<feet){
  const barrier=worldHighestContact(worldDeckFeetBarrier(e.x,e.z,r,feet,next),
   worldSolidFeetBarrier(e.x,e.z,r,feet,next));
  if(barrier!==null)next=Math.max(next,barrier+.018);
 }
 next=worldActorVerticalLimit(e.x,e.z,feet,next,height,worldActorBlockers(e,r,false,true));
 // Contact padding may stop motion, but must never reverse it or exceed
 // the requested step. Do not re-clamp to the preferred hover band.
 next=clamp(next,Math.min(feet,feet+desired),Math.max(feet,feet+desired));
 if(!worldSolidBodyCollision(e.x,e.z,r,next,height))e.feetY=next;
 else e.feetY=feet;
 const blocked=target>(e.feetY||0)+.30&&desired>.001&&
   (e.feetY||0)<feet+desired*.25;
 e.airLiftBlocked=blocked?Math.min(1.6,(e.airLiftBlocked||0)+dt):
   Math.max(0,(e.airLiftBlocked||0)-dt*1.3);
 if(e.stun>0)return;

 const remembered=observed;
 // A robot with no sensor contact holds its position. It cannot steer toward
 // an unseen live coordinate just because the player moved behind a wall.
 const chase=remembered||{x:e.x,z:e.z,feetY:e.feetY};
 const dx=chase.x-e.x,dz=chase.z-e.z,dist=Math.hypot(dx,dz)||.0001;
 const heightGap=((Number.isFinite(chase.feetY)?chase.feetY:0)+1.05)-(e.feetY+1.1);
 const dist3=Math.hypot(dist,heightGap);
 const heading=response?response.heading:remembered?enemyHeading(e,chase):{dx:0,dz:0};
 let vx=0,vz=0;
 if(response){vx=heading.dx;vz=heading.dz;}
 else if(e.airLiftBlocked>.22 && heightGap>1.2){
  // When beneath a bridge / airborne platform, orbit *out* of its footprint
  // before trying to climb. Vertical collision still prevents clipping through.
  const awayX=-dx/dist,awayZ=-dz/dist;
  vx=awayX*.92+(-awayZ)*e.orbit*.35;
  vz=awayZ*.92+awayX*e.orbit*.35;
 }else if(!remembered){vx=0;vz=0;}
 else if(e.aiEnabled&&!e.aiVisible){
  // Search the last verified position instead of orbiting an unseen ghost.
  if(dist>.65){vx=heading.dx;vz=heading.dz;}
 }
 else if(dist>(typeof tacticalAirBand==='function'?tacticalAirBand(e).far:6.0)){
  vx=heading.dx;vz=heading.dz;
 }
 else if(dist<(typeof tacticalAirBand==='function'?tacticalAirBand(e).near:3.2)){vx=-dx/dist;vz=-dz/dist;}
 else{vx=-dz/dist*e.orbit*.66;vz=dx/dist*e.orbit*.66;}
 const mag=Math.hypot(vx,vz)||1;
 const step=Math.min(e.speed*dt,response?.heading?.cityStep??Infinity);
 enemyMove(e,vx/mag*step,vz/mag*step,enemyBodyRadius(e));
 // Distances, cover and muzzle height are all 3D; flying enemies do not fire
 // through platforms merely because the player is nearby on the map.
 if(e.attack<=0){
  if((!e.aiEnabled||e.aiVisible)&&dist3<e.range&&enemyCombatClear(e,p,1.1,1.05)){
   enemyFire(e,ecology?.pattern??(variant==='skyhunter'?9:variant==='stormray'?10:0));
   e.attack=ecology?.fire??(variant==='skyguard'?2.5:variant==='skyhunter'?2.18:
     variant==='stormray'?1.65:1.9);
  }else e.attack=.24;
 }
}
// Stage140: the finale boss circles BETWEEN eight airborne outposts. The
// central orbit (radius 21–25m) leaves clearance to all outposts (>29m).
// All three coordinates are real; neither bullets nor the boss use a fake
// render-only altitude. Phase II tightens the orbit and accelerates salvos.
function finalMegaBossShoot(e,p){
 const g=game;if(!g||g.bullets.length>28)return;
 const fromY=e.feetY+4.75,targetY=(p.feetY||0)+1.05;
 const dx=p.x-e.x,dz=p.z-e.z,dy=targetY-fromY;
 const d=Math.hypot(dx,dy,dz)||1;
 if(d>76||!enemyCombatClear(e,p,4.75,1.05))return;
 const count=e.hp<e.maxhp*.35?3:e.hp<e.maxhp*.70?2:1;
 const speed=Math.max(12,16*Math.max(.70,Math.min(1.18,p.slowBullets||1)));
 const a=Math.atan2(dx,dz),tilt=Math.atan2(dy,Math.hypot(dx,dz));
 for(let i=0;i<count;i++){
  const yaw=a+(i-(count-1)/2)*.095;
  g.bullets.push({x:e.x,y:fromY,z:e.z,
   vx:Math.cos(tilt)*Math.sin(yaw)*speed,vy:Math.sin(tilt)*speed,
   vz:Math.cos(tilt)*Math.cos(yaw)*speed,
   radius:.24,life:6.3,damage:e.damage,megaBomb:true,
   blastRadius:3.15,blastImpulse:8.0,
   from:'enemy',col:[1,.46,.14]});
 }
 if((g.t-(e.lastBombWarning||-20))>4){
  toast('⚠ КОЛОСС · ВЗРЫВНЫЕ ЗАРЯДЫ · УКЛОНЯЙСЯ!',1.2);
  e.lastBombWarning=g.t;
 }
 sound(115,.18,'sawtooth',.07);
}
function updateFinalMegaBoss(e,p,dt,getAim=null){
 const g=game;if(!g||e.dead)return;
 if(e.stun>0){if(typeof tacticalAimClear==='function')tacticalAimClear(e);return;}
 const c=Math.floor(mapSize/2)+.5,t=g.t;
 const angry=e.hp<e.maxhp*.35;
 const threat=typeof tacticalDamageThreat==='function'?tacticalDamageThreat(e,t):null;
 const survival=typeof tacticalSurvivalWindow==='function'?tacticalSurvivalWindow(e,threat,t):0;
 const dodge=typeof tacticalAimDodge==='function'?tacticalAimDodge(e,survival,t,getAim):null;
 // The orbit stays within the verified central corridor. A damaged Leviathan
 // changes its lane and altitude briefly, never abandons the arena.
 const evade=survival?Math.sin(t*.83+(e.id||0))*.55:0;
 const phase=t*(angry?.235:.17)+.48+evade;
 const radius=angry?19.0:17.5;
 if(!dodge){if(survival)e.aiTactic='survival-air-orbit';
 else if(e.aiTactic==='survival-air-orbit'||e.aiTactic==='survival-aim-dodge')e.aiTactic='engage';}
 const targetX=dodge?dodge.target.x:c+Math.cos(phase)*radius,targetZ=dodge?dodge.target.z:c+Math.sin(phase)*radius;
 // Stage143: taller vertical hunt. The Leviathan changes altitude over 11m,
 // so upper platforms become combat routes rather than static scenery.
 const targetY=dodge?dodge.airY:16.6+11.2*(.5+.5*Math.sin(t*.205+1.0+(survival?1.15:0)))+(angry?.7:0);
 const body=enemyBodyHeight(e),low=worldTerrainFootprint(e.x,e.z,enemyBodyRadius(e))+.5;
 const high=Math.max(low,ceilingHeight()-body-.4);
 // Smooth 3D pursuit, never snap a falling/flying robot across geometry.
 const dy=clamp(clamp(targetY,low,high)-e.feetY,-4.7*dt,4.7*dt);
 const before=e.feetY;
 let after=before+dy;
 const r=enemyBodyRadius(e);
 if(after>before){const stop=worldLowestContact(
   worldDeckHeadBarrier(e.x,e.z,r,before+body,after+body),
   worldSolidHeadBarrier(e.x,e.z,r,before+body,after+body));
  if(stop!==null)after=Math.min(after,stop-body-.018);
 }else if(after<before){const stop=worldHighestContact(
   worldDeckFeetBarrier(e.x,e.z,r,before,after),
   worldSolidFeetBarrier(e.x,e.z,r,before,after));
  if(stop!==null)after=Math.max(after,stop+.018);
 }
 after=worldActorVerticalLimit(e.x,e.z,before,after,body,
   worldActorBlockers(e,r,false,true));
 after=clamp(after,Math.min(before,before+dy),Math.max(before,before+dy));
 if(!worldSolidBodyCollision(e.x,e.z,r,after,body))e.feetY=after;
 const dx=targetX-e.x,dz=targetZ-e.z,d=Math.hypot(dx,dz);
 const speed=(angry?6.0:5.15)*dt;
 if(d>.03)enemyMove(e,dx/d*Math.min(d,speed),dz/d*Math.min(d,speed),r);
 const face=!e.aiEnabled||e.aiVisible?p:threat&&!threat.hazard?threat:null;
 if(face)e.robotYaw=Math.atan2(face.x-e.x,face.z-e.z);
 if(e.attack<=0){
  if(!e.aiEnabled||e.aiVisible)finalMegaBossShoot(e,p);
  e.attack=angry?1.58:e.hp<e.maxhp*.7?2.02:2.55;
 }
 if(!e.phase2&&e.hp<e.maxhp*.65){
  e.phase2=true;toast('☠ КОЛОСС · ФАЗА II · ПЛОТНЫЙ ОГОНЬ',2);
 }
 if(!e.phase3&&angry){
  e.phase3=true;toast('☠ КОЛОСС · ФАЗА III · ВОЗДУШНАЯ ОХОТА',2);
 }
}

function updateEnemies(dt){const g=game,p=g.p;let aimSample,aimSampled=false;
 const getAim=()=>{if(!aimSampled){aimSampled=true;aimSample=tacticalAimSample(p);}return aimSample;};if(typeof cityDensePrune==='function')cityDensePrune(g,Number(g.t)||0);for(let e of g.enemies){if(e.dead)continue;e.spawn+=dt;e.flash=Math.max(0,e.flash-dt);e.stun=Math.max(0,e.stun-dt);
 // Elite-freezing tools should interrupt boss attacks, not lock the boss for
 // the entire encounter. Repeated cryo/ion/pulse/device hits cannot extend a
 // 0.55-s interruption; after that, the boss regains control for 2.55 s.
 if(e.boss){const now=Number(g.t)||0,windowEnd=Number(e.stunWindowEnd)||0,immuneEnd=Number(e.stunImmuneUntil)||0;
  if(now<windowEnd)e.stun=Math.min(e.stun,Math.max(0,windowEnd-now));
  else if(now<immuneEnd)e.stun=0;
  else if(e.stun>0){e.stunWindowEnd=now+.55;e.stunImmuneUntil=now+3.10;e.stun=Math.min(e.stun,.55);}
 }
 let d=distance(p,e);
 if(e.buildingGuard&&!e.guardAwake){
  const gapY=Math.abs((p.feetY||0)-(e.feetY||0));
  if(hypot(p.x-e.x,p.z-e.z)<12.5&&gapY<8.5)e.guardAwake=true;
  else continue; // Remain at the assigned post until a real intrusion.
 }
 if(typeof tacticalScan==='function')tacticalScan(e,p,g);
 if(e.boss&&!e.megaBoss&&typeof tacticalBossPhaseObserve==='function')
  tacticalBossPhaseObserve(e,Number(g.t)||0);
 const response=typeof tacticalDamageResponse==='function'?tacticalDamageResponse(e,Number(g.t)||0,getAim):null;
 const tactical=response||(!e.megaBoss&&typeof tacticalHeading==='function'?tacticalHeading(e,p,!!e.aiVisible,Number(g.t)||0):null);
 let pursue=tactical?tactical.target:p;
 let bossGuided=false,roleGuided=false;
 let heading=e.airborne?{dx:0,dz:0}:tactical?tactical.heading:enemyHeading(e,p);
 if(!response&&!e.boss&&!e.airborne&&typeof tacticalSpeciesHeading==='function'){
  const specialist=tacticalSpeciesHeading(e,Number(g.t)||0);
  if(specialist){roleGuided=true;pursue=specialist.target;heading=specialist.heading;}
 }
 if(e.boss&&!e.megaBoss&&typeof tacticalBossGuidance==='function'){
  const guided=response?null:tacticalBossGuidance(e,pursue,Number(g.t)||0);
  if(guided){bossGuided=true;pursue=guided.target;heading=guided.heading;}
  if(!response&&!guided&&typeof tacticalBossPhaseMove==='function'){
   const phased=tacticalBossPhaseMove(e,pursue,Number(g.t)||0);
   if(phased){bossGuided=true;pursue=phased.target;heading=phased.heading;}
  }
  if(typeof tacticalBossSignal==='function')tacticalBossSignal(e,Number(g.t)||0);
 }
 let dx=heading.dx,dz=heading.dz;e.attack-=dt;e.trail+=dt;
 if(e.boss&&!e.megaMinion&&!e.megaBoss && !e.dead && e.hp<e.maxhp*.24){
  if(!e.phase3){e.phase3=true;e.damage*=1.12;e.ultTimer=3.3;toast('☠ ФАЗА III · УДАР ПО ПЛОЩАДИ · ПРЫГАЙ!',2.6);}
  if((e.ultWarn||0)>0){
   const prev=e.ultWarn;e.ultWarn=Math.max(0,e.ultWarn-dt);
   if(prev>0&&e.ultWarn===0){
    const near=hypot(p.x-e.x,p.z-e.z)<5.15;
    const nearHeight=Math.abs((p.feetY||0)-(e.feetY||0))<1.35;
    if(near&&nearHeight&&p.grounded&&e.stun<=0&&bossGroundWaveReach(e,p))damagePlayer(stage214BossWaveDamage(g,e),e);
    burst(e.x,.18+(e.feetY||0),e.z,[1,.4,.12],28);
    sound(92,.32,'sawtooth',.13);
   }
  }else{
   e.ultTimer=(e.ultTimer||8.5)-dt;
   if(e.ultTimer<=0){e.ultTimer=8.5;e.ultWarn=1.85;toast('⚠ БОСС · ВОЛНА ПО ПОЛУ — ПРЫЖОК!',1.65);}
  }
 }

 if(e.megaBoss){updateFinalMegaBoss(e,p,dt,getAim);continue;}
 if(e.telegraph>0){
  if(e.stun>0){e.telegraph=0;e.lockTarget=null;}
  else{e.telegraph-=dt;if(e.telegraph<=0&&e.lockTarget){enemyFire(e,8);e.lockTarget=null;}}
 }
 if(e.boss){if(e.hp<e.maxhp*.35&&!e.enraged){e.enraged=true;e.speed*=1.24;e.damage*=1.22;e.attack=Math.min(.3,e.attack);toast('☠ ФАЗА II · РЕЖИМ БЕШЕНСТВА',2.2);burst(e.x,1.2+(e.feetY||0),e.z,[1,.28,.42],28);}e.bossPhase+=dt;
let variant=e.variant,phase=e.bossPhase;
if(e.attack<=0&&d<19&&e.stun<=0&&(!tactical||tactical.seen)&&
  enemyCombatClear(e,p,Math.min(2.4,enemyBodyHeight(e)*.62),1.05)){let attack=variant===0?(Math.floor(phase/4)%2?4:1):variant===1?(Math.floor(phase/5)%2?2:6):variant===2?2:variant===3?(Math.floor(phase/5)%2?7:5):variant===4?(Math.floor(phase/7)%2?6:2):variant===5?3:variant===6?(Math.floor(phase/5)%2?6:1):Math.floor(phase/4)%7;
if(typeof tacticalBossAttack==='function')attack=tacticalBossAttack(e,p,attack);
const previousAttack=attack;
if(typeof tacticalBossPhaseAttack==='function')attack=tacticalBossPhaseAttack(e,p,attack,Number(g.t)||0);
enemyFire(e,attack);
if(typeof tacticalBossPhaseShot==='function')tacticalBossPhaseShot(e,attack);
// Choosing a faster pattern cannot reduce the cooldown compared to Stage179.
// Preserve the previous decision's pause as a lower bound (not an added buff).
const previousCooldown=previousAttack===1||previousAttack===3?2.8:
 previousAttack===6?2.1:variant===2?1.6:1.15;
const selectedCooldown=attack===1||attack===3?2.8:
 attack===6?2.1:variant===2?1.6:1.15;
e.attack=Math.max(previousCooldown,selectedCooldown);
if(attack===1||attack===3)toast('⚠ РАДИАЛЬНЫЙ ЗАЛП · УКЛОНЯЙСЯ!',1.1);
if(attack===6)toast('⚠ ПЛАЗМЕННАЯ БОМБА!',1.1);
if(variant===6&&d<8){moveEntity(p,-dx*.43,-dz*.43,.25);toast('⚠ ГРАВИТАЦИОННАЯ ВОРОНКА',1)}
if(!response&&variant===0&&d>2&&Math.floor(phase/7)!==Math.floor((phase-dt)/7)){enemyMove(e,dx*1.8,dz*1.8,enemyBodyRadius(e))}
}
let summonEvery=variant===2?4.2:variant===7?4.5:variant===4?9.3:7.5;
if(g.sector%5!==0&&!e.megaMinion&&!e.legacyBoss&&phase>summonEvery&&Math.floor(phase/summonEvery)!==Math.floor((phase-dt)/summonEvery)&&g.enemies.filter(z=>!z.dead&&!z.boss).length<6){
 // Boss sectors also belong to their ecosystem. The 100th level's original
 // garrison / surface-only reinforcement contract remains completely separate.
 const biome=endemicBlock(g.sector),aerial=ceilingHeight()>=7.4&&!!biome.air;
 const helper=variant===2?'medic':(aerial&&Math.random()<.35?biome.air:biome.ground);
 spawnEnemy(helper,false);
 if(variant===2||variant===7)spawnEnemy('scout',false);
 }
if(response){
 if(e.stun<=0){const step=Math.min(e.speed*dt,response.heading.cityStep??Infinity);
  enemyMove(e,dx*step,dz*step,enemyBodyRadius(e));}
}else if(pursue&&(bossGuided?
  Math.hypot(pursue.x-e.x,pursue.z-e.z)>.55:
  distance(pursue,e)>(tactical&&!tactical.seen?.70:3.5)||!enemyDirectRoute(e,pursue)||
  g.sector===100&&Number.isFinite(pursue.feetY)&&Math.abs(pursue.feetY-e.feetY)>.65)&&e.stun<=0)
 {const step=Math.min(e.speed*dt,heading.cityStep??Infinity);
  enemyMove(e,dx*step,dz*step,enemyBodyRadius(e));}
else if(pursue&&d<2&&e.stun<=0&&(!tactical||tactical.seen))
 enemyMove(e,-dx*.55*dt,-dz*.55*dt,enemyBodyRadius(e));// Ranged fire and physical melee use separate cooldowns. Previously
 // e.attack was reset by each projectile volley, suppressing boss melee.
 e.meleeTimer=Math.max(0,(e.meleeTimer||0)-dt);
 if(d<1.35&&e.meleeTimer<=0&&e.stun<=0&&enemyMeleeReach(e,p)){
  damagePlayer(e.damage*.72,e);e.meleeTimer=1.65;e.attackPulse=Math.max(e.attackPulse||0,.24);
 }
 continue}
if(e.airborne){updateFlyingRobot(e,p,dt,response);continue;}
if(e.type==='medic'&&e.trail>.75){
 e.trail=0;
 for(const f of g.enemies)if(!f.dead&&f!==e&&distance(e,f)<4&&
     enemyCombatClear(e,f,1.1,1.1))f.hp=Math.min(f.maxhp,f.hp+9);
}
if(e.stun>0)continue;
const role=typeof enemyBehaviorRole==='function'?enemyBehaviorRole(e.type):e.type;
const chaser=role==='scout'||role==='brute'||role==='charger'||role==='raider';
const target=pursue,engaged=!tactical||tactical.seen;
const stopDist=!engaged?.70:chaser?1.1:role==='sniper'?8:5;
const targetDistance=target?distance(e,target):Infinity;
const reposition=(engaged&&Number.isFinite(e.aiGoalX)&&Number.isFinite(e.aiGoalZ)&&
 Math.hypot(e.aiGoalX-e.x,e.aiGoalZ-e.z)>.57)||
 (roleGuided&&Math.hypot(e.aiSpeciesGoalX-e.x,e.aiSpeciesGoalZ-e.z)>.36);
// Stage184: a planar melee distance is not arrival on a different floor.
const cityHeightPursuit=g.sector===100&&Number.isFinite(target?.feetY)&&
 Math.abs(target.feetY-(e.feetY||0))>.65;
// Stage199: an investigator may finish a verified crossing transit even
// inside the remembered stopping band; never override combat/species guidance.
if(response){
 const step=Math.min(e.speed*dt,response.heading.cityStep??Infinity);
 enemyMove(e,dx*step,dz*step,enemyBodyRadius(e));
}else if(target&&(targetDistance>stopDist||reposition||cityHeightPursuit||(!engaged&&!roleGuided&&heading.cityTransit)||(!chaser&&!enemyDirectRoute(e,target)))){
 const mul=chaser&&role==='charger'&&e.attack<.4?1.9:
  role==='raider'&&e.attack<.40?1.7:1;
 if(roleGuided&&typeof tacticalSpeciesMove==='function')
  tacticalSpeciesMove(e,dx*e.speed*dt*mul,dz*e.speed*dt*mul,enemyBodyRadius(e));
 else {const step=Math.min(e.speed*dt*mul,heading.cityStep??Infinity);
  enemyMove(e,dx*step,dz*step,enemyBodyRadius(e));}
}else if(target&&!engaged&&!roleGuided&&cityTrafficFinishArrival(e,target,dt,Number(g.t)||0)){
 // Arrival relief consumes this frame's sole movement budget.
}else if(target&&engaged&&d<2.5&&!chaser){
 enemyMove(e,-dx*e.speed*dt*.7,-dz*e.speed*dt*.7,enemyBodyRadius(e));
}else if(target&&engaged&&!chaser&&d<e.range&&d>3&&enemyDirectRoute(e,p)){
 enemyMove(e,-dz*e.orbit*e.speed*dt*.31,dx*e.orbit*e.speed*dt*.31,enemyBodyRadius(e));
}
if(e.attack<=0){
 if(engaged&&chaser&&d<1.55&&enemyMeleeReach(e,p)){
  damagePlayer(e.damage,e);e.attack=.75+(role==='brute'?.42:0);
 }else if(engaged&&!chaser&&d<e.range&&
           enemyCombatClear(e,p,1.25,1.05)){
  // A projectile needs a clear firing lane, not a walkable route to the
  // pilot. Low barricades / ledges must not silence a trapped ranged unit.
  if(role==='sniper'){
   e.telegraph=.86;e.lockTarget={x:p.x,z:p.z,feetY:p.feetY||0};e.attack=2.9;
  }else{
   enemyFire(e,role==='artillery'?6:0);
   e.attack=role==='artillery'?3.15:role==='warden'?1.95:1.7;
  }
 }else e.attack=.26;
}

}
g.enemies=g.enemies.filter(x=>!x.dead);if(typeof cityNavEndFrame==='function')cityNavEndFrame(g);if(g.portalReady)return;if(g.spawned>=g.target&&g.enemies.length===0&&g.target>0)maybeFinishMission(g)}
// Robot animation rig V: movements are driven by measured locomotion rather
// than simply advancing the clock. Turn angular momentum, braking and strafing
// each have their own low-pass signals. All fields are serializable in saves.
const updateEnemiesBeforeRobotRig=updateEnemies;
updateEnemies=function(dt){
 const g=game;if(!g)return;
 const start=new Map();
 // Stage159: stationary sentries do not need per-frame gait/servo updates
 // until the player approaches or damages them. Keep their resting pose fixed
 // and skip temporary motion snapshots for dormant guards on mobile.
 for(const e of g.enemies)if(!e.dead&&!(e.buildingGuard&&!e.guardAwake))start.set(e.id,[e.x,e.z]);
 updateEnemiesBeforeRobotRig(dt);
 const safeDt=Math.max(.001,Math.min(.045,dt));
 for(const e of g.enemies){
  if(e.dead||(e.buildingGuard&&!e.guardAwake))continue;
  const kind=e.boss?'boss':e.airborne?'drone':(typeof enemyBehaviorRole==='function'?enemyBehaviorRole(e.type):e.type),profile=robotAnimationProfile(kind);
  const from=start.get(e.id);
  const vx=from?(e.x-from[0])/safeDt:0,vz=from?(e.z-from[1])/safeDt:0;
  const speed=Math.hypot(vx,vz),prev=Number(e.robotMotion)||0;
  const motionTarget=clamp(speed/(e.boss?1.1:1.3),0,1);
  e.robotMotion=clamp(prev+(motionTarget-prev)*Math.min(1,safeDt*(motionTarget>prev?8:5)),0,1);
  if(!Number.isFinite(e.robotCycle))e.robotCycle=(e.id||0)*.67;
  // Step phase advances by traveled distance. If robot stops, feet stop.
  e.robotCycle+=speed*safeDt*profile.gait*.78;
  // When contact is lost, body/eyes point to the last confirmed location,
  // not to the player's unseen present coordinates.
  const observed=e.aiEnabled&&typeof tacticalTarget==='function'?tacticalTarget(e,g.t):null;
  const face=(!e.aiEnabled||e.aiVisible)?g.p:observed;
  const desired=face?Math.atan2(face.x-e.x,face.z-e.z):
    (Number.isFinite(e.robotYaw)?e.robotYaw:0);
  if(!Number.isFinite(e.robotYaw))e.robotYaw=desired;
  if(!Number.isFinite(e.robotEyeYaw))e.robotEyeYaw=desired;
  const oldYaw=e.robotYaw;
  // Body can only turn a limited number of radians per second.
  const remaining=robotWrapAngle(desired-e.robotYaw);
  e.robotYaw+=clamp(remaining,-safeDt*profile.turn,safeDt*profile.turn);
  const yawDelta=robotWrapAngle(e.robotYaw-oldYaw)/safeDt;
  e.robotTurn=clamp((Number(e.robotTurn)||0)*.79+yawDelta*.21,-4.5,4.5);
  // Smaller optical modules acquire target faster than the armored chassis.
  e.robotEyeYaw=robotApproachAngle(e.robotEyeYaw,desired,Math.min(1,safeDt*9));
  const forward=vx*Math.sin(e.robotYaw)+vz*Math.cos(e.robotYaw);
  const lateral=vx*Math.cos(e.robotYaw)-vz*Math.sin(e.robotYaw);
  const sideTarget=clamp(lateral/Math.max(.7,speed),-1,1)*(speed>.025?1:0);
  e.robotStrafe=(Number(e.robotStrafe)||0)*Math.max(0,1-safeDt*6)+sideTarget*Math.min(1,safeDt*6);
  e.robotReverse=(Number(e.robotReverse)||0)*Math.max(0,1-safeDt*7)+(forward<-.06?1:0)*Math.min(1,safeDt*7);
  const accelerating=(motionTarget-prev)/safeDt;
  e.robotInertia=clamp((Number(e.robotInertia)||0)*Math.exp(-safeDt*8)+accelerating*safeDt*.14,-.3,.3);
  e.robotLean=clamp((-e.robotTurn*profile.lean+e.robotStrafe*profile.lean*.72)*e.robotMotion,-.24,.24);
  e.hitReact=Math.max(0,(Number(e.hitReact)||0)-safeDt);
  e.attackPulse=Math.max(0,(Number(e.attackPulse)||0)-safeDt);
  e.robotAttackState=clamp((Number(e.robotAttackState)||0)*Math.exp(-safeDt*8)+((e.telegraph||0)>0?.15:0),0,1);
  e.robotDamageHeat=Math.max(0,(Number(e.robotDamageHeat)||0)-safeDt*.5);
  // No per-frame costly meshes. On heavily damaged nearby enemies only, rare sparks.
  if(e.hp<e.maxhp*.38 && speed>=0 && Math.abs(e.x-g.p.x)+Math.abs(e.z-g.p.z)<12){
   e.robotSparkClock=(Number(e.robotSparkClock)||0)-safeDt;
   if(e.robotSparkClock<=0){
    e.robotSparkClock=.38+Math.random()*.48;
    if(g.particles.length<115){
     const angle=(Number(e.robotYaw)||0),r=e.boss?1.3:.55;
     const px=e.x+Math.sin(angle)*r*.5,pz=e.z+Math.cos(angle)*r*.5;
     const life=rand(.15,.35);
     g.particles.push({x:px,y:(Number(e.feetY)||0)+(e.boss?2.25:1.32),z:pz,vx:rand(-.5,.5),vy:rand(.6,1.8),vz:rand(-.5,.5),life,maxLife:life,col:[1,.44,.13]});
    }
   }
  }
 }
};

function finalMegaBlast(b){
 const g=game;if(!g||g.sector!==100)return;
 const p=g.p,origin=v3(b.x,b.y,b.z),target=v3(p.x,(p.feetY||0)+1.02,p.z);
 burst(b.x,b.y,b.z,[1,.42,.10],22);
 sound(85,.23,'sawtooth',.10);
 const dist=Math.hypot(target.x-origin.x,target.y-origin.y,target.z-origin.z);
 const radius=b.blastRadius||3.15;
 if(dist>radius+.43)return;
 // Move the LOS origin a few cm back towards the shooter when a bomb hits
 // solid cover, so rayWall does not start INSIDE a wall and zero all blasts.
 const v=Math.hypot(b.vx,b.vy,b.vz)||1;
 const testOrigin=v3(origin.x-b.vx/v*.065,origin.y-b.vy/v*.065,
  origin.z-b.vz/v*.065);
 const exposed=areaVisibility(testOrigin,[target]);
 if(!(exposed>.01))return; // A closed wall/deck shields both damage and push.
 const falloff=Math.max(.16,1-dist/(radius+.48))*exposed;
 damagePlayer((b.damage||35)*falloff,b);
 if(g.t-(p.lastMegaBlastAt||-100)<.28)return;
 p.lastMegaBlastAt=g.t;
 let hx=p.x-origin.x,hz=p.z-origin.z;
 let norm=Math.hypot(hx,hz);
 if(norm<.08){hx=b.vx;hz=b.vz;norm=Math.hypot(hx,hz)||1;}
 const force=(b.blastImpulse||8)*Math.max(.24,falloff);
 p.blastVX=clamp((p.blastVX||0)+hx/norm*force,-11,11);
 p.blastVZ=clamp((p.blastVZ||0)+hz/norm*force,-11,11);
 if(p.flying)p.blastLift=Math.max(p.blastLift||0,force*.40);
 else{p.grounded=false;p.vy=Math.max(p.vy||0,force*.43);}
}

function updateBullets(dt){
 let g=game,p=g.p;
 for(const b of g.bullets){
  if(b.dead)continue;
  const o=v3(b.x,b.y,b.z),delta=v3(b.vx*dt,b.vy*dt,b.vz*dt);
  const length=Math.hypot(delta.x,delta.y,delta.z);
  if(length>1e-8){
   const d=v3(delta.x/length,delta.y/length,delta.z/length);
   const solid=sweepWorldSphere(o,d,length,b.radius||0);
   // A standing player's torso is an ellipsoid, with a true segment hit.
   const body=rayEllipsoid(o,d,v3(p.x,(p.feetY||0)+1.03,p.z),.42+b.radius,.89+b.radius,.42+b.radius,length);
   if(body!==null&&(!solid||body<solid.t)){
    b.x=o.x+d.x*body;b.y=o.y+d.y*body;b.z=o.z+d.z*body;
    b.dead=true;
    if(b.megaBomb)finalMegaBlast(b);
    else{damagePlayer(b.damage,b);burst(b.x,b.y,b.z,b.col,7);}
   }else if(solid){
    b.x=solid.x;b.y=solid.y;b.z=solid.z;b.dead=true;
    if(b.megaBomb)finalMegaBlast(b);
    else burst(b.x,b.y,b.z,b.col,4);
   }else{b.x+=delta.x;b.y+=delta.y;b.z+=delta.z;}
  }
  b.life-=dt;
 }
 g.bullets=g.bullets.filter(b=>!b.dead&&b.life>0);
 for(const e of g.loot){
  e.life-=dt;
  if(!worldLootPickupClear(p,e))continue;
  e.life=0;
  if(e.type==='heal')p.hp=Math.min(p.maxhp,p.hp+23);
  if(e.type==='energy')p.energy=Math.min(p.maxEnergy,p.energy+29);
  if(e.type==='plates'){
   p.armor=Math.min(p.maxArmor,p.armor+22);
   p.bodyArmor=Math.min(p.bodyArmorMax||0,(p.bodyArmor||0)+(p.bodyArmorMax||0)*.06);
   toast('БРОНЕПЛАСТИНЫ · БАРЬЕР + РЕМОНТ КОСТЮМА',1.2);
  }
  if(e.type==='credits'){const points=8+Math.ceil(g.sector*.5);g.score+=points;g.totalCredits+=points;toast('+'+points+' ОЧКОВ · НЕ КРЕДИТЫ',.8);}
  sound(560,.08,'sine',.07);
 }
 g.loot=g.loot.filter(x=>x.life>0);
 advanceSharedWorldFx(g,dt);
}
