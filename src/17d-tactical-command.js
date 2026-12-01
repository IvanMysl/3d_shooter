// STAGE179 — observed-state commander tactics and physically validated fireteam flanks.
// No new projectiles, damage, spawning, navigation shortcuts or invisible target tracking.
// Command decisions are deterministic and rate-limited, and never bypass enemyMove.
const TACTICAL_COMMAND_CAP=2;
let tacticalCommandScene=null,tacticalCommandHalfSecond=-1,tacticalCommandCount=0;
function tacticalCommandBudget(now){
 if(tacticalCommandScene!==game){tacticalCommandScene=game;tacticalCommandHalfSecond=-1;tacticalCommandCount=0;}
 const bucket=Math.floor(now*2);
 if(bucket!==tacticalCommandHalfSecond){tacticalCommandHalfSecond=bucket;tacticalCommandCount=0;}
 if(tacticalCommandCount>=TACTICAL_COMMAND_CAP)return false;
 tacticalCommandCount++;return true;
}
function tacticalCommandGoalLegal(e,x,z,threat){
 if(!Number.isFinite(x)||!Number.isFinite(z)||!tacticalPositionOK(e,x,z))return false;
 const goal={x,z,feetY:e.feetY};
 if(!enemyDirectRoute(e,goal))return false;
 // Two actors cannot book the same lane. Check both current positions and
 // reserved tactical destinations; avoid crowding near corners and stairs.
 return !game.enemies.some(a=>a!==e&&!a.dead&&
  Math.abs((a.feetY||0)-(e.feetY||0))<1.4&&
  (Math.hypot(a.x-x,a.z-z)<Math.max(1.05,Number(e.radius||.48)+Number(a.radius||.48))||
   Number.isFinite(a.aiGoalX)&&Number.isFinite(a.aiGoalZ)&&
    Math.hypot(a.aiGoalX-x,a.aiGoalZ-z)<1.4));
}
// Stage178 assigns local anchor / left / right. Stage179 makes the resulting
// flank an actually reserved, reachable position instead of a blind offset.
function tacticalCommandFlank(e,known,lane,now){
 if(!e?.aiVisible||!known||!lane||e.boss||e.airborne||e.buildingGuard||
    e.guardPostId||e.bossCoreGuard||tacticalMedicNeedsSupport(e))return null;
 const peers=game.enemies.filter(a=>a!==e&&!a.dead&&!a.boss&&!a.airborne&&
  a.aiEnabled&&tacticalTarget(a,now)&&
  Math.abs((a.feetY||0)-(e.feetY||0))<1.5&&
  Math.hypot(a.x-e.x,a.z-e.z)<8.5&&
  Math.hypot(a.aiKnownX-known.x,a.aiKnownZ-known.z)<3.5);
 if(!peers.length)return null;
 const vx=known.x-e.x,vz=known.z-e.z,dist=Math.hypot(vx,vz);
 if(dist<4||dist>18)return null;
 const ux=vx/dist,uz=vz/dist;
 // Keep each candidate close to this robot and on its actual deck. Never
 // route through a wall to take a nominally ideal flank.
 for(const [fwd,side] of [[1.35,2.65],[.55,3.2],[2.0,1.8],[.2,2.1]]){
  const x=e.x+ux*fwd-uz*side*lane;
  const z=e.z+uz*fwd+ux*side*lane;
  if(tacticalCommandGoalLegal(e,x,z,known))return {x,z};
 }
 return null;
}
const TACTICAL_BOSS_MODES=Object.freeze([
 'hunter','barrage','hive','interceptor','bulwark','flanker','gravity','archon'
]);
function tacticalBossStyle(e){
 return TACTICAL_BOSS_MODES[((Number(e.variant)||0)%8+8)%8];
}
// Bosses take a small number of physically checked, short lateral reposition
// steps. Their existing pathfinder and collision-controlled enemyMove stay in
// charge; a failed route leaves the original boss behaviour unchanged.
function tacticalBossGuidance(e,observed,now){
 if(!e?.boss||e.megaBoss||e.airborne||e.dead||!e.aiEnabled)return null;
 const memory=tacticalTarget(e,now);
 if(!memory||!observed||!Number.isFinite(observed.x)||!Number.isFinite(observed.z))return null;
 if(!e.aiVisible){e.aiBossGoalUntil=0;return null;}
 const gap=Math.hypot(observed.x-e.x,observed.z-e.z);
 const role=tacticalBossStyle(e);
 const retreat=(role==='interceptor'||role==='barrage'||role==='archon')&&gap<6.5;
 const flank=['hunter','interceptor','flanker','archon','gravity'].includes(role)&&gap>=5&&gap<=17;
 if(!retreat&&!flank){e.aiBossGoalUntil=0;return null;}
 const oldGoal=Number.isFinite(e.aiBossGoalX)&&Number.isFinite(e.aiBossGoalZ)&&
  now<(Number(e.aiBossGoalUntil)||0)&&
  Math.hypot(memory.x-(Number(e.aiBossThreatX)||memory.x),
             memory.z-(Number(e.aiBossThreatZ)||memory.z))<3.0&&
  Math.hypot(e.aiBossGoalX-e.x,e.aiBossGoalZ-e.z)>.50;
 if(oldGoal){
  const dx=e.aiBossGoalX-e.x,dz=e.aiBossGoalZ-e.z,d=Math.hypot(dx,dz)||1;
  return {target:{x:e.aiBossGoalX,z:e.aiBossGoalZ,feetY:e.feetY,aiMemory:true},
    heading:{dx:dx/d,dz:dz/d}};
 }
 e.aiBossGoalUntil=0;
 if(!tacticalCommandBudget(now))return null;
 const ux=(observed.x-e.x)/(gap||1),uz=(observed.z-e.z)/(gap||1);
 const direction=((Number(e.bossSkin)||Number(e.id)||0)%2===0)?1:-1;
 const steps=retreat?[[2.5,1.4],[1.8,-1.8]]:
   [[.75,2.75],[1.4,3.1],[.35,2.0]];
 for(const [forward,lateral] of steps){
  const x=e.x+(retreat?-ux*forward:ux*forward)-uz*direction*lateral;
  const z=e.z+(retreat?-uz*forward:uz*forward)+ux*direction*lateral;
  if(!tacticalCommandGoalLegal(e,x,z,memory))continue;
  e.aiBossGoalX=x;e.aiBossGoalZ=z;e.aiBossGoalUntil=now+2.35;
  e.aiBossThreatX=memory.x;e.aiBossThreatZ=memory.z;
  e.aiBossTactic=retreat?'reposition':'lateral';
  const dx=x-e.x,dz=z-e.z,d=Math.hypot(dx,dz)||1;
  return {target:{x,z,feetY:e.feetY,aiMemory:true},heading:{dx:dx/d,dz:dz/d}};
 }
 e.aiBossTactic='hold';return null;
}
// Situational selection is deliberately restricted to each original boss
// variant's existing attack repertoire. No faster cooldowns or stronger hits.
function tacticalBossAttack(e,target,basePattern){
 if(!e?.boss||e.megaBoss||!e.aiVisible||!target)return basePattern;
 const style=tacticalBossStyle(e);
 const dz=Math.abs((Number(target.feetY)||0)-(Number(e.feetY)||0));
 const range=Math.hypot(target.x-e.x,target.z-e.z);
 const high=dz>3.2,close=range<5.1;
 switch(style){
 case 'hunter':return high?4:close?1:basePattern; // radial / direct
 case 'barrage':return high?6:close?2:basePattern; // darts / bomb
 case 'hive':return 2; // retain unique medical/hive bolt
 case 'interceptor':return close?5:high?7:basePattern;
 case 'bulwark':return high?6:close?2:basePattern;
 case 'flanker':return 3; // original ring attack only
 case 'gravity':return high?6:close?1:basePattern;
 case 'archon':return high?6:close?1:basePattern;
 default:return basePattern;
 }
}
// Share ONLY an observation from the commander's own memory, including its
// ORIGINAL timestamp. Never publish the live player position or wake dormant
// garrison posts on the far side of the arena.
function tacticalBossSignal(e,now){
 if(!e?.boss||e.megaBoss||e.dead||!e.aiEnabled||(!e.aiVisible&&e.aiKnownSource!=='hit')||
    now<(Number(e.aiNextBossSignal)||0))return 0;
 const known=tacticalTarget(e,now);
 const maxAge=e.aiVisible?.55:2.5;
 if(!known||now-(Number(e.aiKnownAt)||0)>maxAge)return 0;
 e.aiNextBossSignal=now+1.7+((Number(e.id)||0)%3)*.11;
 let relayed=0;
 for(const a of game.enemies){
  if(a===e||a.dead||a.boss||a.buildingGuard&&!a.guardAwake||
     a.guardPostId&&!a.guardAwake||Math.abs((a.feetY||0)-(e.feetY||0))>4||
     Math.hypot(a.x-e.x,a.z-e.z)>10.5)continue;
  if(tacticalObservationTime(a)>=tacticalObservationTime(e))continue;
  if(tacticalRemember(a,known,e.aiKnownAt,'commander',tacticalObservationTime(e))&&++relayed>=4)break;
 }
 return relayed;
}
