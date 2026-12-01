'use strict';
// Regression of the real Stage132 false negatives on level 5: the swept sphere
// reports the touched FACE, not the projectile center. Run real 3D world AABBs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),src=n=>fs.readFileSync(path.join(root,'src',n),'utf8');
const world={Math,console,Number,Set,Map,Array,Float32Array,Int8Array,Int16Array,Int32Array,Uint8Array,
 TAU:Math.PI*2,hypot:Math.hypot,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),rand:(a,b)=>a+(b-a)*.51,
 mapSize:0,mapCells:[],mapRooms:[],mapFeatures:[],legacyResumeSector:-1,legacyResumeDivisor:18,
 glReady:true,touchOnly:false,gl:{deleteBuffer(){}},worldMesh:null,worldChunks:[],meshStats:{},
 toMesh:v=>({b:{},n:v.length/10}),box(){},quad(){},rcolor:v=>v,
 save:{settings:{quality:1,audio:false}},sound(){},burst(){},toast(){},input:{},arsenalOpened:false,navField:null,navClock:0,
 themes:Array.from({length:18},()=>({wall:[.25,.29,.32],floor:[.15,.18,.2],accent:[.2,.8,.75]})),
 enemies:{scout:{hp:100,radius:.48,speed:1,damage:5,range:10,color:[1,.5,.2],score:5}},bossNames:['boss'],robotPalette(){},game:null};
vm.createContext(world);
for(const n of ['03-height-and-collision.js','04a-static-world-solids.js','04-map-generation.js','05-world-mesh.js',
 '13-enemy-navigation-spawn.js','13a-enemy-world-navigation.js','14-combat-raycast.js','15-mission-system.js',
 '17a-phase-teleport.js'])vm.runInContext(src(n),world,{filename:n});
let checks=0,checked=0,accepted=0,declined=0,deckHits=0,level5Total=0,level5Accepted=0,wallRejects=0,headroomFailures=0,unjustified=0;
const verifyDeclines=process.env.VERIFY_DECLINES==='1';
const ok=(cond,msg)=>{assert.ok(cond,msg);checks++;};
const levels=process.env.LEVELS?.split(',').map(Number)||Array.from({length:100},(_,i)=>i+1);
for(const level of levels){
 world.glReady=true;world.buildMap(level);world.game={p:{x:world.spawnX,z:world.spawnZ,feetY:0},nodes:[],devices:[],enemies:[],mission:{},t:0};
 const decks=[];
 for(let z=3;z<world.mapSize-3;z++)for(let x=3;x<world.mapSize-3;x++){
  const y=world.deckAtCell(x,z);if(y>1.4&&world.mapCells[z]?.[x]===0)decks.push({x:x+.5,z:z+.5,y});
 }
 const cap=level===5?Math.min(200,decks.length):Math.min(12,decks.length);
 for(let i=0;i<cap;i++){
  const {x,z,y}=decks[Math.floor(decks.length*i/cap)];
  for(let a=0;a<4;a++){
   const start=a===0?{x,y:y+3,z}:a===1?{x:x-1.5,y:y+.7,z}:a===2?{x,y:y+1,z:z-1.5}:{x,y:y-.13,z:z-1.5};
   const dir=a===0?{x:0,y:-1,z:0}:a===1?{x:1,y:0,z:0}:{x:0,y:0,z:1};
   const hit=world.sweepWorldSphere(start,dir,3,.165);if(!hit)continue;
   checked++;if(level===5)level5Total++;
   const shooter={x:world.spawnX,z:world.spawnZ,feetY:0,vy:0,grounded:true,flying:false,hp:100};
   const pose=world.phaseTeleportCandidate(shooter,hit,[]);
   if(!pose){declined++;if(hit.kind==='wall')wallRejects++;else headroomFailures++;
    if(verifyDeclines){
     // Independent denser XZ/Y candidate grid: refuse neither a geometrically
     // valid nearby position nor a contiguous body-clear route by accident.
     const nx=hit.nx||0,nz=hit.nz||0,den=Math.hypot(nx,nz)||1,side=den>.15;
     let reachable=false;
     outer:for(let dx=-1.25;dx<=1.26;dx+=.125)for(let dz=-1.25;dz<=1.26;dz+=.125){
      if(dx*dx+dz*dz>1.25**2||side&&dx*nx+dz*nz<.07)continue;
      const x=hit.x+dx,z=hit.z+dz;if(world.collide(x,z,.25))continue;
      const tops=world.phaseLandingLocalSurfaces(x,z,.25,hit.y);
      const expected=hit.ny>.65&&!side?hit.y+.008:hit.ny<-.65&&!side?hit.y-1.95-.008:hit.y-1;
      const candidates=[expected,...tops.map(v=>v+.008),expected-.25,expected+.25,
        expected-.5,expected+.5,expected-1,expected+1];
      for(const feet of candidates){
       if(feet<0||feet+1.95>world.ceilingHeight()-.025||Math.abs(feet-expected)>1.35||
          feet>hit.y+.15||feet+1.95<hit.y-.15)continue;
       if(world.worldSolidBodyCollision(x,z,.25,feet,1.95))continue;
       if(!world.phaseLandingApproachClear(hit,x,z,feet,side,nx/den,nz/den))continue;
       reachable=true;break outer;
      }
     }
     if(reachable)unjustified++;
     ok(!reachable,`L${level} no independently confirmed nearby physical landing`);
    }
    continue;}
    
   accepted++;if(level===5)level5Accepted++;
   ok(Number.isFinite(pose.x)&&Number.isFinite(pose.z)&&Number.isFinite(pose.feetY),`L${level} finite pose`);
   ok(!world.collide(pose.x,pose.z,.25),`L${level} no wall penetration`);
   ok(!world.worldSolidBodyCollision(pose.x,pose.z,.25,pose.feetY,1.95),`L${level} no 3D penetration`);
   ok(Math.hypot(pose.x-hit.x,pose.z-hit.z)<1.35,`L${level} local contact`);
   ok(pose.feetY<=hit.y+.16,`L${level} not magically lifted above the impact`);
   const nx=hit.nx||0,nz=hit.nz||0;
   if(Math.hypot(nx,nz)>.15)ok((pose.x-hit.x)*nx+(pose.z-hit.z)*nz>=0,`L${level} never passes to back of struck face`);
   if(hit.kind==='bridge'&&hit.ny>.65){deckHits++;
    ok(Math.abs(pose.feetY-hit.y)<.3,`L${level} boots on struck elevated deck`);
   }
  }
 }
}
if(levels.includes(5)){
 ok(level5Total>350,'level 5 covers many elevated-contact cases');
 ok(level5Accepted/level5Total>.97,`level 5 high coverage ${level5Accepted}/${level5Total}`);
}
// If no ground/platform under the player, preserve airborne status; blockers
// occupy their real volume and cannot be overlapped by the transferred player.
world.buildMap(5);world.game={nodes:[],devices:[],enemies:[],mission:{},p:{}};
const pos={x:world.spawnX,z:world.spawnZ,feetY:0,vy:0,grounded:true,flying:false,hp:75};
const deck={x:20.5,z:20.5};
const testPoint={x:world.spawnX,y:8,z:world.spawnZ,nx:1,ny:0,nz:0,kind:'actor'};
const pre={...pos};
const blocking=[{x:testPoint.x,z:testPoint.z,feet:0,height:20,radius:50}];
ok(!world.phaseTeleportActor(pos,testPoint,blocking,false),'crowded area rejects teleport rather than telefrags');
ok(pos.x===pre.x&&pos.z===pre.z&&pos.hp===75,'a failed teleport does not move or damage shooter');
console.log(JSON.stringify({stage:133,levels:levels.length,checked,accepted,declined,deckHits,level5Total,level5Accepted,wallRejects,headroomFailures,verifiedDeclines:verifyDeclines?declined:null,unjustified,checks,pass:true}));
