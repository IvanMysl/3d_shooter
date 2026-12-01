
function drawEnvironmentDetails(g,tt){
  // Small animated holograms: intentionally few draw calls on mobile.
  const reduced=save.settings.quality===0;
  const features=reduced?mapFeatures.filter(f=>f.kind===3):mapFeatures;
  for(const f of features){
    if(distance(g.p,f)>18)continue;
    const height=f.kind===3?3.65:2.85;
    const sz=f.kind===3?.65:.38;
    const t=g.t*1.2+f.phase;
    draw(geom.ring,f.x,height,f.z,sz,sz,sz,t,tt.accent,.7,Math.PI*.34);
    if(!reduced)draw(geom.octa,f.x,height+.14+Math.sin(t*1.7)*.15,f.z,.18,.34,.18,-t*1.5,tt.accent,1.55);
  }
}
function drawRouteBeacons(g,tt){
 if(!g.portalReady || save.settings.quality===0)return;
 const path=portalRoute(g.p,28);
 // Six modest 3D markers along reachable paths; unlike direct wall-through arrows.
 for(let i=3;i<path.length;i+=4){
  const pt=path[i],d=hypot(pt.x-g.p.x,pt.z-g.p.z);
  if(d<3||d>21||isWall(pt.x,pt.z))continue;
  const bob=.22+Math.sin(g.t*3+i)*.05;
  draw(geom.ring,pt.x,bob,pt.z,.33,.045,.33,g.t*.36,tt.accent,.62);
  draw(geom.octa,pt.x,bob+.30,pt.z,.08,.23,.08,g.t*.7,tt.accent,.7);
 }
}
// A visual accessory is part of the robot, not a fixed prop on y=0.
// The current feetY is authoritative on raised decks, bridges and flying
// transitions. Legacy saves lacking it use the normal floor-height fallback.
function enemyVisualFloor(e){
 return Number.isFinite(e.feetY)?e.feetY:floorHeight(e.x,e.z);
}
function enemyVisualYaw(e,p){
 return Number.isFinite(e.robotYaw)?e.robotYaw:Math.atan2(p.x-e.x,p.z-e.z);
}
function drawEnemyVanguard(e,g,p){
  // Stage170: these armor/leg ornaments used literal world y=.1..1.67
  // even for a live robot whose feetY was on an elevated platform. They
  // appeared as free-floating limbs several meters BELOW the actual robot.
  if(e.megaBoss||e.airborne||save.settings.quality===0||e.dead)return;
  const d=hypot(e.x-p.x,e.z-p.z);if(d>15)return;
  const s=e.radius,tt=g.t*3.3+e.id,bob=Math.sin(tt)*.06;
  const metal=[.22,.28,.33],black=[.052,.069,.075],silver=[.49,.57,.61];
  const warning=e.elite?[1,.64,.26]:e.color;
  // A single position & yaw basis is shared by the body and ALL auxiliary
  // parts. Rotating only the geometry, not its translation, previously put
  // shoulder modules on the wrong side when the robot turned.
  const yaw=enemyVisualYaw(e,p),ss=Math.sin(yaw),cc=Math.cos(yaw);
  const floor=enemyVisualFloor(e);
  const at=(x,y,z)=>[e.x+x*cc+z*ss,floor+y,e.z-x*ss+z*cc];
  for(const side of [-1,1]){
    const rx=side*s*.68;
    draw(geom.orb,...at(rx,.98+bob,0),s*.22,s*.24,s*.26,tt*.12,metal,.02);
    draw(geom.bevel,...at(rx+side*s*.14,1.06+bob,0),s*.32,s*.17,s*.34,yaw,metal,.015);
    draw(geom.cube,...at(rx+side*s*.17,.89+bob,s*.26),s*.17,s*.055,s*.15,yaw,warning,.42);
    if(!e.boss){
      const phase=Math.sin(tt+side*2.3)*.12;
      draw(geom.pylon,...at(rx+side*s*.12,.41+phase,0),s*.19,s*.39,s*.25,yaw,black,.015);
      draw(geom.bevel,...at(rx+side*s*.12,.18+phase,s*.14),s*.31,s*.09,s*.4,yaw,silver,.01);
    }
  }
  if(!e.boss){
    draw(geom.bevel,...at(0,1.49+bob,0),s*.58,s*.12,s*.48,yaw,metal,.03);
    draw(geom.cube,...at(0,1.51+bob,s*.18),s*.38,s*.065,s*.11,yaw,warning,.3);
  }else{
    draw(geom.ring,...at(0,1.67+bob,0),s*1.56,s*1.56,s*1.56,g.t*.42,warning,.46);
  }
}
