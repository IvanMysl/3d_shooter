
// A central safe hub, linked combat chambers and alternative routes. Every
// generated room is reachable; decorative objects never obstruct collision cells.
// MEGAWORLD: seeded sectors, five spatial blueprints, navigable halls and routes.
// V65: eight DIFFERENT connected ground-level tactical annexes. Every opened
// tile goes into the same collision grid as the rest of the arena. These plans
// ONLY REMOVE pre-existing maze walls, so they never sever an old route.
// V66: each annex also acquires a ground-accessible 1.32m elevated route.
// V68: eighty non-boss levels gain a SECOND, different, connected ground yard.
// Every opening, bypass and defensive wall uses the original collision grid.
// V69: all twenty boss worlds gain their own connected, physically opened
// approach complex beyond the great central arena (five families x four).
let tacticalZone=null;
let secondaryYard=null;
let bossApproachPlan=null;
// V80: the twenty boss fights no longer share one featureless 23x23 hall.
// Five *solid* tactical wall languages with four materially different
// footprints. Every cell is an ordinary maze wall, rendered in 3D and tested
// by the SAME player, robot, bullet and explosive collision functions.
// Keep three-cell-wide cardinal approaches and the inner six-tile fight court
// open. Nothing is generated on a staircase, balcony, or mission route.
let bossCourtPlan=null;
// V81: every ordinary central battle square is a navigable 17x17 court
// with its OWN registered masonry, not merely a repaint of the same maze.
// Eight engineering languages x ten layouts, all in mapCells, hence physical
// for robots, players, ray casts, swept projectiles and network battles.
let ordinaryCourtPlan=null;
const ordinaryCourtNames=[
 'ДВОЙНЫЕ БАРРИКАДЫ','УГЛОВЫЕ РЕДУТЫ','ЛОМАНЫЕ ДИАГОНАЛИ',
 'ОСАДНЫЕ ЗИГЗАГИ','ЧЕТЫРЁХЛОПАСТНЫЙ ВЕНТИЛЯТОР',
 'ПРОРЕЗАННЫЕ КОЛЬЦА','ДВОЙНЫЕ КАРМАНЫ',
 'ЗУБЧАТЫЕ КОНТРФОРСЫ','СМЕЩЁННЫЕ ЩИТЫ','СЕКТОРНЫЕ БОЙНИЦЫ'];
function ordinaryCourtCells(plan){
 if(!plan)return [];
 const cells=new Map();
 const dot=(x,z)=>{
  // An open 5-cell-wide pair of axial crossings, three-tile radial hub,
  // and two extra exit cells on every side prevent encircled spawns.
  if(Math.max(Math.abs(x),Math.abs(z))>7||
     Math.abs(x)<=2||Math.abs(z)<=2)return;
  const rot=tacticalRotate(x,z,plan.orientation);
  const X=plan.cx+rot.x,Z=plan.cz+rot.z;
  cells.set(Z*mapSize+X,{x:X,z:Z});
 };
 const line=(x0,z0,x1,z1)=>{
  const n=Math.max(Math.abs(x1-x0),Math.abs(z1-z0));
  for(let i=0;i<=n;i++)dot(Math.round(x0+(x1-x0)*i/n),
   Math.round(z0+(z1-z0)*i/n));
 };
 const block=(x,z,w=2,h=2)=>{
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)dot(x+i,z+j);
 };
 switch(plan.kind){
  case 0: // Parallel barrier banks with lateral exit lanes.
   for(const k of [-1,1]){
    line(-7,k*5,-3,k*5);line(3,k*5,7,k*5);
    line(k*5,-7,k*5,-5);
   }break;
  case 1: // Four separate L-shaped corner redoubts.
   for(const x of [-1,1])for(const z of [-1,1]){
    line(4*x,4*z,7*x,4*z);line(4*x,4*z,4*x,7*z);
   }break;
  case 2: // Oblique fracture lines, yielding diagonal firing channels.
   for(const x of [-1,1])for(const z of [-1,1]){
    line(3*x,7*z,7*x,3*z);
   }break;
  case 3: // Four staggered defensive zigzags.
   for(const k of [-1,1]){
    line(k*7,-7,k*5,-5);line(k*5,-5,k*7,-3);
    line(k*7,3,k*5,5);line(k*5,5,k*7,7);
   }break;
  case 4: // Windmill-shaped corner shields, with gaps to route around.
   for(const x of [-1,1])for(const z of [-1,1]){
    line(3*x,5*z,6*x,5*z);line(6*x,5*z,6*x,7*z);
   }break;
  case 5: // Broken concentric firing walls; never a sealed ring.
   for(const k of [-1,1]){
    line(k*3,k*6,k*7,k*6);line(k*6,k*3,k*6,k*7);
    line(k*3,-k*7,k*5,-k*7);
   }break;
  case 6: // Two U-shaped defence pockets facing inwards.
   for(const k of [-1,1]){
    line(k*4,-7,k*7,-7);line(k*7,-7,k*7,-3);
    line(k*4,7,k*7,7);line(k*7,3,k*7,7);
   }break;
  case 7: // Rectangular armoured teeth with separate bays.
   for(const x of [-1,1])for(const z of [-1,1]){
    block(x<0?-7:5,z<0?-6:5,3,2);
    dot(4*x,4*z);
   }break;
  case 8: // Opposed offset firing shields, open ends.
   line(-7,-5,-4,-5);line(-4,-7,-4,-5);
   line(4,-7,4,-4);line(4,-4,7,-4);
   line(-7,4,-4,4);line(-4,4,-4,7);
   line(4,5,7,5);line(7,3,7,5);break;
  default: // Segmented strongpoints rather than a full wall ring.
   for(const x of [-1,1])for(const z of [-1,1]){
    line(3*x,6*z,6*x,6*z);
    block(x<0?-7:6,z<0?-7:6,2,2);
   }break;
 }
 // Eight deterministic and ACTUALLY physical variants per language: four
 // directions x two distinct armour attachments. The extra cells alter
 // available movement/firing lanes, not just the lighting or texture.
 const attachments=[[-6,-3],[6,-3],[6,3],[-6,3]];
 const [ax,az]=attachments[(plan.variant+plan.kind)%4];
 if(plan.variant<4){block(ax-(ax>0?1:0),az-(az>0?1:0));}
 else{
  const sx=ax>0?1:-1,sz=az>0?1:-1;
  line(sx*3,sz*7,sx*7,sz*7);
  block(sx<0?-6:5,sz<0?-4:3,2,2);
 }
 // A three-bit tactical key cut into the inner corner of all four sectors.
 // The key is NOT rotated with the older motif: opposite orientations must
 // not accidentally collapse different layouts to identical wall footprints.
 // Repeating on each side keeps the identity when stairs occupy one corner.
 const mask=plan.variant;
 const signature=[[3,3],[3,4],[4,3]];
 for(let bit=0;bit<3;bit++)if(mask&(1<<bit)){
  const [a,b]=signature[bit];
  for(const sx of [-1,1])for(const sz of [-1,1]){
   const X=plan.cx+sx*a,Z=plan.cz+sz*b;
   cells.set(Z*mapSize+X,{x:X,z:Z});
  }
 }
 return [...cells.values()];
}
// V82: a THIRD, ground-accessible combat destination outside the main court.
// Its 8 engineering families and 10 strictly geometric signatures are not
// render-only decorations: every barricade uses the original mapCells grid.
// The dedicated 13x13 clearing has two independent walking approaches.
let relayFortPlan=null;
const relayFortNames=[
 'РАЗДЕЛЁННЫЙ ТРАНЗИТ','ЧЕТЫРЕ ШЛЮЗА','ПЕРЕХВАТНЫЕ ТЕРРАСЫ',
 'КОСЫЕ БАРЬЕРЫ','ПЕРЕКРЁСТНЫЕ УКРЫТИЯ','ПОСТУПЕННЫЕ ЗУБЦЫ',
 'ОБОРОННАЯ ШАХМАТКА','ПАРНЫЕ ВОГНУТЫЕ ФОРТЫ'];
function relayFortCells(plan){
 if(!plan)return [];
 const points=new Map();
 const radius=plan.radius||7;
 // Dense balcony cities may only admit a genuine 7x7 roadside outpost;
 // these three-corner gun shields are also physical mapCells, never art.
 if(radius===3){
  for(const sx of [-1,1])for(const sz of [-1,1]){
   for(const [dx,dz] of [[2,2],[2,3],[3,2]]){
    const x=plan.cx+sx*dx,z=plan.cz+sz*dz;
    points.set(z*mapSize+x,{x,z});
   }
  }
  const sx=plan.variant%2===0?1:-1,sz=plan.kind%2===0?1:-1;
  const x=plan.cx+sx*3,z=plan.cz+sz*3;
  points.set(z*mapSize+x,{x,z});
  return [...points.values()];
 }
 const compress=a=>radius===7?a:Math.sign(a)*Math.round(2+(Math.abs(a)-3)*(radius-3)/3);
 const dot=(x,z)=>{
  if(Math.abs(x)>6||Math.abs(z)>6||
    Math.abs(x)<=2||Math.abs(z)<=2)return;
  const r=tacticalRotate(compress(x),compress(z),plan.orientation);
  const X=plan.cx+r.x,Z=plan.cz+r.z;
  points.set(Z*mapSize+X,{x:X,z:Z});
 };
 const stroke=(x0,z0,x1,z1)=>{
  const n=Math.max(Math.abs(x1-x0),Math.abs(z1-z0));
  if(!n){dot(x0,z0);return;}
  for(let t=0;t<=n;t++)dot(Math.round(x0+(x1-x0)*t/n),
    Math.round(z0+(z1-z0)*t/n));
 };
 const pad=(x,z,w=2,h=2)=>{
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)dot(x+i,z+j);
 };
 switch(plan.kind){
  case 0: // Paired dividing screens, long flanking diagonal detours.
   for(const z of [-1,1]){
    stroke(-6,z*4,-3,z*4);stroke(3,z*6,6,z*6);
   }break;
  case 1: // Offset lock gates, three open sides around each armoured corner.
   for(const x of [-1,1])for(const z of [-1,1]){
    stroke(3*x,3*z,6*x,3*z);stroke(6*x,3*z,6*x,5*z);
   }break;
  case 2: // Alternating stepped trench banks with gaps on every side.
   for(const z of [-1,1]){
    stroke(-6,3*z,-4,3*z);stroke(-4,3*z,-4,5*z);
    stroke(4,4*z,6,4*z);
   }break;
  case 3: // Four angled firing walls preserve broad axial corridors.
   for(const x of [-1,1])for(const z of [-1,1])
    stroke(3*x,6*z,6*x,3*z);
   break;
  case 4: // Separate quadrant crossfire outposts, no sealed chamber.
   for(const x of [-1,1])for(const z of [-1,1]){
    stroke(4*x,3*z,4*x,6*z);stroke(3*x,5*z,6*x,5*z);
   }break;
  case 5: // Heavy opposing wall teeth with diagonal interleaving.
   for(const x of [-1,1])for(const z of [-1,1]){
    stroke(3*x,4*z,5*x,4*z);stroke(5*x,4*z,5*x,6*z);
    dot(6*x,6*z);
   }break;
  case 6: // Staggered 2x2 bunkers and single interstitial shields.
   for(const x of [-1,1])for(const z of [-1,1]){
    pad(x<0?-6:5,z<0?-6:5,2,2);
    dot(3*x,5*z);
   }break;
  default: // Opposed U-shaped firing pockets with accessible mouths.
   for(const x of [-1,1])for(const z of [-1,1]){
    stroke(3*x,6*z,6*x,6*z);stroke(6*x,6*z,6*x,4*z);
   }break;
 }
 // Ten non-overlapping physical signatures, even for rotation-symmetric
 // families. Reserve four NE cells for the binary signature *after* rotating
 // the engineering motif; removing old marks ensures an exact 4-bit key.
 const a=radius===7?3:2;
 const signature=[[a,a],[a,a+1],[a+1,a],[a+1,a+1]];
 for(let bit=0;bit<4;bit++){
  const [dx,dz]=signature[bit],x=plan.cx+dx,z=plan.cz+dz;
  const key=z*mapSize+x;
  points.delete(key);
  if((plan.variant+1)&(1<<bit))points.set(key,{x,z});
 }
 return [...points.values()];
}
// V83: physical extraction approaches. A portal is a destination, not an
// empty marker hidden in an otherwise reused side room. Ten engineering
// languages x ten actual tactical signatures produce staggered cover, open
// flanks, and side entry choices. These are wall GRID CELLS: renderer and
// movement / projectile physics share exactly the same blocked volume.
let extractionCourtPlan=null;
const extractionCourtNames=[
 'КРЕСТОВЫЕ РЕДУТЫ','РАЗНОСНЫЕ БЛОКПОСТЫ','ЗУБЧАТЫЙ ВЫХОД',
 'ДИАГОНАЛЬНЫЕ ЗАСЛОНЫ','ЧЕТЫРЕ ОТКРЫТЫХ БАСТИОНА',
 'ПРОРЕЗАННЫЕ КАРМАНЫ','СЕКТОРНЫЕ ПРОТИВОЩИТЫ',
 'ШЕВРОННЫЕ ПЕРЕХВАТЫ','РАЗОРВАННЫЕ ПОЛУКОЛЬЦА','КРЕПОСТНЫЕ СКОБЫ'];
function extractionCourtCells(plan){
 if(!plan)return [];
 const found=new Map();
 const put=(x,z)=>{
  // All cardinal walkways remain at least three cells wide, with a broad
  // unblocked centre for spawning the portal and reaching it on foot.
  if(Math.max(Math.abs(x),Math.abs(z))>5||
     Math.abs(x)<=1||Math.abs(z)<=1)return;
  const r=tacticalRotate(x,z,plan.orientation);
  const X=plan.cx+r.x,Z=plan.cz+r.z;
  found.set(Z*mapSize+X,{x:X,z:Z});
 };
 const line=(x0,z0,x1,z1)=>{
  const n=Math.max(Math.abs(x1-x0),Math.abs(z1-z0));
  for(let k=0;k<=n;k++)put(Math.round(x0+(x1-x0)*k/n),
   Math.round(z0+(z1-z0)*k/n));
 };
 const rect=(x,z,w=2,h=2)=>{
  for(let i=0;i<w;i++)for(let j=0;j<h;j++)put(x+i,z+j);
 };
 switch(plan.kind){
  case 0: // Opposed cross-shaped defense cells; diagonal entries remain.
   for(const side of [-1,1]){
    line(side*3,2,side*3,5);line(side*2,-3,side*5,-3);
   }break;
  case 1: // Three staggered barricades, never one solid crosswise wall.
   line(-5,-4,-2,-4);line(2,-3,5,-3);
   line(-4,4,-4,2);line(4,2,4,5);break;
  case 2: // Castle teeth and clear two-sided breakthrough passages.
   for(const side of [-1,1]){
    line(side*2,-5,side*4,-5);
    line(side*5,2,side*5,4);
    put(side*3,3);
   }break;
  case 3: // Discrete oblique armour segments.
   for(const sx of [-1,1])for(const sz of [-1,1])
    line(sx*2,sz*5,sx*5,sz*2);
   break;
  case 4: // Outward-pointed four corner towers.
   for(const sx of [-1,1])for(const sz of [-1,1]){
    line(sx*3,sz*3,sx*5,sz*3);
    line(sx*3,sz*3,sx*3,sz*5);
   }break;
  case 5: // Open U pockets with an exposed approach at the inside.
   for(const sx of [-1,1]){
    line(sx*5,-5,sx*5,-2);
    line(sx*5,5,sx*5,2);
    line(sx*3,-5,sx*5,-5);
   }break;
  case 6: // Corner bays protect the side approaches, never the centre.
   rect(-5,-5,2,2);rect(4,4,2,2);
   line(-5,3,-3,3);line(3,-5,3,-3);break;
  case 7: // Chevrons create distinct firefight angles and flank choices.
   for(const sx of [-1,1])for(const sz of [-1,1]){
    line(sx*2,sz*4,sx*4,sz*2);
    put(sx*5,sz*5);
   }break;
  case 8: // Segmented perimeters with cardinal doors and diagonal gaps.
   for(const sx of [-1,1]){
    line(sx*2,5,sx*5,5);
    line(sx*5,-5,sx*5,-3);
    put(sx*3,-3);
   }break;
  default: // Four linked but non-enclosing corner brackets.
   for(const sx of [-1,1])for(const sz of [-1,1]){
    line(sx*2,sz*4,sx*4,sz*4);
    put(sx*4,sz*3);
   }break;
 }
 // A real four-bit physical key is added after rotation so symmetric
 // patterns have distinct, testable collision silhouettes. These four cells
 // occupy a single quadrant, leaving the cardinal entrance lanes open.
 const signature=[[2,2],[2,3],[3,2],[3,3]];
 for(let bit=0;bit<4;bit++){
  const [dx,dz]=signature[bit],x=plan.cx+dx,z=plan.cz+dz;
  const key=z*mapSize+x;
  found.delete(key);
  if((plan.variant+1)&(1<<bit))found.set(key,{x,z});
 }
 return [...found.values()];
}
const bossCourtNames=['РАЗДВОЕННАЯ КРЕПОСТЬ','ЧЕТЫРЕ УГЛОВЫХ БАСТИОНА',
 'ЛОМАНЫЕ ОСАДНЫЕ ХРЕБТЫ','РАЗОРВАННЫЙ ПЕРИМЕТР','АСИММЕТРИЧНЫЕ ЩИТЫ'];
function bossCourtCells(plan){
 if(!plan)return [];
 const points=new Map(),variant=plan.variant,kind=plan.kind;
 const dot=(x,z)=>{
  // Preserve the actual spawn/centre, upper central stairs and broad routes.
  if(Math.max(Math.abs(x),Math.abs(z))>10||
     Math.max(Math.abs(x),Math.abs(z))<7||
     Math.abs(x)<=2||Math.abs(z)<=2)return;
  const r=tacticalRotate(x,z,plan.orientation),X=plan.cx+r.x,Z=plan.cz+r.z;
  points.set(Z*mapSize+X,{x:X,z:Z});
 };
 const run=(x0,z0,x1,z1)=>{
  const n=Math.max(Math.abs(x1-x0),Math.abs(z1-z0));
  for(let i=0;i<=n;i++)dot(Math.round(x0+(x1-x0)*i/n),
    Math.round(z0+(z1-z0)*i/n));
 };
 const block=(x,z,w,h)=>{
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)dot(x+i,z+j);
 };
 switch(kind){
  case 0: // Facing long shields, wide independent northern/southern gates.
   for(const side of [-1,1]){
    run(side*8,-9,side*8,-4);
    run(side*8,4,side*8,9);
    run(side*9,side*5,side*10,side*5);
   }
   break;
  case 1: // Massive offset L-shaped corner redoubts with open flank aisles.
   for(const [sx,sz] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
    run(sx*7,sz*7,sx*10,sz*7);
    run(sx*7,sz*7,sx*7,sz*9);
   }
   break;
  case 2: // Interrupted diagonal zigzags, never a sealed complete diagonal.
   for(const side of [-1,1]){
    run(side*6,side*9,side*9,side*6);
    run(side*6,-side*9,side*9,-side*6);
    block(side<0?-10:9,side<0?-5:4,2,2);
   }
   break;
  case 3: // Alternating broken perimeter embattlements, not one closed ring.
   for(const side of [-1,1]){
    run(-9,side*9,-5,side*9);
    run(5,side*9,9,side*9);
    run(side*10,-7,side*10,-4);
    run(side*10,4,side*10,7);
   }
   break;
  default: // Three asymmetrical linked bulletproof screens and side wings.
   run(-10,-7,-7,-7);run(-7,-9,-7,-6);
   run(7,-9,7,-6);run(7,-6,10,-6);
   run(-9,7,-6,7);run(-6,7,-6,10);
   run(6,7,10,7);run(9,7,9,10);
   break;
 }
 // Four distinct structural extensions change actual ground silhouettes,
 // not colour, lighting, or purely decorative overhead meshes.
 const variations=[[-9,6],[9,-6],[-6,-9],[6,9]];
 const [ax,az]=variations[variant];
 block(ax-(ax>0?1:0),az-(az>0?1:0),2,2);
 for(let j=0;j<=variant;j++){
  const shift=j*2-variant;
  if(kind%2===0)run(ax>0?9:-9,az>0?4+shift:-4+shift,
    ax>0?10:-10,az>0?4+shift:-4+shift);
  else run(ax>0?7:-7,az>0?8:-8,
    ax>0?7:-7,az>0?9:-9);
 }
 return [...points.values()];
}
const tacticalNames=['КРЕСТОВОЙ УЗЕЛ','КОЛЬЦЕВОЙ ДВОР','ПОРТОВЫЕ ГРЕБЁНКИ',
 'СПИРАЛЬНЫЙ ПРОХОД','ДИАГОНАЛЬНЫЕ НОЖНИЦЫ','ОБОРОННЫЕ КЛЕЩИ',
 'ШЕСТИЛУЧЕВОЙ ФОРПОСТ','ДВОЙНОЙ ДВОР'];
function tacticalRotate(dx,dz,orientation=0){
 if(orientation===1)return {x:-dz,z:dx};
 if(orientation===2)return {x:-dx,z:-dz};
 if(orientation===3)return {x:dz,z:-dx};
 return {x:dx,z:dz};
}
function tacticalCells(plan){
 const cells=new Map();
 const add=(x,z)=>{
  if(Math.abs(x)>6||Math.abs(z)>6)return;
  const p=tacticalRotate(x,z,plan.orientation||0);
  const X=plan.cx+p.x,Z=plan.cz+p.z;
  cells.set(Z*mapSize+X,{x:X,z:Z});
 };
 const pad=(x,z,rx,rz=rx)=>{
  for(let dz=-rz;dz<=rz;dz++)for(let dx=-rx;dx<=rx;dx++)add(x+dx,z+dz);
 };
 const lane=(x0,z0,x1,z1,width=0)=>{
  const steps=Math.max(Math.abs(x1-x0),Math.abs(z1-z0));
  for(let i=0;i<=steps;i++){
   const x=Math.round(x0+(x1-x0)*i/steps),z=Math.round(z0+(z1-z0)*i/steps);
   pad(x,z,width);
  }
 };
 const kind=plan.kind;
 if(kind===0){
  // Four crossroads, with four offset guard yards at the terminal nodes.
  pad(0,0,2);
  for(const [dx,dz] of [[6,0],[-6,0],[0,6],[0,-6]]){
   lane(0,0,dx,dz,1);pad(dx,dz,1);
  }
 }else if(kind===1){
  // A continuous hollow ring with one genuine bridge into its centre.
  for(let z=-5;z<=5;z++)for(let x=-5;x<=5;x++){
   const r=Math.max(Math.abs(x),Math.abs(z));
   if(r>=3&&r<=5)add(x,z);
  }
  pad(0,0,1);lane(0,0,5,0,0);
 }else if(kind===2){
  // Three navigable docking fingers connect to one vertical service quay.
  lane(-5,-5,-5,5,1);
  for(const z of [-4,0,4]){
   lane(-5,z,5,z,1);pad(5,z,1);
  }
 }else if(kind===3){
  // A continuous square spiral returns from perimeter to the inner hub.
  const path=[[-5,-5],[5,-5],[5,5],[-5,5],[-5,-2],[2,-2],
   [2,2],[-2,2],[-2,0],[0,0]];
  for(let i=1;i<path.length;i++)lane(...path[i-1],...path[i],0);
  pad(0,0,1);
 }else if(kind===4){
  // Crossing diagonal sight-lines around a compact open central plaza.
  lane(-6,-6,6,6,1);lane(-6,6,6,-6,1);pad(0,0,2);
  for(const x of [-5,5])for(const z of [-5,5])pad(x,z,1);
 }else if(kind===5){
  // Defensive pincers attack the same lane from two offset side aisles.
  lane(0,-6,0,6,1);
  for(const side of [-1,1]){
   lane(0,-4,side*5,-5,1);lane(side*5,-5,side*5,5,0);
   lane(side*5,5,0,4,1);
  }
 }else if(kind===6){
  // Six spokes end in different firing bays, with a broad hexagonal core.
  pad(0,0,2);
  for(let i=0;i<6;i++){
   const a=i*Math.PI/3,dx=Math.round(Math.cos(a)*6),dz=Math.round(Math.sin(a)*6);
   lane(0,0,dx,dz,1);pad(dx,dz,1);
  }
 }else{
  // Two asymmetric courtyards with a narrow throat and second bypass.
  pad(-4,-2,2);pad(4,2,2);
  lane(-4,-2,4,2,1);lane(-4,2,4,-2,1);
  pad(0,0,1);
 }
 return [...cells.values()];
}
const secondaryYardNames=[
 'ДВОЙНОЙ РУБЕЖ','БОКОВАЯ ПОТЕРНА','РОМБОВЫЙ ПЕРЕХВАТ',
 'ТРОЙНОЙ ЗИГЗАГ','ДВОРЫ С ОБХОДОМ','ЧЕТЫРЕ ПОСТА',
 'ВЕЕР ВЫЛАЗОК','СДВОЕННЫЕ КОЛЬЦА','КОСОЙ КОРИДОР',
 'ШАХМАТНАЯ ЦИТАДЕЛЬ'
];
function secondaryYardCells(plan){
 const cells=new Map();
 const add=(x,z)=>{
  if(Math.abs(x)>7||Math.abs(z)>7)return;
  const p=tacticalRotate(x,z,plan.orientation);
  const X=plan.cx+p.x,Z=plan.cz+p.z;
  cells.set(Z*mapSize+X,{x:X,z:Z});
 };
 const pad=(x,z,rx=0,rz=rx)=>{
  for(let dz=-rz;dz<=rz;dz++)for(let dx=-rx;dx<=rx;dx++)add(x+dx,z+dz);
 };
 const lane=(x0,z0,x1,z1,width=0)=>{
  const steps=Math.max(Math.abs(x1-x0),Math.abs(z1-z0));
  if(!steps){pad(x0,z0,width);return;}
  for(let i=0;i<=steps;i++){
   const x=Math.round(x0+(x1-x0)*i/steps);
   const z=Math.round(z0+(z1-z0)*i/steps);
   pad(x,z,width);
  }
 };
 const elbow=(x0,z0,x1,z1,viaX=true)=>{
  if(viaX){lane(x0,z0,x1,z0);lane(x1,z0,x1,z1);}
  else{lane(x0,z0,x0,z1);lane(x0,z1,x1,z1);}
 };
 switch(plan.kind){
  case 0: // twin defended parallel avenues, three accessible crossbridges
   for(const x of [-4,4])lane(x,-5,x,5,1);
   for(const z of [-4,0,4])lane(-4,z,4,z);
   break;
  case 1: // stepped E-pattern: one continuous logistics spine and side fingers
   lane(-5,-5,-5,5,1);
   for(const z of [-4,0,4]){lane(-5,z,4,z);pad(4,z,1);}
   lane(4,-4,4,0);break;
  case 2: // hollow diamond around a central firing position
   for(const [x0,z0,x1,z1] of [[0,-5,5,0],[5,0,0,5],
    [0,5,-5,0],[-5,0,0,-5]])lane(x0,z0,x1,z1,1);
   lane(-5,0,5,0);pad(0,0,1);break;
  case 3: // zigzag with an independent reverse-flanking return passage
   {const points=[[-5,-5],[4,-5],[4,-1],[-4,-1],[-4,3],[5,3],[5,5]];
    for(let k=1;k<points.length;k++)lane(...points[k-1],...points[k]);}
   lane(-5,-5,-5,5);lane(-5,5,5,5);pad(0,0,1);break;
  case 4: // opposite plazas joined by a bent throat and exterior bypass
   pad(-4,-3,2);pad(4,3,2);
   elbow(-4,-3,4,3,true);elbow(-4,-3,4,3,false);
   break;
  case 5: // four separately defensible rooms and two crossed connectors
   for(const x of [-4,4])for(const z of [-4,4])pad(x,z,1);
   lane(-4,-4,4,-4);lane(-4,4,4,4);
   lane(-4,-4,-4,4);lane(4,-4,4,4);
   lane(-4,0,4,0);pad(0,0,1);break;
  case 6: // broad service core, radial exits, offset facing galleries
   pad(0,0,2);
   for(const [x,z] of [[-5,0],[5,0],[0,-5],[0,5],[-4,-4],[4,4]])
    lane(0,0,x,z,1);
   lane(-5,-3,-5,3);lane(5,-3,5,3);break;
  case 7: // two overlapping rings with distinct interior crosswalks
   for(const [ox,oz] of [[-2,-2],[2,2]]){
    for(let z=-3;z<=3;z++)for(let x=-3;x<=3;x++)
     if(Math.max(Math.abs(x),Math.abs(z))>=2)add(ox+x,oz+z);
   }
   lane(-2,-2,2,2,1);pad(0,0,1);break;
  case 8: // angled double chicane, high-cover corners preserved as solid maze
   lane(-5,-5,5,-5,1);lane(5,-5,5,5,1);
   lane(5,5,-5,5,1);lane(-5,5,-5,-2);
   lane(-5,-2,2,-2);lane(2,-2,2,2);lane(2,2,-2,2);
   pad(0,0,1);break;
  default: // alternating four guard courts linked by offset corridors
   for(const [x,z] of [[-4,-4],[4,-4],[-4,4],[4,4]])pad(x,z,1);
   lane(-4,-4,4,-4);lane(-4,4,4,4);
   elbow(-4,-4,4,4,false);elbow(4,-4,-4,4,true);
   pad(0,0,1);lane(-4,0,4,0);
 }
 // Eight unique flanking entrances for EACH base topology; these are real
 // passages, never recoloured or merely decorative clones. Local marker
 // endpoints live at radius seven, beyond every family's entire base,
 // including its one-tile shoulder widths. Each profile must be distinct.
 const entrances=[[-7,-7],[0,-7],[7,-7],[7,0],
  [7,7],[0,7],[-7,7],[-7,0]];
 const target=entrances[plan.variant];
 elbow(0,0,target[0],target[1],plan.variant%2===0);
 return [...cells.values()];
}
const bossApproachNames=[
 'ЛУЧЕВОЙ ФОРТ','ИМПЕРСКИЕ ВРАТА','ДВА КОЛЬЦА ОСАДЫ',
 'РАЗОРВАННЫЕ БАСТИОНЫ','ЗИГЗАГИ ШТУРМА'
];
function bossApproachCells(plan){
 const cells=new Map();
 const add=(x,z)=>{
  if(Math.abs(x)>7||Math.abs(z)>7)return;
  const t=tacticalRotate(x,z,plan.orientation);
  const X=plan.cx+t.x,Z=plan.cz+t.z;
  cells.set(Z*mapSize+X,{x:X,z:Z});
 };
 const pad=(x,z,rx=0,rz=rx)=>{
  for(let dz=-rz;dz<=rz;dz++)for(let dx=-rx;dx<=rx;dx++)add(x+dx,z+dz);
 };
 const lane=(x0,z0,x1,z1,width=0)=>{
  const steps=Math.max(Math.abs(x1-x0),Math.abs(z1-z0));
  if(!steps){pad(x0,z0,width);return;}
  for(let i=0;i<=steps;i++)pad(
   Math.round(x0+(x1-x0)*i/steps),
   Math.round(z0+(z1-z0)*i/steps),width);
 };
 const elbow=(x0,z0,x1,z1,horizontalFirst=true)=>{
  if(horizontalFirst){lane(x0,z0,x1,z0);lane(x1,z0,x1,z1);}
  else{lane(x0,z0,x0,z1);lane(x0,z1,x1,z1);}
 };
 switch(plan.kind){
  case 0: // six long assault spokes into one generous forward command court
   pad(0,0,2);
   for(const [x,z] of [[-5,0],[5,0],[0,-5],[0,5],[-4,-4],[4,4]])
    lane(0,0,x,z,1);
   lane(-5,-3,-5,3);lane(5,-3,5,3);
   break;
  case 1: // two different gatehouses with long, parallel side passages
   pad(-4,-3,2);pad(4,3,2);
   lane(-4,-3,4,-3,1);lane(4,-3,4,3,1);
   lane(-4,-3,-4,3,1);lane(-4,3,4,3,1);
   pad(0,0,1);lane(-4,0,4,0);
   break;
  case 2: // offset solid concentric rings, both with true access to the core
   for(let z=-5;z<=5;z++)for(let x=-5;x<=5;x++){
    const r=Math.max(Math.abs(x),Math.abs(z));
    if(r>=4||r===2)add(x,z);
   }
   pad(0,0,1);lane(-5,0,5,0);lane(0,-5,0,5);
   break;
  case 3: // four offset bastion courtyards with two crosswise bypasses
   for(const [x,z] of [[-4,-3],[4,-3],[-4,3],[4,3]])pad(x,z,1);
   lane(-4,-3,4,-3);lane(-4,3,4,3);
   lane(-4,-3,-4,3);lane(4,-3,4,3);
   lane(-4,0,4,0);lane(0,-3,0,3);
   pad(0,0,1);
   break;
  default: // interwoven siege zigzags and an independent defensive exit
   {const points=[[-5,-5],[5,-5],[5,-1],[-4,-1],[-4,3],[5,3],[5,5]];
    for(let k=1;k<points.length;k++)lane(...points[k-1],...points[k],1);}
   lane(-5,-5,-5,5);lane(-5,5,5,5);
   pad(0,0,2);
 }
 // The four processional flanks are located beyond the largest base
 // footprints, so their intersections cannot collapse to the same design.
 const approaches=[[-7,-7],[7,-7],[7,7],[-7,7]];
 const end=approaches[plan.variant];
 elbow(0,0,end[0],end[1],plan.variant%2===0);
 return [...cells.values()];
}

// STAGE140 — final arena, authored separately from the 99 procedural stages.
// 109x109 tiles versus 71x71; the entire 91x91 central court is connected.
// Sky platforms are REAL worldDeck collision tiles, including Canvas fallback.
const FINAL_ARENA_SIZE=109,FINAL_ARENA_CEILING=42;
// Stage144: the scattered floating pads and stacks were replaced by a CITY.
// All floors, facades, shafts, skybridges and open stair flights are real
// world solids; the same AABBs are consumed by WebGL, Canvas and physics.
// No tiny islands are left to overlap the large architectural floor plates.
const FINAL_SKY_ISLANDS=Object.freeze([]);
const FINAL_CITY_TOWERS=Object.freeze([
 {id:'NW',dx:-34,dz:-34,w:20,d:20,levels:6,role:'citadel'},
 {id:'NE',dx:34,dz:-34,w:20,d:20,levels:6,role:'citadel'},
 {id:'SW',dx:-34,dz:34,w:20,d:20,levels:6,role:'citadel'},
 {id:'SE',dx:34,dz:34,w:20,d:20,levels:6,role:'citadel'},
 {id:'W',dx:-36,dz:0,w:18,d:23,levels:5,role:'shipyard'},
 {id:'E',dx:36,dz:0,w:18,d:23,levels:5,role:'shipyard'},
 {id:'NW-DOCK',dx:-16,dz:-34,w:16,d:14,levels:5,role:'hangar'},
 {id:'NE-DOCK',dx:16,dz:-34,w:16,d:14,levels:5,role:'hangar'},
 {id:'SW-DOCK',dx:-16,dz:34,w:16,d:14,levels:5,role:'hangar'},
 {id:'SE-DOCK',dx:16,dz:34,w:16,d:14,levels:5,role:'hangar'}
]);
let finalArenaPropsCached=null,finalLowerAlleySitesCached=[],finalThroughLaneSitesCached=[];
function finalArenaPropBoxes(){
 if(finalArenaPropsCached)return finalArenaPropsCached;
 const c=FINAL_ARENA_SIZE/2,parts=[],dedup=new Set();
 let cityGroup='skyworks';
 const add=(kind,x0,y0,z0,x1,y1,z1,em=0)=>{
  // A closed volume must have positive thickness; suppress exact duplicates.
  if(x1-x0<.025||y1-y0<.025||z1-z0<.025)return;
  const b=[x0,y0,z0,x1,y1,z1].map(v=>+v.toFixed(3));
  const key=b.join(',');if(dedup.has(key))return;
  dedup.add(key);parts.push({kind,box:b,em,group:cityGroup});
 };
 const slab=(x0,z0,x1,z1,y,kind='deck')=>add(kind,x0,y-.30,z0,x1,y,z1);
 const beam=(x0,z0,x1,z1,y,kind='girder')=>add(kind,x0,y,z0,x1,y+.32,z1);
 // Substantial enterable shells, with six-metre storeys, wide ground doors,
 // upper shooting apertures and continuous ring-shaped landing floors.
 // Stage148: a purposeful 6.2x6.2m stairwell surrounds a structural core;
 // roof hatches replace the old 6x6m through-holes. Every storey has a
 // continuous real floor with an accessible square-helical stairwell.
 for(const spec of FINAL_CITY_TOWERS){
  cityGroup=spec.id;
  const x=c+spec.dx,z=c+spec.dz,w=spec.w,d=spec.d;
  const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2;
  const top=spec.levels*6;
  // Only four continuous corner cores; no solid full-height fake buildings.
  for(const sx of [-1,1])for(const sz of [-1,1]){
   const xx=x+sx*(w/2-.62),zz=z+sz*(d/2-.62);
   add('pylon',xx-.42,0,zz-.42,xx+.42,top+.65,zz+.42);
  }
  for(let level=0;level<spec.levels;level++){
   const base=level*6,roof=base+6;
   // Ground has no floor slab (the real map floor is its foundation).
   if(level>0){
    // Four non-overlapping rectangles around a REAL shaft; no coplanar faces.
    slab(x0,z0,x-3.1,z1,base,'deck');
    slab(x+3.1,z0,x1,z1,base,'deck');
    slab(x-3.1,z0,x+3.1,z-3.1,base,'deck');
    slab(x-3.1,z+3.1,x+3.1,z1,base,'deck');
   }
   // Four open façades. Every wall has a >=4.8m opening; the base
   // storey has an actual ground-level doorway on both axial sides.
   const gap=level===0?3.0:3.5;
   const wallH=level===0?3.75:3.28;
   const thick=.38;
   for(const X of [x0,x1-thick]){
    add('facade',X,base+.09,z0,X+thick,base+wallH,z-gap);
    add('facade',X,base+.09,z+gap,X+thick,base+wallH,z1);
    add('girder',X,base+4.62,z0,X+thick,roof-.33,z1);
   }
   for(const Z of [z0,z1-thick]){
    add('facade',x0+.40,base+.09,Z,x-gap,base+wallH,Z+thick);
    add('facade',x+gap,base+.09,Z,x1-.40,base+wallH,Z+thick);
    add('girder',x0+.40,base+4.62,Z,x1-.40,roof-.33,Z+thick);
   }
   // Light mechanical columns reinforce the readable outline from distance.
   for(const sx of [-1,1]){
    add('pylon',x+sx*(w/2-.8)-.22,base+1.0,z-.22,
      x+sx*(w/2-.8)+.22,base+4.4,z+.22);
   }
  }
  // Dense service core: no enormous open atrium through the building.
  // Stairs curl around this true load-bearing column; its skins are never
  // duplicated as two coplanar visible faces.
  add('shaftCore',x-1.60,0,z-1.60,x+1.60,top+1.85,z+1.60);
  // Functional interior rather than empty shells. All furniture is solid:
  // actual cover from ground robots and shots, also on upper combat floors.
  for(let level=0;level<spec.levels;level++){
   const y=level*6,rx=w/2-2.10,rz=d/2-2.05;
   const phase=(level+(spec.role==='citadel'?0:spec.role==='shipyard'?1:2))%3;
   for(const side of [-1,1]){
    const xx=x+side*rx,zz=z+(side>0?rz:-rz);
    if(phase===0){
     add('locker',xx-.85,y,zz-.68,xx+.85,y+1.75,zz+.68);
     add('vent',xx-.56,y+1.79,zz-.41,xx+.56,y+1.95,zz+.41,.06);
    }else if(phase===1){
     add('console',xx-.95,y,zz-.64,xx+.95,y+1.26,zz+.64,.05);
     add('sign',xx-.68,y+1.30,zz-.38,xx+.68,y+1.43,zz+.38,.40);
    }else{
     add('cargo',xx-1.60,y,zz-.61,xx+1.60,y+1.08,zz+.61);
     add('cargo',xx-.72,y+1.12,zz-.49,xx+.72,y+1.75,zz+.49);
    }
   }
   // Knee-high cover on the broad room perimeter, not across entry doors,
   // fire ports, ground entrances or the 1.35m-wide helical stair corridor.
   const side=level%2===0?-1:1;
   add('barricade',x+side*(w/2-2.8)-.93,y,z-1.15,
     x+side*(w/2-2.8)+.93,y+1.25,z+1.15);
   // Stage149: smaller lived-in props deepen every floor without blocking
   // the spiral circulation. Each floor gets a compact work island tucked
   // into the wider outer ring plus a side cabinet on the opposite wall.
   const islandX=x+(level%2===0?-(w/2-4.85):(w/2-4.85));
   const islandZ=z+(level%2===0?1:-1)*(d/2-2.25);
   add('cargo',islandX-1.05,y,islandZ-.42,islandX+1.05,y+.84,islandZ+.42);
   add('console',islandX-.72,y+.88,islandZ-.34,islandX+.72,y+1.16,islandZ+.34,.08);
   const wallZ=z+((level+1)%2===0?-(d/2-2.35):(d/2-2.35));
   add('locker',x-1.35,y,wallZ-.46,x+1.35,y+1.62,wallZ+.46);
   // Stage150: a real hab/work room beside the main 6m-high passage.
   // Two solid bulkhead wings form a 3.8m-WIDE physical entry, not a fake
   // painted-on door. The opposite side of the building stays an open hall.
   // The bulkhead stays beyond the outer spiral turn (+/-3.10m); all older
   // landings and routes remain in the broad inner corridor.
   const roomSign=level%2===0?-1:1;
   const roomZ=z+roomSign*(d/2-3.18),wallThickness=.27;
   const roomA=Math.min(roomZ,roomZ+roomSign*wallThickness);
   const roomB=Math.max(roomZ,roomZ+roomSign*wallThickness);
   // Full-height bulkheads leave a 25 cm structural clearance below the
   // next storey's plate; 3.13 m door height remains comfortably walkable.
   add('bulkhead',x0+.90,y+.08,roomA,x-1.90,y+5.45,roomB);
   add('bulkhead',x+1.90,y+.08,roomA,x1-.90,y+5.45,roomB);
   // Overhead lintel is deliberately above body height; its bottom never
   // blocks a 1.95m robot walking through the room doorway.
   add('bulkhead',x-1.90,y+3.13,roomA,x+1.90,y+5.45,roomB);
   // Emissive bay numbers and a recessed ventilator differentiate the rooms.
   // Both sit on the HALL side of a real wall, not coplanar with it.
   const hallwayFace=roomZ-roomSign*.17;
   add('sign',x-1.00,y+3.43,hallwayFace-.055,
     x+1.00,y+3.65,hallwayFace+.055,.48);
   add('vent',x+2.25,y+2.95,hallwayFace-.055,
     x+3.75,y+3.38,hallwayFace+.055,.07);
   // Equipment is tucked inside the enclosed room, OFF the doorway axis;
   // location and function vary from floor to floor / building to building.
   if((level+spec.levels)%2===0){
    const cabinetX=x+(level%3===0?-3.45:3.45);
    const cabinetZ=z+roomSign*(d/2-1.50);
    add(spec.role==='shipyard'?'console':spec.role==='hangar'?'cargo':'locker',
      cabinetX-.72,y,cabinetZ-.56,cabinetX+.72,y+1.18,cabinetZ+.56,.09);
   }
   // Slim lit service panels tell players floor and building orientation.
   add('sign',x+side*(w/2-.84)-.11,y+2.4,z-1.0,
     x+side*(w/2-.84)+.11,y+2.68,z+1.0,.40);
  }
  // Nearly closed roof. A small L-shaped stair hatch is all that remains
  // open at the NW corner, ensuring the final flight has real head clearance.
  // Most of each roof is continuous, real walkable steel; only a narrow L hatch remains.
  slab(x0,z0,x-3.1,z1,top,'deck');
  slab(x+3.1,z0,x1,z1,top,'deck');
  slab(x-3.1,z0,x+3.1,z-3.1,top,'deck');
  slab(x-3.1,z+3.1,x+3.1,z1,top,'deck');
  slab(x-1.75,z-1.75,x+3.1,z+3.1,top,'deck');
  // Short roof parapets with deliberate 4m firing gaps.
  for(const X of [x0,x1-.28])for(const k of [-1,1]){
   const za=k<0?z0:z+3.2,zb=k<0?z-3.2:z1;
   add('edge',X,top+.04,za,X+.28,top+1.0,zb,.13);
  }
  for(const Z of [z0,z1-.28])for(const k of [-1,1]){
   const xa=k<0?x0:x+3.2,xb=k<0?x-3.2:x1;
   add('edge',xa+.30,top+.04,Z,xb-.30,top+1.0,Z+.28,.13);
  }
  // Corner crane booms; their ends stay below the real 42m ceiling.
  if(spec.role==='citadel'){
   for(const sx of [-1,1]){
    add('reactor',x+sx*6-.85,top+.35,z-1.05,
      x+sx*6+.85,Math.min(40.2,top+2.65),z+1.05,.33);
   }
  }
 }
 // STAGE152: TWO ENTERABLE SHIP TRANSIT TERMINALS.
 // They are 12x14m two-storey public buildings in the formerly empty gaps
 // between northern/southern hangars. All walls, walkways and stair treads are
 // actual physical solids, not visual-only props. At 8m tall the terminals
 // remain entirely below the real 12m overpassing skywalks (3.7m headroom).
 // Boss' lowest flight is >=16.6m, keeping this new architecture out of his
 // physical flight lane. Both landmarks have physical routes to their roofs.
 for(const sign of [-1,1]){
  const id=sign<0?'N-TRANSIT':'S-TRANSIT';
  cityGroup='transit-'+id;
  const x=c,z=c+sign*34,x0=x-6,x1=x+6,z0=z-7,z1=z+7;
  // Architectural corner posts and continuous lower+upper side walls.
  for(const sx of [-1,1])for(const sz of [-1,1]){
   const xx=x+sx*5.73,zz=z+sz*6.73;
   add('pylon',xx-.27,0,zz-.27,xx+.27,8.70,zz+.27);
  }
  for(const y of [0,4]){
   // At ground level two full-width doors lead to a concourse, at 4m
   // repeated open gunports give safe views over the lower streets.
   for(const Z of [z0,z1-.34]){
    add('facade',x0+.33,y+.08,Z,x-2.10,y+3.05,Z+.34);
    add('facade',x+2.10,y+.08,Z,x1-.33,y+3.05,Z+.34);
    add('girder',x0+.33,y+3.20,Z,x1-.33,y+3.65,Z+.34);
   }
   for(const X of [x0,x1-.34]){
    add('facade',X,y+.08,z0+.34,X+.34,y+2.05,z-2.25);
    add('facade',X,y+.08,z+2.25,X+.34,y+2.05,z1-.34);
    add('girder',X,y+3.0,z0+.34,X+.34,y+3.65,z1-.34);
   }
  }
  // Lower interior gallery at +4m: cut only a 1.7x9.9m slit for its
  // first stair run, no old 6x6m shaft. 3cm height thickness clearance
  // permits the next run to pass without a low solid slab over the head.
  slab(x0,z0,x+2.52,z1,4,'deck');
  slab(x+4.28,z0,x1,z1,4,'deck');
  slab(x+2.52,z0,x+4.28,z-4.95,4,'deck');
  slab(x+2.52,z+4.95,x+4.28,z1,4,'deck');
  // Rooftop at +8m leaves its own narrow stair slit on the opposite side.
  slab(x0,z0,x-4.28,z1,8,'deck');
  slab(x-2.52,z0,x1,z1,8,'deck');
  slab(x-4.28,z0,x-2.52,z-4.95,8,'deck');
  slab(x-4.28,z+4.95,x-2.52,z1,8,'deck');
  const run=9.8,n=20,rise=4/n,step=run/n;
  // Concourse -> mezzanine, physical 20cm steps with 49cm tread depth.
  // The lower treads are thin separate steel elements, not huge solids
  // intruding into the player's headroom at the top.
  for(let k=0;k<n;k++){
   const Z=z-4.9+k*step;
   add('stair',x+2.60,(k+1)*rise-.18,Z,
     x+4.20,(k+1)*rise,Z+step);
  }
  // Mezzanine -> roof, descending Z coordinate, same 20cm true step.
  for(let k=0;k<n;k++){
   const Z=z+4.9-(k+1)*step;
   add('stair',x-4.20,4+(k+1)*rise-.18,Z,
     x-2.60,4+(k+1)*rise,Z+step);
  }
  // Deliberately leave the final stair landing flush with the surrounding
  // real floor and roof; no overlapping second surface on the same plane.
  for(const X of [x0,x1-.30]){
   add('edge',X,8.08,z0+.35,X+.30,9.08,z-1.9,.08);
   add('edge',X,8.08,z+1.9,X+.30,9.08,z1-.35,.08);
  }
  for(const Z of [z0,z1-.30]){
   add('edge',x0+.4,8.08,Z,x-1.9,9.08,Z+.30,.08);
   add('edge',x+1.9,8.08,Z,x1-.4,9.08,Z+.30,.08);
  }
  // Station's concourse and mezzanine have physically solid utility units
  // off the circulation axes; their luminous front panels give each stop
  // an instantly recognizable silhouette.
  for(const y of [0,4]){
   // Keep the full 4.2m-wide central entrance axis OPEN. Ticket desks
   // and luggage lockers occupy real side alcoves rather than sealing a door.
   add('console',x-5.28,y,z-5.75,x-4.35,y+1.10,z-4.98,.07);
   add('locker',x+4.42,y,z+5.20,x+5.35,y+1.72,z+6.15);
   add('cargo',x+4.65,y,z-2.0,x+5.45,y+1.05,z+1.3);
   add('sign',x-1.40,y+3.15,z0+.60,x+1.40,y+3.38,z0+.72,.55);
  }
  // A broad landing pad just beyond each outer door creates a useful
  // approach/retreat position, with clear entrance rather than a fake wall.
  add('cargo',x-4.60,0,z+sign*9.10-.40,x-2.70,1.10,z+sign*9.10+.40);
  add('cargo',x+2.70,0,z+sign*9.10-.40,x+4.60,1.10,z+sign*9.10+.40);
 }
 // Two giant hullside loading gantries visually anchor the ship-city.
 // Both lie safely outside the Leviathan's ~29m-radius flight corridor.
 // Their 22m-wide cargo portals preserve an unobstructed public lane
 // beneath them and frame the entrance/extraction terminal silhouettes.
 for(const sign of [-1,1]){
  cityGroup=sign<0?'crane-north':'crane-south';
  const x=c,z=c+sign*43;
  for(const sx of [-1,1]){
   const X=x+sx*11;
   add('pylon',X-.58,0,z-.65,X+.58,35.8,z+.65);
   add('cargo',X-.95,0,z-1.20,X+.95,5.15,z+1.20);
   add('girder',X-.85,12.0,z-1.05,X+.85,13.1,z+1.05);
   add('girder',X-.85,25.2,z-1.05,X+.85,26.3,z+1.05);
   add('sign',X-.52,28.2,z-1.13,X+.52,30.2,z-.96,.35);
  }
  add('girder',x-13,35.75,z-.85,x+13,37.30,z+.85);
  add('girder',x-12.2,37.35,z-.48,x+12.2,38.05,z+.48);
  // Industrial slung containers create a recognisable silhouette from
  // the ground, but do not enclose the portal at the actual floor level.
  for(const dx of [-5.8,5.8]){
   add('pylon',x+dx-.20,30.3,z-.24,x+dx+.20,35.75,z+.24);
   add('cargo',x+dx-2.35,27.8,z-.95,x+dx+2.35,30.3,z+.95);
   add('reactor',x+dx-.70,30.32,z-1.00,x+dx+.70,31.15,z+1.00,.30);
  }
 }
 // STAGE153: two real public stair links from the 8m station roofs
 // to the existing 12m cross-city sky gallery. Both use a switchback route:
 // the narrow outward roof walk stays clear of the ascending stair, and the
 // shared end landing permits a 180-degree turn. The last tread meets the
 // gallery edge, not its underside. Each rise is 20cm, below robot step cap.
 for(const sign of [-1,1]){
  cityGroup=sign<0?'transit-link-north':'transit-link-south';
  const z=c+sign*34,walk0=z+sign*7,outer=z+sign*10.4;
  // Existing roof has a deliberate centre gap in its parapet; this path
  // exits through that opening, not through any solid wall or railing.
  add('skyway',c+.30,7.70,Math.min(walk0,outer),c+1.72,8.0,Math.max(walk0,outer));
  // Outside edge is still within the real 91x91 walkable map boundary.
  const turnaround=z+sign*11.05;
  add('landing',c-1.75,7.70,Math.min(outer,turnaround),
    c+1.75,8.0,Math.max(outer,turnaround));
  const risers=20,run=10.4-1.55,step=run/risers;
  for(let i=0;i<risers;i++){
   const a=z+sign*(10.4-i*step),b=z+sign*(10.4-(i+1)*step);
   add('stair',c-1.75,8+(i+1)*.20-.19,Math.min(a,b),
     c-.25,8+(i+1)*.20,Math.max(a,b),.07);
  }
  // A distinctive overhead wayfinding marker, supported by the existing
  // gallery and high enough not to touch the player's head.
  add('sign',c-1.45,14.10,z+sign*.75,c+1.45,14.39,z+sign*.94,.54);
 }
 // STAGE153: a pair of open-air commercial/engineering exchanges fills
 // two verified free pockets between the major tower districts. Real doors,
 // roof terraces, narrow stair cores and hard cover — never solid fake boxes.
 const FINAL_EXCHANGES=Object.freeze([
  {id:'WEST-EXCHANGE',dx:-17,dz:9},
  {id:'EAST-EXCHANGE',dx:17,dz:-7}
 ]);
 for(const station of FINAL_EXCHANGES){
  cityGroup='exchange-'+station.id;
  const x=c+station.dx,z=c+station.dz,x0=x-4,x1=x+4,z0=z-4,z1=z+4;
  // The roof is split into four non-overlapping plates around a real slit.
  // The slit removes the overhead volume throughout the steep stair flight.
  slab(x0,z0,x+1.65,z1,5,'deck');
  slab(x+3.15,z0,x1,z1,5,'deck');
  slab(x+1.65,z0,x+3.15,z-3.50,5,'deck');
  slab(x+1.65,z+3.50,x+3.15,z1,5,'deck');
  for(const sx of [-1,1])for(const sz of [-1,1]){
   const X=x+sx*3.64,Z=z+sz*3.64;
   add('pylon',X-.24,0,Z-.24,X+.24,8.10,Z+.24);
  }
  // Ground-level open archways facing both streets.
  for(const Z of [z0,z1-.28]){
   add('facade',x0+.30,.08,Z,x-1.70,3.70,Z+.28);
   // North entry also opens directly into the ascending stair lane.
   // A narrow right-side wing here would block the first tread and trap
   // the 46cm-diameter player body before they can climb.
   if(Z>z) add('facade',x+1.70,.08,Z,x1-.30,3.70,Z+.28);
   add('girder',x0+.30,3.72,Z,x1-.30,4.46,Z+.28);
  }
  // Half-height engineering shutters and roofside posts give silhouette
  // without enclosing the street-level access or blocking line of sight.
  for(const X of [x0,x1-.28])for(const side of [-1,1]){
   const A=side<0?z0+.35:z+1.25,B=side<0?z-1.25:z1-.35;
   add('facade',X,.08,A,X+.28,2.6,B);
  }
  // Twenty-five real risers, total 5m, each 20cm rise and 28cm run.
  // Underlying ground remains free, and the final tread meets roof plate.
  for(let i=0;i<25;i++){
   const a=z-3.50+i*.28,b=a+.28;
   add('stair',x+1.75,(i+1)*.20-.18,a,
     x+3.05,(i+1)*.20,b,.055);
  }
  // Low armored cashier counters and machinery alcoves below.
  add('console',x-3.15,0,z-1.0,x-2.05,1.22,z+1.0,.13);
  add('cargo',x-2.90,0,z+2.08,x-1.70,1.45,z+2.88);
  add('locker',x-2.75,0,z-3.12,x-1.95,1.85,z-2.22);
  // Roof turrets are waist-high cover, not an enclosed ceiling.
  add('barricade',x-3.45,5.03,z-2.85,x-.75,6.10,z-2.49);
  add('barricade',x-3.45,5.03,z+2.49,x-.75,6.10,z+2.85);
  add('canopy',x-3.38,7.65,z-1.45,x-.45,8.0,z+1.45,.09);
  add('sign',x-2.2,3.16,z0-.18,x+1.0,3.42,z0-.05,.50);
 }
 // STAGE154: two authored service districts expand the city without
 // obstructing the previous 14 buildings or the 16.6m+ Leviathan flight.
 // Repair depot: two 3m storeys and a walkable link to the WEST shipyard at 6m.
 // Signal station: two 4m storeys and an 8m rooftop gun position.
 const FINAL_ANNEXES=Object.freeze([
  {id:'WEST-REPAIR',dx:-16,dz:-4,w:7,d:10,storey:3,levels:2,steps:15},
  {id:'EAST-CONTROL',dx:24,dz:-5,w:6,d:8,storey:4,levels:2,steps:20}
 ]);
 for(const station of FINAL_ANNEXES){
  cityGroup='annex-'+station.id;
  const x=c+station.dx,z=c+station.dz,w=station.w,d=station.d;
  const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2;
  const storey=station.storey,top=storey*station.levels;
  const slit=.78,outer=w/2-.35,inner=outer-1.52;
  const long=d/2-1.15,n=station.steps,rise=storey/n,step=long*2/n;
  // Four full-height load-bearing corner frames.
  for(const sx of [-1,1])for(const sz of [-1,1]){
   const px=x+sx*(w/2-.32),pz=z+sz*(d/2-.32);
   add('pylon',px-.24,0,pz-.24,px+.24,top+.55,pz+.24);
  }
  for(let lev=0;lev<2;lev++){
   const y=lev*storey;
   // North/south double-sided doors with large horizontal headers.
   for(const Z of [z0,z1-.30]){
    add('facade',x0+.35,y+.05,Z,x-1.75,y+storey-.93,Z+.30);
    add('facade',x+1.75,y+.05,Z,x1-.35,y+storey-.93,Z+.30);
    add('girder',x0+.35,y+storey-.57,Z,x1-.35,y+storey-.26,Z+.30);
   }
   // Broad wall windows on both street façades.
   for(const X of [x0,x1-.30]){
    add('facade',X,y+.08,z0+.35,X+.30,y+1.15,z-1.55);
    add('facade',X,y+.08,z+1.55,X+.30,y+1.15,z1-.35);
    add('girder',X,y+storey-.66,z0+.35,X+.30,y+storey-.28,z1-.35);
   }
   // One side is an equipment workshop and the other is a small control bay;
   // never put furniture across the two pedestrian stair lanes.
   add('console',x-.68,y,z-1.30,x+.68,y+1.04,z-.66,.09);
   add('locker',x-.62,y,z+1.34,x+.62,y+1.48,z+2.05);
   add('sign',x-1.25,y+storey-.95,z0-.13,x+1.25,y+storey-.70,z0-.01,.42);
  }
  // The +storey mezzanine has a slit above the first stair on the east;
  // the top floor has a different slit above the west stair. No duplicate
  // coplanar upper faces and no solid ceiling over the advancing head.
  slab(x0,z0,x+inner,z1,storey,'deck');
  slab(x+outer,z0,x1,z1,storey,'deck');
  slab(x+inner,z0,x+outer,z-long,storey,'deck');
  slab(x+inner,z+long,x+outer,z1,storey,'deck');
  slab(x0,z0,x-outer,z1,top,'deck');
  slab(x-inner,z0,x1,z1,top,'deck');
  slab(x-outer,z0,x-inner,z-long,top,'deck');
  slab(x-outer,z+long,x-inner,z1,top,'deck');
  // Physically real low-riser switchback flights (20cm). Ascending lower
  // stair travels north to south, upper stair travels south to north.
  for(let i=0;i<n;i++){
   const a=z-long+i*step,b=a+step,yy=(i+1)*rise;
   add('stair',x+inner,yy-.18,a,x+outer,yy,b,.06);
   const ra=z+long-(i+1)*step,rb=ra+step,uy=storey+(i+1)*rise;
   add('stair',x-outer,uy-.18,ra,x-inner,uy,rb,.06);
  }
  // No fake stairs or occluded cut-throughs. Roof stays open for a broad
  // firing terrace, with its small real stair slit preserved.
  for(const X of [x0,x1-.24]){
   add('edge',X,top+.07,z0+.35,X+.24,top+.88,z-1.1,.11);
   // West roof railing has a true doorway for the shipyard sky bridge.
   // A continuous railing here previously trapped the player on the roof.
   const northEnd=station.id==='WEST-REPAIR'&&X===x0?z+2.7:z1-.35;
   add('edge',X,top+.07,z+1.1,X+.24,top+.88,northEnd,.11);
  }
  if(station.id==='WEST-REPAIR'){
   // Metal connection from the 6m roof of the annex to the REAL first
   // floor of the west shipyard. It meets both decks at their edges rather
   // than overlaying their upper surfaces (old mobile z-fighting defect).
   cityGroup='repair-sky-link';
   const B=c-27,A=x0,zz=z+long+.12;
   add('skyway',B,top-.30,zz-.52,A,top,zz+.52,.06);
   add('edge',B,top+.06,zz-.68,A,top+.86,zz-.54,.09);
   add('edge',B,top+.06,zz+.54,A,top+.86,zz+.68,.09);
   cityGroup='annex-'+station.id;
   // Ground-side machine room with proper shoulder-height cover.
   add('cargo',x-1.35,0,z+.2,x-.30,1.35,z+1.23);
  }else{
   // Higher command post, distinct silhouette and a shaded gun balcony.
   add('canopy',x-.95,top+3.3,z+1.65,x+.95,top+3.54,z+2.35,.16);
   add('barricade',x-.90,top+.04,z+2.66,x+.90,top+1.15,z+2.90,.08);
   add('sign',x-.96,top+1.80,z1-.10,x+.96,top+2.22,z1+.02,.48);
  }
 }
 cityGroup='skyworks';
 // Four sky streets between the huge buildings, with player-width decks.
 // These bridges are end-to-end with tower floors, not overlapping them.
 for(const side of [-1,1]){
  const zz=c+side*34;
  // North/south monumental cross-city boulevards, elevation 24m.
  slab(c-8,zz-1.85,c+8,zz+1.85,24,'skyway');
  for(const [a,b] of [[c-8,c-6],[c+6,c+8]]){
   beam(a,zz-2.03,b,zz-1.85,24.22,'edge');
   beam(a,zz+1.85,b,zz+2.03,24.22,'edge');
  }
  const xx=c+side*34;
  // Western/eastern sky streets linking two corner towers at 18m.
  slab(xx-1.85,c-24,xx+1.85,c-11.5,18,'skyway');
  slab(xx-1.85,c+11.5,xx+1.85,c+24,18,'skyway');
  for(const [a,b] of [[c-24,c-11.5],[c+11.5,c+24]]){
   beam(xx-2.03,a,xx-1.85,b,18.22,'edge');
   beam(xx+1.85,a,xx+2.03,b,18.22,'edge');
  }
 }
 // Elevated transverse observation galleries link the north/south docks.
 // They have open tops and leave all space around the boss' 17.5–19m orbit.
 for(const side of [-1,1]){
  const zz=c+side*34;
  // Separate 12m gallery level across the central gap, below 24m road.
  slab(c-8,zz-1.55,c+8,zz+1.55,12,'skyway');
 }
 // STAGE155: BRIDGE FINISHING / NAVIGATION LANGUAGE. These elements
 // are structural, lit details on the OUTER edges of existing walkable decks.
 // They don't overlay floor surfaces (mobile z-fighting), close doorways,
 // fill stairs or intrude into the Leviathan's protected air corridor.
 const bridgeRailX=(id,z,x0,x1,y,half,side)=>{
  cityGroup='bridge-finish-'+id;
  const outside=z+side*(half+.20),lo=outside-.12,hi=outside+.12;
  // The 12m gallery has a CENTRAL public entry from each terminal:
  // leave a 4.4m gap in the outer rail, otherwise the walking route
  // from the terminal roof would be trapped behind a pretty fence.
  const outerTerminal=id.includes('-12-')&&
    ((id.startsWith('north')&&side<0)||(id.startsWith('south')&&side>0));
  if(outerTerminal){
   const center=(x0+x1)/2;
   add('edge',x0+.72,y+.12,lo,center-2.2,y+1.02,hi,.09);
   add('edge',center+2.2,y+.12,lo,x1-.72,y+1.02,hi,.09);
  }else add('edge',x0+.72,y+.12,lo,x1-.72,y+1.02,hi,.09);
  // Two deliberately spaced structural uprights. Solid, no fake decor.
  for(const xx of [x0+1.4,x1-1.4]){
   add('pylon',xx-.11,y+.13,lo-.03,xx+.11,y+1.60,hi+.03);
   add('sign',xx-.26,y+1.61,lo-.035,xx+.26,y+1.78,hi+.035,.58);
  }
  // Slender under-deck strengthening beam, below the existing platform;
  // its upper face is NOT in the plane of the walkway.
  add('girder',x0+1.15,y-.75,lo,x1-1.15,y-.36,hi,.06);
 };
 const bridgeRailZ=(id,x,z0,z1,y,half,side)=>{
  cityGroup='bridge-finish-'+id;
  const outside=x+side*(half+.20),lo=outside-.12,hi=outside+.12;
  add('edge',lo,y+.12,z0+.70,hi,y+1.02,z1-.70,.09);
  for(const zz of [z0+1.4,z1-1.4]){
   add('pylon',lo-.03,y+.13,zz-.11,hi+.03,y+1.60,zz+.11);
   add('sign',lo-.035,y+1.61,zz-.26,hi+.035,y+1.78,zz+.26,.58);
  }
  add('girder',lo,y-.75,z0+1.15,hi,y-.36,z1-1.15,.06);
 };
 for(const sign of [-1,1]){
  const z=c+sign*34;
  // Public 12m interchange: two guarded sides, kept safely BELOW boss feet.
  for(const side of [-1,1])bridgeRailX((sign<0?'north':'south')+'-12-'+side,
   z,c-8,c+8,12,1.55,side);
  // Upper 24m boulevard: only the HULLSIDE rail, outside the boss' wing
  // envelope. Inner edge stays open for aerial evasions, just as before.
  bridgeRailX((sign<0?'north':'south')+'-24',z,c-5.75,c+5.75,24,1.85,sign);
  // Repeated low mass below the 12m skyway reads as a suspension frame,
  // without adding a ceiling or impairing the roof-to-gallery stairs.
  cityGroup='bridge-finish-'+(sign<0?'north':'south')+'-under';
  for(const xx of [c-4.2,c+4.2]){
   add('girder',xx-.28,11.18,z-1.28,xx+.28,11.57,z+1.28,.045);
  }
  // Side-city 18m links: external guard only; don't close the inner-facing
  // anti-Leviathan sightlines or bring solids into the flight envelope.
  const x=c+sign*34;
  for(const [z0,z1] of [[c-24,c-11.5],[c+11.5,c+24]])
   bridgeRailZ((sign<0?'west':'east')+'-'+(z0<c?'north':'south'),
    x,z0,z1,18,1.85,sign);
 }
 // Service interchanges share this visual language, but keep the
 // entire human/robot walking width free. All details sit OUTSIDE the lanes.
 cityGroup='bridge-finish-repair-transfer';
 const repairZ=c-4+3.85+.12;
 add('girder',c-25.0,5.13,repairZ+.70,c-21.0,5.48,repairZ+.83,.08);
 add('pylon',c-23.0,6.02,repairZ+.78,c-22.78,7.40,repairZ+.98,.10);
 add('sign',c-23.22,7.42,repairZ+.76,c-22.56,7.67,repairZ+1.0,.56);
 for(const sign of [-1,1]){
  cityGroup='bridge-finish-'+(sign<0?'north':'south')+'-transfer';
  const zz=c+sign*34;
  // Visible exit marker off the east side of the 8m roof turn-back;
  // player takes x=c+1 / c-1, so the marker x=c+2.8 never fences it.
  add('pylon',c+2.66,8.08,zz+sign*8.0,c+2.88,10.02,zz+sign*8.22,.12);
  add('sign',c+2.50,10.05,zz+sign*7.98,c+3.04,10.32,zz+sign*8.24,.60);
 }
 // Resume the original grouping for the historical overhead ship trusses.
 // Static culling groups must not accidentally be renamed by bridge trim.
 cityGroup='skyworks';
 // Huge suspension trusses above the skyline, but never through the boss.
 for(const side of [-1,1]){
  const z=c+side*35;
  add('girder',c-23,39.65,z-.35,c+23,40.0,z+.35);
  for(const xx of [c-23,c+23]){
   add('pylon',xx-.32,36.5,z-.35,xx+.32,39.65,z+.35);
  }
 }
 // A few substantial detached ground reactor bunkers, always outside the
 // player's 10m-wide central starting and exit lanes.
 for(const ox of [-26,26])for(const oz of [-13,13]){
  const x=c+ox,z=c+oz;
  // Stage155: the north end of the eastern reactor bunker used to leave
  // only 60cm before EAST-CONTROL's front door, too tight for a 46cm robot.
  // Recess this one bunker face by 60cm to create a real public approach.
  add('cargo',x-3.2,0,z-3.4,x+3.2,3.4,z+(ox===26&&oz===-13?2.8:3.4));
  add('pylon',x-3.5,3.4,z-3.7,x+3.5,4.12,z+3.7);
  add('reactor',x-1.15,4.14,z-1.15,x+1.15,6.2,z+1.15,.28);
 }
 // STAGE146: coherent inhabited districts. Unlike the Stage145 experimental
 // build, these additions are deliberately separated from entrances, the
 // spiral cores, the boss' flight volume and existing floor plates.
 // New objects use the same collidable/visible AABBs in both renderers.
 cityGroup='ship-city-services';
 const safePart=(kind,x0,y0,z0,x1,y1,z1,em=0)=>{
  if(x1-x0<.035||y1-y0<.035||z1-z0<.035)return false;
  // Never place a new coplanar upper face over any authored architecture.
  // This is the exact Stage144 mobile z-fighting acceptance invariant.
  for(const p of parts){const b=p.box;
   if(Math.abs(b[4]-y1)<.0009&&
    Math.min(x1,b[3])-Math.max(x0,b[0])>.003&&
    Math.min(z1,b[5])-Math.max(z0,b[2])>.003)return false;
  }
  add(kind,x0,y0,z0,x1,y1,z1,em);
  return true;
 };
 const stairRoutes=[];
 // 10 fully physical 6 m entrance stair flights. Real 23 cm increments are
 // beneath the player's .245 m step limit, not impossible 1 m risers.
 // A flight touches an open facade and its first-floor ring at exactly y=6.
 // Keeping each tread in its own horizontal interval avoids overlapping tops.
 for(const spec of FINAL_CITY_TOWERS){
  cityGroup='stairs-'+spec.id;
  const x=c+spec.dx,z=c+spec.dz,st=26,run=13,rise=6/st;
  // Citadel approaches are constrained by adjacent shipyards and docks.
  // A radial ramp would pass THROUGH those buildings. Lay its approach
  // parallel to the south/north entrance, then make a 90-degree landing.
  if(spec.role==='citadel'){
   const approachZ=z+(spec.dz<0?spec.d/2+3.75:-spec.d/2-3.75);
   const arrivalX=x+(spec.dx<0?2.35:-2.35);
   const farX=arrivalX+(spec.dx<0?-run:run),dir=spec.dx<0?1:-1;
   for(let k=0;k<st;k++){
    const a=farX+dir*k*run/st,b=farX+dir*(k+1)*run/st;
    safePart('stair',Math.min(a,b),0,approachZ-.72,Math.max(a,b),
     (k+1)*rise,approachZ+.72,.055);
   }
   // Landing joins the existing y=6 building floor with exactly shared edge,
   // NEVER a second floor drawn on top of the first one.
   const wallZ=z+(spec.dz<0?spec.d/2:-spec.d/2);
   const landingZ0=Math.min(wallZ,approachZ+.72),landingZ1=Math.max(wallZ,approachZ-.72);
   safePart('skyway',arrivalX-.72,5.7,landingZ0,arrivalX+.72,6,landingZ1,.08);
   stairRoutes.push({id:spec.id,axis:'x',door:arrivalX,far:farX,mid:approachZ,step:rise,steps:st});
  }else{
   const axis=spec.role==='shipyard'?'x':'z';
   const door=axis==='x'?x+(spec.dx<0?spec.w/2:-spec.w/2):
    z+(spec.dz<0?spec.d/2:-spec.d/2);
   const outward=axis==='x'?(spec.dx<0?1:-1):(spec.dz<0?1:-1);
   const far=door+outward*run;
   const stairCenter=(axis==='x'?z:x)+(axis==='x'?2.35:(spec.dx<0?2.35:-2.35));
   for(let k=0;k<st;k++){
    const a=far-outward*(k+1)*run/st,b=far-outward*k*run/st;
    const y=(k+1)*rise;
    if(axis==='x')safePart('stair',Math.min(a,b),0,stairCenter-.72,Math.max(a,b),y,stairCenter+.72,.055);
    else safePart('stair',stairCenter-.72,0,Math.min(a,b),stairCenter+.72,y,Math.max(a,b),.055);
   }
   stairRoutes.push({id:spec.id,axis,center:stairCenter,door,far,step:rise,steps:st});
  }
  // Low, glowing wayfinding over the OPEN street-level doors. Above the
  // player's 1.95 m head and below the 6 m deck.
  const sideZ=z+(spec.dz<0?spec.d/2:-spec.d/2);
  safePart('sign',x-1.7,4.10,sideZ-.17,x+1.7,4.34,sideZ+.17,.7);
  // Alternating industrial interior stations on 3 landable tiers. Their
  // footprints stay in the four real walking rings, not the lift void.
  for(let level=1;level<Math.min(4,spec.levels);level++){
   const y=level*6;
   const cornerX=x-spec.w/2+1.9,cornerZ=z-spec.d/2+1.9;
   safePart('console',cornerX,y,cornerZ,cornerX+1.45,y+1.22,cornerZ+1.85,.26);
   safePart('sign',cornerX+.15,y+1.24,cornerZ+.20,cornerX+1.30,y+1.40,cornerZ+1.60,.83);
  }
 }
 cityGroup='ship-city-boulevards';
 // Roofed cross-dock galleries: real 3.5m headroom, no added floor laid
 // over the existing 12/24m skyways. Landing floors already belong to Stage144.
 for(const sign of [-1,1]){
  const zz=c+sign*34;
  for(const xx of [c-6,c+6]){
   safePart('pylon',xx-.16,24.05,zz-1.52,xx+.16,27.35,zz-1.23);
   safePart('pylon',xx-.16,24.05,zz+1.23,xx+.16,27.35,zz+1.52);
  }
  // Two separated roof trusses do not create overlapping planar strips.
  safePart('canopy',c-7,27.35,zz-1.33,c,27.66,zz+1.33,.18);
  safePart('canopy',c,27.35,zz-1.33,c+7,27.66,zz+1.33,.18);
  // A landmark beacon at the side of each sky street, visibly different
  // from the ordinary black platform props.
  safePart('reactor',c-1.0,27.69,zz-.52,c+1.0,28.36,zz+.52,.52);
 }
 cityGroup='ship-city-ground';
 // Four compact service districts outside the 6m central emergency lane.
 // Their roof heights deliberately differ, keeping coplanar faces apart.
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const x=c+sx*6.1,z=c+sz*17.5,w=3.6,d=4.2;
  safePart('cargo',x-w/2,0,z-d/2,x+w/2,3.43,z+d/2);
  safePart('reactor',x-.52,3.45,z-.52,x+.52,4.22,z+.52,.45);
  safePart('pylon',x+sx*2.25,0,z-1.22,x+sx*2.53,4.8,z-1.0);
 }
 // Loading yards near the central spine: short, navigable cargo piles,
 // maintenance transformers and protected line-of-fire corners.
 for(const side of [-1,1])for(const k of [-1,1]){
  const x=c+side*10.2,z=c+k*4.7;
  safePart('cargo',x-2.0,0,z-1.15,x+2.0,1.84,z+1.15);
  safePart('console',x-1.4,1.85,z-.65,x+1.4,2.25,z+.65,.17);
 }
 // Subtle district-facing dock pylons. All signs are attached to buildings,
 // never to the central 3D corridor used by the Leviathan.
 cityGroup='ship-city-lights';
 for(const spec of FINAL_CITY_TOWERS){
  const x=c+spec.dx,z=c+spec.dz,w=spec.w,d=spec.d;
  for(const sign of [-1,1]){
   safePart('sign',x+sign*(w/2-.80)-.10,11.20,z-1.60,
    x+sign*(w/2-.80)+.10,11.52,z+1.60,.54);
  }
 }

 // STAGE148: REAL compact helical staircases between ALL STOREYS in all
 // ten buildings. Four 90-degree flights / 28 risers per 6m revolution.
 // Rise 6/28 = 0.214286m < 0.245m player step cap. Square spiral is used
 // deliberately: the engine's AABB physics also draws exactly the geometry
 // it collides with. It is not a visual curve with invisible flat stairs.
 for(const spec of FINAL_CITY_TOWERS){
  cityGroup='spiral-'+spec.id;
  const x=c+spec.dx,z=c+spec.dz;
  const rise=6/28,lo=-3.10,hi=3.10,inner=1.75;
  const segment=2*inner/7;
  for(let level=0;level<spec.levels;level++){
   const base=6*level;
   // Southwest starting platform is either ground/floor or previous flight.
   // South run: west to east.
   for(let k=0;k<7;k++){
    const x0=x-inner+k*segment,x1=x0+segment;
    add('stair',x0,base+(k+1)*rise-.19,z+inner,x1,base+(k+1)*rise,z+hi);
   }
   add('landing',x+inner,base+7*rise-.28,z+inner,x+hi,base+7*rise,z+hi);
   // East run: south to north.
   for(let k=0;k<7;k++){
    const z1=z+inner-k*segment,z0=z1-segment;
    add('stair',x+inner,base+(8+k)*rise-.19,z0,x+hi,base+(8+k)*rise,z1);
   }
   add('landing',x+inner,base+14*rise-.28,z+lo,x+hi,base+14*rise,z-inner);
   // North run: east to west.
   for(let k=0;k<7;k++){
    const x1=x+inner-k*segment,x0=x1-segment;
    add('stair',x0,base+(15+k)*rise-.19,z+lo,x1,base+(15+k)*rise,z-inner);
   }
   add('landing',x+lo,base+21*rise-.28,z+lo,x-inner,base+21*rise,z-inner);
   // West run: north to south, ending at the next real building floor.
   for(let k=0;k<7;k++){
    const z0=z-inner+k*segment,z1=z0+segment;
    add('stair',x+lo,base+(22+k)*rise-.19,z0,x-inner,base+(22+k)*rise,z1);
   }
   add('landing',x+lo,base+5.72,z+inner,x-inner,base+6,z+hi);
   // Minimal bannisters on the outer side: NOT across the walking path.
   // Only at 90-degree corners, with no collision at the tread centreline.
   for(const [dx,dz] of [[-3.16,2.45],[2.45,3.16],[3.16,-2.45],[-2.45,-3.16]]){
    add('edge',x+dx-.07,base+1.8,z+dz-.07,
      x+dx+.07,base+2.25,z+dz+.07,.04);
   }
  }
 }
 // Elevated gun-decks from Stage147 remain physically accessible from
 // the new spiral 18m floor; the Leviathan's central orbit is unobstructed.
 for(const spec of FINAL_CITY_TOWERS.filter(t=>t.role==='citadel')){
  cityGroup='lookout-'+spec.id;
  const x=c+spec.dx,z=c+spec.dz,inward=spec.dz<0?1:-1;
  const edgeZ=z+inward*spec.d/2,endZ=edgeZ+inward*3.65;
  const loZ=Math.min(edgeZ,endZ),hiZ=Math.max(edgeZ,endZ);
  add('skyway',x-2.65,17.65,loZ,x+2.65,17.96,hiZ,.06);
  for(const sx of [-1,1]){
   const xx=x+sx*2.35;
   add('edge',xx-.10,18.02,loZ+.35,xx+.10,18.85,hiZ-.35,.12);
  }
  const closeZ=edgeZ+inward*2.75;
  add('canopy',x-2.85,21.15,closeZ-.30,x+2.85,21.40,closeZ+.30,.18);
 }
 // Real mid-height ground cover. Broken wall corners, cargo stacks and
 // service cabinets create safe choices without turning streets into mazes.
 cityGroup='ground-combat-cover';
 for(const sx of [-1,1])for(const sz of [-1,1]){
  for(const zz of [7.5,15.5,23.5]){
   const x=c+sx*(zz<10?9.5:zz<20?12.5:17.0),z=c+sz*zz;
   add('barricade',x-1.8,0,z-1.1,x+1.8,1.48,z-.72);
   add('barricade',x+sx*1.50,0,z-.72,
     x+sx*1.50+.34,1.48,z+1.6);
   add('cargo',x-sx*1.0-.62,0,z+.60,x-sx*1.0+.62,1.94,z+1.70);
  }
 }
 // Long side-street cover near ground bosses, without touching their spawn
 // locations at (c-22,c-8) and (c+22,c+12).
 for(const xx of [-23,23])for(const zz of [-20,20]){
  const x=c+xx,z=c+zz;
  add('cargo',x-2.0,0,z-1.0,x+2.0,1.8,z+1.0);
  add('console',x-1.4,1.84,z-.72,x+1.4,2.14,z+.72,.06);
 }
 // Stage149: extra street furniture and small crossfire nests give the
 // player more deliberate ground choices while keeping the central lanes
 // readable and fully connected.
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const x=c+sx*14,z=c+sz*14;
  add('cargo',x-1.10,0,z-.92,x+1.10,1.56,z+.92);
  add('barricade',x-2.15,0,z+sz*.95,x+.65,1.18,z+sz*1.30);
  add('barricade',x+sx*.95,0,z-2.15,x+sx*1.30,1.18,z+.65);
 }
 for(const sx of [-1,1]){
  const x=c+sx*28;
  for(const zOff of [-17,0,17]){
   const z=c+zOff;
   add('console',x-.92,0,z-.64,x+.92,1.18,z+.64,.05);
   add('cargo',x-1.18,1.22,z-.46,x+1.18,1.86,z+.46);
  }
 }
 // Stage150: curated tactical strongpoints. All these obstacles are REAL
 // collidable volumes and stop hitscan/rockets. Do not place an obstacle on a
 // landing, inside a building doorway, across the boss spawn or in the
 // central entry-to-portal corridor. Candidate sites are checked against all
 // existing ground-level architecture so there is no hidden clipping.
 cityGroup='ground-tactical-pockets';
 const pocketCandidates=[
  [-34,-14],[34,14],[-18,18],[18,-18],
  [-10,-22],[10,22],[-34,14],[34,-14],
  [-18,-18],[18,18],[-10,22],[10,-22]
 ];
 let pocketCount=0;
 for(const [ox,oz] of pocketCandidates){
  if(pocketCount>=12)break;
  const X=c+ox,Z=c+oz;
  if(Math.abs(ox)<6 ||
     Math.hypot(ox+22,oz+8)<5.5 || Math.hypot(ox-22,oz-12)<5.5)continue;
  const clear=parts.every(p=>{
   const b=p.box;
   if(b[1]>=2.05 || b[4]<=0)return true;
   return b[3]<=X-2.15 || b[0]>=X+2.15 ||
          b[5]<=Z-2.15 || b[2]>=Z+2.15;
  });
  if(!clear)continue;
  // A steel shield in front and a short angled return form a genuine
  // L-shaped fighting pocket. The back remains open for flanking / retreat.
  const sx=ox<0?-1:1,sz=oz<0?-1:1;
  add('barricade',X-1.62,0,Math.min(Z+sz*.86,Z+sz*1.14),
    X+1.62,1.64,Math.max(Z+sz*.86,Z+sz*1.14));
  add('barricade',Math.min(X+sx*1.33,X+sx*1.61),0,
    Math.min(Z-sz*1.20,Z+sz*.86),
    Math.max(X+sx*1.33,X+sx*1.61),1.43,
    Math.max(Z-sz*1.20,Z+sz*.86));
  add('cargo',X-sx*.84-.42,0,Z-sz*.66-.40,
    X-sx*.84+.42,1.05,Z-sz*.66+.40);
  pocketCount++;
 }
 // Stage156 — physically usable lower-deck backstreets. Each site is
 // independent, opens into a genuine public lane, and uses no full ceiling.
 // Curated candidate grid + clearance testing prevents overlap with existing
 // stair exits, rooms, boss spawns and the main north-south arterial route.
 cityGroup='lower-alley-districts';
 const lowerSites=[],throughSites=[],offsetX=[];
 // Scan actual ground clearance rather than assuming large empty tiles in an
 // already crowded district. Two-metre scan spacing; placed sites must stay
 // >=5.35m apart and leave real approach clearance for the player/enemies.
 const offsetZ=[];
 for(let v=-40;v<=40;v+=2){offsetX.push(v);offsetZ.push(v);}
 const noBuild=[
  [0,-36,6],[0,42,6],[-22,-8,7],[20,12,7],
  ...FINAL_CITY_TOWERS.flatMap(spec=>[
   [spec.dx,spec.dz-spec.d/2-2.1,3.0],
   [spec.dx,spec.dz+spec.d/2+2.1,3.0],
   [spec.dx-spec.w/2-2.1,spec.dz,2.5],
   [spec.dx+spec.w/2+2.1,spec.dz,2.5]
  ]),
  [-17,4.4,3],[17,-11.6,3],[-16,-10,3],[24,-10,3]
 ];
 const ALLEY_HALF=2.14;
 const turn=(u,v,r)=>r===0?[u,v]:r===1?[-v,u]:r===2?[-u,-v]:[v,-u];
 const block=(kind,X,Z,u0,v0,u1,v1,y0,y1,r,em=0)=>{
  const corners=[turn(u0,v0,r),turn(u0,v1,r),turn(u1,v0,r),turn(u1,v1,r)];
  const xs=corners.map(p=>p[0]),zs=corners.map(p=>p[1]);
  add(kind,X+Math.min(...xs),y0,Z+Math.min(...zs),
      X+Math.max(...xs),y1,Z+Math.max(...zs),em);
 };
 for(let iz=0;iz<offsetZ.length;iz++)for(let ix=0;ix<offsetX.length;ix++){
  if(lowerSites.length>=34)break;
  const ox=offsetX[ix],oz=offsetZ[iz],X=c+ox,Z=c+oz;
  if(Math.abs(ox)<7 || Math.abs(oz)>40 || Math.abs(ox)>40)continue;
  if(noBuild.some(([nx,nz,r])=>Math.hypot(nx-ox,nz-oz)<r+ALLEY_HALF))continue;
  if(lowerSites.some(q=>Math.hypot(q.ox-ox,q.oz-oz)<5.55))continue;
  const near=parts.some(p=>{
   const b=p.box;
   if(b[1]>3.4||b[4]<.05)return false;
   return b[0]<X+ALLEY_HALF+.33 && b[3]>X-ALLEY_HALF-.33 &&
          b[2]<Z+ALLEY_HALF+.33 && b[5]>Z-ALLEY_HALF-.33;
  });
  if(near)continue;
  const r=(ix*3+iz*5)%4,type=(ix+iz*2)%4;
  cityGroup=`lower-alley-${lowerSites.length}-${ox}-${oz}`;
  // North (v=-2) is always the mouth; rotated variants open toward other
  // streets. Side-walls are set back from the 2.7m clear interior channel.
  // Stage157: alternate sites are transformed into TWO-EXIT walk-through
  // service streets, rather than multiplying single-entrance dead ends.
  // Same pre-cleared 4.28m footprint, no extra obstruction of public roads.
  const through=lowerSites.length%2===0;
  if(through){
   // Parallel structural walls create entrances at BOTH v=-2.3 and v=+2.3.
   // Center u=0 is kept completely clear for a full-size robot.
   block('facade',X,Z,-2.04,-1.92,-1.75,1.92,0,2.88,r);
   block('facade',X,Z,1.75,-1.92,2.04,1.92,0,2.72,r);
   // Staggered full-physics cover at the margins allows flanking without
   // shutting the 2.9m centre line or making a fake one-way shortcut.
   block('barricade',X,Z,-1.65,-.68,-.90,.14,0,1.35,r);
   block('barricade',X,Z,.90,.30,1.65,1.08,0,1.45,r);
   block('cargo',X,Z,-1.60,1.20,-1.07,1.73,0,1.10,r);
   throughSites.push({x:X,z:Z,ox,oz,rotation:r,group:cityGroup});
  }else if(type===0){
   block('facade',X,Z,-2.05,-1.92,-1.74,.95,0,2.80,r);
   block('facade',X,Z,1.74,-.75,2.05,1.92,0,2.80,r);
   block('barricade',X,Z,-1.62,1.64,.1,1.95,0,1.46,r);
   block('cargo',X,Z,.85,1.10,1.55,1.70,0,1.75,r);
  }else if(type===1){
   block('facade',X,Z,-2.04,-1.95,-1.75,.70,0,2.70,r);
   block('facade',X,Z,1.75,-.70,2.04,1.95,0,2.70,r);
   block('barricade',X,Z,-.70,1.03,.90,1.28,0,1.26,r);
   block('cargo',X,Z,-1.45,1.47,-.83,1.91,0,1.42,r);
  }else if(type===2){
   block('facade',X,Z,-2.04,-1.96,-1.74,1.92,0,2.86,r);
   block('facade',X,Z,-1.74,1.64,.23,1.94,0,2.86,r);
   block('barricade',X,Z,1.03,.72,1.95,1.04,0,1.50,r);
   block('console',X,Z,-1.38,.85,-.59,1.31,0,1.20,r);
  }else{
   block('facade',X,Z,-2.04,-1.95,-1.75,1.94,0,2.85,r);
   block('facade',X,Z,-1.75,1.66,.42,1.96,0,2.85,r);
   block('cargo',X,Z,1.15,.75,1.82,1.42,0,1.80,r);
   block('barricade',X,Z,.39,-.75,.65,.35,0,1.16,r);
  }
  block('sign',X,Z,-1.55,1.45,-.85,1.60,2.96,3.15,r,.34);
  lowerSites.push({x:X,z:Z,ox,oz,rotation:r,type,group:cityGroup});
 }
 finalLowerAlleySitesCached=lowerSites;
 finalThroughLaneSitesCached=throughSites;
 return finalArenaPropsCached=parts;
}

function buildFinalMegaArena(){
 mapSize=FINAL_ARENA_SIZE;const c=Math.floor(mapSize/2);
 sectorStyle=17;sectorArchitecture='НЕБЕСНЫЙ РАЗЛОМ · ГОРОД НА КОРАБЛЕ';worldMapBoss=true;
 const m=Array.from({length:mapSize},(_,z)=>Array.from({length:mapSize},(_,x)=>
   x>=9&&x<mapSize-9&&z>=9&&z<mapSize-9?0:1));
 // Perimeter promenades open four cardinal wings: no sealed rooms or maze
 // choke-points; the playfield is 91×91 contiguous traversable floor tiles.
 for(const side of [-1,1])for(const t of [-32,32]){
  const x=c+side*41,z=c+t;
  // A short forked guard position WITHOUT an isolated/restricted volume.
  for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++)m[z+dz][x+dx]=0;
 }
 mapCells=m;
 spawnX=c+.5;spawnZ=c-36+.5;
 portal={x:c+.5,z:c+42.5};
 mapRooms=[{x:c+.5,z:c+.5,w:77,h:77},
  ...FINAL_SKY_ISLANDS.map(s=>({x:c+s.dx+.5,z:c+s.dz+.5,w:s.w,h:s.h}))];
 mapFeatures=[{x:c+.5,z:c+.5,kind:3,phase:0}];
 balconyPlans=[];balconySpecs=[];galleryPlans=[];gallerySpecs=[];
 skyFeaturePlans=[];skyFeatureSpecs=[];midlevelPlans=[];midlevelSpecs=[];
 landmarkPlans=[];landmarkSpecs=[];tacticalRisePlan=null;tacticalRiseSpecs=[];
 tacticalZone=null;secondaryYard=null;bossApproachPlan=null;bossCourtPlan=null;
 ordinaryCourtPlan=null;relayFortPlan=null;extractionCourtPlan=null;
 heightCells=new Float32Array(mapSize*mapSize);
 deckCells=new Float32Array(mapSize*mapSize);
 stairStages=[];bridgeSpecs=[];skyDeckSpecs=[];
 for(const s of FINAL_SKY_ISLANDS){
  const x=c+s.dx,z=c+s.dz;
  for(let dz=0;dz<s.h;dz++)for(let dx=0;dx<s.w;dx++){
   const X=x+dx-Math.floor(s.w/2),Z=z+dz-Math.floor(s.h/2);
   if(mapCells[Z]?.[X]===0)deckCells[Z*mapSize+X]=s.y;
  }
  skyDeckSpecs.push({x:x+.5,z:z+.5,y:s.y,radius:Math.max(s.w,s.h)/2,
   airborneOnly:true});
 }
 navField=null;navClock=0;portalRouteField=null;
 createWorldMesh(100);
}

function buildMap(level){
  stage162Level=level;
  if(level===100)return buildFinalMegaArena();
  mapSize=55+8*Math.min(2,Math.floor((level-1)/6));
  const center=Math.floor(mapSize/2),boss=level%5===0;
  worldMapBoss=boss;
  let seed=(Math.imul(level,2654435761) ^ 0x75931c5b)>>>0;
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const irand=(lo,hi)=>lo+Math.floor(rng()*(hi-lo+1));
  const m=Array.from({length:mapSize},()=>Array(mapSize).fill(1));
  const rooms=[];
  sectorStyle=(level===legacyResumeSector?(level-1)%legacyResumeDivisor:(level-1)%18);
  sectorArchitecture=['ЦИТАДЕЛЬ','РЕАКТОРНЫЕ КОЛЬЦА','БАСТИОНЫ НАД ПЛОЩАДЬЮ','НЕБЕСНЫЕ ДОКИ','АМФИТЕАТР КАРНИЗОВ','ГРУЗОВЫЕ ВЕРФИ','ГОРОД БАЛКОНОВ','ЗАТОПЛЕННЫЙ ТРАНЗИТ','ЗВЁЗДНАЯ ОБСЕРВАТОРИЯ','КАМЕННЫЙ КАНЬОН','КРИСТАЛЬНАЯ ГАВАНЬ','ТИТАНОВАЯ КУЗНЯ','ВЕРТИКАЛЬНАЯ ВЕРФЬ','ЛЕСТНИЧНАЯ ЦИТАДЕЛЬ','ВОЗДУШНЫЙ КОЛЛЕКТОР','ТИТАНОВЫЙ АТРИУМ','КРИОГЕННЫЙ ШПИЛЬ','ГРАВИТАЦИОННАЯ ФАБРИКА'][sectorStyle];
  function carve(x,z,r=0){for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++){
    let xx=x+dx,zz=z+dz;
    if(xx>1&&zz>1&&xx<mapSize-2&&zz<mapSize-2)m[zz][xx]=0;
  }}
  function rect(x,z,w,h){for(let j=z;j<z+h;j++)for(let i=x;i<x+w;i++)carve(i,j)}
  function road(a,b,wide=1,reverse=false){
    let horizontalFirst=reverse?false:(((a.x*17+a.z*11+b.x*7+level)%3)!==0);
    if(horizontalFirst){for(let x=Math.min(a.x,b.x);x<=Math.max(a.x,b.x);x++)carve(x,a.z,wide);for(let z=Math.min(a.z,b.z);z<=Math.max(a.z,b.z);z++)carve(b.x,z,wide)}
    else{for(let z=Math.min(a.z,b.z);z<=Math.max(a.z,b.z);z++)carve(a.x,z,wide);for(let x=Math.min(a.x,b.x);x<=Math.max(a.x,b.x);x++)carve(x,b.z,wide)}
  }
  const hub={x:center,z:center};
  rect(center-(boss?11:6),center-(boss?11:6),boss?23:13,boss?23:13);
  rooms.push(hub);
  if(sectorStyle>=14)rect(center-16,center-16,33,33); // guaranteed safe two-floor transit hub
  // Ten genuinely different spatial blueprints. Alternate routes are always
  // carved into the same connected cell grid used by AI and projectile tracing.
  const count=12,ringR=(mapSize-1)*.34;
  let anchors=[];
  const chamber=(x,z,w=9,h=9)=>{
    x=clamp(Math.round(x),6,mapSize-7);z=clamp(Math.round(z),6,mapSize-7);
    const p={x,z,w,h};anchors.push(p);
    rect(x-Math.floor(w/2),z-Math.floor(h/2),w,h);rooms.push(p);
    return p;
  };
  if(sectorStyle===0||sectorStyle===1||sectorStyle===3){
    // Original circular citadel network; each variant has its own cross links.
    for(let k=0;k<count;k++){
      const a=k*TAU/count-Math.PI/2,r=ringR+irand(-2,2);
      chamber(center+Math.cos(a)*r+irand(-2,2),center+Math.sin(a)*r+irand(-2,2),irand(7,11),irand(7,11));
    }
    anchors.forEach((p,k)=>{
      road(p,hub,sectorStyle===0||boss?2:1);
      if(k%2===0||sectorStyle!==4)road(p,anchors[(k+1)%count],sectorStyle===1?2:1);
      if(sectorStyle===3&&k%3===0)road(p,anchors[(k+3)%count],1,true);
    });
  }else if(sectorStyle===2){
    // FOUR BASTIONS: open central square, fortress courts at the corners;
    // each bastion receives its own climbable upper firing balcony below.
    rect(center-10,center-10,21,21);
    for(const dx of [-17,17])for(const dz of [-14,14]){
      const fort=chamber(center+dx,center+dz,13,11);
      road(fort,{x:center+Math.sign(dx)*9,z:fort.z},2);
      road({x:center+Math.sign(dx)*9,z:fort.z},hub,1,dz>0);
    }
    road(anchors[0],anchors[1],2);road(anchors[2],anchors[3],2);
    road(anchors[0],anchors[2],1,true);road(anchors[1],anchors[3],1,true);
  }else if(sectorStyle===4){
    // AMPHITHEATRE: broad central arena; radial spectator arcades outside it.
    rect(center-13,center-13,27,27);
    for(let k=0;k<8;k++){
      const a=k*TAU/8,rad=mapSize*.33;
      chamber(center+Math.cos(a)*rad,center+Math.sin(a)*rad,11,11);
    }
    anchors.forEach((p,k)=>{
      road(p,hub,k%2===0?2:1);
      road(p,anchors[(k+1)%anchors.length],1,k%2===1);
    });
  }else if(sectorStyle===5){
    // CARGO SHIPYARD: two rows of long rectangular hangars; broad freight
    // corridors, transverse gantries and a central transport spine.
    for(const side of [-1,1])for(let i=0;i<5;i++){
      const x=7+i*(mapSize-14)/4,z=center+side*(mapSize*.26);
      chamber(x,z,8,11);
    }
    rect(center-2,5,5,mapSize-10);
    rect(5,center-2,mapSize-10,5);
    anchors.forEach((p,k)=>{road(p,{x:p.x,z:center},2);road({x:p.x,z:center},hub,2);
      if(k%5!==4)road(p,anchors[k+1],1);
    });
  }else if(sectorStyle===6){
    // BALCONY CITY: one long main street with alternating tenement courts,
    // diagonal bypasses and upper galleries overlooking the street.
    rect(center-4,4,9,mapSize-8);
    rect(5,center-3,mapSize-10,7);
    for(let i=0;i<4;i++)for(const side of [-1,1]){
      const z=center-18+i*12,x=center+side*17;
      const r=chamber(x,z,11,11);
      road(r,{x:center,z:r.z},2,i%2===0);
      if(i>0)road(r,anchors[2*(i-1)+(side===-1?0:1)],1,side>0);
    }
  }else if(sectorStyle===7){
    // FLOODED TRANSIT: winding channel with lateral pumping-station chambers.
    const left=7,right=mapSize-8;
    let last=hub;
    for(let i=0;i<11;i++){
      const u=i/10,x=left+(right-left)*u;
      const z=center+Math.sin(i*1.16)*(mapSize*.23);
      const p=chamber(x,z,(i%3===0?11:7),(i%3===0?10:8));
      road(last,p,i%3===0?2:1,i%2===0);last=p;
      if(i>2&&i%3===0)road(p,anchors[i-3],1,true);
    }
    road(last,hub,1,true);
    rect(center-3,center-3,7,7);
  }else if(sectorStyle===8){
    // OBSERVATORY: concentric viewing decks with radial routes and a central
    // telescope nave. Distinct loops create several ways around obstacles.
    for(let ring=0;ring<2;ring++){
      const radius=ring===0?mapSize*.21:mapSize*.36;
      for(let k=0;k<8;k++){
        const a=k*TAU/8+(ring?Math.PI/8:0);
        chamber(center+Math.cos(a)*radius,center+Math.sin(a)*radius,ring?8:7,ring?8:7);
      }
    }
    for(let ring=0;ring<2;ring++)for(let k=0;k<8;k++){
      const p=anchors[ring*8+k];
      road(p,anchors[ring*8+(k+1)%8],1);
      if(ring===0)road(p,hub,1);
      else road(p,anchors[k],1,true);
    }
    rect(center-8,center-4,17,9);
  }else if(sectorStyle===10){
    // CRYSTAL HARBOR: two transverse harbor lanes, four quay decks,
    // loop bridges around water channels, plus maintenance slips.
    rect(5,center-2,mapSize-10,5);rect(center-2,5,5,mapSize-10);
    for(let side of [-1,1])for(let k=0;k<5;k++){
      const xx=8+k*(mapSize-16)/4, zz=center+side*mapSize*.28;
      const p=chamber(xx,zz,10,k%2===0?9:12);
      road(p,{x:p.x,z:center},1,k%2===0);
      if(k>0)road(p,anchors[anchors.length-2],1,true);
    }
    for(let u=0;u<4;u++){
      const x=8+u*(mapSize-16)/3;
      rect(Math.floor(x)-1,8,3,mapSize-16);
    }
  }else if(sectorStyle===11){
    // TITANIUM FORGE: concentric rectangular furnace rings,
    // cross-shaped slag channels and broad service bypasses.
    for(let radius=9;radius<mapSize*.44;radius+=9){
      const r=Math.round(radius);
      for(const side of [-1,1])for(let k=-1;k<=1;k++){
        const p=chamber(center+k*r*.74,center+side*r,8,8);
        road(p,{x:center,z:center+side*r},2,k%2===0);
      }
      rect(center-r,center-r,2*r+1,3);rect(center-r,center+r-2,2*r+1,3);
      rect(center-r,center-r,3,2*r+1);rect(center+r-2,center-r,3,2*r+1);
    }
    rect(center-2,4,5,mapSize-8);rect(4,center-2,mapSize-8,5);
  }else if(sectorStyle===12){
    // VERTICAL SHIPYARD: freight chambers connected with a spine and
    // raised gantries / accessible stair decks in the later elevation pass.
    rect(center-3,5,7,mapSize-10);
    for(let k=0;k<4;k++){
      const zz=10+k*(mapSize-20)/3;
      for(const side of [-1,1]){
        const r=chamber(center+side*(mapSize*.27),zz,11,11);
        road(r,{x:center,z:zz},2,k%2===0);
        if(k>0)road(r,anchors[anchors.length-3],1,true);
      }
    }
    rect(7,center-2,mapSize-14,5);
  }else if(sectorStyle===13){
    // STAIRKEEP: monumental central amphitheatre plus paired stair landings.
    rect(center-10,center-10,21,21);
    for(let ring=0;ring<2;ring++){
      const radius=ring===0?mapSize*.24:mapSize*.37;
      for(let k=0;k<8;k++){
        const angle=k*TAU/8+(ring?Math.PI/8:0);
        chamber(center+Math.cos(angle)*radius,center+Math.sin(angle)*radius,11,11);
      }
    }
    anchors.forEach((r,k)=>{
      road(r,k<8?hub:anchors[k-8],2,k%2===0);
      road(r,anchors[(k<8?0:8)+((k+1)%8)],1);
    });
    rect(center-3,4,7,mapSize-8);
  }else if(sectorStyle===14){
    // SKY COLLECTOR: a giant open industrial crossing, two wide service
    // boulevards, elevated central tram bridge and 12 distribution galleries.
    rect(center-3,4,7,mapSize-8);
    rect(4,center-3,mapSize-8,7);
    for(let k=0;k<6;k++)for(const side of [-1,1]){
      const x=7+k*(mapSize-14)/5,z=center+side*(mapSize*.34);
      const p=chamber(x,z,9+(k%2)*2,10);
      road(p,{x:p.x,z:center},2,k%2===0);
      if(k>0)road(p,anchors[anchors.length-3],1,true);
    }
    for(let i=0;i<3;i++){
      const zz=7+i*(mapSize-14)/2;
      rect(center-13,Math.round(zz)-1,27,3);
    }
  }else if(sectorStyle===15){
    // TITANIUM ATRIUM: oversized concentric reactor sanctum with two
    // service rings, intersecting ramps and a walkable upper inspection deck.
    rect(center-18,center-9,37,19);
    for(let ring=0;ring<2;ring++)for(let k=0;k<8;k++){
      const a=k*TAU/8+(ring?Math.PI/8:0);
      const r=ring?mapSize*.37:mapSize*.27;
      const p=chamber(center+Math.cos(a)*r,center+Math.sin(a)*r,11,11);
      road(p,ring?anchors[k]:hub,2,k%2===0);
      if(k>0)road(p,anchors[ring*8+((k+7)%8)],1);
    }
    rect(center-2,4,5,mapSize-8);
    rect(4,center-2,mapSize-8,5);
  }else if(sectorStyle===16){
    // CRYOGENIC SPIRE: a long insulated transport shaft, staggered cold
    // chambers and transverse bypasses with a south-to-north main passage.
    rect(center-2,4,5,mapSize-8);
    for(let k=0;k<7;k++){
      const z=6+k*(mapSize-12)/6;
      const side=(k%2===0?-1:1),span=mapSize*.28;
      const r=chamber(center+side*span,z,9,11);
      road(r,{x:center,z:r.z},1,k%2===0);
      // Alternate compression chambers on the opposite side.
      const other=chamber(center-side*span*.75,z+((k%3)-1)*2,7,7);
      road(other,{x:center,z:other.z},1,k%2!==0);
      if(k>0){road(r,anchors[(k-1)*2],1,true);road(other,anchors[(k-1)*2+1],1,false);}
    }
    // Two wide cross-decks break the uniform corridor silhouette.
    rect(5,center-8,mapSize-10,3);
    rect(5,center+6,mapSize-10,3);
  }else if(sectorStyle===17){
    // GRAVITY FACTORY: an expanding spiral of industrial halls with
    // occasional cross-cuts back to the core and multiple loop bypasses.
    let prev=hub;
    for(let k=0;k<15;k++){
      const angle=k*TAU/4.8+.28,rr=6+1.15*k;
      const r=chamber(center+Math.cos(angle)*rr,center+Math.sin(angle)*rr,8+(k%3),9+(k%2));
      road(prev,r,1+(k%4===0?1:0),k%2===0);
      if(k%4===2)road(hub,r,1,true);
      if(k>=5&&k%5===0)road(r,anchors[k-5],1,k%2!==0);
      prev=r;
    }
    road(prev,hub,2,true);
    // Massive service quadrants with central magnetic stabilizer.
    rect(center-3,center-3,7,7);
    rect(5,center-2,mapSize-10,5);
  }else{
    // STONE CANYON: a zigzag main ravine and wider open overlooks;
    // the balcony ledges above its turns are reachable by ground stairs.
    rect(center-3,4,7,mapSize-8);
    let previous=hub;
    for(let i=0;i<7;i++){
      const z=7+i*(mapSize-14)/6;
      const x=center+(i%2===0?-16:16);
      const ledge=chamber(x,z,11,10);
      road(ledge,{x:center,z:ledge.z},2,i%2===1);
      road(previous,ledge,1,i%2===0);
      previous=ledge;
    }
    rect(6,center-2,mapSize-12,5);
  }
  // Service alcoves and optional second loops increase traversable area.
  for(let k=0;k<(sectorStyle<5?10:5)+(mapSize-55)/4;k++){
    const r=irand(3,mapSize-9),z=irand(3,mapSize-9);
    let w=irand(4,7),h=irand(4,7);
    rect(r,z,w,h);
    const p={x:r+Math.floor(w/2),z:z+Math.floor(h/2),w,h};
    const nearest=anchors.slice().sort((a,b)=>hypot(a.x-p.x,a.z-p.z)-hypot(b.x-p.x,b.z-p.z))[0];
    road(p,nearest,sectorStyle===4?1:2);rooms.push(p);
  }
  // One level-specific tactical zone in the OUTER combat field. Large boss
  // halls are preserved; ordinary stages gain a compact, differently shaped
  // encounter instead of another instance of the same maze concept.
  const tacticKind=((Math.floor((level-1)/18)*5)+sectorStyle*3)%8;
  const orientation=(level+sectorStyle)%4;
  const tacticalCandidates=[];
  for(let cz=9;cz<=mapSize-10;cz+=4)for(let cx=9;cx<=mapSize-10;cx+=4){
    if(hypot(cx-center,cz-center)<mapSize*.33)continue;
    // Leave the entire already-unique 1.32m landmark and its six real risers
    // intact. A separate tactical annex must start on ordinary ground.
    if(!isBalconySector()&&Math.abs(cx-center)<18&&
       Math.abs(cz-(center-(sectorStyle>=14?16:12)))<18)continue;
    const plan={cx,cz,kind:tacticKind,orientation},tiles=tacticalCells(plan);
    if(tiles.some(p=>p.x<3||p.z<3||p.x>=mapSize-3||p.z>=mapSize-3))continue;
    const chosen=new Set(tiles.map(p=>p.z*mapSize+p.x));
    let oldWallOpenings=0,coverWalls=0;
    for(let z=cz-6;z<=cz+6;z++)for(let x=cx-6;x<=cx+6;x++)if(m[z]?.[x]){
      if(chosen.has(z*mapSize+x))oldWallOpenings++;
      else coverWalls++;
    }
    if(oldWallOpenings<14||coverWalls<14)continue;
    tacticalCandidates.push({plan,score:oldWallOpenings*.65+coverWalls*.19-
      hypot(cx-center,cz-center)*.11});
  }
  tacticalCandidates.sort((a,b)=>b.score-a.score||a.plan.cx-b.plan.cx||a.plan.cz-b.plan.cz);
  const selected=tacticalCandidates.length?
    tacticalCandidates[(Math.floor(level/7)+sectorStyle)%Math.min(5,tacticalCandidates.length)]:null;
  if(selected){
    tacticalZone={...selected.plan,name:tacticalNames[tacticKind]};
    for(const p of tacticalCells(tacticalZone))carve(p.x,p.z);
    const annex={x:tacticalZone.cx,z:tacticalZone.cz};
    road(annex,hub,1,level%2===0);
    // Two other entrances turn the annex into a genuine flanking loop; a
    // single L-shaped spur could cross a bridge's solid stair cheek.
    const neighbors=anchors.slice().sort((a,b)=>
      hypot(a.x-tacticalZone.cx,a.z-tacticalZone.cz)-
      hypot(b.x-tacticalZone.cx,b.z-tacticalZone.cz));
    for(let k=0;k<Math.min(2,neighbors.length);k++)
      road(annex,neighbors[k],1,(level+k)%2===1);
    rooms.push({x:tacticalZone.cx,z:tacticalZone.cz,w:12,h:12});
  }else tacticalZone=null;
  secondaryYard=null;
  bossApproachPlan=null;
  // A second, separately planned encounter on every ordinary level. Unlike
  // the first eight shared motifs, ten families each have eight genuinely
  // distinct flanking footprints (80 designs over 80 non-boss levels).
  if(!boss){
    const kind=Math.floor((level-1)/10)%10;
    const slot=(level-1)%10,variant=slot<4?slot:slot-1;
    const orientation=(level*7+sectorStyle)%4;
    const options=[];
    for(let cz=9;cz<=mapSize-10;cz+=3)for(let cx=9;cx<=mapSize-10;cx+=3){
      if(hypot(cx-center,cz-center)<mapSize*.32)continue;
      if(tacticalZone&&hypot(cx-tacticalZone.cx,cz-tacticalZone.cz)<20)continue;
      if(hypot(cx-center,cz-(center-(sectorStyle>=14?16:12)))<14)continue;
      if(isBalconySector()&&[-17,17].some(dx=>[-14,14].some(dz=>
        hypot(cx-center-dx,cz-center-dz)<12)))continue;
      const plan={cx,cz,kind,variant,orientation},tiles=secondaryYardCells(plan);
      if(tiles.some(p=>p.x<=3||p.z<=3||p.x>=mapSize-4||p.z>=mapSize-4))continue;
      const local=new Set(tiles.map(p=>p.z*mapSize+p.x));
      let oldWalls=0,remainingWalls=0;
      for(let z=cz-7;z<=cz+7;z++)for(let x=cx-7;x<=cx+7;x++){
        if(!m[z]?.[x])continue;
        if(local.has(z*mapSize+x))oldWalls++;
        else remainingWalls++;
      }
      if(oldWalls<12||remainingWalls<15)continue;
      options.push({plan,score:oldWalls*.61+remainingWalls*.21-
        hypot(cx-center,cz-center)*.1});
    }
    options.sort((a,b)=>b.score-a.score||a.plan.cx-b.plan.cx||a.plan.cz-b.plan.cz);
    const choice=options.length?
      options[(level+sectorStyle)%Math.min(6,options.length)]:null;
    if(choice){
      secondaryYard={...choice.plan,name:secondaryYardNames[kind]};
      for(const p of secondaryYardCells(secondaryYard))carve(p.x,p.z);
      const gate={x:secondaryYard.cx,z:secondaryYard.cz};
      road(gate,hub,1,level%2===0);
      if(tacticalZone)road(gate,{x:tacticalZone.cx,z:tacticalZone.cz},0,level%3===0);
      const nearest=anchors.slice().sort((a,b)=>
        hypot(a.x-gate.x,a.z-gate.z)-hypot(b.x-gate.x,b.z-gate.z))[0];
      if(nearest)road(gate,nearest,1,level%2===1);
      rooms.push({...gate,w:12,h:12});
    }
  }else{
    // Stage69: the five monumental overhead themes now have twenty DISTINCT
    // ground assault complexes as well. Keep the original 23x23 boss hall,
    // stairs and roof structures intact: these cells only REMOVE maze walls.
    const order=level/5-1,kind=order%5,variant=Math.floor(order/5);
    const orientation=(level+sectorStyle*3)%4;
    const choices=[];
    for(let cz=9;cz<=mapSize-10;cz+=3)for(let cx=9;cx<=mapSize-10;cx+=3){
      if(hypot(cx-center,cz-center)<mapSize*.26)continue;
      if(tacticalZone&&hypot(cx-tacticalZone.cx,cz-tacticalZone.cz)<14)continue;
      if(!isBalconySector()&&
        hypot(cx-center,cz-(center-(sectorStyle>=14?16:12)))<14)continue;
      // The four balcony families place their two mid-height roofed posts
      // near the central east-west strip. Keep a ground assault site away.
      if(isBalconySector()&&Math.abs(cz-center)<10&&
         Math.abs(cx-center)<23)continue;
      if(isBalconySector()&&[-17,17].some(dx=>[-14,14].some(dz=>
        hypot(cx-center-dx,cz-center-dz)<9)))continue;
      const plan={cx,cz,kind,variant,orientation},tiles=bossApproachCells(plan);
      if(tiles.some(p=>p.x<=3||p.z<=3||p.x>=mapSize-4||p.z>=mapSize-4))continue;
      const local=new Set(tiles.map(p=>p.z*mapSize+p.x));
      let opened=0,cover=0;
      for(let z=cz-7;z<=cz+7;z++)for(let x=cx-7;x<=cx+7;x++){
        if(!m[z]?.[x])continue;
        if(local.has(z*mapSize+x))opened++;
        else cover++;
      }
      if(opened<8||cover<6)continue;
      choices.push({plan,score:opened*.30+cover*1.2-
        hypot(cx-center,cz-center)*.08});
    }
    choices.sort((a,b)=>b.score-a.score||a.plan.cx-b.plan.cx||a.plan.cz-b.plan.cz);
    const selected=choices.length?choices[0]:null;
    if(selected){
      bossApproachPlan={...selected.plan,name:bossApproachNames[kind]};
      for(const p of bossApproachCells(bossApproachPlan))carve(p.x,p.z);
      const approach={x:bossApproachPlan.cx,z:bossApproachPlan.cz};
      road(approach,hub,1,level%2===0);
      if(tacticalZone)road(approach,{x:tacticalZone.cx,z:tacticalZone.cz},0,level%3===0);
      const near=anchors.slice().sort((a,b)=>
        hypot(a.x-approach.x,a.z-approach.z)-hypot(b.x-approach.x,b.z-approach.z))[0];
      if(near)road(approach,near,1,level%2===1);
      rooms.push({...approach,w:12,h:12});
    }
  }
  // Covers may never re-seal a deliberate walkable tactical corridor. Keep
  // this separate from rooftop placement reservations: those are crowded.
  const tacticalProtected=new Set(tacticalZone?
    tacticalCells(tacticalZone).map(p=>p.z*mapSize+p.x):[]);
  if(secondaryYard)for(const p of secondaryYardCells(secondaryYard))
    tacticalProtected.add(p.z*mapSize+p.x);
  if(bossApproachPlan)for(const p of bossApproachCells(bossApproachPlan))
    tacticalProtected.add(p.z*mapSize+p.x);
  // Stage50: balcony approaches are carved into the *same* traversable
  // ground grid. There is no second ground floor and no flight requirement.
  // Stair treads and deck plates are installed later from these plans.
  balconyPlans=[];galleryPlans=[];skyFeaturePlans=[];midlevelPlans=[];landmarkPlans=[];
  const galleryProtected=new Set();
  // V61–63: fourteen explicitly different physical landmark blueprints replace
  // the old generic centred square / repeated flat combat-floor formula.
  // Their open ground is carved before cover placement and connectivity BFS.
  const landmarkKind={0:'citadel',1:'reactor',3:'docks',5:'shipyard',
    7:'flood',8:'observatory',10:'harbor',11:'forge',12:'vertical',13:'stairkeep',
    14:'collector',15:'atrium',16:'cryo',17:'gravity'}[sectorStyle];
  if(landmarkKind){
    // Existing industrial sky bridges span the central arena. Place their
    // distinct, ground-accessible low landmarks beyond their true supports,
    // retaining enough vertical headroom to pass under those upper decks.
    const spec={kind:landmarkKind,cx:center,
      cz:center-(sectorStyle>=14?16:12)};
    landmarkPlans.push(spec);
    for(const p of landmarkCells(spec)){
      carve(p.x,p.z,1);
      galleryProtected.add(p.z*mapSize+p.x);
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])
        galleryProtected.add((p.z+dz)*mapSize+p.x+dx);
    }
    // Both ground-floor approaches and the elevated stairs are part of the
    // same reachable world; no flight or teleport is required.
    const eastDistance=landmarkKind==='gravity'?15:
      sectorStyle>=14?14:landmarkKind==='observatory'?16:
      landmarkKind==='forge'?14:landmarkKind==='stairkeep'?10:13;
    const foot=landmarkKind==='docks'?{x:center,z:center-24}:
      {x:center+eastDistance,z:center-12};
    road(foot,hub,1,landmarkKind==='reactor');
  }
  if(isBalconySector()){
    function balconySite(cx,cz,axis,side,steps=10,featureIndex=null){
      cx=Math.round(cx);cz=Math.round(cz);
      const edge=side>0?2:-1;
      const point=(u,v)=>axis==='x'?{x:cx+u,z:cz+v}:{x:cx+v,z:cz+u};
      const foot=point(edge+side*(steps+1),0);
      for(let u=-1;u<=2;u++)for(let v=-3;v<=3;v++){
        const p=point(u,v);carve(p.x,p.z);
      }
      for(let k=1;k<=steps+1;k++)for(let v=-3;v<=3;v++){
        const p=point(edge+side*k,v);carve(p.x,p.z);
      }
      // Keep open ground beneath the exposed overlook. Without this buffer
      // a player could jump off the balcony straight into an uncarved wall.
      const opposite=side>0?-1:2;
      for(let k=1;k<=3;k++)for(let v=-3;v<=3;v++){
        const p=point(opposite-side*k,v);carve(p.x,p.z);
      }
      // Tie the lower stair entrance back to existing public walkways.
      road(foot,hub,1,axis==='z');
      balconyPlans.push({cx,cz,axis,side,steps,
        ...(featureIndex===null?{}:{alternate:true,featureIndex})});
    }
    if(sectorStyle===2){
      for(const dx of [-17,17])for(const dz of [-14,14]){
        balconySite(center+dx,center+dz,'x',dx<0?1:-1,dz<0?14:10);
      }
    }else if(sectorStyle===4){
      for(const side of [-1,1]){
        balconySite(center+side*18,center-7,'x',-side,10);
        balconySite(center+side*18,center+7,'x',-side,14);
        balconySite(center+side*7,center+side*19,'z',-side,10);
      }
    }else if(sectorStyle===6){
      for(const [i,z] of [center-18,center-6,center+6,center+18].entries()){
        const side=i%2===0?-1:1;
        balconySite(center+side*17,z,'x',-side,z===center+18?14:10);
      }
    }else{
      for(let i=0;i<5;i++){
        const side=i%2===0?-1:1;
        balconySite(center+side*17,center-18+i*9,'x',-side,i%2===0?14:10);
      }
    }
    // Stage51: horizontal galleries over the bastions/amphitheatre, and
    // longitudinal gallery runs over the balcony city/canyon. Each route
    // starts and finishes at a real, stair-accessible overlook. Its U shape
    // leaves every stair flight open to the sky.
    galleryPlans=sectorStyle===2?[[0,2],[1,3]]:
      sectorStyle===4?[[0,3],[1,4]]:
      sectorStyle===6?[[0,2]]:[[0,2],[2,4],[1,3]];
    for(const [a,b] of galleryPlans){
      for(const {x,z} of balconyGalleryCells(balconyPlans[a],balconyPlans[b])){
        carve(x,z);
        galleryProtected.add(z*mapSize+x);
      }
    }
    // Stage52: height-based combat arenas instead of repeating the same
    // straight bridge. Each shaped platform joins one proven gallery;
    // all the cells beneath remain part of the single main ground floor.
    if(sectorStyle===2){
      // Place the lightwell BEYOND the two opposed stair flights. The
      // two-tile central spine slips safely between their outer edges.
      skyFeaturePlans.push({kind:'ring',galleryIndex:0,cx:center,cz:center-5,
        link:{axis:'z',x:center,z0:center-19,z1:center-10}});
    }else if(sectorStyle===4){
      for(const dx of [-9,9])skyFeaturePlans.push({kind:'wing',galleryIndex:0,
        cx:center+dx,cz:center-18,
        link:{axis:'z',x:center+dx,z0:center-16,z1:center-12}});
      skyFeaturePlans.push({kind:'wing',galleryIndex:1,cx:center,cz:center+18,
        link:{axis:'z',x:center,z0:center+13,z1:center+16}});
    }else if(sectorStyle===6){
      skyFeaturePlans.push({kind:'court',cut:'north',galleryIndex:0,
        cx:center-14,cz:center-11,
        link:{axis:'x',x0:center-22,x1:center-16,z:center-11}});
      skyFeaturePlans.push({kind:'court',cut:'south',galleryIndex:0,
        cx:center-14,cz:center-1,
        link:{axis:'x',x0:center-22,x1:center-16,z:center-1}});
    }else{
      skyFeaturePlans.push({kind:'ring',galleryIndex:0,cx:center-16,cz:center-8,
        link:{axis:'x',x0:center-22,x1:center-21,z:center-8}});
      skyFeaturePlans.push({kind:'ledge',galleryIndex:2,cx:center+13,cz:center,
        link:{axis:'x',x0:center+15,x1:center+22,z:center}});
    }
    for(const spec of skyFeaturePlans){
      for(const {x,z} of skyFeatureCells(spec)){
        carve(x,z);
        galleryProtected.add(z*mapSize+x);
      }
      if(spec.kind==='ring')for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
        const x=spec.cx+dx,z=spec.cz+dz;
        carve(x,z);galleryProtected.add(z*mapSize+x);
      }
    }
    // Stage53: a SECOND approach for seven upper rooms. Unlike teleporting
    // to a balcony, these use exactly the same ordinary 10/14-step physics
    // as Stage50. Existing gallery plan indices stay unchanged (append-only).
    if(sectorStyle===2){
      balconySite(center,center-1,'z',1,14,0);
    }else if(sectorStyle===4){
      balconySite(center-2,center+18,'x',-1,14,2);
      balconySite(center+11,center-18,'x',1,10,1);
      balconySite(center+2,center+18,'x',1,14,2);
    }else if(sectorStyle===6){
      balconySite(center-10,center-11,'x',1,10,0);
      // Offset the second footway north: the lower hub spawn stays FLAT.
      balconySite(center-10,center-4,'x',1,10,1);
    }else{
      balconySite(center-12,center-8,'x',1,14,0);
    }
    // Stage54: reserve room for two genuinely climbable mid-height T-shaped
    // terraces. Their double-ended flights and branching viewing lip make a
    // different combat loop from the tall, suspended Stage50-53 galleries.
    // Search around opposite sides of the arena: every occupied high bridge,
    // existing stair and the central initial spawn is a hard exclusion.
    const reserved=new Set(galleryProtected);
    // The roof escape needs 13 narrow cells around the back of the post.
    // Do not exclude an entire one-cell safety margin around every OLD
    // balcony when selecting it: only *actual* occupied geometry matters.
    const roofHardReserved=new Set(galleryProtected);
    for(const b of balconyPlans){
      const along=(u,v)=>b.axis==='x'?{x:b.cx+u,z:b.cz+v}:{x:b.cx+v,z:b.cz+u};
      const edge=b.side>0?2:-1;
      for(let u=-1;u<=2;u++)for(let v=-3;v<=3;v++){
        const p=along(u,v);reserved.add(p.z*mapSize+p.x);
        if(v>=-2&&v<=2)roofHardReserved.add(p.z*mapSize+p.x);
      }
      for(let k=1;k<=b.steps;k++)for(let v=-3;v<=3;v++){
        const p=along(edge+b.side*k,v);reserved.add(p.z*mapSize+p.x);
        if(v>=-2&&v<=2)roofHardReserved.add(p.z*mapSize+p.x);
      }
    }
    for(let index=0;index<2;index++){
      const targetX=center+(index===0?-11:11),targetZ=center;
      const steps=index===0?5:7,wing=index===0?-1:1;
      let best=null,bestScore=Infinity;
      for(const axis of ['x','z'])for(let cz=9;cz<mapSize-9;cz++)for(let cx=9;cx<mapSize-9;cx++)for(const roofFlank of [-1,1,0]){
        // Include generous margins for the 7/5-step approaches and lookout.
        if((axis==='x'?cx:cz)<steps+7||
           (axis==='x'?cx:cz)>mapSize-steps-8)continue;
        const proposal={cx,cz,axis,steps,wing,roofFlank},tiles=midlevelCells(proposal),
          outside=midlevelShelterBufferCells(proposal),
          fireEscape=midlevelRoofStairCells(proposal);
        let clear=true;
        for(const p of tiles){
          if(p.x<3||p.z<3||p.x>=mapSize-3||p.z>=mapSize-3||
             reserved.has(p.z*mapSize+p.x)||
             Math.hypot(p.x-center,p.z-center)<2.5){clear=false;break;}
        }
        if(clear)for(const p of outside){
          if(p.x<3||p.z<3||p.x>=mapSize-3||p.z>=mapSize-3||
             galleryProtected.has(p.z*mapSize+p.x)){clear=false;break;}
        }
        if(clear)for(const p of fireEscape){
          if(p.x<3||p.z<3||p.x>=mapSize-3||p.z>=mapSize-3||
             roofHardReserved.has(p.z*mapSize+p.x)){clear=false;break;}
        }
        if(!clear)continue;
        const score=(cx-targetX)**2+(cz-targetZ)**2+
          (axis==='z'?0:18)+(sectorStyle===4&&axis==='x'?-12:0)+
          (roofFlank===0?100000:roofFlank>0?.02:0);
        if(score<bestScore){best=proposal;bestScore=score;}
      }
      if(!best)continue;
      midlevelPlans.push(best);
      for(const p of midlevelCells(best)){
        carve(p.x,p.z);
        // Protect the real steps from later cover walls, which otherwise
        // could sit on a tread and prevent either player or robot climbing.
        for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)
          reserved.add((p.z+dz)*mapSize+p.x+dx);
        galleryProtected.add(p.z*mapSize+p.x);
        roofHardReserved.add(p.z*mapSize+p.x);
      }
      // Air and sightlines outside the two real guardhouse windows: leave
      // actual ground-level cells open, rather than decorative blind panes.
      for(const p of midlevelShelterBufferCells(best)){
        carve(p.x,p.z);
        reserved.add(p.z*mapSize+p.x);
        galleryProtected.add(p.z*mapSize+p.x);
        roofHardReserved.add(p.z*mapSize+p.x);
      }
      for(const p of midlevelRoofStairCells(best)){
        carve(p.x,p.z);
        galleryProtected.add(p.z*mapSize+p.x);
        roofHardReserved.add(p.z*mapSize+p.x);
        for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)
          reserved.add((p.z+dz)*mapSize+p.x+dx);
      }
      for(const side of [-1,1]){
        const u=side*(4+best.steps),p=best.axis==='x'?
          {x:best.cx+u,z:best.cz}:{x:best.cx,z:best.cz+u};
        road(p,hub,1,best.axis==='x');
      }
    }
  }
  // V66: connect a short REAL staircase and a uniquely shaped upper lookout
  // to the tactical annex. Its first riser begins immediately next to the
  // original, completely FLAT annex centre. Favor the inward direction, but
  // never occupy an old roof, gallery, stairs, landmark or boss central hall.
  tacticalRisePlan=null;
  // Four balcony-city themes already have several 2.2m/3.08m sky corridors,
  // two elevated guardhouses and independent flights. Their access envelope
  // is too dense for another long free-standing stair without losing routes.
  if(tacticalZone&&!isBalconySector()){
    const toCenter=[
      {orientation:0,score:center-tacticalZone.cx},
      {orientation:1,score:center-tacticalZone.cz},
      {orientation:2,score:tacticalZone.cx-center},
      {orientation:3,score:tacticalZone.cz-center}
    ].sort((a,b)=>b.score-a.score||
      ((a.orientation+level)%4)-((b.orientation+level)%4));
    const balconyOccupied=new Set();
    for(const b of balconyPlans){
      const edge=b.side>0?2:-1;
      const point=(u,v)=>b.axis==='x'?{x:b.cx+u,z:b.cz+v}:
        {x:b.cx+v,z:b.cz+u};
      for(let u=-1;u<=2;u++)for(let v=-3;v<=3;v++){
        const p=point(u,v);balconyOccupied.add(p.z*mapSize+p.x);
      }
      for(let k=1;k<=b.steps;k++)for(let v=-3;v<=3;v++){
        const p=point(edge+b.side*k,v);
        balconyOccupied.add(p.z*mapSize+p.x);
      }
    }
    const siteOffsets=[[0,0],[0,-4],[0,4],[-4,0],[4,0],
      [-6,-6],[-6,6],[6,-6],[6,6],[0,-8],[0,8],[-8,0],[8,0],
      [-8,-8],[-8,8],[8,-8],[8,8],[-12,0],[12,0],[0,-12],[0,12]];
    for(const [ox,oz] of siteOffsets){
     if(tacticalRisePlan)break;
     const site={x:tacticalZone.cx+ox,z:tacticalZone.cz+oz};
     if(site.x<3||site.z<3||site.x>=mapSize-3||site.z>=mapSize-3)continue;
     const directions=toCenter.map(t=>({orientation:t.orientation,
       score:(center-site.x)*[1,0,-1,0][t.orientation]+
         (center-site.z)*[0,1,0,-1][t.orientation]}))
       .sort((a,b)=>b.score-a.score||
         ((a.orientation+level)%4)-((b.orientation+level)%4));
     for(const trial of directions){
      const plan={cx:site.x,cz:site.z,
        orientation:trial.orientation,kind:tacticKind,profile:level-1,
        name:tacticalRiseNames[tacticKind]};
      const tiles=tacticalRiseCells(plan);
      if(tiles.some(p=>p.x<=3||p.z<=3||p.x>=mapSize-4||p.z>=mapSize-4||
        galleryProtected.has(p.z*mapSize+p.x)||
        balconyOccupied.has(p.z*mapSize+p.x)||
        // A raised lookout must not erase an ordinary central staircase.
        (!isBalconySector()&&sectorStyle<14&&
          Math.abs(p.x-center)<=7&&Math.abs(p.z-center)<=7)||
        // The four 20m factory worlds already have an overhead central
        // conveyor and two ten-step access runs through this corridor.
        (sectorStyle>=14&&Math.abs(p.x-center)<=15&&
          Math.abs(p.z-center)<=4)||
        // Four monumental boss-procession columns are real floor-to-ceiling
        // solids at (+/-14.3,+/-14.3). Never put a new lookout through one.
        (boss&&Math.abs(Math.abs(p.x-center-.0)-14.3)<1.3&&
          Math.abs(Math.abs(p.z-center-.0)-14.3)<1.3)||
        Math.hypot(p.x-center,p.z-center)<7))continue;
      tacticalRisePlan=plan;
      // A new annex has a REAL carved corridor back to the existing tactical
      // centre, not a disconnected isolated staircase hidden in the maze.
      road({x:tacticalZone.cx,z:tacticalZone.cz},site,1,level%2===1);
      for(const p of tiles){
        carve(p.x,p.z,1);
        tacticalProtected.add(p.z*mapSize+p.x);
      }
      break;
     }
    }
  }
  // V82: separate relay / supply forts make a third tactical destination on
  // all 80 ordinary stages, not another decoration in the centre. A 15x15
  // ground clearing (shrunk when an established balcony needs the space) is opened FIRST; it cannot isolate any previous route.
  // Two independently carved approaches connect it to the hub and the
  // existing outer secondary yard. Then only physical mapCells walls are
  // installed, outside the five-cell-wide crossroads. No stair, balcony,
  // gallery or pre-existing outer tactical arena may be overwritten.
  relayFortPlan=null;
  if(!boss){
    const ordinal=level-1-Math.floor(level/5),kind=ordinal%8,
      variant=Math.floor(ordinal/8),orientation=(level*3+sectorStyle)%4;
    const reserved=new Set([...galleryProtected,...tacticalProtected]);
    for(const b of balconyPlans){
      const at=(u,v)=>b.axis==='x'?{x:b.cx+u,z:b.cz+v}:
        {x:b.cx+v,z:b.cz+u};
      const edge=b.side>0?2:-1;
      for(let u=-2;u<=3;u++)for(let v=-4;v<=4;v++){
        const p=at(u,v);reserved.add(p.z*mapSize+p.x);
      }
      for(let k=1;k<=b.steps+2;k++)for(let v=-4;v<=4;v++){
        const p=at(edge+b.side*k,v);reserved.add(p.z*mapSize+p.x);
      }
    }
    let selected=null;
    // Tall balcony worlds sometimes have no spare 15x15 square. In that
    // case shrink the SAME physical language to 13x13 or 11x11, rather
    // than overlapping an existing roof/stair or dropping the entire fort.
    for(const radius of [7,6,5,4,3]){
      let candidate=null;
      for(let z=radius+2;z<mapSize-radius-2;z+=2)
      for(let x=radius+2;x<mapSize-radius-2;x+=2){
        if(Math.hypot(x-center,z-center)<(radius>=6?16:13)||
          (secondaryYard&&Math.hypot(x-secondaryYard.cx,z-secondaryYard.cz)<(radius>=6?13:9))||
          (tacticalZone&&Math.hypot(x-tacticalZone.cx,z-tacticalZone.cz)<(radius>=6?13:9))||
          (tacticalRisePlan&&Math.hypot(x-tacticalRisePlan.cx,z-tacticalRisePlan.cz)<(radius>=6?11:8))||
          Math.hypot(x-center,z-(center-(sectorStyle>=14?16:12)))<(radius>=6?11:8))
          continue;
        let clear=true,preOpened=0;
        for(let dz=-radius;dz<=radius&&clear;dz++)
        for(let dx=-radius;dx<=radius;dx++){
          const X=x+dx,Z=z+dz;
          if(X<2||Z<2||X>=mapSize-2||Z>=mapSize-2||
             reserved.has(Z*mapSize+X)){clear=false;break;}
          if(m[Z][X]===0)preOpened++;
        }
        if(!clear)continue;
        const side=2*radius+1;
        const score=side*side-preOpened-
          .015*Math.hypot(x-center,z-center)+
          .001*((x*13+z*7+level)%17);
        if(!candidate||score>candidate.score)candidate={x,z,score,radius};
      }
      if(candidate){selected=candidate;break;}
    }
    if(selected){
      const x=selected.x,z=selected.z,radius=selected.radius;
      rect(x-radius,z-radius,2*radius+1,2*radius+1);
      const gate={x,z};
      road(gate,hub,1,level%2===0);
      if(secondaryYard)road(gate,{x:secondaryYard.cx,z:secondaryYard.cz},
        1,level%3===0);
      else if(tacticalZone)road(gate,{x:tacticalZone.cx,z:tacticalZone.cz},
        1,level%3===0);
      const proposal={cx:x,cz:z,kind,variant,orientation,radius,
        name:relayFortNames[kind]};
      const walls=relayFortCells(proposal);
      for(const p of walls)m[p.z][p.x]=1;
      // Restore the smallest required number of barricade cells if a
      // particular inherited maze route intersects this new fort.
      function relayReachable(){
        const q=[center*mapSize+center],seen=new Uint8Array(mapSize*mapSize);
        seen[q[0]]=1;
        for(let k=0;k<q.length;k++){
          const t=q[k],cx=t%mapSize,cz=(t/mapSize)|0;
          for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
            const X=cx+dx,Z=cz+dz,key=Z*mapSize+X;
            if(X<=0||Z<=0||X>=mapSize-1||Z>=mapSize-1||
               m[Z][X]||seen[key])continue;
            seen[key]=1;q.push(key);
          }
        }
        for(let Z=1;Z<mapSize-1;Z++)for(let X=1;X<mapSize-1;X++)
          if(m[Z][X]===0&&!seen[Z*mapSize+X])return false;
        return true;
      }
      const a=radius===7?3:2;
      const signatureCells=new Set([[a,a],[a,a+1],[a+1,a],[a+1,a+1]]
        .map(([dx,dz])=>(z+dz)*mapSize+x+dx));
      // Keep the variant-defining 4-bit mark intact whenever an ordinary
      // non-signature wall can be removed instead. The corrected order
      // prevents two originally distinct layouts collapsing to the same one.
      const rollback=[...walls.filter(p=>signatureCells.has(p.z*mapSize+p.x)),
        ...walls.filter(p=>!signatureCells.has(p.z*mapSize+p.x))];
      if(!relayReachable())for(let i=rollback.length-1;i>=0&&!relayReachable();i--){
        const p=rollback[i];m[p.z][p.x]=0;
      }
      const tiles=walls.filter(p=>m[p.z][p.x]===1);
      relayFortPlan={...proposal,tiles};
      // This keeps the optional old cover placement out of the entire
      // new traversable fort, including its genuine side entrances.
      for(let dz=-radius;dz<=radius;dz++)for(let dx=-radius;dx<=radius;dx++)
        tacticalProtected.add((z+dz)*mapSize+x+dx);
      rooms.push({x,z,w:2*radius+1,h:2*radius+1});
    }
  }
  // Tall boss amphitheatre; wide approaches to avoid combat bottlenecks.
  if(boss){rect(center-11,center-11,23,23);anchors.forEach(p=>road(hub,p,2));}
  // V80: install physically real fortress ruins AFTER the broad hall was
  // carved, BEFORE connectivity and spawn analysis. A full-height wall in
  // mapCells is simultaneously visible geometry, AI wall, ray hit and 3D
  // sphere hit. Do not use render-only boxes or invisible physics proxies.
  bossCourtPlan=null;
  if(boss){
    const ordinal=level/5-1,kind=ordinal%5,variant=Math.floor(ordinal/5);
    // Search around the existing roof/stair geometry. Some older balcony
    // layouts occupy a whole edge of the arena; never force a wall through
    // their flight merely to satisfy the new motif's ideal coordinates.
    const bossCourtProtected=new Set(galleryProtected);
    for(const b of balconyPlans){
      const along=(u,v)=>b.axis==='x'?{x:b.cx+u,z:b.cz+v}:
        {x:b.cx+v,z:b.cz+u};
      const edge=b.side>0?2:-1;
      for(let u=-1;u<=2;u++)for(let v=-3;v<=3;v++){
        const q=along(u,v);bossCourtProtected.add(q.z*mapSize+q.x);
      }
      for(let k=1;k<=b.steps+1;k++)for(let v=-3;v<=3;v++){
        const q=along(edge+b.side*k,v);
        bossCourtProtected.add(q.z*mapSize+q.x);
      }
    }
    const orientation=(ordinal*3+sectorStyle)%4;
    let best=null;
    for(const [ox,oz] of [[0,0],[-2,0],[2,0],[0,-2],[0,2],
      [-4,0],[4,0],[0,-4],[0,4],[-2,-2],[2,-2],[-2,2],[2,2],
      [-4,-4],[4,-4],[-4,4],[4,4],[-6,0],[6,0],[0,-6],[0,6]]){
      const proposal={cx:center+ox,cz:center+oz,kind,variant,orientation,
        name:bossCourtNames[kind]};
      const tiles=bossCourtCells(proposal).filter(p=>{
        const dx=p.x-center,dz=p.z-center,key=p.z*mapSize+p.x;
        return Math.max(Math.abs(dx),Math.abs(dz))<=11&&
          Math.hypot(dx,dz)>6.5&&
          Math.abs(dx)>2&&Math.abs(dz)>2&&
          m[p.z]?.[p.x]===0&&!bossCourtProtected.has(key)&&
          !tacticalProtected.has(key);
      });
      const score=tiles.length-0.18*(Math.abs(ox)+Math.abs(oz));
      if(!best||score>best.score)best={proposal,tiles,score};
    }
    const {proposal,tiles}=best;
    for(const p of tiles)m[p.z][p.x]=1;
    bossCourtPlan={...proposal,tiles};
  }
  // V81: the ordinary 13x13 near-empty hub becomes a wider 17x17
  // combat court. Opening old walls cannot disconnect earlier routes;
  // afterwards ONLY mapCells walls are inserted. The same cells generate
  // visible meshes and the real collision geometry. Keep all raised routes
  // clear by consulting the exact gallery/stair reservation mask.
  ordinaryCourtPlan=null;
  if(!boss){
    const ordinal=level-1-Math.floor(level/5),kind=ordinal%10;
    const variant=Math.floor(ordinal/10),baseOrientation=(level+sectorStyle)%4;
    rect(center-8,center-8,17,17);
    // The Stage50 stair runs were carved long before the Stage51 gallery
    // mask, so protect those original real stairs explicitly as well.
    const courtProtected=new Set([...galleryProtected,...tacticalProtected]);
    for(const b of balconyPlans){
      const at=(u,v)=>b.axis==='x'?{x:b.cx+u,z:b.cz+v}:
        {x:b.cx+v,z:b.cz+u};
      const edge=b.side>0?2:-1;
      for(let u=-1;u<=2;u++)for(let v=-3;v<=3;v++){
        const p=at(u,v);courtProtected.add(p.z*mapSize+p.x);
      }
      for(let k=1;k<=b.steps+1;k++)for(let v=-3;v<=3;v++){
        const p=at(edge+b.side*k,v);courtProtected.add(p.z*mapSize+p.x);
      }
    }
    // Try nearby offsets and all quarter-turns; upper walkways and stairs
    // take priority over the new motif. Prefer the largest intact footprint
    // while protecting the five-tile cardinal escape lanes of the TRUE hub.
    let bestCourt=null;
    const offsets=[[0,0],[-1,0],[1,0],[0,-1],[0,1],
      [-2,0],[2,0],[0,-2],[0,2],[-1,-1],[1,-1],[-1,1],[1,1]];
    for(const [ox,oz] of offsets)for(let turn=0;turn<4;turn++){
      const orientation=(baseOrientation+turn)%4;
      const proposal={cx:center+ox,cz:center+oz,kind,variant,orientation,
        name:ordinaryCourtNames[kind]};
      const tiles=ordinaryCourtCells(proposal).filter(p=>
        Math.abs(p.x-center)<=8&&Math.abs(p.z-center)<=8&&
        Math.abs(p.x-center)>2&&Math.abs(p.z-center)>2&&
        m[p.z]?.[p.x]===0&&!courtProtected.has(p.z*mapSize+p.x));
      const score=tiles.length-.045*(Math.abs(ox)+Math.abs(oz))-.015*turn;
      if(!bestCourt||score>bestCourt.score)
        bestCourt={proposal,tiles,score};
    }
    for(const p of bestCourt.tiles)m[p.z][p.x]=1;
    ordinaryCourtPlan={...bestCourt.proposal,tiles:bestCourt.tiles};
  }
  // Distributed navigable cover. Never place walls in protected hub corridors.
  const candidates=[];
  for(let k=0;k<anchors.length;k++){
    let p=anchors[k];candidates.push([p.x+((k&1)?2:-2),p.z+((k%3)?2:-2)]);
  }
  if(boss)for(const dx of [-8,8])for(const dz of [-8,8])candidates.push([center+dx,center+dz]);
  const covers=[];
  for(let [x,z] of candidates){
    if(x<3||z<3||x>=mapSize-3||z>=mapSize-3||m[z][x]!==0)continue;
    if(hypot(x-center,z-center)<7)continue;
    if(galleryProtected.has(z*mapSize+x))continue;
    if(tacticalProtected.has(z*mapSize+x))continue;
    // Cover never blocks either the balcony landing or a single stair tread.
    if(balconyPlans.some(b=>{
      const edge=b.side>0?2:-1;
      const along=b.axis==='x'?x-b.cx:z-b.cz;
      const across=b.axis==='x'?z-b.cz:x-b.cx;
      return Math.abs(across)<=3 && along>=Math.min(-1,edge+b.side*(b.steps+1))-1 &&
       along<=Math.max(2,edge+b.side*(b.steps+1))+1;
    }))continue;
    const clearAround=[[1,0],[-1,0],[0,1],[0,-1]].every(([dx,dz])=>m[z+dz]?.[x+dx]===0);
    if(!clearAround)continue;
    m[z][x]=1; covers.push([x,z]);
  }
  function reachable(){
    let q=[[center,center]],head=0,visited=new Uint8Array(mapSize*mapSize);
    visited[center*mapSize+center]=1;
    while(head<q.length){let [x,z]=q[head++];for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const X=x+dx,Z=z+dz,key=Z*mapSize+X;
      if(X<0||Z<0||X>=mapSize||Z>=mapSize||m[Z][X]||visited[key])continue;
      visited[key]=1;q.push([X,Z]);
    }}
    for(let z=0;z<mapSize;z++)for(let x=0;x<mapSize;x++)if(!m[z][x]&&!visited[z*mapSize+x])return false;
    return true;
  }
  // Covers are optional; undo them first if the assembled world becomes
  // disconnected. The fresh V81 walls are also conditional: remove the
  // smallest necessary tail until EVERY non-wall floor tile is accessible.
  if(!reachable()){
    for(const [x,z] of covers)m[z][x]=0;
    if(!reachable()&&ordinaryCourtPlan){
      for(let i=ordinaryCourtPlan.tiles.length-1;i>=0&&!reachable();i--){
        const p=ordinaryCourtPlan.tiles[i];m[p.z][p.x]=0;
      }
      ordinaryCourtPlan.tiles=ordinaryCourtPlan.tiles.filter(p=>m[p.z][p.x]===1);
    }
  }
  mapCells=m;spawnX=center+.5;spawnZ=center+.5;
  // Portal is anchored in a reachable chamber (not randomly inside a wall).
  // For maze-like layouts use real walking distance rather than straight lines.
  const dist=new Int16Array(mapSize*mapSize);dist.fill(-1);
  const queue=new Int32Array(mapSize*mapSize);let front=0,back=0;
  const st=center*mapSize+center;dist[st]=0;queue[back++]=st;
  while(front<back){const q=queue[front++],x=q%mapSize,z=(q/mapSize)|0;
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const X=x+dx,Z=z+dz,k=Z*mapSize+X;
      if(X<1||Z<1||X>=mapSize-1||Z>=mapSize-1||m[Z][X]||dist[k]>=0)continue;
      dist[k]=dist[q]+1;queue[back++]=k;
    }
  }
  const far=anchors.filter(p=>m[p.z]?.[p.x]===0).sort((a,b)=>dist[b.z*mapSize+b.x]-dist[a.z*mapSize+a.x])[0]||hub;
  portal={x:far.x+.5,z:far.z+.5};
  // Capture the ORIGINAL elevation geometry before adding any portal walls.
  // Some older raised plazas are conditional on their full open footprint;
  // even a wall on a nominally flat edge could silently erase a staircase.
  mapRooms=rooms.map(r=>({x:r.x+.5,z:r.z+.5,w:r.w||13,h:r.h||13}));
  makeStairHeights(level);
  const originalElevations=heightCells.slice();
  const originalDecks=deckCells.slice();
  const originalGenericStairs=stairStages.filter(s=>!s.kind).map(s=>({
    x:Math.floor(s.x),z:Math.floor(s.z),radius:s.radius}));
  // V83: real perimeter defenses AT the exit site. Use existing accessible
  // floor instead of carving through older upper decks, ladders or lightwells.
  // The final design is chosen by the number of intact solid pieces, not by
  // the number of decorations. Every installed cell is drawn and collidable.
  extractionCourtPlan=null;
  {
    const kind=(level-1)%10,variant=Math.floor((level-1)/10);
    const protectedCells=new Set([...galleryProtected,...tacticalProtected]);
    for(let z=1;z<mapSize-1;z++)for(let x=1;x<mapSize-1;x++){
      const key=z*mapSize+x;
      if(originalElevations[key]>.001||originalDecks[key]>.001||
         originalGenericStairs.some(s=>Math.abs(x-s.x)<=s.radius+1&&
           Math.abs(z-s.z)<=s.radius+1))protectedCells.add(key);
    }
    for(const b of balconyPlans){
      const at=(u,v)=>b.axis==='x'?{x:b.cx+u,z:b.cz+v}:
        {x:b.cx+v,z:b.cz+u};
      const edge=b.side>0?2:-1;
      for(let u=-2;u<=3;u++)for(let v=-4;v<=4;v++){
        const p=at(u,v);protectedCells.add(p.z*mapSize+p.x);
      }
      for(let k=1;k<=b.steps+2;k++)for(let v=-4;v<=4;v++){
        const p=at(edge+b.side*k,v);
        protectedCells.add(p.z*mapSize+p.x);
      }
    }
    let best=null;
    for(const [ox,oz] of [[0,0],[-1,0],[1,0],[0,-1],[0,1],
      [-2,0],[2,0],[0,-2],[0,2],[-1,-1],[1,-1],[-1,1],[1,1]])
    for(let turn=0;turn<4;turn++){
      const plan={cx:far.x+ox,cz:far.z+oz,
        kind,variant,orientation:(turn+level+sectorStyle)%4,
        name:extractionCourtNames[kind]};
      const tiles=extractionCourtCells(plan).filter(p=>{
        const key=p.z*mapSize+p.x;
        return p.x>2&&p.z>2&&p.x<mapSize-3&&p.z<mapSize-3&&
          m[p.z][p.x]===0&&!protectedCells.has(key)&&
          // Keep a 2.1m unimpeded circle at the original portal even when
          // an offset design centre was chosen to avoid an old balcony.
          Math.hypot(p.x-far.x,p.z-far.z)>2.25&&
          Math.hypot(p.x-center,p.z-center)>7.5;
      });
      const score=tiles.length-.07*(Math.abs(ox)+Math.abs(oz))-.02*turn;
      if(!best||score>best.score)best={plan,tiles,score};
    }
    // A few densely built worlds (notably a boss fortress surrounded by
    // existing roof stairs) have almost no available floor at the anchor.
    // Search the adjoining APPROACH, instead of forcing geometry through
    // the protected stair and creating an invisible or impassable obstacle.
    if(!best||best.tiles.length<8){
      for(let radius=3;radius<=10;radius++)
      for(let dz=-radius;dz<=radius;dz++)for(let dx=-radius;dx<=radius;dx++){
        if(Math.max(Math.abs(dx),Math.abs(dz))!==radius||
           Math.abs(dx)+Math.abs(dz)>radius+4)continue;
        for(let turn=0;turn<4;turn++){
          const plan={cx:far.x+dx,cz:far.z+dz,kind,variant,
            orientation:(turn+level+sectorStyle)%4,
            name:extractionCourtNames[kind]};
          const tiles=extractionCourtCells(plan).filter(p=>{
            const key=p.z*mapSize+p.x;
            return p.x>2&&p.z>2&&p.x<mapSize-3&&p.z<mapSize-3&&
              m[p.z][p.x]===0&&!protectedCells.has(key)&&
              Math.hypot(p.x-far.x,p.z-far.z)>2.25&&
              Math.hypot(p.x-center,p.z-center)>7.5;
          });
          const score=tiles.length-.12*(Math.abs(dx)+Math.abs(dz))-.02*turn;
          if(!best||score>best.score)best={plan,tiles,score};
        }
      }
    }
    if(best){
      for(const p of best.tiles)m[p.z][p.x]=1;
      // Never leave an old corridor or robot destination isolated. Remove
      // walls in reverse priority order until every free ground tile is in
      // the original connected component (the old fortress remains intact).
      if(!reachable())for(let i=best.tiles.length-1;i>=0&&!reachable();i--){
        const p=best.tiles[i];m[p.z][p.x]=0;
      }
      const tiles=best.tiles.filter(p=>m[p.z][p.x]===1);
      extractionCourtPlan={...best.plan,portalX:far.x,portalZ:far.z,tiles};
    }
  }
  mapRooms=rooms.map(r=>({x:r.x+.5,z:r.z+.5,w:r.w||13,h:r.h||13}));
  mapFeatures=anchors.filter((r,k)=>k%2===0).map((p,k)=>({x:p.x+.5,z:p.z+.5,kind:k%3,phase:k*1.7}));
  mapFeatures.push({x:spawnX,z:spawnZ,kind:3,phase:0});
  // Wayfinding pylons live above the player's head, never block movement.
  anchors.filter((r,k)=>k%3===1).forEach((r,k)=>mapFeatures.push({x:r.x+.5,z:r.z+.5,kind:4,phase:k*.8}));
  navClock=0;navField=null;portalRouteField=null;
  makeStairHeights(level);
  createWorldMesh(level);
}
function buildFloorDecal(v,x,z,t,seed){
  const c=rcolor(t.accent,(seed%3===0)?.46:.17);
  const sx=x+.1,sz=z+.1;
  if(seed%5===0){
    box(v,sx,.024,sz,x+.9,.029,sz+.04,c,1.3,[0,0,0,0,1,0]);
    box(v,sx,.024,z+.86,x+.9,.029,z+.9,c,.9,[0,0,0,0,1,0]);
  }
  if(seed%4===0){
    box(v,x+.48,.023,z+.2,x+.52,.029,z+.8,c,.65,[0,0,0,0,1,0]);
    box(v,x+.2,.023,z+.48,x+.8,.029,z+.52,c,.65,[0,0,0,0,1,0]);
  }
}
