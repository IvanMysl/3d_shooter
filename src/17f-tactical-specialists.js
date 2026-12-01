// STAGE181 — role-specific combat positioning for all 31 existing species.
// No new weapons, damage, cooldown multipliers, enemy spawns or hidden player
// coordinates. Movement always goes through the existing physical enemyMove.
// Identity parameters are deliberate, bounded and stable across saves.
const TACTICAL_SPECIES=Object.freeze({
 scout:['harass',2.3,1.6],shooter:['circle',5.5,1.3],brute:['press',1.8,0],
 sniper:['standoff',9.0,1.9],charger:['cutoff',2.2,1.9],
 medic:['support',5.3,0],warden:['screen',5.0,1.3],
 artillery:['standoff',7.1,1.0],raider:['cutoff',3.2,2.4],
 dockrat:['harass',2.5,1.4],riveter:['circle',5.9,1.5],
 rammer:['cutoff',2.6,1.6],forgeguard:['screen',5.6,1.4],
 railstalker:['standoff',9.5,2.2],sapper:['standoff',7.4,1.2],
 bastion:['press',1.9,0],vaultkeeper:['screen',5.9,1.1],
 voidrunner:['cutoff',3.7,2.5],eclipseguard:['standoff',10.1,2.4],
 drone:['air',3.2,6.0],skyhunter:['air',2.9,6.3],skyguard:['air',5.3,8.3],
 stormray:['air',3.0,7.0],kestrel:['air',3.3,6.5],
 cinderwing:['air',5.0,8.0],aegisfly:['air',5.7,8.6],
 prismray:['air',6.5,9.8],sickle:['air',2.7,6.4],
 mantaray:['air',5.0,8.2],zenith:['air',7.1,11.0],
 nightjar:['air',3.4,7.8]
});
let tacticalSpeciesScene=null,tacticalSpeciesWindow=-1,tacticalSpeciesScans=0;
const TACTICAL_SPECIES_SCAN_LIMIT=2;
function tacticalSpeciesProfile(e){return TACTICAL_SPECIES[e?.type]||null;}
function tacticalSpeciesBudget(now){
 if(tacticalSpeciesScene!==game){tacticalSpeciesScene=game;tacticalSpeciesWindow=-1;tacticalSpeciesScans=0;}
 const bucket=Math.floor(now*2);
 if(bucket!==tacticalSpeciesWindow){tacticalSpeciesWindow=bucket;tacticalSpeciesScans=0;}
 if(tacticalSpeciesScans>=TACTICAL_SPECIES_SCAN_LIMIT)return false;
 tacticalSpeciesScans++;return true;
}
function tacticalSpeciesClear(e){
 e.aiSpeciesGoalX=null;e.aiSpeciesGoalZ=null;e.aiSpeciesUntil=0;
 e.aiSpeciesMode='';
}
function tacticalSpeciesHeading(e,now){
 const profile=tacticalSpeciesProfile(e);
 if(!profile||profile[0]==='air'||!e?.aiEnabled||!e.aiVisible||
    e.dead||e.boss||e.airborne||e.stun>0||e.buildingGuard||e.guardPostId||
    e.bossCoreGuard||!game?.enemies?.includes(e)||
    ['cover','peek','seek-cover','support','retreat','flank-left','flank-right'].includes(e.aiTactic)||
    e.hp<e.maxhp*.34||tacticalMedicNeedsSupport(e)){
  if(Number.isFinite(e?.aiSpeciesGoalX))tacticalSpeciesClear(e);
  return null;
 }
 // Do not use a remembered or live player position if this sensor has not
 // confirmed visibility. Scan timestamps remain owned by Stage177.
 const known=tacticalTarget(e,now);
 if(!known||now-(Number(e.aiKnownAt)||0)>.65){tacticalSpeciesClear(e);return null;}
 let valid=Number.isFinite(e.aiSpeciesGoalX)&&Number.isFinite(e.aiSpeciesGoalZ)&&
   now<(Number(e.aiSpeciesUntil)||0)&&
   Math.hypot(e.aiSpeciesGoalX-e.x,e.aiSpeciesGoalZ-e.z)>.36&&
   Math.hypot(known.x-(Number(e.aiSpeciesThreatX)||known.x),
              known.z-(Number(e.aiSpeciesThreatZ)||known.z))<2.5;
 if(!valid){
  tacticalSpeciesClear(e);
  const mode=profile[0],range=Math.hypot(known.x-e.x,known.z-e.z);
  // Non-manoeuvring support/heavy classes must NOT consume a route-scan slot.
  if(range<2||range>17.5||mode==='support'||mode==='press')return null;
  const ux=(known.x-e.x)/(range||1),uz=(known.z-e.z)/(range||1);
  const orientation=(Number(e.orbit)||1)>=0?1:-1;
  let options=[];
  if(mode==='standoff'&&range<profile[1])
   options=[[ -1.6,profile[2]*orientation],[-1.25,-profile[2]*orientation],[-.9,0]];
  else if(mode==='screen'&&range>profile[1]+1.2)
   options=[[1.0,profile[2]*orientation],[1.0,-profile[2]*orientation]];
  else if(mode==='circle'&&range>=3.8&&range<=11.5)
   options=[[.35,profile[2]*orientation],[.25,-profile[2]*orientation]];
  else if(mode==='harass'&&range>=3.5&&range<12)
   options=[[1.1,profile[2]*orientation],[.9,-profile[2]*orientation]];
  else if(mode==='cutoff'&&range>=4.5&&range<14)
   options=[[1.25,profile[2]*orientation],[.7,-profile[2]*orientation]];
  // Spend the shared mobile budget only when a concrete physical route
  // needs probing; otherwise let another specialist use this half-second.
  if(!options.length||now<(Number(e.aiSpeciesNext)||0)||
     !tacticalSpeciesBudget(now))return null;
  e.aiSpeciesNext=now+1.1+((Number(e.id)||0)%4)*.18;
  for(const [forward,lateral] of options){
   const x=e.x+ux*forward-uz*lateral,z=e.z+uz*forward+ux*lateral;
   if(!tacticalCommandGoalLegal(e,x,z,known))continue;
   e.aiSpeciesGoalX=x;e.aiSpeciesGoalZ=z;e.aiSpeciesUntil=now+1.95;
   e.aiSpeciesThreatX=known.x;e.aiSpeciesThreatZ=known.z;
   e.aiSpeciesMode=mode;valid=true;break;
  }
 }
 if(!valid)return null;
 const dx=e.aiSpeciesGoalX-e.x,dz=e.aiSpeciesGoalZ-e.z,d=Math.hypot(dx,dz);
 if(d<=.36){tacticalSpeciesClear(e);return null;}
 return {target:{x:e.aiSpeciesGoalX,z:e.aiSpeciesGoalZ,feetY:e.feetY,aiMemory:true},
  heading:{dx:dx/d,dz:dz/d},seen:true};
}
function tacticalAirBand(e){
 const profile=tacticalSpeciesProfile(e);
 return profile&&profile[0]==='air'?{near:profile[1],far:profile[2]}:{near:3.2,far:6.0};
}
// The legacy mover may make a tiny tangent step into a particularly tight
// Stage100 wall corner. Specialist moves are speculative until the entire
// actual mesh-height body passes the post-step world collision test.
function tacticalSpeciesMove(e,dx,dz,r){
 const x=e.x,z=e.z,feet=e.feetY;
 enemyMove(e,dx,dz,r);
 if(worldSolidBodyCollision(e.x,e.z,enemyBodyRadius(e),e.feetY,enemyBodyHeight(e))){
  e.x=x;e.z=z;e.feetY=feet;
  tacticalSpeciesClear(e);
  e.aiSpeciesNext=(Number(game?.t)||0)+1.1;
  return false;
 }
 return true;
}
