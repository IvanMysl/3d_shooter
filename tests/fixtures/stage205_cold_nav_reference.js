// Frozen Stage205 reference functions for Stage206 differential tests.
function stage205_worldActorMovePlan(x,z,r,feet,grounded,strictDrop=false){
 if(collide(x,z,r))return null;
 const terrain=worldTerrainFootprint(x,z,r);
 if(!grounded)return terrain>feet+.004?null:{feet,grounded:false};
 let ground=worldActorGround(x,z,r,feet);
 // Stage111: a grounded walker may descend a real short step onto a lower
 // suspended deck or steel surface. The resting-contact tolerance (.045m)
 // is NOT the maximum legal descent. Keep airborne movement unchanged.
 if(ground<feet-.004){
  const lower=feet-.24501;
  const plate=worldDeckFeetBarrier(x,z,r,feet,lower);
  const steel=typeof worldSolidFeetBarrier==='function'?worldSolidFeetBarrier(x,z,r,feet,lower):null;
  if(plate!==null)ground=Math.max(ground,plate);
  if(steel!==null)ground=Math.max(ground,steel);
 }
 const step=worldDeckStepSupport(x,z,r,feet);
 const metal=typeof worldSolidStepSupport==='function'?worldSolidStepSupport(x,z,r,feet):null;
 const support=Math.max(ground,step===null?ground:step,metal===null?ground:metal);
 const delta=support-feet;
 if(delta>.24501||strictDrop&&delta<-.24501)return null;
 return delta<-.24501?{feet,grounded:false}:{feet:support,grounded:true};
}
function stage205_navPhysicalEdge(x,z,X,Z,profile,base=null){
 if(x<1||z<1||X<1||Z<1||x>=mapSize-1||z>=mapSize-1||X>=mapSize-1||Z>=mapSize-1||
    Math.abs(X-x)+Math.abs(Z-z)!==1||mapCells[z]?.[x]!==0||mapCells[Z]?.[X]!==0)return false;
 const r=profile.radius,h=profile.height,ax=Math.min(x,X)+.5,az=Math.min(z,Z)+.5;
 const alongX=x!==X,along=alongX?ax:az,across=alongX?az:ax;
 const sx=alongX?1:0,sz=alongX?0:1,events=[0,1],seen=new Set();
 const add=(b,epsilon=1e-7)=>{
  const lo=alongX?b[0]:b[2],hi=alongX?b[3]:b[5];
  const crossLo=alongX?b[2]:b[0],crossHi=alongX?b[5]:b[3];
  const d=Math.max(crossLo-across,0,across-crossHi),q=r*r-epsilon-d*d;
  if(q<=0)return false;
  const reach=Math.sqrt(q),enter=lo-reach-along,leave=hi+reach-along;
  if(leave<=0||enter>=1)return false;
  if(enter>0)events.push(enter);if(leave<1)events.push(leave);return true;
 };
 // Broadphase is the swept circle's bounding rectangle, not the entire map.
 // Include height/deck tiles and local active equipment in both renderers.
 let complex=false;
 let flat=null;
 for(let j=Math.max(0,Math.floor(az-r));j<=Math.min(mapSize-1,Math.floor(az+sz+r));j++)
 for(let i=Math.max(0,Math.floor(ax-r));i<=Math.min(mapSize-1,Math.floor(ax+sx+r));i++){
  const ground=floorHeightAtCell(i,j),deck=deckAtCell(i,j),wall=mapCells[j]?.[i]!==0;
  if(flat===null)flat=ground;
  if(wall||deck>0||ground!==flat){if(add([i,0,j,i+1,0,j+1],wall?1e-9:1e-7))complex=true;}
  // In case the first tile was higher than a later tile, include all terrain
  // contacts, not only cells whose height differs from the first one.
  if(ground>0)add([i,0,j,i+1,0,j+1]);
  for(const list of [worldSolidCount?worldSolidGrid[j*mapSize+i]:null,worldEquipmentCell(i,j)]){
   if(!list)continue;
   for(const solid of list){if(seen.has(solid)||!worldEquipmentActive(solid))continue;
    seen.add(solid);if(add(solid.box))complex=true;
   }
  }
 }
 if(!complex&&base===null)return true;
 const a=navStandingFeet(ax,az,profile,base),b=navStandingFeet(ax+sx,az+sz,profile,base);
 if(a===null||b===null)return false;
 // No local solids, wall, deck or changing terrain: the entire corridor is
 // constant height. This matters for the large Canvas mission flood fills.
 if(!complex)return Math.abs(a-b)<.00001;
 events.sort((a,b)=>a-b);
 const probes=[0];
 for(let i=1;i<events.length;i++){
  const previous=events[i-1],next=events[i];
  if(next-previous>1e-10){probes.push((previous+next)/2,next);}
 }
 // Both directions must be possible from the canonical node support. This
 // is deliberately conservative for stairs that need several stacked lifts.
 const walk=(from,to,reverse)=>{
  let feet=from;
  for(let i=0;i<probes.length;i++){
   const t=probes[reverse?probes.length-1-i:i];
   const px=ax+sx*t,pz=az+sz*t;
   const pose=worldActorMovePlan(px,pz,r,feet,true,true);
   if(!pose||worldSolidBodyCollision(px,pz,r,pose.feet,h))return false;
   feet=pose.feet;
  }
  return Math.abs(feet-to)<.00001;
 };
 return walk(a,b,false)&&walk(b,a,true);
}
function stage205_enemyNavTile(x,z){
 if(x<1||z<1||x>=mapSize-1||z>=mapSize-1||mapCells[z]?.[x]!==0)return false;
 const equipment=worldEquipmentGrid(),destroyed=Number(game?.nodesDestroyed)||0;
 if(!enemyNavMask||!enemyNavEdges||enemyNavMaskDestroyed!==destroyed||enemyNavMask.length!==mapSize*mapSize||
     enemyNavMaskWorld!==worldSolidGrid||enemyNavMaskWorldCount!==worldSolidCount||
     enemyNavMaskHeights!==heightCells||enemyNavMaskDecks!==deckCells||enemyNavMaskGL!==glReady||enemyNavMaskGame!==game||
     enemyNavMaskMap!==mapCells||enemyNavMaskEquipment!==equipment){
  enemyNavMask=new Int8Array(mapSize*mapSize);enemyNavEdges=new Int8Array(mapSize*mapSize*4);
  enemyNavMaskWorld=worldSolidGrid;enemyNavMaskMap=mapCells;enemyNavMaskEquipment=equipment;
  enemyNavMaskDestroyed=destroyed;enemyNavMaskWorldCount=worldSolidCount;
  enemyNavMaskHeights=heightCells;enemyNavMaskDecks=deckCells;enemyNavMaskGL=glReady;enemyNavMaskGame=game;
 }
 const index=z*mapSize+x;
 if(enemyNavMask[index]===0)enemyNavMask[index]=navStandingFeet(x+.5,z+.5,groundStandardProfile)===null?-1:1;
 return enemyNavMask[index]>0;
}
function stage205_rebuildNavigation(reuse=false){
  if(!game)return;
  const sz=mapSize,px=clamp(Math.floor(game.p.x),0,sz-1),pz=clamp(Math.floor(game.p.z),0,sz-1);
  if(reuse&&navFieldCurrent()&&navFieldStamps.get(game).px===px&&navFieldStamps.get(game).pz===pz){
   navClock=.65;return;
  }
  const val=new Int16Array(sz*sz);val.fill(32767);
  const qx=new Int16Array(sz*sz),qz=new Int16Array(sz*sz);
  let head=0,tail=0;val[pz*sz+px]=0;qx[tail]=px;qz[tail++]=pz;
  while(head<tail){const x=qx[head],z=qz[head++],d=val[z*sz+x]+1;
    for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){
      const X=x+dx,Z=z+dz;
      if(X<1||Z<1||X>=sz-1||Z>=sz-1||mapCells[Z][X])continue;
      // A visited cell at equal or lower cost cannot improve this BFS.
      // Check its distance BEFORE the expensive cached geometry query.
      const ix=Z*sz+X;if(d>=val[ix]||!enemyNavEdge(x,z,X,Z))continue;
      val[ix]=d;qx[tail]=X;qz[tail++]=Z;
    }
  }
  navField=val;navClock=.65;navFieldDestroyed=Number(game?.nodesDestroyed)||0;
  navFieldWorldCount=worldSolidCount;navFieldEquipment=worldEquipmentGrid();
  navFieldMap=mapCells;navFieldHeights=heightCells;navFieldWorld=worldSolidGrid;
  navFieldStamps.set(game,{field:val,size:sz,px,pz,decks:deckCells,gl:glReady});
}
