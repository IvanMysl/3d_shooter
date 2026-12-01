#!/usr/bin/env python3
"""Stage210: causal ordering of impacts/radio, invalidated cover, crowd stress.
Uses Stage209's physical test arena and both real HTML bundles.
"""
import os
import browser_stage209_damage_survival as base
EXTRA=r'''
 if(caseName==='freshness'){
  setup();const b=spawn('boss',true,false,20.5,20.5),a=spawn('shooter',false,false,20.5,25.5);
  p.x=53.5;p.z=40.5;tacticalScan(b,p,g);tacticalScan(a,p,g);
  g.t=13;tacticalRemember(a,{x:30.5,z:25.5,feetY:0},13,'seen');
  g.t=14;tacticalDamageNotice(b,{kind:'shot',x:53.5,z:40.5,feetY:0,at:10},14);
  check(b.aiKnownSource==='hit','boss recorded delayed rocket');tacticalBossSignal(b,14);
  check(a.aiKnownX===30.5&&a.aiKnownAt===13&&a.aiKnownSource==='seen','old launch relayed by commander must not overwrite newer optical fix');
  results.push({case:'stale-relay',ally:[a.aiKnownX,a.aiKnownZ,a.aiKnownAt,a.aiKnownSource]});
  setup();const e=spawn('boss',true,false,20.5,20.5);p.x=53.5;p.z=40.5;tacticalScan(e,p,g);
  g.t=14;tacticalDamageNotice(e,{kind:'shot',x:53.5,z:40.5,feetY:0,at:10},14);
  tacticalRemember(e,{x:34.5,z:30.5,feetY:0},13,'commander');
  check(e.aiKnownX===34.5&&e.aiKnownAt===13,'newer observation must beat later-arriving stale projectile');
  results.push({case:'newer-relay',known:[e.aiKnownX,e.aiKnownZ,e.aiKnownAt,e.aiKnownSource]});
  setup();const c=spawn('boss',true,false,20.5,20.5),d=spawn('shooter',false,false,20.5,25.5);
  p.x=53.5;p.z=40.5;tacticalScan(c,p,g);tacticalScan(d,p,g);
  g.t=14;tacticalDamageNotice(c,{kind:'shot',x:53.5,z:40.5,feetY:0,at:10},14);tacticalBossSignal(c,14);
  check(d.aiKnownX===53.5&&d.aiKnownAt===14,'delayed impact still informs ally without newer knowledge');
  g.t=14.1;tacticalDamageNotice(d,{kind:'shot',x:44.5,z:40.5,feetY:0,at:12},14.1);
  check(d.aiKnownX===44.5,'later launch must beat relayed stale launch');
  results.push({case:'relay-chain',known:[d.aiKnownX,d.aiKnownAt,d.aiKnownSource]});
 }
 if(caseName==='shelter'){
  setup();const e=spawn('shooter',false,false,20.5,20.5);p.x=28.5;p.z=20.5;
  registerWorldSolid(22,0,21.3,22.5,4,24.5);e.attack=999;
  hurtEnemy(e,e.maxhp*.85,{penetration:1,source:{kind:'shot',x:p.x,z:p.z,feetY:0,at:g.t}});
  let held=false;
  for(let i=0;i<175;i++){tick(1/60);if(e.aiResponseShelter&&Math.hypot(e.aiResponseGoalX-e.x,e.aiResponseGoalZ-e.z)<=.28){held=true;break;}}
  check(held,'reached cover before expiry');
  if(held){resetWorldSolids();g.t+=.1;tacticalScan(e,p,g);
   const was=[e.aiResponseGoalX,e.aiResponseGoalZ];const result=tacticalDamageResponse(e,g.t);
   check(!e.aiResponseShelter,'lost physical cover must not stay labelled safe');
   check(!result||result.heading.cityStep>0,'must not wait motionless in exposed stale shelter');
   results.push({case:'removed-cover',was,goal:[e.aiResponseGoalX,e.aiResponseGoalZ],shelter:e.aiResponseShelter,step:result?.heading.cityStep});}
 }
 if(caseName==='mass'){
  for(const fps of [30,60,120]){
   setup();p.x=39.5;p.z=24.5;p.feetY=0;
   const types=['scout','shooter','brute','sniper','medic','warden','artillery','drone'];
   const group=[];
   for(let k=0;k<24;k++){
    const type=types[k%types.length],x=16.5+Math.floor(k/6)*4.8,z=12.5+(k%6)*4.6;
    const e=spawn(type,false,k%3===0,x,z,type==='drone'?3:0);
    check(!!e,'mass actor spawned '+k);if(!e)continue;
    hurtEnemy(e,e.maxhp*(k%2?.70:.85),{penetration:1,source:{kind:'shot',x:p.x,z:p.z,feetY:0,at:g.t}});group.push(e);
   }
   const served=new Set(),combat=new Set();let maxSearch=0,maxDefending=0;
   for(let i=0;i<fps*10;i++){
    tick(1/fps);const budget=tacticalResponseBudgets.get(g);
    if(budget){maxSearch=Math.max(maxSearch,budget.count);check(budget.count<=2,'bounded mass search');}
    let active=0;
    for(const e of group){
     check(legal(e),'mass physical hull '+fps+' '+i+' '+e.id);
     check([e.x,e.z,e.feetY,e.hp,e.attack].every(Number.isFinite),'mass finite');
     if(e.aiResponseMode==='survival'){served.add(e.id);active++;}else if(served.has(e.id))combat.add(e.id);
    }
    maxDefending=Math.max(maxDefending,active);
    for(let a=0;a<group.length;a++)for(let b=a+1;b<group.length;b++){
     const e=group[a],f=group[b],gap=enemyCrowdRadius(e)+enemyCrowdRadius(f)-.006;
     check(e.feetY+enemyBodyHeight(e)<=f.feetY+.004||f.feetY+enemyBodyHeight(f)<=e.feetY+.004||Math.hypot(e.x-f.x,e.z-f.z)>=gap-1e-7,'mass pair '+fps+' '+i+' '+e.id+' '+f.id);
    }
   }
   check(group.length===24,'all 24 spawned');check(served.size===24,'all wounded actors found real defence goals');check(combat.size===24,'all defending actors returned to combat');
   results.push({case:'mass',fps,actors:group.length,served:served.size,combat:combat.size,maxSearch,maxDefending});
  }
 }
 if(caseName==='distant-species'){
  for(const type of Object.keys(enemies))for(const elite of [false,true])for(const blocked of [false,true]){
   setup();p.x=53.5;p.z=20.5;p.damage=.05;
   if(blocked)registerWorldSolid(32,0,0,32.8,.65,64);
   const air=!!enemies[type].airborne||['drone','skyhunter','skyguard','stormray'].includes(type);
   const e=spawn(type,false,elite,12.5,20.5,air?3:0);
   check(!!e&&e.type===type,'distant actual species '+type);if(!e)continue;
   tacticalScan(e,p,g);check(!e.aiVisible,'outside own vision '+type);
   const hit=fireRail(e);check(hit>0,'actual long shot '+type+' '+elite+' '+blocked);
   let moved=0;
   for(let i=0;i<120;i++){
    if(i===40||i===80)fireRail(e);
    const old=[e.x,e.z,e.feetY],sense=e.aiNextSense;tick(1/30);moved+=Math.hypot(e.x-old[0],e.z-old[1],e.feetY-old[2]);
    check(legal(e),'distant species legal hull '+type);
    // Fast chargers can legitimately ENTER their viewing range during 4 seconds.
    check(e.aiNextSense===sense||!e.aiVisible||Math.hypot(p.x-old[0],p.z-old[1])<=(air?29:TACTICAL_VISION_RANGE)+1e-8,'distant species no vision cheat '+type);
   }
   check(moved>.2,'distant species reacts '+type+' '+elite+' '+blocked+' moved '+moved);
   results.push({case:'distant-species',type,elite,blocked,hit,moved});
  }
 }
 if(caseName==='legacy'){
  setup();const e=spawn('boss',true,false,20.5,20.5);p.x=53.5;p.z=40.5;tacticalScan(e,p,g);
  g.t=14;tacticalDamageNotice(e,{kind:'shot',x:53.5,z:40.5,feetY:0,at:10},14);
  const serialized=JSON.parse(JSON.stringify(e));
  check(tacticalObservationTime(serialized)===10,'serialized launch time retained');
  delete serialized.aiKnownEvidenceAt;
  check(tacticalObservationTime(serialized)===10,'Stage209 hit checkpoint compatibility');
  tacticalRemember(serialized,{x:34.5,z:30.5,feetY:0},13,'commander');
  check(serialized.aiKnownX===34.5&&tacticalObservationTime(serialized)===13,'legacy hit accepts newer observation');
  const later=JSON.parse(JSON.stringify(serialized));
  tacticalDamageNotice(later,{kind:'shot',x:53.5,z:40.5,feetY:0,at:12},15);
  check(later.aiKnownX===34.5&&tacticalObservationTime(later)===13,'serialized evidence rejects older incoming shot');
 }

'''
base.HOOK=base.HOOK.replace(' return {build:GAME_BUILD,caseName,checks,failures,results};',EXTRA+'\n return {build:GAME_BUILD,caseName,checks,failures,results};')
if __name__=='__main__':
 os.environ.setdefault('CASES','freshness,shelter,legacy,mass,distant-species')
 base.main()
