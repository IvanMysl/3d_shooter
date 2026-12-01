
function buildRobotThruster(kind){
  const M=robotMaker(),{panel,rod}=M,P=robotPalette(kind);
  panel(0,0,0,.43,.23,.54,RF.dark);
  rod([0,-.10,0],[0,.09,0],.16,RF.iron);
  panel(0,.13,.02,.36,.06,.36,P.highlight);
  for(let i=0;i<4;i++){
    const a=i*TAU/4;
    rod([0,.10,0],[Math.cos(a)*.19,.10,Math.sin(a)*.19],.025,P.highlight);
  }
  return M.finish();
}

function buildRobotMuzzle(kind){
 const M=robotMaker(),{poly,rod,panel}=M,P=robotPalette(kind);
 const glow=P.glow;
 // Pulsing emitter with armored petals, small enough to remain a genuine object.
 const body=kind==='artillery'||kind==='boss'?0.18:.11;
 rod([0,0,-.06],[0,0,.15],body,RF.soot,0,10);
 rod([0,0,.10],[0,0,.19],body*.63,glow,.75,9);
 for(let i=0;i<6;i++){
  const a=TAU*i/6,x=Math.cos(a),y=Math.sin(a);
  rod([x*body*.68,y*body*.68,.04],[x*body*1.04,y*body*1.04,.14],.014,RF.light,0,6);
 }
 panel(0,0,.19,body*.70,body*.70,.025,glow,1.2);
 return M.finish();
}

// FOUNDRY V: local-space, GPU-baked enemy mechanisms for dynamic damage feedback.
// Muzzle, regulator and reactor cores are built ONCE for each archetype.
function buildRobotReactor(kind){
 const M=robotMaker(),{panel,poly,rod,slab,fastener}=M,P=robotPalette(kind);
 const heavy=['boss','artillery','brute','warden'].includes(kind);
 const w=heavy?.41:.27, cy=heavy?1.31:1.29, zz=heavy?.77:.63;
 // Heat-damaged chest panel: blackened opened grille and triangular emissive reactor.
 panel(0,cy,zz,w*1.55,w*1.34,.04,RF.soot);
 panel(0,cy,zz+.045,w*1.14,w*.88,.035,RF.iron);
 poly([[-w*.36,cy-w*.29],[0,cy+w*.32],[w*.36,cy-w*.29]],zz+.069,zz+.116,P.glow,1.2);
 for(let side of [-1,1]){
  rod([side*w*.44,cy-w*.32,zz+.07],[side*w*.51,cy+w*.36,zz+.08],.016,RF.light,0,7);
  fastener(side*w*.53,cy,zz+.09,.018);
 }
 for(let j=0;j<4;j++)slab(0,cy-w*.45-j*.051,zz+.03,w*.95-j*.04,.018,.024,j===2?RF.brass:RF.soot);
 return M.finish();
}
function buildRobotServo(kind){
 const M=robotMaker(),{panel,rod,slab}=M,P=robotPalette(kind);
 // Independent, suspended jaw/stabilizer beneath a tracked head optics module.
 panel(0,1.85,.50,.29,.055,.09,RF.dark);
 panel(0,1.84,.553,.19,.032,.029,P.glow,.44);
 for(const side of [-1,1]){
  rod([side*.185,1.83,.40],[side*.215,1.75,.35],.027,RF.iron,0,8);
  slab(side*.19,1.78,.42,.045,.067,.08,P.trim);
 }
 return M.finish();
}
function robotWrapAngle(a){return Math.atan2(Math.sin(a),Math.cos(a));}
function robotApproachAngle(from,to,t){return from+robotWrapAngle(to-from)*Math.max(0,Math.min(1,t));}
function robotAnimationProfile(kind){
 switch(kind){
 case 'raider':return {turn:4.6,gait:9.5,lead:.32,lean:.13};
 case 'sniper':return {turn:1.35,gait:5.4,lead:.16,lean:.043};
 case 'brute':case 'boss':return {turn:1.38,gait:4.6,lead:.12,lean:.051};
 case 'scout':case 'charger':return {turn:3.5,gait:11.4,lead:.19,lean:.092};
 case 'drone':case 'medic':return {turn:3.0,gait:7.2,lead:.28,lean:.15};
 default:return {turn:2.5,gait:7.1,lead:.2,lean:.078};
 }
}
// FOUNDRY VI — layered, destructible visual armor. These are true local-space
// hard-surface meshes, not sprites. All meshes are shared by each enemy class.
function buildRobotArmorPlate(kind,place){
 const M=robotMaker(),{panel,poly,rod,fastener,vent}=M,P=robotPalette(kind);
 const heavy=['boss','brute','artillery','warden'].includes(kind);
 const insect=['scout','charger'].includes(kind);
 const flyer=['drone','medic'].includes(kind);
 const metal=place==='chest'?P.highlight:P.base;
 const xscale=heavy?1.22:(insect?.78:flyer?.88:1),zz=insect?.69:flyer?.69:(heavy?.59:.56);
 if(place==='chest'){
  const cy=insect?1.09:flyer?1.26:1.35;
  const w=(heavy?.87:.66)*xscale, hh=insect?.31:flyer?.40:.54;
  // A protruding armored cuirass with three inset forged facets.
  poly([[-w*.48,cy-hh*.36],[-w*.55,cy+hh*.13],[-w*.30,cy+hh*.57],[w*.30,cy+hh*.57],[w*.55,cy+hh*.13],[w*.48,cy-hh*.36],[0,cy-hh*.59]],zz,zz+.145,RF.dark);
  poly([[-w*.42,cy-hh*.29],[-w*.47,cy+hh*.16],[-w*.25,cy+hh*.45],[-.06,cy+hh*.24],[-.08,cy-hh*.36]],zz+.15,zz+.213,metal);
  poly([[w*.42,cy-hh*.29],[w*.47,cy+hh*.16],[w*.25,cy+hh*.45],[.06,cy+hh*.24],[.08,cy-hh*.36]],zz+.15,zz+.213,metal);
  poly([[-.06,cy+hh*.22],[0,cy+hh*.43],[.06,cy+hh*.22],[.048,cy-hh*.38],[-.048,cy-hh*.38]],zz+.171,zz+.24,P.glow,.14);
  for(let side of [-1,1]){
   panel(side*w*.35,cy+hh*.20,zz+.218,w*.14,.038,.036,RF.light);
   fastener(side*w*.42,cy-hh*.15,zz+.220,.018);
  }
  for(let j=0;j<3;j++)vent(0,cy-hh*.33-j*.045,zz+.224,1,w*.42,RF.soot);
 }else{
  const side=place==='left'?-1:1;
  if(insect){
   poly([[side*.29,.94],[side*.57,.84],[side*.71,1.02],[side*.50,1.24],[side*.30,1.13]],zz-.20,zz+.11,metal);
   panel(side*.49,1.10,zz+.14,.14,.09,.055,P.trim);
  }else if(flyer){
   poly([[side*.39,1.17],[side*.83,1.10],[side*1.01,1.26],[side*.66,1.49],[side*.39,1.42]],zz-.35,zz+.13,metal);
   rod([side*.55,1.17,zz+.16],[side*.88,1.17,zz+.19],.027,RF.iron,0,7);
  }else{
   const cy=heavy?1.69:1.60,w=heavy?.43:.35;
   poly([[side*.39,cy-.26],[side*(.39+w),cy-.16],[side*(.44+w),cy+.16],[side*.60,cy+.30],[side*.37,cy+.15]],zz-.30,zz+.04,metal);
   panel(side*.61,cy+.02,zz+.065,.20,.065,.039,P.highlight);
   rod([side*.43,cy-.19,zz+.068],[side*.67,cy-.11,zz+.080],.029,RF.iron,0,7);
   fastener(side*.58,cy+.19,zz+.066,.022);
  }
 }
 return M.finish();
}
function buildRobotExposedPanel(kind){
 const M=robotMaker(),{panel,poly,rod,slab,fastener}=M,P=robotPalette(kind);
 const hh=['boss','brute','warden','artillery'].includes(kind)?1.43:1.34;
 const depth=['scout','charger'].includes(kind)?.73:.69;
 // The plate disappears after a hit; hoses, ribs, glow and torn mounts remain.
 panel(0,hh,depth,.61,.54,.045,RF.soot);
 poly([[-.23,hh-.18],[-.29,hh+.20],[.16,hh+.24],[.22,hh-.19]],depth+.04,depth+.074,RF.iron);
 for(let side of [-1,1]){
  rod([side*.22,hh-.20,depth+.08],[side*.14,hh+.24,depth+.09],.035,RF.brass,0,9);
  rod([side*.10,hh-.15,depth+.10],[side*.13,hh+.15,depth+.10],.024,RF.light,0,7);
  fastener(side*.30,hh+.22,depth+.08,.021);
 }
 poly([[0,hh+.19],[.12,hh+.02],[0,hh-.13],[-.12,hh+.02]],depth+.09,depth+.13,P.glow,1.14);
 for(let j=0;j<3;j++)slab(.16,hh-.14+j*.12,depth+.11,.11,.020,.022,RF.dark);
 return M.finish();
}
function buildRobotEliteRig(kind){
 const M=robotMaker(),{panel,poly,rod,fastener,slab}=M,P=robotPalette(kind);
 const insect=['scout','charger'].includes(kind),flyer=['drone','medic'].includes(kind),big=['boss','brute','warden','artillery'].includes(kind);
 const headY=insect?1.30:flyer?1.45:2.18;
 for(const side of [-1,1]){
  rod([side*.24,headY-.12,-.05],[side*.35,headY+.25,-.02],.034,RF.iron,0,8);
  rod([side*.35,headY+.24,-.02],[side*.43,headY+.37,.08],.016,RF.light,0,6);
  panel(side*.43,headY+.36,.10,.11,.065,.095,P.glow,.86);
  if(big){
   poly([[side*.48,1.71],[side*.85,1.77],[side*.87,1.97],[side*.59,2.12]],-.20,.15,P.highlight);
   fastener(side*.71,1.87,.16,.025);
  }
 }
 slab(0,headY+.13,.02,.19,.12,.18,RF.dark);
 panel(0,headY+.14,.125,.13,.07,.037,P.glow,.69);
 return M.finish();
}
function buildRobotDebrisMesh(){
 const M=robotMaker(),{poly,panel}=M;
 poly([[-.28,-.14],[-.17,.20],[.12,.24],[.31,-.06],[.05,-.23]],-.06,.055,RF.steel);
 panel(-.045,.02,.07,.24,.05,.016,RF.light);
 return M.finish();
}
let robotDebrisMesh=null;
// Three enemy airframes have different, truly 3-D silhouettes; their cores,
// animated thrusters and shootable wing volumes remain the shared drone rig.
// All curved skin/joint geometry is baked once, not regenerated per frame.
function buildRobotAirframeVariant(kind){
 const M=robotMaker(),{ellipsoid,poly,panel,rod}=M;
 if(kind==='skyhunter'){
   // Fast interceptor: needle nose, swept feather-like forward wings, twin tails.
   ellipsoid(0,1.19,.25,.32,.19,.55,[.22,.31,.40],0,14,8);
   ellipsoid(0,1.21,.68,.10,.095,.17,[.37,.49,.56],.17,12,6);
   for(const side of [-1,1]){
     poly([[side*.32,1.28],[side*.73,1.40],[side*1.14,1.20],[side*.72,1.12]],-.31,.23,[.30,.40,.47]);
     rod([side*.48,1.35,.10],[side*1.02,1.22,-.19],.029,[.46,.58,.62],0,10);
     poly([[side*.52,1.31],[side*.64,1.55],[side*.91,1.57],[side*.85,1.27]],-.55,-.39,[.17,.24,.32]);
     ellipsoid(side*.84,1.00,-.38,.16,.12,.23,[.18,.25,.32],0,12,6);
   }
   rod([0,1.39,-.12],[0,1.48,-.50],.033,[.44,.56,.65],0,10);
 }else if(kind==='skyguard'){
   // Heavy hovering sentinel: recessed round command dome and shield nacelles.
   ellipsoid(0,1.28,.07,.43,.30,.43,[.30,.34,.40],0,14,7);
   ellipsoid(0,1.43,.26,.28,.13,.27,[.53,.53,.48],0,14,7);
   panel(0,1.33,.49,.47,.13,.085,[.68,.51,.26],.43);
   for(const side of [-1,1]){
     ellipsoid(side*.82,1.16,-.08,.27,.28,.40,[.36,.40,.44],0,10,6);
     ellipsoid(side*.82,1.13,.23,.17,.19,.13,[.57,.49,.35],.35,10,6);
     rod([side*.37,1.38,-.25],[side*.81,1.47,-.28],.078,[.47,.49,.48],0,12);
     poly([[side*.44,1.58],[side*.72,1.62],[side*.89,1.48],[side*.63,1.42]],-.48,-.12,[.52,.52,.49]);
   }
 }else if(kind==='stormray'){
   // Manta-style hunter: wide pinioned wings and smooth bioluminescent dorsal keel.
   ellipsoid(0,1.19,-.05,.39,.16,.51,[.19,.33,.36],0,16,8);
   ellipsoid(0,1.32,.25,.16,.085,.35,[.34,.58,.53],.25,14,7);
   for(const side of [-1,1]){
     poly([[0,1.17],[side*.46,1.33],[side*1.18,1.25],[side*.92,1.05],[side*.35,1.03]],-.59,.12,[.24,.42,.43]);
     rod([side*.24,1.27,.28],[side*1.03,1.21,-.37],.028,[.43,.69,.60],.13,12);
     ellipsoid(side*.70,1.13,-.36,.15,.085,.19,[.15,.27,.28],0,10,6);
     poly([[side*.16,1.30],[side*.31,1.52],[side*.48,1.56],[side*.53,1.32]],-.50,-.26,[.29,.49,.48]);
   }
 }
 return M.finish();
}
// Stage163: a dedicated baked set of endemic silhouettes. The image is made
// of coloured 3D metal parts; no remotely hosted textures or per-frame mesh
// generation, so even low-memory Android WebGL1 can draw the creatures offline.
const endemicGroundMeshes={},airRobotVariantsLite={};
function buildEndemicGroundSkin(kind){
 const M=robotMaker(),{panel,slab,poly,rod,ellipsoid,vent}=M;
 const P=enemies[kind],G=P.color,A=P.color.map(t=>.20+t*.40),
   H=P.color.map(t=>Math.min(1,.42+t*.52)),D=[.075,.10,.13],S=[.36,.42,.46];
 const stripe=(y,z)=>{for(let i=-1;i<=1;i++)slab(i*.12,y,z,.065,.035,.04,i?H:G,i?0:.35);};
 switch(kind){
 case 'dockrat': // low four-jointed scavenger with angled pincers
  for(const n of [-1,1]){
   poly([[n*.27,1.12],[n*.46,1.24],[n*.72,1.15],[n*.39,.98]],-.44,.16,A);
   rod([n*.37,1.12,.34],[n*.61,.96,.73],.047,S);
   rod([n*.61,.96,.73],[n*.72,1.06,.95],.034,H);
  }
  panel(0,1.26,.46,.32,.12,.09,G,.40);stripe(.94,.69);break;
 case 'riveter': // upright welder with twin rivet drums and hazard stripes
  for(const n of [-1,1]){
   ellipsoid(n*.49,1.46,-.02,.14,.29,.22,S);
   rod([n*.49,1.31,.15],[n*.52,1.08,.61],.078,A);
   panel(n*.52,1.12,.64,.22,.12,.13,G,.25);
  }
  stripe(1.56,.55);panel(0,1.20,.53,.47,.20,.05,D);break;
 case 'rammer': // horned compact impact frame
  poly([[-.50,1.36],[-.42,1.69],[-.18,1.56],[.18,1.56],[.42,1.69],[.50,1.36]],-.20,.24,H);
  for(const n of [-1,1])rod([n*.46,1.34,.34],[n*.67,1.43,.79],.074,S);
  panel(0,1.28,.56,.51,.16,.11,G,.33);break;
 case 'forgeguard': // furnace chimney backpacks and a shielded face
  for(const n of [-1,1]){
   slab(n*.49,1.61,-.26,.21,.51,.26,D);
   slab(n*.49,1.89,-.26,.24,.09,.29,H,.16);
   for(let i=0;i<3;i++)slab(n*.49,1.47+i*.105,-.11,.14,.032,.10,G,.2);
  }
  panel(0,1.45,.63,.57,.32,.16,A);stripe(1.31,.74);break;
 case 'railstalker': // slim long-range rail antenna + laser optics
  rod([-.30,1.43,-.30],[-.50,2.16,-.30],.026,S);
  rod([-.50,2.16,-.30],[-.50,2.22,-.30],.08,G,.27);
  poly([[-.24,1.48],[0,1.78],[.25,1.48]],.43,.57,D);
  panel(0,1.52,.68,.34,.08,.12,G,.7);break;
 case 'sapper': // paired rear launch pods + orange warning bands
  for(const n of [-1,1]){
   slab(n*.59,1.67,-.20,.32,.38,.49,S);
   slab(n*.59,1.68,.10,.22,.13,.11,D);
   panel(n*.59,1.69,.18,.15,.09,.04,G,.65);
  }
  stripe(1.18,.60);break;
 case 'bastion': // short wide angled armor with fender claws
  for(const n of [-1,1]){
   poly([[n*.35,1.86],[n*.74,1.72],[n*.75,1.12],[n*.38,1.37]],-.25,.46,A);
   slab(n*.64,1.08,.39,.28,.17,.32,S);
  }
  panel(0,1.42,.62,.56,.39,.15,H);stripe(1.53,.72);break;
 case 'vaultkeeper': // square protective door-shield and power conduits
  panel(0,1.45,.73,.84,.70,.12,S);
  panel(0,1.48,.82,.59,.45,.09,A);
  for(const n of [-1,1]){
   rod([n*.35,1.79,.69],[n*.35,1.11,.69],.046,G,.19);
  }
  slab(0,1.48,.89,.15,.31,.07,G,.36);break;
 case 'voidrunner': // asymmetric void mantle and twin antler scanners
  poly([[-.49,1.61],[-.79,1.38],[-.63,.75],[-.24,1.30]],-.42,.07,A);
  rod([-.24,1.69,-.01],[-.46,2.03,.04],.023,G,.28);
  rod([.26,1.69,.0],[.62,1.90,.27],.026,H,.18);
  panel(.29,1.24,.51,.38,.30,.07,G,.5);break;
 case 'eclipseguard': // elite split-crown sniper / luminous chest crest
  for(const n of [-1,1]){
   poly([[n*.14,1.78],[n*.31,2.13],[n*.47,2.08],[n*.38,1.72]],-.16,.16,S);
   rod([n*.51,1.47,.04],[n*.67,1.74,-.45],.041,A);
  }
  panel(0,1.42,.63,.42,.46,.16,A);
  slab(0,1.42,.73,.12,.36,.08,G,.75);stripe(1.70,.52);break;
 }
 return M.finish();
}
function buildEndemicAirframe(kind,lite=false){
 const M=robotMaker(),{ellipsoid,poly,panel,rod,slab}=M;
 const p=ENDEMIC_AIR[kind],G=p.color,A=p.color.map(v=>.18+v*.31),
 B=p.color.map(v=>Math.min(1,.38+v*.55)),dark=[.07,.11,.16],steel=[.28,.35,.41];
 const wing=(s,t)=>poly([[s*.23,1.15],[s*(.55+t*.16),1.27],[s*(1.14+t*.1),1.04],
  [s*.77,.97],[s*.38,1.05]],-.30,.32,A);
 const core=()=>{ellipsoid(0,1.16,.10,.37,.17,.48,dark,0,lite?8:12,lite?5:7);
  poly([[-.24,1.12],[0,1.31],[.24,1.12]],.25,.56,B);
  panel(0,1.16,.64,.22,.075,.06,G,.48);};
 core();
 if(kind==='kestrel'){
  for(const n of [-1,1]){
   poly([[n*.24,1.22],[n*.66,1.37],[n*1.24,1.10],[n*.77,1.02]],-.45,.14,A);
   poly([[n*.42,1.29],[n*.52,1.56],[n*.79,1.53],[n*.66,1.16]],-.42,-.13,steel);
  }
 }else if(kind==='cinderwing'){
  for(const n of [-1,1]){
   wing(n,.2);ellipsoid(n*.72,1.01,-.13,.24,.25,.41,steel,0,8,5);
   panel(n*.72,.98,.38,.20,.10,.09,G,.50);
  }
  slab(0,1.27,-.15,.55,.23,.39,A);
 }else if(kind==='aegisfly'){
  for(const n of [-1,1]){
   poly([[n*.27,1.48],[n*.70,1.56],[n*1.10,1.18],[n*.75,.99],[n*.28,1.01]],-.20,.34,steel);
   panel(n*.71,1.23,.28,.24,.40,.11,G,.30);
  }
 }else if(kind==='prismray'){
  for(const n of [-1,1]){
   poly([[n*.10,1.19],[n*.63,1.44],[n*1.16,1.20],[n*.88,.96]],-.51,.07,A);
   poly([[n*.34,1.25],[n*.50,1.66],[n*.65,1.58],[n*.64,1.17]],-.31,-.16,B);
  }
  panel(0,1.24,.67,.30,.11,.08,G,.63);
 }else if(kind==='sickle'){
  for(const n of [-1,1]){
   poly([[n*.17,1.16],[n*.55,1.50],[n*1.22,1.57],[n*.84,1.32],[n*.66,1.01]],-.41,.10,A);
   rod([n*.81,1.40,.11],[n*1.13,1.53,.50],.027,B);
  }
 }else if(kind==='mantaray'){
  for(const n of [-1,1]){
   poly([[n*.12,1.21],[n*.60,1.47],[n*1.27,1.19],[n*1.43,.86],[n*.75,1.07]],-.50,.17,A);
   ellipsoid(n*.72,1.08,-.24,.17,.10,.27,steel,0,8,5);
  }
  ellipsoid(0,1.30,.08,.30,.13,.35,B,0,10,5);
 }else if(kind==='zenith'){
  for(const n of [-1,1]){
   poly([[n*.31,1.27],[n*.56,1.57],[n*1.01,1.33],[n*.82,1.05]],-.38,-.04,steel);
   if(!lite)rod([n*.72,1.25,-.21],[n*.76,1.53,-.64],.047,A);
  }
  poly([[-.16,1.44],[0,1.65],[.16,1.44]],.13,.41,G,.24);
 }else if(kind==='nightjar'){
  for(const n of [-1,1]){
   poly([[n*.27,1.17],[n*.48,1.55],[n*1.13,1.45],[n*1.28,1.14],[n*.75,.92]],-.60,.12,A);
   poly([[n*.52,1.21],[n*.61,1.53],[n*.90,1.62],[n*.78,1.16]],-.68,-.40,B);
  }
  rod([0,1.27,-.43],[0,1.06,-1.15],.045,steel);
 }
 if(!lite){
  for(const n of [-1,1]){
   ellipsoid(n*.64,.95,-.18,.13,.09,.20,steel,0,8,5);
   panel(n*.64,.92,.01,.12,.07,.06,G,.35);
   rod([n*.26,1.21,.18],[n*.62,1.07,-.11],.032,B);
  }
  // Matte panel seams and emissive identification strips, not recolours.
  for(let i=0;i<3;i++)slab((i-1)*.12,1.27,.34,.052,.024,.065,i===1?G:steel,i===1?.24:0);
 }
 return M.finish();
}
// Stage141: a separate non-humanoid species, NOT a scaled boss robot.
// The one-time GPU mesh has hand-layered skin, serrated mantle wings, veins,
// head crest, ventral gills and glowing chromatophore patterns. All pigments
// are baked into vertex colours (offline / WebGL1 / zero image downloads).
let finalLeviathanMesh=null;
function buildFinalLeviathanMesh(){
 const M=robotMaker(),{ellipsoid,rod,panel,poly}=M;
 const midnight=[.065,.090,.152],indigo=[.14,.17,.35],deep=[.11,.19,.29];
 const bone=[.40,.40,.45],coral=[.79,.38,.28],vein=[.13,.65,.73];
 const eye=[.97,.71,.36],ivory=[.68,.65,.61];
 const fac=(a,b,c,col,em=0)=>{
  const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],
    ac=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
  let n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
  const d=Math.hypot(...n)||1;n=n.map(t=>t/d);addTri(M.v,a,b,c,n,col,em);
 };
 // Closed torso and head: a living armoured carapace with a narrower
 // ventral keel. The old broad dark ellipsoid read as a black disc under the
 // creature from below; the keel keeps the silhouette organic and lighter.
 ellipsoid(0,1.64,.02,.70,1.02,.94,deep,0,20,11);
 ellipsoid(0,1.84,.18,.65,.76,.84,midnight,0,18,10);
 ellipsoid(0,2.15,.80,.50,.48,.50,indigo,0,18,10);
 panel(0,1.10,-.04,.30,.18,.86,indigo,0);
 panel(0,.80,-.48,.22,.14,.62,deep,0);
 panel(0,1.22,.34,.24,.11,.44,vein,.16);
 // Biomechanical dorsal mantle, continuous layered scales over the spine.
 for(let j=0;j<11;j++){
  const z=-.75+j*.165,y=2.55+Math.sin(j*.56)*.13;
  panel(0,y,z,.84-j*.008,.09,.23,j%3===0?bone:indigo,.025);
  if(j%2===0)panel(0,y+.055,z,.11,.05,.22,vein,.35);
 }
 // Twice-surfaced membranes built as organic tapered triangular strips, not
 // rigid wings bolted onto a robot. Skin tessellation is its patterned texture.
 for(const side of [-1,1]){
  const N=14,root=.43,span=2.04;
  const edge=(k,front)=>{
   const q=k/N,xx=side*(root+(span-root)*q);
   const y=2.10+.26*Math.sin(q*Math.PI)-.28*q+.12*Math.sin(q*6.1);
   const zz=front?(.37-.63*q+.11*Math.sin(q*4.4)):(-.73-1.15*q-.13*Math.sin(q*5));
   return [xx,y,zz];
  };
  for(let j=0;j<N;j++){
   const a=edge(j,true),b=edge(j+1,true),c=edge(j,false),d=edge(j+1,false);
   const speck=.5+.5*Math.sin(j*2.83+side*1.7),
    color=[.14+speck*.10,.17+speck*.065,.31+speck*.12],
    underside=[.055+speck*.045,.12+speck*.065,.21+speck*.12];
   fac(a,c,b,color);fac(b,c,d,color);
   fac(b,c,a,underside);fac(d,c,b,underside);
   // Irregular bioluminescent marbling inlaid between each rib.
   const v0=a.map((x,k)=>x*.64+c[k]*.36),v1=b.map((x,k)=>x*.64+d[k]*.36);
   rod(v0,v1,.018,j%3===0?coral:vein,j%3===0?.08:.26,5);
  }
  // Structural wing fingers and serrated trailing tips.
  for(let j=1;j<=5;j++){
   const at=edge(Math.round(j*N/6),true),aft=edge(Math.round(j*N/6),false);
   rod([side*.53,2.23,.05],at,.043,bone,0,6);
   rod(at,aft,.035,j%2?indigo:ivory,0,6);
   const spike=[aft[0]+side*.14,aft[1]-.14,aft[2]-.39];
   rod(aft,spike,.028,ivory,.015,6);
  }
  // Fleshy wing joint, emitting nodules, and sickle talons at each tip.
  ellipsoid(side*.68,2.14,.0,.32,.24,.40,midnight,0,12,7);
  for(let j=0;j<5;j++){
   const x=side*(.73+j*.25),y=2.18+.17*Math.sin(j),z=.14-j*.13;
   ellipsoid(x,y+.05,z,.085,.07,.095,j%2?vein:coral,.55,9,5);
  }
  rod([side*1.90,1.88,-.60],[side*2.14,1.44,-1.38],.047,ivory,0,7);
  rod([side*2.14,1.44,-1.38],[side*2.06,1.21,-1.84],.024,bone,0,6);
  // Twin horn crowns, six visible eyes and ribbed gill slits.
  rod([side*.36,2.46,.89],[side*.63,3.15,1.18],.092,bone,0,9);
  rod([side*.63,3.15,1.18],[side*.73,3.34,.95],.045,ivory,0,7);
  for(let j=0;j<3;j++){
   ellipsoid(side*(.24+j*.13),2.29-j*.13,1.11-j*.05,.09,.085,.062,eye,.75,10,7);
   panel(side*.49,1.74-j*.13,.77-j*.17,.06,.11,.08,vein,.2);
  }
  for(let j=0;j<5;j++){
   const zz=-.26-j*.20;
   rod([side*.51,1.34-j*.05,zz],[side*(.83+j*.04),1.09-j*.08,zz-.16],.045,bone,0,7);
   rod([side*(.83+j*.04),1.09-j*.08,zz-.16],
       [side*(.87+j*.05),.78-j*.055,zz-.27],.025,indigo,0,6);
  }
 }
 // Beaked maw and trailing rudder-tailed limbs; no legs, arms or guns.
 poly([[-.20,2.12],[0,1.93],[.20,2.12],[0,2.32]],1.20,1.32,coral,.17);
 rod([0,.78,-.65],[0,.32,-1.28],.16,deep,0,9);
 rod([0,.34,-1.21],[0,.27,-2.12],.085,indigo,0,8);
 for(const side of [-1,1])rod([side*.24,.87,-.55],
  [side*.39,.38,-1.85],.055,ivory,0,7);
 return M.finish();
}
// Cosmetic boss signature baked once per skin (never allocated each frame).
// The same shared animated body is retained for physics and animation parity.
function buildBossSignature(i,lite=false){
 const M=robotMaker(),{poly,panel,slab,rod,fastener}=M;
 const s=BOSS_SKINS[i],B=s.base,A=s.mark,K=RF.soot,detail=i%5;
 const shape=(pts,z0,z1,c,em=0)=>poly(pts,z0,z1,c,em);
 // An armored insignia visible over the destructible breastplate.
 if(!lite){
  panel(0,1.39,.900,.56,.42,.045,K);
  panel(0,1.39,.931,.50,.35,.026,B);
  const beams=2+(i%4);
  for(let j=0;j<beams;j++){
   const x=(j-(beams-1)/2)*(.36/(beams-1));
   if(detail===0)rod([x,1.23,.959],[-x,1.56,.962],.013,A,.12,5);
   if(detail===1)rod([x,1.23,.960],[x,1.57,.960],.015,j%2?A:RF.light,.13,5);
   if(detail===2)rod([x,1.23,.961],[x+.15,1.54,.962],.013,A,.10,5);
   if(detail===3){
    rod([x,1.23,.962],[x+.075,1.40,.962],.013,A,.10,5);
    rod([x+.075,1.40,.962],[x,1.57,.962],.013,A,.10,5);
   }
   if(detail===4)rod([x,1.23,.962],[x+.04*Math.sin(j*2.2+i),1.56,.962],.015,A,.13,5);
  }
  const cy=1.41,off=.11;
  if(i%3===0)shape([[-off,cy],[0,cy+.15],[off,cy],[0,cy-.15]],.965,.993,A,.20);
  else if(i%3===1){
   shape([[-off,cy+.05],[0,cy+.17],[off,cy+.05],[0,cy-.07]],.965,.993,A,.19);
   panel(0,cy-.115,.995,.15,.025,.020,A);
  }else{
   shape([[-off,cy-.06],[0,cy+.15],[off,cy-.06]],.965,.994,A,.20);
   panel(0,cy-.105,.992,.16,.025,.020,RF.light);
  }
  // Stage166: 19 *authored* symbols, mirrored in Canvas. Bright etched
  // strokes sit proud of the armor, not procedurally resampled numbers.
  for(const path of BOSS_EMBLEMS[i])for(let k=1;k<path.length;k++){
   const a=path[k-1],b=path[k];
   rod([a[0]*.182,1.40+a[1]*.170,1.016],
       [b[0]*.182,1.40+b[1]*.170,1.016],.017,A,.32,5);
  }
  for(let j=0;j<5;j++)if((i+1)&(1<<j))
   slab(-.28+j*.14,1.10,.75,.080,.030,.035,A,.09);
 }
 // Stage167: independent high-contrast wing outlines, including damaged LOD.
 // Baked once into both mesh tiers, keeping runtime draw count identical.
 const wing=BOSS_WING_PROFILES[i],crown=BOSS_CROWN_PROFILES[i];
 for(const side of [-1,1]){
  const pts=wing.map(([x,y])=>[side*x,y]);
  M.polyExact(pts,.465,.55,B);
  for(let k=1;k<pts.length;k+=2){
   const a=pts[k-1],b=pts[k];
   rod([a[0],a[1],.558],[b[0],b[1],.558],.013,A,.13,5);
  }
 }
 for(let k=1;k<crown.length;k++){
  const a=crown[k-1],b=crown[k];
  rod([a[0],a[1],.24],[b[0],b[1],.24],.028,A,.16,6);
 }
 // Boss heads and shoulder exoskeletons remain distinct when chest plate is destroyed.
 const height=.15+(i%4)*.047,width=.23+(i%3)*.035;
 for(let side of [-1,1]){
  const x=side*(.31+(i%3)*.045),top=2.21+height;
  if(detail===0){
   rod([x,2.17,.02],[side*(.39+width),top,.04],.045,B,0,7);
   rod([side*(.39+width),top,.04],[side*(.47+width),top+.11,-.04],.022,A,0,6);
  }else if(detail===1){
   shape([[side*.24,2.15],[side*.39,top+.12],[side*.50,2.19]],-.18,.15,B);
   panel(side*.39,top-.02,.160,.085,.12,.026,A,.15);
  }else if(detail===2){
   rod([x,2.17,-.04],[x,top+.12,-.10],.040,B,0,8);
   rod([x,top+.12,-.10],[side*.55,top+.18,-.20],.021,A,.12,6);
  }else if(detail===3){
   shape([[side*.27,2.16],[side*.35,top+.19],[side*.53,top+.06],[side*.43,2.21]],-.17,.18,B);
   rod([side*.31,2.20,.18],[side*.44,top+.09,.20],.025,A,.15,6);
  }else{
   rod([x,2.18,-.11],[side*.51,top+.10,-.14],.048,B,0,8);
   rod([side*.51,top+.10,-.14],[side*.66,top+.10,.02],.020,A,0,7);
  }
  const shoulderY=1.63+(i%3)*.055;
  // Four different exoskeletons crossed with five crest geometries.
  const family=i%4;
  if(family===0){
    shape([[side*.60,1.72],[side*.88,1.97],[side*1.04,1.89],[side*.80,1.52]],-.21,.26,B);
    if(!lite)rod([side*.80,1.68,.28],[side*1.00,1.92,.30],.024,A,.10,6);
  }else if(family===1){
    shape([[side*.53,1.75],[side*.91,1.78],[side*1.01,1.55],[side*.78,1.40]],.04,.31,B);
    if(!lite)panel(side*.86,1.65,.335,.18,.10,.04,A,.16);
  }else if(family===2){
    rod([side*.58,1.54,-.21],[side*(.92+.025*(i%3)),2.10,-.32],.055,B,0,7);
    if(!lite)rod([side*.72,1.85,-.25],[side*.95,2.15,-.42],.023,A,.13,6);
  }else{
    shape([[side*.57,1.52],[side*.79,1.92],[side*.96,1.79],[side*.73,1.43]],.21,.46,B);
    if(!lite)panel(side*.74,1.72,.470,.13,.23,.04,A,.10);
  }
  if(!lite){
   shape([[side*.53,shoulderY-.13],[side*.83,shoulderY-.05],
     [side*(.91+(i%4)*.029),shoulderY+.21],[side*.61,shoulderY+.15]],.36,.455,B);
   rod([side*.58,shoulderY+.12,.470],[side*.84,shoulderY+.08,.470],.020,A,.18,6);
   fastener(side*.69,shoulderY,.48,.022,A);
  }
 }
 if(!lite){
  // Distinct asymmetric dorsal aerial/spine creates extra silhouette identity.
  const asym=(i%2)?1:-1;
  rod([asym*.31,1.68,-.34],[asym*(.42+.035*(i%4)),2.03+.045*(i%3),-.43],.035,B,0,7);
  panel(asym*.48,1.83,-.43,.07,.13,.06,A,.13);
 }
 return M.finish();
}
const bossSignatures=[];
const bossSignaturesLite=[];
const airRobotVariants={};
function initRobotFoundry(){
  const keys=['scout','charger','shooter','brute','sniper','medic','warden','artillery','raider','drone','boss'];
  for(const kind of keys){
    robotFoundry[kind]={
      body:buildRobotBody(kind),bodyLite:buildRobotBody(kind,false),damage:buildRobotDamageOverlay(kind),
      limb:buildRobotLimb(kind,false),leg:buildRobotLimb(kind,true),
      insect:buildRobotInsectLeg(kind),thruster:buildRobotThruster(kind),
      sensor:buildRobotAnimatedSensors(kind),
      upperArm:buildRobotArticulatedPart(kind,'upperArm'),
      foreArm:buildRobotArticulatedPart(kind,'foreArm'),
      upperLeg:buildRobotArticulatedPart(kind,'upperLeg'),
      lowerLeg:buildRobotArticulatedPart(kind,'lowerLeg'),
      muzzle:buildRobotMuzzle(kind),reactor:buildRobotReactor(kind),servo:buildRobotServo(kind),
      armorChest:buildRobotArmorPlate(kind,'chest'),armorLeft:buildRobotArmorPlate(kind,'left'),
      armorRight:buildRobotArmorPlate(kind,'right'),exposed:buildRobotExposedPanel(kind),
      eliteRig:buildRobotEliteRig(kind)
    };
  }
 for(const kind of ['skyhunter','skyguard','stormray'])airRobotVariants[kind]=buildRobotAirframeVariant(kind);
 for(const kind of Object.keys(ENDEMIC_GROUND))endemicGroundMeshes[kind]=buildEndemicGroundSkin(kind);
 for(const kind of Object.keys(ENDEMIC_AIR)){
  airRobotVariants[kind]=buildEndemicAirframe(kind,false);
  airRobotVariantsLite[kind]=buildEndemicAirframe(kind,true);
 }
 for(let i=0;i<BOSS_SKINS.length;i++){bossSignatures[i]=buildBossSignature(i);bossSignaturesLite[i]=buildBossSignature(i,true);}
 finalLeviathanMesh=buildFinalLeviathanMesh();
 if(glReady)robotDebrisMesh=buildRobotDebrisMesh();
}
function drawEnemyModel(e,g,p){
  const dx=e.x-p.x,dz=e.z-p.z,d=Math.hypot(dx,dz);
  if(d>(e.megaBoss?95:39) || e.dead)return;
  if(e.megaBoss){
    // Physically larger, never a humanoid pack or articulated walking limbs.
    const cy=Number.isFinite(e.feetY)?e.feetY:floorHeight(e.x,e.z);
    const yaw=Number.isFinite(e.robotYaw)?e.robotYaw:Math.atan2(p.x-e.x,p.z-e.z);
    gl.uniform1f(u.uMatOverride,4);
    gl.uniform1f(u.uRobotDamage,clamp(1-e.hp/Math.max(1,e.maxhp),0,1));
    const tint=e.flash>0?[1.45,1.29,1.2]:[1,1,1];
    draw(finalLeviathanMesh,e.x,cy+Math.sin(g.t*2.5)*.12,e.z,
      2.5,2.5,2.5,yaw,tint,.085+.05*Math.sin(g.t*3.1),
      .075*Math.sin(g.t*1.7));
    gl.uniform1f(u.uMatOverride,0);
    gl.uniform1f(u.uRobotDamage,0);
    return;
  }
  // Shared animated drone core; advanced flyers have individual airframe skins.
  const kind=e.boss?'boss':e.airborne?'drone':enemyBehaviorRole(e.type),pack=robotFoundry[kind]||robotFoundry.shooter;
  if(!pack)return;
  // Advanced flyers have their own complete airframe. Rendering a whole
  // humanoid drone *under* the manta/interceptor skin superimposed two robots
  // (most obvious when a stormray came close to the camera).
  const completeAirframe=e.airborne?airRobotVariants[e.type]:null;
  const r=e.megaBoss?2.5:e.boss?1.75:Math.max(.76,Math.min(1.31,e.radius/.51));
  const floor=Number.isFinite(e.feetY)?e.feetY:floorHeight(e.x,e.z);
  const hover=kind==='drone'||kind==='medic';
  const dMotion=clamp(Number(e.robotMotion)||0,0,1);
  const phase=Number(e.robotCycle)||0;
  const bob=hover?Math.sin(g.t*3.2+e.id)*.048:
        (Math.sin(phase*2)*.030*dMotion + Math.sin(g.t*.8+e.id)*.006);
  const foot=floor+bob+(hover?.13:0);
  const yaw=Number.isFinite(e.robotYaw)?e.robotYaw:Math.atan2(p.x-e.x,p.z-e.z),ss=Math.sin(yaw),cc=Math.cos(yaw);
  const world=(x,y,z)=>[e.x+x*cc+z*ss,foot+y,-x*ss+e.z+z*cc];
  const mobile=touchOnly||save.settings.quality===0;
  const full=(!mobile&&d<18)||(mobile&&d<8)||(e.boss&&d<20);
  const reduced=(!full || (save.settings.quality===0&&d>5));
  const skinId=bossSkinIndex(e,g.sector),skin=skinId>=0?BOSS_SKINS[skinId]:null;
  const tint=e.flash>0?[1.22,1.10,1.08]:skin?
    skin.base.map(c=>.59+c*1.65):e.airborne?
    e.color.map(c=>.76+.49*c):[1,1,1];
  const pitchOffset=e.stun>0?Math.sin(g.t*17+e.id)*.03:0;
  gl.uniform1f(u.uMatOverride,4);
  gl.uniform1f(u.uRobotDamage,clamp(1-e.hp/Math.max(1,e.maxhp),0,1));
  gl.uniform1f(u.uBossStyle,skinId);
  if(skin)gl.uniform3fv(u.uBossAccent,skin.mark);
  const hitKick=Math.max(0,Number(e.hitReact)||0);
  const hitTilt=hitKick*.33*Math.sin((.24-hitKick)*34);
  const turnLean=Number(e.robotLean)||0;
  const inertia=Number(e.robotInertia)||0;
  const attackPulse=Number(e.attackPulse)||0;
  const servoPitch=(e.boss?0.025:0.015)*Math.sin(g.t*1.15+e.id*.68);
  const bodyTilt=clamp(hitTilt+turnLean*.43-inertia*.22+servoPitch,-.3,.3);
  try{
    // Mobile and distant targets keep the existing low-detail silhouette;
    // the advanced mesh is reserved for close inspection / high detail.
    if(completeAirframe&&(full||airRobotVariantsLite[e.type]))
      draw(full?completeAirframe:airRobotVariantsLite[e.type],e.x,foot,e.z,r,r,r,yaw,tint,0,bodyTilt);
    else draw((full?pack.body:pack.bodyLite)||pack.body,e.x,foot,e.z,r,r,r,yaw,tint,0,bodyTilt);
    if(!e.airborne&&endemicGroundMeshes[e.type])
      draw(endemicGroundMeshes[e.type],e.x,foot,e.z,r,r,r,yaw,tint,0,bodyTilt);
    if(skin&&!full&&bossSignaturesLite[skinId])
      draw(bossSignaturesLite[skinId],e.x,foot,e.z,r,r,r,yaw,[1,1,1],0,bodyTilt);
    // Armor has a *visible lifecycle*: protruding plates break away permanently.
    // Stage is derived from HP, so older saves load without extra migration.
    if(full&&!completeAirframe){
      const condition=e.maxProtection>0?clamp((e.protection||0)/e.maxProtection,0,1):clamp(e.hp/Math.max(1,e.maxhp),0,1);
      if(condition>.46 && pack.armorChest)draw(pack.armorChest,e.x,foot,e.z,r,r,r,yaw,tint,0,bodyTilt);
      else if(pack.exposed)draw(pack.exposed,e.x,foot,e.z,r,r,r,yaw,tint,.11+(Number(e.robotDamageHeat)||0)*.12,bodyTilt);
      if(condition>.71 && pack.armorLeft)draw(pack.armorLeft,e.x,foot,e.z,r,r,r,yaw,tint,0,bodyTilt);
      if(condition>.29 && pack.armorRight)draw(pack.armorRight,e.x,foot,e.z,r,r,r,yaw,tint,0,bodyTilt);
      if((e.elite||e.boss)&&pack.eliteRig)draw(pack.eliteRig,e.x,foot,e.z,r,r,r,yaw,tint,.07,bodyTilt);
      if(skin){
        const signature=condition>.46?bossSignatures[skinId]:bossSignaturesLite[skinId];
        if(signature)draw(signature,e.x,foot,e.z,r,r,r,yaw,[1,1,1],0,bodyTilt);
      }
      // Volumetric optic flare; brighter when target is locked or taking aim.
      const opticPower=e.telegraph>0?.84:(e.attack<.37?.46:.13);
      const flicker=e.stun>0?.3:.85+.15*Math.sin(g.t*9+e.id);
      const yy=kind==='scout'||kind==='charger'?r*1.03:kind==='drone'?r*1.06:r*1.94;
      const zz=kind==='scout'||kind==='charger'?r*.92:kind==='drone'?r*1.04:r*.51;
      const at=world(0,yy,zz);
      if(d<(mobile?4.5:13) && e.spawn>.2){
        draw(geom.orb,...at,r*.046,r*.029,r*.014,yaw,e.color,opticPower*flicker*.7);
      }
    }
    // Stage164: an endemic aircraft is ONE complete mesh. Stage163 still
    // attached the original drone's rotating engines and damaged drone rig to
    // these silhouettes, making every species appear partially identical.
    // Legacy flyers still receive their original articulated equipment.
    if(!completeAirframe){
    if(kind==='drone'){
      for(const side of [-1,1]){
        if(!reduced){
          const pt=world(side*r*.97,r*1.06,-r*.28);
          draw(pack.thruster,...pt,r*.65,r*.65,r*.65,yaw+g.t*(side>0?3.4:-3.4),tint,0,turnLean*side*.6);
        }
      }
    }else if(kind==='scout'||kind==='charger'){
      const n=reduced?2:4;
      for(let j=0;j<n;j++){
        const side=j%2?1:-1,front=n===2?1:(j<2?1:-1);
        const pt=world(side*r*.39,r*.91,front*r*.36);
        const swing=(Math.sin(phase+side*1.70+front*2.2)*.28 + turnLean*side*.38)*dMotion;
        draw(pack.insect,...pt,r,r,r,yaw+(side<0?Math.PI:0),tint,0,swing);
      }
      if(full && pack.sensor){
        draw(pack.sensor,e.x,foot,e.z,r,r,r,yaw+Math.sin(g.t*1.35+e.id)*.045,tint,0);
      }
    }else if(kind==='medic'){
      if(full){
        const C=enemies.medic.color,pt=world(0,r*.67,0);
        draw(geom.ring,...pt,r*.91,.044*r,r*.91,g.t*.54,C,.24);
      }
    }else{
      for(const side of [-1,1]){
        const step=Math.sin(phase+(side>0?Math.PI:0));
        const reverse=1-2*clamp(Number(e.robotReverse)||0,0,1);
        const strafe=clamp(Number(e.robotStrafe)||0,-1,1);
        const stride=(step*reverse+strafe*.28)*.25*dMotion;
        const stepLift=Math.pow(Math.max(0,step),1.4)*.14*dMotion;
        const hBase=.92*r;
        const legPt=world(side*r*.25,hBase+stepLift*r,-stride*.09*r);
        const armPt=world(side*r*.52,1.44*r,step*.04*r*dMotion);
        if(!reduced && pack.upperLeg && pack.lowerLeg){
          const legTilt=stride*.7;
          draw(pack.upperLeg,...legPt,r,r,r,yaw,tint,0,legTilt);
          const kneePt=world(side*r*.25,hBase+stepLift*r-.42*r*Math.cos(legTilt),
            -stride*.09*r-.42*r*Math.sin(legTilt));
          const kneeTilt=-legTilt*.65+stepLift*.47+(e.type==='raider'?.04:0);
          draw(pack.lowerLeg,...kneePt,r,r,r,yaw,tint,0,kneeTilt);
        }else{
          draw(pack.leg,...legPt,r,r,r,yaw,tint,0,stride*.55);
        }
        if(!reduced && pack.upperArm && pack.foreArm){
          const armTilt=-stride*.39-(kind==='sniper'?.04:0)+attackPulse*.95 +(Number(e.robotAttackState)||0)*.25;
          draw(pack.upperArm,...armPt,r,r,r,yaw,tint,0,armTilt);
          const elbowPt=world(side*r*.52,1.44*r-.405*r*Math.cos(armTilt),
            step*.04*r*dMotion-.405*r*Math.sin(armTilt));
          draw(pack.foreArm,...elbowPt,r,r,r,yaw,tint,0,-armTilt*.52+.045+attackPulse*.18);
        }else if(e.boss||d<17){
          draw(pack.limb,...armPt,r,r,r,yaw,tint,0,-stride*.30);
        }
      }
      if(full&&pack.sensor){
        // Fine optic module turns with small independent tracking micro-movements.
        const scan=Math.sin(g.t*1.45+e.id*.48)*.028+pitchOffset;
        const eyeYaw=Number.isFinite(e.robotEyeYaw)?e.robotEyeYaw:yaw;
        draw(pack.sensor,e.x,foot,e.z,r,r,r,eyeYaw+scan,tint,0);
        if(pack.servo && d<12){
          // Independent trackable jaw, with subtle vertical servo vibration.
          draw(pack.servo,e.x,foot+Math.sin(g.t*4.2+e.id)*.006*r,e.z,r,r,r,eyeYaw+scan,tint,0);
        }
      }
      if(e.boss&&full){
        const col=e.color||[.91,.42,.21];
        for(const side of [-1,1]){
          const pt=world(side*r*.78,r*1.53,r*.62);
          draw(geom.cylinder,...pt,r*.106,r*.106,r*.23,yaw,col,.24);
        }
      }
    }
    if(full&&(Number(e.attackPulse)||0)>0.005&&pack.muzzle){
      const f=clamp((Number(e.attackPulse)||0)/.19,0,1);
      const offset=kind==='scout'||kind==='charger'?[0,r*.95,r*.97]:kind==='drone'?[0,r*1.03,r*1.04]:kind==='artillery'||kind==='boss'?[r*.65,r*1.49,r*.58]:[r*.54,r*.92,r*.75];
      const pt=world(...offset);
      draw(pack.muzzle,...pt,r*(.60+f*.56),r*(.60+f*.56),r*(.60+f*.56),yaw,tint,f*1.35);
    }
    if(full&&e.hp/e.maxhp<.54&&pack.damage){
      draw(pack.damage,e.x,foot,e.z,r,r,r,yaw,[1,1,1],0);
    }
    if(e.elite&&full){
      const pt=world(0,r*.98,-r*.24);
      draw(geom.ring,...pt,r*.58,.027*r,r*.58,g.t*.20,[.74,.43,.18],.13);
    }
    // Dying armor: a compact vent at the reactor, not a permanent floor shadow.
    if(e.hp<e.maxhp*.47&&full){
      // Reactor heat pulse reveals inner mechanics through broken armor.
      const damage=clamp(1-e.hp/Math.max(1,e.maxhp),0,1);
      const pulse=.09+.30*Math.max(0,Math.sin(g.t*(9+damage*9)+e.id)) + (Number(e.robotDamageHeat)||0)*.25;
      if(pack.reactor && d<(mobile?6.5:20))draw(pack.reactor,e.x,foot,e.z,r,r,r,yaw,[1,1,1],pulse);
    }
    }else if(full&&(Number(e.attackPulse)||0)>.005){
      // Compact muzzle flash at the endemic craft's OWN nose, not an old
      // robot arm or a pair of bolted-on generic drone thrusters.
      const f=clamp((Number(e.attackPulse)||0)/.19,0,1);
      const pt=world(0,r*1.17,r*.72);
      draw(geom.orb,...pt,r*(.12+f*.12),r*(.09+f*.08),r*(.12+f*.12),yaw,e.color,f*.9);
    }
    // HUD health bars are not part of the robot's painted metal surface.
    if(skin)gl.uniform1f(u.uBossStyle,-1);
    if(e.maxhp>=120){
      const health=clamp(e.hp/e.maxhp,0,1),pt=world(0,r*2.44,0);
      draw(geom.cube,...pt,r*1.45,.038,.085,yaw,RF.dark,0);
      const hpPt=world(-r*.725*(1-health),r*2.445,.015);
      draw(geom.cube,...hpPt,r*1.45*health,.042,.087,yaw,health>.33?[.25,.79,.59]:[.92,.30,.23],.54);
    }
  }finally{
    gl.uniform1f(u.uBossStyle,-1);
    gl.uniform1f(u.uMatOverride,-1);
    gl.uniform1f(u.uRobotDamage,0);
  }
}
