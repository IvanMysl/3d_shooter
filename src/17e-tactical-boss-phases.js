// STAGE180 — observed-player tactical phases for EXISTING grounded boss attacks.
// Three behavioural states; no fresh weapons, projectiles, damage or cooldowns.
// The original scripted airborne Leviathan uses its own controller unchanged.
const TACTICAL_PHASE_BOSS_PALETTES=Object.freeze([
 Object.freeze([1,4]),Object.freeze([2,6]),Object.freeze([2]),
 Object.freeze([5,7]),Object.freeze([2,6]),Object.freeze([3]),
 Object.freeze([1,6]),Object.freeze([0,1,2,3,4,5,6])
]);
const TACTICAL_PHASE_AIR=Object.freeze([4,2,2,7,2,3,6,6]);
const TACTICAL_PHASE_PRESSURE=Object.freeze([1,6,2,5,6,3,1,3]);
function tacticalBossPhase(e){
 if(!e?.boss||e.megaBoss||e.airborne||e.dead)return 0;
 const max=Number(e.maxhp)||0,hp=Number(e.hp);
 if(!(max>0)||!Number.isFinite(hp))return 1;
 const fraction=Math.max(0,Math.min(1,hp/max));
 return fraction>.70?1:fraction>.35?2:3;
}
function tacticalBossPhaseObserve(e,now){
 const phase=tacticalBossPhase(e);
 if(!phase)return 0;
 const previous=Number(e.aiProtocolPhase)||1;
 if(previous!==phase){
  e.aiProtocolPhase=phase;
  e.aiPhaseGoalUntil=0;
  e.aiPhaseGoalRetry=0;
 }else e.aiProtocolPhase=phase;
 // The observed position and ORIGINAL timestamp come only from tacticalScan.
 // An out-of-sight player cannot refresh the tracking signal here.
 const known=typeof tacticalTarget==='function'?tacticalTarget(e,now):null;
 const fresh=!!e.aiEnabled&&!!e.aiVisible&&!!known&&
  Number.isFinite(e.aiKnownAt)&&now>=e.aiKnownAt&&now-e.aiKnownAt<.55;
 if(!fresh){
  e.aiPhaseStationary=0;e.aiPhaseSampleAt=null;e.aiPhaseGoalUntil=0;
  return phase;
 }
 const oldAt=Number(e.aiPhaseSampleAt);
 if(!Number.isFinite(oldAt)||e.aiPhaseSampleAt===null||now<oldAt||now-oldAt>=1.8){
  e.aiPhaseSampleX=known.x;e.aiPhaseSampleZ=known.z;
  e.aiPhaseSampleAt=now;e.aiPhaseStationary=0;
 }else if(now-oldAt>=.38){
  const moved=Math.hypot(known.x-(Number(e.aiPhaseSampleX)||known.x),
                         known.z-(Number(e.aiPhaseSampleZ)||known.z));
  e.aiPhaseStationary=moved<.48?
   Math.min(3,(Number(e.aiPhaseStationary)||0)+Math.min(.75,now-oldAt)):0;
  e.aiPhaseSampleX=known.x;e.aiPhaseSampleZ=known.z;e.aiPhaseSampleAt=now;
 }
 e.aiPhaseLastContact=now;
 return phase;
}
// A boss chooses only from the finite set of attacks it already owned before
// Stage180. Pressure is based on an actually stationary *visible* player,
// NOT how much armour/credits the player purchased or the player behind walls.
function tacticalBossPhaseAttack(e,observed,baseline,now){
 const phase=tacticalBossPhase(e);
 if(phase<2||!e.aiEnabled||!e.aiVisible||!observed||
    !Number.isFinite(e.aiKnownAt)||now-e.aiKnownAt>.55)return baseline;
 const variant=((Number(e.variant)||0)%8+8)%8;
 const legal=TACTICAL_PHASE_BOSS_PALETTES[variant];
 const normal=legal.includes(baseline)?baseline:legal[0];
 if(legal.length===1)return normal;
 const gap=Math.hypot(observed.x-e.x,observed.z-e.z);
 const rise=Math.abs((Number(observed.feetY)||0)-(Number(e.feetY)||0));
 const volley=Math.max(0,Math.floor(Number(e.aiPhaseVolleys)||0));
 let choice=normal;
 if(rise>3.2){
  // Counter flight with an ALREADY EXISTING directional attack where possible.
  choice=TACTICAL_PHASE_AIR[variant];
 }else if(phase===3&&(Number(e.aiPhaseStationary)||0)>=1.2&&gap<16){
  // Visible entrenched pilots can be pressured, but alternate shots still
  // leave room for dodging. No magic cover penetration.
  choice=volley%3!==1?TACTICAL_PHASE_PRESSURE[variant]:normal;
 }else if(phase===3&&gap<5.2){
  choice=TACTICAL_PHASE_PRESSURE[variant];
 }else if(volley%3===2){
  // Phase II+ does not degenerate to the same perfect counter every shot.
  choice=legal[(legal.indexOf(normal)+1)%legal.length];
 }
 return legal.includes(choice)?choice:normal;
}
function tacticalBossPhaseShot(e,pattern){
 if(!e||!e.boss||e.megaBoss)return;
 e.aiPhaseVolleys=Math.min(1000000,(Math.floor(Number(e.aiPhaseVolleys)||0)+1));
 e.aiPhaseLastPattern=pattern;
}
// In the final tactical state, normally stationary commanders may relocate
// slightly against a VISIBLE camper. Uses the shared Stage179 path/occupancy
// checks and the same 2-command-searches-per-half-second budget.
function tacticalBossPhaseMove(e,observed,now){
 const phase=tacticalBossPhase(e);
 if(phase!==3||!e.aiEnabled||!e.aiVisible||!observed||
    !Number.isFinite(e.aiKnownAt)||now-e.aiKnownAt>.55||
    (Number(e.aiPhaseStationary)||0)<.95||!e.boss||e.megaBoss)return null;
 const role=((Number(e.variant)||0)%8+8)%8;
 // More mobile variants already have real short route guidance in Stage179;
 // do not override or compete with it here.
 if(![1,2,4].includes(role))return null;
 const gap=Math.hypot(observed.x-e.x,observed.z-e.z);
 if(gap<5||gap>15)return null;
 if(Number.isFinite(e.aiPhaseGoalX)&&Number.isFinite(e.aiPhaseGoalZ)&&
    now<(Number(e.aiPhaseGoalUntil)||0)&&
    Math.hypot(e.aiPhaseGoalX-e.x,e.aiPhaseGoalZ-e.z)>.46&&
    Math.hypot(observed.x-(Number(e.aiPhaseThreatX)||observed.x),
               observed.z-(Number(e.aiPhaseThreatZ)||observed.z))<2.6){
  const dx=e.aiPhaseGoalX-e.x,dz=e.aiPhaseGoalZ-e.z,d=Math.hypot(dx,dz)||1;
  return {target:{x:e.aiPhaseGoalX,z:e.aiPhaseGoalZ,feetY:e.feetY,aiMemory:true},
    heading:{dx:dx/d,dz:dz/d}};
 }
 e.aiPhaseGoalUntil=0;
 if(now<(Number(e.aiPhaseGoalRetry)||0)||
    typeof tacticalCommandBudget!=='function'||!tacticalCommandBudget(now))return null;
 e.aiPhaseGoalRetry=now+1.15;
 const ux=(observed.x-e.x)/gap,uz=(observed.z-e.z)/gap;
 const side=((Math.floor(Number(e.id)||0)%2)===0)?1:-1;
 for(const [forward,lateral] of [[-.3,2.55],[.5,2.1],[-.8,1.9]]){
  const x=e.x+ux*forward-uz*side*lateral;
  const z=e.z+uz*forward+ux*side*lateral;
  if(!tacticalCommandGoalLegal(e,x,z,observed))continue;
  e.aiPhaseGoalX=x;e.aiPhaseGoalZ=z;e.aiPhaseGoalUntil=now+2.4;
  e.aiPhaseThreatX=observed.x;e.aiPhaseThreatZ=observed.z;
  const dx=x-e.x,dz=z-e.z,d=Math.hypot(dx,dz)||1;
  return {target:{x,z,feetY:e.feetY,aiMemory:true},heading:{dx:dx/d,dz:dz/d}};
 }
 return null;
}
