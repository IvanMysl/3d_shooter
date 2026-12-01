'use strict';
// Phase B candidate pure transaction. No writes to a live save or localStorage.
// Integrator must commit this record + credits + campaign progression +
// checkpoint together, and must not expose a second payout path.
const {stage214Reward}=require('./stage214_reward_formula.cjs');
const VERSION=1, RECOVERY_MAX=.12, RECOVERY_START=.25;
const integer=(v,max)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?Math.min(v,max):0;
function normalizeRewardRecord(record,config,legacyCompleted=false){
 const N=config.maxCredits;if(!Number.isSafeInteger(N)||N<=0)throw new RangeError('bad N');
 if(record?.version!==VERSION){return {version:VERSION,credited:legacyCompleted?Math.floor(N*.5):0,bestWin:0,bestRecovery:0,legacyFloor:!!legacyCompleted};}
 const bestWin=integer(record.bestWin,N),bestRecovery=integer(record.bestRecovery,Math.floor(N*RECOVERY_MAX));
 const legacyFloor=record.legacyFloor===true;
 const credited=Math.max(integer(record.credited,N),bestWin,bestRecovery,legacyFloor?Math.floor(N*.5):0);
 return {version:VERSION,credited,bestWin,bestRecovery,legacyFloor};
}
function stage214Settlement(config,record,event,legacyCompleted=false){
 const previous=normalizeRewardRecord(record,config,legacyCompleted),next={...previous};
 const N=config.maxCredits;let breakdown=null,entitlement=0;
 if(event?.kind==='victory'){
  // Legacy checkpoint without damage evidence earns no unverified damage bonus.
  // A fresh replay has full normal eligibility. Known time is retained.
  breakdown=stage214Reward(config,event.damage,event.time);
  if(event.damageKnown===false){breakdown={...breakdown,damageBonus:0,total:breakdown.victory+breakdown.timeBonus};}
  if(event.timeKnown===false){breakdown={...breakdown,timeBonus:0,total:breakdown.victory+breakdown.damageBonus};}
  entitlement=breakdown.total;next.bestWin=Math.max(next.bestWin,entitlement);
 }else if(event?.kind==='defeat'){
  if(!Number.isFinite(event.progress)||event.progress<0||event.progress>1)throw new RangeError('bad mission progress');
  // Progress of required objectives, not score, kills from another level or
  // unlimited reinforcements. Highest recovery entitlement only, no repeated farm.
  const x=Math.max(0,(event.progress-RECOVERY_START)/(1-RECOVERY_START));
  entitlement=Math.floor(Math.floor(N*RECOVERY_MAX)*x);
  next.bestRecovery=Math.max(next.bestRecovery,entitlement);
 }else throw new RangeError('unknown settlement kind');
 next.credited=Math.max(next.credited,entitlement);
 return {record:next,entitlement,delta:next.credited-previous.credited,previouslyCredited:previous.credited,breakdown};
}
module.exports={normalizeRewardRecord,stage214Settlement,VERSION,RECOVERY_MAX,RECOVERY_START};
