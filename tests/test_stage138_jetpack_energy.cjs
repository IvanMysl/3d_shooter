'use strict';
// Regression: pack energy is exact per second, independent of frame rate,
// regeneration or the special campaign/PvP rules.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..');
const loadout=fs.readFileSync(path.join(ROOT,'src/12a-loadout-economy.js'),'utf8');
const vertical=fs.readFileSync(path.join(ROOT,'src/03-height-and-collision.js'),'utf8');
const catalog=loadout.slice(loadout.indexOf('const JETPACK_CATALOG='),loadout.indexOf('const FLIGHT_MOD_MAX_LEVEL='));
const fuel=vertical.slice(vertical.indexOf('function jetpackFuelBlocked('),vertical.indexOf('function setJetpackHover('));
const ctx=vm.createContext({Math,Number});
vm.runInContext(catalog+'\n'+fuel+'\nglobalThis.api={catalog:JETPACK_CATALOG,consume:jetpackConsume,blocked:jetpackFuelBlocked,restart:JETPACK_RESTART_FUEL};',ctx);
const {catalog:models,consume,blocked,restart}=ctx.api;
let checks=0;
function near(actual,wanted,where,eps=1e-9){assert.ok(Math.abs(actual-wanted)<eps,`${where}: ${actual} !== ${wanted}`);checks++}
function ok(condition,where){assert.ok(condition,where);checks++}
near(models[0].drain,9.6,'ordinary drain');near(models[1].drain,3.2,'improved drain');
near(models[2].drain,16/15,'gravity drain');near(models[0].drain/models[1].drain,3,'ratio 1:2');
near(models[1].drain/models[2].drain,3,'ratio 2:3');
ok(models.every(v=>v.price<6900),'all packs cost less than flying armor');
near(restart,18,'restart threshold');
for(const fps of [15,24,30,60,90,120,240]){
 for(let kind=0;kind<3;kind++){
  const delta=1/fps,duration=10,iterations=fps*duration;
  for(const regen of [0,16,35]){
   const p={jetpackType:kind,jetpackLocked:false,energy:100,maxEnergy:100,jetpackRegenApplied:0,flying:kind===2};
   for(let j=0;j<iterations;j++){
    const applied=Math.min(p.maxEnergy-p.energy,regen*delta);
    p.energy+=applied;p.jetpackRegenApplied=applied;
    ok(consume(p,delta)===true,`kind${kind} fps${fps} frame${j}: works`);
    ok(!p.jetpackLocked,`kind${kind} fps${fps} frame${j}: not locked`);
   }
   near(p.energy,100-models[kind].drain*duration,`kind${kind} fps${fps} regen${regen} energy after 10s`,1e-7);
   near(p.jetpackRegenApplied,0,`kind${kind} fps${fps} regen${regen} regen cancelled`);
  }
 }
}
for(let kind=0;kind<3;kind++){
 const p={jetpackType:kind,jetpackLocked:false,energy:models[kind].drain/2,maxEnergy:100,jetpackRegenApplied:0,flying:kind===2};
 ok(consume(p,1)===true,`kind${kind}: final paid frame`);
 near(p.energy,0,`kind${kind}: exactly zero after overspend`);
 ok(p.jetpackLocked===true,`kind${kind}: locked at zero`);
 ok(p.flying===false,`kind${kind}: flight switched off`);
 p.energy=17.999;ok(blocked(p),`kind${kind}: stays locked below 18`);
 p.energy=18;ok(!blocked(p),`kind${kind}: unlocks at 18`);
 near(p.energy,18,`kind${kind}: unlock does not consume energy`);
}
console.log(`Stage138 jetpack energy: ${checks} PASS`);
