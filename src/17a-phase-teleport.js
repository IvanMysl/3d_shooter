// Stage132: shared swept ballistic phase orb for campaign, PvP and preview.
// Stage133: landing at true swept contact faces and a bounded, body-clear
// search beside multilevel decks, metal rails and overhangs.
// Stage134: ceiling/underside contact uses a locally visible teleport corridor
// instead of sweeping a full human body from INSIDE the impact footprint.
// Only the host performs multiplayer teleport; peers receive authoritative
// actor snapshots and a visual effect. No damage or credit awards are possible.
const PHASE_ORB_GRAVITY=12.8,PHASE_ORB_LIFE=6.8,PHASE_BODY_RADIUS=.25;
function phaseAdvanceProjectile(s,dt,network=false,actorHit=null){
 const pos=network?s.pos:s,velocity=network?s.v:null;
 if(!pos||!(dt>0)||!Number.isFinite(dt))return null;
 const rad=Number(s.rad)||.165,parts=Math.max(1,Math.ceil(Math.min(dt,.25)/(1/90)));
 let travelled=Number(s.phaseTravel)||0;
 for(let j=0;j<parts;j++){
  const step=Math.min(dt,.25)/parts;
  const vx=network?velocity.x:s.vx,vy=network?velocity.y:s.vy,vz=network?velocity.z:s.vz;
  const newVy=vy-PHASE_ORB_GRAVITY*step;
  const delta={x:vx*step,y:(vy+newVy)*.5*step,z:vz*step};
  const length=Math.hypot(delta.x,delta.y,delta.z);
  if(!(length>1e-8)){s.life=0;return null;}
  const dir={x:delta.x/length,y:delta.y/length,z:delta.z/length};
  const origin={x:pos.x,y:pos.y,z:pos.z};
  const wall=sweepWorldSphere(origin,dir,length,rad);
  const body=actorHit?actorHit(origin,dir,wall?Math.min(length,wall.t):length):null;
  const hit=body&&Number.isFinite(body.t)&&body.t>=0&&body.t<=length&&(!wall||body.t<wall.t)?
   {x:origin.x+dir.x*body.t,y:origin.y+dir.y*body.t,z:origin.z+dir.z*body.t,
    nx:-dir.x,ny:-dir.y,nz:-dir.z,kind:'actor',t:body.t}:wall;
  if(hit){
   const t=Math.max(0,Math.min(length,hit.t));
   pos.x+=dir.x*t;pos.y+=dir.y*t;pos.z+=dir.z*t;
   return hit;
  }
  pos.x+=delta.x;pos.y+=delta.y;pos.z+=delta.z;
  if(network)velocity.y=newVy;else s.vy=newVy;
  s.life-=step;travelled+=length;
  if(s.life<=0||travelled>=125){s.life=0;s.dead=true;return null;}
 }
 s.phaseTravel=travelled;
 return null;
}
// The sphere sweep reports a point ON THE CONTACT FACE, not the center of
// the projectile. In Stage132 subtracting its radius from a floor impact
// placed the player's feet *inside* the upper deck. All support heights here
// refer to genuine top/underside faces, not to the projectile's center.
//
// Evaluate the complete standing cylinder. An impact on a guardrail may leave
// room on a nearby section of the SAME catwalk; do not confuse a decorative
// narrow beam with an impassable full-height wall. The search is bounded to
// the immediate impact neighborhood and never moves to the back of the wall.
function phaseLandingLocalSurfaces(x,z,r,impactY){
 const out=[],seen=new Set();
 const add=(y)=>{if(!Number.isFinite(y)||y<-.03||y>impactY+.15)return;
  const key=Math.round(y*1000);if(seen.has(key))return;seen.add(key);out.push(y);};
 add(worldTerrainFootprint(x,z,r));
 const lowX=Math.max(0,Math.floor(x-r)),hiX=Math.min(mapSize-1,Math.floor(x+r));
 const lowZ=Math.max(0,Math.floor(z-r)),hiZ=Math.min(mapSize-1,Math.floor(z+r));
 const rr=r*r-1e-7,solids=new Set();
 for(let cz=lowZ;cz<=hiZ;cz++)for(let cx=lowX;cx<=hiX;cx++){
  const dx=x-Math.max(cx,Math.min(x,cx+1)),dz=z-Math.max(cz,Math.min(z,cz+1));
  if(dx*dx+dz*dz<rr){const deck=deckAtCell(cx,cz);
   if(deck>0){add(deck);add(deck-.17-PLAYER_SOLID_HEIGHT-.01);}}
  for(const list of [(glReady?worldSolidGrid[cz*mapSize+cx]:null),worldEquipmentCell(cx,cz)]){
   if(!list)continue;
   for(const ob of list){if(solids.has(ob)||!worldEquipmentActive(ob))continue;solids.add(ob);
    const b=ob.box,ax=x-Math.max(b[0],Math.min(x,b[3])),az=z-Math.max(b[2],Math.min(z,b[5]));
    if(ax*ax+az*az>=rr)continue;
    add(b[4]);
    // A narrow bridge/crossbeam may admit a whole standing actor underneath.
    add(b[1]-PLAYER_SOLID_HEIGHT-.01);
   }
  }
 }
 return out;
}
// A proposed body pose must not tunnel through a second wall on the short
// displacement from the impact. The initial few cm can legitimately overlap
// the *struck* face, since the projectile is smaller than the actor.
// A ceiling strike begins on the surface *outside* the roof. Sweeping the
// entire 1.95m actor footprint from that contact point rejects many real open
// spaces near overhead rails: the ACTOR was never at the contact point.
// Teleportation is not walking: use a thin line-of-sight corridor below the
// struck face, then require the FULL body at its destination to be clear.
// Map walls remain solid for the whole corridor; other metal blocks the sight
// ray. This permits an adjacent safe spot without phasing through a wall.
// A nearby overhead rail is not a wall. A full-body-height steel partition
// IS a wall, even when the shooter hits the underside of the adjacent roof.
// Prevent the short initial-overlap allowance from crossing such a partition.
function phaseCeilingPartitionClear(hit,x,z,feet){
 const dx=x-hit.x,dz=z-hit.z,distance=Math.hypot(dx,dz);
 if(distance<.02||!glReady||!worldSolidCount)return true;
 const direction={x:dx/distance,y:0,z:dz/distance};
 const start={x:hit.x,y:feet+PLAYER_SOLID_HEIGHT*.5,z:hit.z};
 const x0=Math.max(0,Math.floor(Math.min(hit.x,x)-.02)),
  x1=Math.min(mapSize-1,Math.floor(Math.max(hit.x,x)+.02));
 const z0=Math.max(0,Math.floor(Math.min(hit.z,z)-.02)),
  z1=Math.min(mapSize-1,Math.floor(Math.max(hit.z,z)+.02));
 const seen=new Set();
 for(let cz=z0;cz<=z1;cz++)for(let cx=x0;cx<=x1;cx++){
  for(const ob of worldSolidGrid[cz*mapSize+cx]||[]){
   if(seen.has(ob))continue;seen.add(ob);
   const b=ob.box;
   // Only wall-like spans; short rails, posts, ceiling beams and frames
   // can be teleported *beside* when the entire final body is clear.
   if(Math.max(b[3]-b[0],b[5]-b[2])<.90||
    b[1]>feet+.10||b[4]<feet+PLAYER_SOLID_HEIGHT-.10)continue;
   const ray=rayAABB(start,direction,distance,...b);
   if(ray&&ray.t<=distance-.002)return false;
  }
 }
 return true;
}
function phaseLandingCeilingApproachClear(hit,x,z,feet){
 const dx=x-hit.x,dz=z-hit.z,travel=Math.hypot(dx,dz);
 if(travel>1.27||!phaseCeilingPartitionClear(hit,x,z,feet))return false;
 const count=Math.max(1,Math.ceil(travel/.09));
 for(let i=1;i<=count;i++){
  const t=i/count;
  const cx=hit.x+dx*t,cz=hit.z+dz*t;
  if(collide(cx,cz,.065)||worldTerrainFootprint(cx,cz,.065)>feet+PLAYER_SOLID_HEIGHT-.10)return false;
 }
 if(travel<.025)return true;
 // The contact point is at the CEILING, not at the player's future head.
 // A diagonal ray from that high point to the low actor centre can intersect
 // a harmless overhead crossbeam even when there is continuous clear space
 // all the way to the legal destination. Check two horizontal passages at
 // the new body's actual elevation. A full-height wall blocks both.
 const dxn=dx/travel,dzn=dz/travel;
 for(const y of [feet+.18,feet+PLAYER_SOLID_HEIGHT*.51]){
  // The impact footprint can start INSIDE a rail's expanded clearance.
  // Permit only the initial short departure from that local structure;
  // any obstruction after open space (or farther than 0.48m) rejects.
  let departed=false;
  for(let offset=0;offset<Math.min(.49,travel)+.001;offset+=.055){
   const remain=travel-offset;
   if(remain<=.022){departed=true;break;}
   const obstruction=rayWall({x:hit.x+dxn*offset,y,z:hit.z+dzn*offset},
    {x:dxn,y:0,z:dzn},remain);
   if(!obstruction||obstruction.t>=remain-.022){departed=true;break;}
   if(obstruction.t>.025)return false;
  }
  if(!departed)return false;
 }
 return true;
}
function phaseLandingApproachClear(hit,x,z,feet,side,nx,nz){
 if(hit.ny<-.55)return phaseLandingCeilingApproachClear(hit,x,z,feet);
 const dx=x-hit.x,dz=z-hit.z,travel=Math.hypot(dx,dz);
 if(travel<.02)return true;
 if(side&&dx*nx+dz*nz<.045)return false;
 let clear=false;const count=Math.max(2,Math.ceil(travel/.085));
 for(let i=1;i<=count;i++){
  const t=i/count,X=hit.x+dx*t,Z=hit.z+dz*t;
  const blocked=collide(X,Z,PHASE_BODY_RADIUS)||worldSolidBodyCollision(X,Z,PHASE_BODY_RADIUS,feet,PLAYER_SOLID_HEIGHT);
  if(!blocked)clear=true;
  else if(clear||t*travel>.43||!side&&t*travel>.10)return false;
 }
 return clear;
}
function phaseTeleportCandidate(p,hit,blockers=[]){
 if(!hit||![hit.x,hit.y,hit.z].every(Number.isFinite))return null;
 const nx=Number(hit.nx)||0,ny=Number(hit.ny)||0,nz=Number(hit.nz)||0;
 // A glancing contact on the underside may also have a horizontal normal;
 // vertical face priority is determined by its actual Y component.
 const ceiling=ny<-.55,floor=ny>.55;
 const side=!ceiling&&!floor&&Math.hypot(nx,nz)>.15,normal=Math.hypot(nx,nz)||1;
 const ux=side?nx/normal:0,uz=side?nz/normal:0,tx=-uz,tz=ux;
 const feet=floor?hit.y+.008:ceiling?hit.y-PLAYER_SOLID_HEIGHT-.012:hit.y-1.00;
 // Prioritize the exact contact, then expand only within ~1.15 m. These
 // offsets are local to the struck face, not random map-cell jumps.
 const locations=[];
 if(side){
  for(const outward of [.265,.34,.46,.62,.82,1.03,1.22])
   for(const along of [0,-.14,.14,-.30,.30,-.48,.48,-.66,.66])
    locations.push({x:hit.x+ux*outward+tx*along,z:hit.z+uz*outward+tz*along,
     d:Math.hypot(outward,along)});
 }else{
  locations.push({x:hit.x,z:hit.z,d:0});
  for(const rad of [.14,.28,.42,.60,.82,1.06,1.23])
   for(let i=0;i<12;i++){
    const a=i*Math.PI/6;locations.push({x:hit.x+rad*Math.cos(a),z:hit.z+rad*Math.sin(a),d:rad});
   }
 }
 locations.sort((a,b)=>a.d-b.d);
 for(const pos of locations){
  const {x,z}=pos;
  if(!Number.isFinite(x)||!Number.isFinite(z)||collide(x,z,PHASE_BODY_RADIUS))continue;
  const terrain=worldTerrainFootprint(x,z,PHASE_BODY_RADIUS);
  // Stage132's tall-terrace false uplift is still prohibited. A support
  // can be selected ONLY when the projectile really reached its height.
  if(side&&terrain>hit.y+.15)continue;
  const surfaces=phaseLandingLocalSurfaces(x,z,PHASE_BODY_RADIUS,hit.y);
  const altitudes=[feet];
  // A railing at +0.7m over a deck can block the default torso alignment,
  // although the deck itself is a perfectly safe landing. Conversely an
  // underside hit may permit a body fully below an overhead plate.
  for(const y of surfaces){
   if(Math.abs(y-feet)<=1.35)altitudes.push(y+.008);
  }
  // Ceiling beams often stack below the struck underside. A lower but
  // unobstructed airborne pose is valid: gravity will continue normally.
  // Try fine descending levels rather than only four arbitrary offsets.
  if(ceiling)for(let lower=.08;lower<=1.45;lower+=.085)altitudes.push(feet-lower);
  else for(const shift of [-.20,.20,-.44,.44,-.72,.72,-1.05,1.05])altitudes.push(feet+shift);
  altitudes.sort((a,b)=>Math.abs(a-feet)-Math.abs(b-feet));
  const seenFeet=new Set();
  for(let base of altitudes){
   const key=Math.round(base*1000);if(seenFeet.has(key))continue;seenFeet.add(key);
   if(base<-.008||base>ceilingHeight()-PLAYER_SOLID_HEIGHT-.025)continue;
   // On an underside impact the upper body may have to clear hanging beams:
   // a nearby pose up to 1.4m below the contact still belongs to this strike.
   // Other contact faces keep the strict vertical match.
   if(base>hit.y+.15||base+PLAYER_SOLID_HEIGHT<hit.y-(ceiling?1.4:.15))continue;
   if(terrain>base+.004){
    if(terrain>hit.y+.15||terrain-feet>1.35)continue;
    base=terrain+.008;
   }
   if(worldSolidBodyCollision(x,z,PHASE_BODY_RADIUS,base,PLAYER_SOLID_HEIGHT))continue;
   const overlapping=blockers.some(o=>o&&Number.isFinite(o.feet)&&
    base<o.feet+o.height-.004&&base+PLAYER_SOLID_HEIGHT>o.feet+.004&&
    Math.hypot(o.x-x,o.z-z)<(o.radius||.67));
   if(overlapping)continue;
   if(!phaseLandingApproachClear(hit,x,z,base,side,ux,uz))continue;
   const support=worldActorGround(x,z,PHASE_BODY_RADIUS,base);
   const grounded=Math.abs(base-support)<.035;
   return {x,z,feetY:grounded?support:base,grounded};
  }
 }
 return null;
}
function emitPhaseFx(x,y,z,gain=1){
 if(!game)return;
 const col=[.20,1,.44],count=save.settings.quality===0?13:22;
 for(let i=0;i<count;i++){
  const a=TAU*i/count,life=.20+(i%5)*.060,speed=1.3+(i%7)*.31;
  game.particles.push({x,y,z,vx:Math.cos(a)*speed,vy:((i%6)-2)*.46,vz:Math.sin(a)*speed,life,maxLife:life,col,a});
 }
 game.impactFx.push({x,y,z,life:.38,maxLife:.38,r:.53,col});
 if(game.impactFx.length>38)game.impactFx.splice(0,game.impactFx.length-38);
 if(gain>0&&typeof sound==='function')sound(730,.11,'sine',.09*Math.min(1,gain));
}
function phaseTeleportActor(p,hit,blockers=[],showFx=true){
 const pose=phaseTeleportCandidate(p,hit,blockers);
 if(!pose){if(showFx&&typeof toast==='function')toast('ФАЗА: НЕТ МЕСТА ДЛЯ ПЕРЕНОСА',1.4);return false;}
 if(showFx)emitPhaseFx(p.x,p.feetY+1.1,p.z);
 p.x=pose.x;p.z=pose.z;p.feetY=pose.feetY;p.vy=0;p.grounded=pose.grounded&&!p.flying;
 if(showFx)emitPhaseFx(p.x,p.feetY+1.1,p.z);
 return true;
}
