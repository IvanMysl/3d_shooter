'use strict';
// Draft pure performance formula, not wired to live game in this checkpoint.
// D0 and T0 are the largest damage/time values which still pay the full bonus.
// At 3*D0 or 3*T0 the corresponding bonus reaches zero. Smoothstep avoids
// a cliff immediately above the allowance; the victory share never decreases.
function stage214BonusFactor(value,allowance){
 if(!Number.isFinite(value)||value<0||!Number.isFinite(allowance)||allowance<=0)return 0;
 const x=Math.max(0,Math.min(1,(value/allowance-1)/2));
 return 1-x*x*(3-2*x);
}
function stage214WeightedDamage(hpLoss,barrierLoss,suitAbsorption){
 if(![hpLoss,barrierLoss,suitAbsorption].every(v=>Number.isFinite(v)&&v>=0))throw new RangeError('invalid damage components');
 // Measure absorbed impact, not the wear multiplier of an owned suit.
 return hpLoss+.45*barrierLoss+.30*suitAbsorption;
}
function stage214Reward(config,damage,time){
 const {maxCredits:N,damageAllowance:D0,timeAllowance:T0}=config;
 if(!Number.isSafeInteger(N)||N<0||!Number.isFinite(D0)||D0<=0||!Number.isFinite(T0)||T0<=0)throw new RangeError('invalid level configuration');
 // Integer partitions sum exactly to N; all bonuses are integer floors.
 const victory=Math.floor(N*.5),damageMax=Math.floor(N*.3),timeMax=N-victory-damageMax;
 const damageBonus=Math.floor(damageMax*stage214BonusFactor(damage,D0)+1e-9);
 const timeBonus=Math.floor(timeMax*stage214BonusFactor(time,T0)+1e-9);
 return {maxCredits:N,victory,damageMax,timeMax,damageBonus,timeBonus,total:victory+damageBonus+timeBonus};
}
module.exports={stage214BonusFactor,stage214WeightedDamage,stage214Reward};
