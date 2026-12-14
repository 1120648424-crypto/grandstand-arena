import {poseGesture} from './upset-gesture.js';
import * as T from './vendor/three.js';

const profiles = {
 torso: [[0,-.245],[.18,-.245],[.235,-.22],[.245,-.16],[.244,-.07],[.261,.025],[.287,.105],[.282,.165],[.246,.206],[.168,.235],[.092,.243],[0,.243]],
 fittedTop: [[0,-.235],[.19,-.235],[.209,-.216],[.202,-.18],[.183,-.118],[.18,-.069],[.191,-.024],[.217,.028],[.24,.075],[.252,.118],[.248,.16],[.224,.193],[.175,.216],[.102,.237],[0,.237]],
 pelvis: [[0,-.105],[.16,-.105],[.23,-.074],[.248,0],[.232,.084],[.19,.103],[0,.103]],
 upperArm: [[0,-.265],[.065,-.267],[.083,-.23],[.087,-.13],[.105,-.036],[.095,.032],[.056,.077],[0,.088]],
 forearm: [[0,-.205],[.047,-.2],[.06,-.166],[.079,-.065],[.076,.002],[.052,.04],[0,.044]],
 thigh: [[0,-.323],[.091,-.318],[.104,-.242],[.119,-.115],[.126,-.017],[.095,.05],[0,.066]],
 shin: [[0,-.315],[.073,-.309],[.081,-.22],[.098,-.085],[.092,.012],[.062,.047],[0,.055]]
};
const geometries = Object.fromEntries(Object.entries(profiles).map(([name, rings]) => [
 name, new T.LatheGeometry(rings.map(([radius,y]) => new T.Vector2(radius,y)),32,-Math.PI)
]));
const smooth = new T.SphereGeometry(1,20,14);
const tube = new T.CylinderGeometry(1,1,1,20,1,true);
const boneWhite=new T.Color('#fff3e1');
const coolWhite=new T.Color('#efffff');

export function piping(parent, material, points, radius=.008) {
 const curve=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)));
 const mesh=new T.Mesh(new T.TubeGeometry(curve,16,radius,7,false),material);
 parent.add(mesh);
 return mesh;
}

export function ellipsoid(parent, geometryMaterial, x,y,z, sx,sy,sz, geometry=smooth) {
 const mesh=new T.Mesh(geometry,geometryMaterial);
 mesh.position.set(x,y,z);
 mesh.scale.set(sx,sy,sz);
 parent.add(mesh);
 return mesh;
}

export function pivot(parent,x,y,z) {
 const group=new T.Group();
 group.position.set(x,y,z);
 parent.add(group);
 return group;
}

export function fabric(color, roughness=.87) {
 return new T.MeshStandardMaterial({color,roughness});
}

export function makeBody(parent, skin) {
 const shirt=fabric('#3d89d4'), trim=fabric('#c7ecff'), cloth=fabric('#1d2a41');
 const panel=fabric('#ffffff'), sleeveFabric=fabric('#3d89d4');
 const shoe=fabric('#222d46'), sole=fabric('#ece8df'), pocketFabric=fabric('#3d89d4');
 const body=pivot(parent,0,.69,0);
 const torso=pivot(body,0,.261,0);
 const top=ellipsoid(torso,shirt,0,0,0,1,1,.62,geometries.torso);
 const pelvis=ellipsoid(body,cloth,0,-.004,0,1,1,.73,geometries.pelvis);
 const hem=ellipsoid(torso,trim,0,-.216,0,.238,.024,.15,tube);
 const collar=ellipsoid(torso,trim,0,.222,.018,.117,.037,.096,tube);
 const hood=ellipsoid(torso,cloth,0,.174,-.139,.168,.128,.114);
 const zipper=ellipsoid(torso,trim,0,-.011,.179,.009,.182,.008);
 const pocket=ellipsoid(torso,pocketFabric,0,-.151,.14,.158,.057,.028);
 const strings=[-.07,.07].map(x=>ellipsoid(torso,trim,x,.105,.164,.009,.091,.012));
 const arms=[], legs=[];
 for(const side of [-1,1]) {
  const shoulder=pivot(torso,side*.233,.151,0);
  const elbow=pivot(shoulder,0,-.233,0);
  const forearm=ellipsoid(elbow,skin,0,0,0,1,1,.91,geometries.forearm);
  const sleeve=ellipsoid(shoulder,sleeveFabric,0,0,0,1,1,.94,geometries.upperArm);
  const cuff=ellipsoid(shoulder,trim,0,-.202,0,.097,.036,.091,tube);
  const wrist=ellipsoid(elbow,trim,0,-.166,0,.064,.037,.062,tube);
  const palm=ellipsoid(elbow,skin,0,-.233,.006,.059,.076,.05);
  const thumb=ellipsoid(elbow,skin,-side*.039,-.206,.028,.028,.036,.026);
  arms.push({grip:-.233,handSkin:skin,side,shoulder,elbow,forearm,cuff,wrist,sleeve,palm,thumb});

  const hip=pivot(body,side*.122,-.028,0);
  const knee=pivot(hip,0,-.283,0);
  const ankle=pivot(knee,0,-.288,0);
  ellipsoid(hip,cloth,0,0,0,1,1,.96,geometries.thigh);
  ellipsoid(knee,cloth,0,0,0,1,1,.96,geometries.shin);
  ellipsoid(ankle,shoe,0,-.008,.056,.084,.076,.144);
  ellipsoid(ankle,sole,0,-.055,.061,.089,.029,.148);
  for(let lace=0;lace<2;lace++){
   ellipsoid(ankle,sole,0,.049,.064+lace*.035,.043,.007,.011);
  }
  hip.name=side<0?'hipL':'hipR';
  knee.name=side<0?'kneeL':'kneeR';
  legs.push({side,hip,knee,ankle});
 }
 let tailoring, armholes, fitted=false;
 function addTailoring() {
  const accent=fabric('#fff3e1');
  const jersey=[], warmup=[], hoodie=[], common=[];
  for(const side of [-1,1]) {
   const x=value=>side*value;
   jersey.push(piping(torso,accent,[
    [x(.073),.226,.066],[x(.136),.198,.109],[x(.203),.155,.101],[x(.233),.093,.063]
   ],.013));
   jersey.push(piping(torso,accent,[
    [x(.165),-.214,.08],[x(.149),-.121,.077],[x(.16),-.04,.092],[x(.203),.052,.085]
   ],.007));
   warmup.push(piping(torso,accent,[
    [x(.057),.211,.103],[x(.137),.164,.139],[x(.193),.109,.12],[x(.235),.066,.064]
   ],.012));
   warmup.push(piping(torso,accent,[[x(.137),-.094,.121],[x(.113),-.145,.128],[x(.095),-.171,.132]],.006));
   hoodie.push(piping(torso,accent,[[x(.16),-.146,.151],[x(.127),-.118,.163],[x(.105),-.094,.156]],.006));
  }
  for(const {side,hip,knee,ankle} of legs) {
   common.push(piping(hip,accent,[[side*.121,-.04,.02],[side*.121,-.13,.02],[side*.108,-.233,.023]],.007));
   common.push(piping(knee,accent,[[side*.093,-.015,.019],[side*.097,-.09,.02],[side*.087,-.19,.017]],.007));
   common.push(ellipsoid(ankle,accent,side*.068,.009,.064,.014,.029,.068));
  }
  return {jersey,warmup,hoodie,common};
 }
 function dress(outfit,color,width,female,kit,texture) {
  fitted=female;
  const hoodie=outfit==='hoodie', tracksuit=outfit==='warmup';
  shirt.color.set(color);
  const basketball=outfit==='jersey'&&kit.sport==='basketball';
  const accent=new T.Color(kit.accent);
  if(panel.map!==texture){
   panel.map=texture;
   panel.needsUpdate=true;
  }
  top.material=panel;
  sleeveFabric.color.copy(shirt.color);
  if(kit.team==='T1'||kit.team==='Arsenal'||kit.team==='Aston Villa'){
   sleeveFabric.color.lerp(accent,kit.team==='T1'?.33:.86);
  }
  pocketFabric.color.copy(shirt.color).multiplyScalar(.82);
  trim.color.copy(shirt.color).lerp(fitted?boneWhite:coolWhite,fitted?.9:.73);
  if(kit.color)trim.color.copy(accent);
  if(basketball&&!armholes){
   armholes=[-1,1].map(side=>piping(torso,trim,[
    [side*.151,.213,.058],[side*.20,.176,.099],[side*.237,.105,.098],[side*.252,.025,.051]
   ],.01));
  }
  for(const mesh of armholes??[])mesh.visible=basketball;
  cloth.color.set(tracksuit?'#27384e':hoodie?'#344155':'#202c43');
  torso.scale.set(width,hoodie?1.05:1,hoodie?1.1:1);
  top.geometry=fitted?geometries.fittedTop:geometries.torso;
  top.scale.z=fitted?.73:.62;
  pelvis.scale.set(fitted?.91:1,fitted?.84:1,.73);
  torso.position.y=fitted?.249:.261;
  hem.scale.x=fitted?.2:.238;
  hood.position.z=fitted?-.151:-.139;
  zipper.scale.x=fitted?.0045:.009;
  if(fitted&&!tailoring)tailoring=addTailoring();
  if(tailoring)for(const [name,meshes] of Object.entries(tailoring)){
   for(const mesh of meshes)mesh.visible=fitted&&(name===outfit||name==='common');
  }
  collar.visible=!hoodie;
  collar.scale.set(basketball?.143:.117,kit.team==='T1'&&tracksuit?.071:.037,basketball?.113:.096);
  hood.visible=hoodie;
  pocket.visible=hoodie;
  zipper.visible=tracksuit;
  strings.forEach(string=>string.visible=hoodie);
  for(const {side,shoulder,forearm,cuff,wrist,sleeve} of arms) {
   shoulder.position.x=side*(fitted?.212:.233);
   shoulder.scale.set(fitted?.85:1,1,fitted?.88:1);
   sleeve.material=basketball?skin:sleeveFabric;
   forearm.material=outfit==='jersey'?skin:sleeveFabric;
   cuff.position.y=basketball?-.023:-.202;
   cuff.scale.y=basketball?.045:.036;
   cuff.rotation.z=basketball?side*.26:0;
   cuff.visible=outfit==='jersey'&&!basketball;
   wrist.visible=outfit!=='jersey';
  }
  for(const {side,hip} of legs) {
   hip.position.x=side*(fitted?.107:.122);
   hip.scale.set(fitted?.86:1,1,fitted?.92:1);
  }
 }
 function pose(action, strength, time, standing, gait) {
  const walk=action==='walk';
  const moving=gait?.weight||0;
  const weight=moving||(walk?strength:0);
  const phase=moving?gait.phase:time*10;
  const dance=action==='dance';
  const bounce=dance?(1+Math.sin(time*16))*.035*strength:0;
  const rise=moving?gait.rise:-.066*(weight*Math.sin(phase))**2;
  body.position.y=T.MathUtils.lerp(.54,.69,standing)-bounce+rise;
  for(const {side,hip,knee,ankle} of legs) {
   const stride=Math.sin(phase)*side*weight;
   const swing=Math.max(0,-Math.cos(phase)*side)*weight;
   hip.rotation.x=-1.46*(1-standing)+stride*.56-.32*swing-bounce*4.5;
   knee.rotation.x=1.46*(1-standing)+swing*.84+bounce*9;
   ankle.rotation.x=-(hip.rotation.x+knee.rotation.x)*.7;
  }
  for(const arm of arms) {
   const {side,shoulder,elbow,palm,thumb}=arm;
   const spreadHand=(action==='high'&&side>0||action==='hug'||action==='clap')?strength:0;
   // Keep the idle rig light. Add articulated fingertips only on an open hand.
   if(spreadHand&&!arm.fingers){
    arm.fingers=pivot(elbow,0,-.249,.006);
    for(const [i,len] of [.065,.073,.069,.055].entries()){
     const joint=ellipsoid(arm.fingers,skin,side*(i-1.5)*.032,-len*.55,0,.017,len*.69,.017);
     joint.rotation.z=side*(i-1.5)*.13;
    }
   }
   if(arm.fingers){
    arm.fingers.visible=spreadHand>.01;
    arm.fingers.scale.y=spreadHand;
    palm.scale.set(.059+.006*spreadHand,.076-.016*spreadHand,.05-.015*spreadHand);
    thumb.position.x=-side*(.039+.026*spreadHand);
    thumb.rotation.z=-side*.74*spreadHand;
   }
   let lift=0, spread=side*.13, bend=-.14;
   switch(action) {
    case 'walk': lift=-Math.sin(phase)*side*.47; break;
    case 'high': lift=side>0?-2.38:-.1;spread=side*.24;break;
    case 'hug': lift=-1.38;spread=side*.68;bend=-.7;break;
    case 'toast': lift=side>0?-1.2:-.08;bend=side>0?-1:-.1;break;
    case 'clap': lift=-1.07; spread=-side*(.15+.23*Math.sin(time*13)); bend=-.86; break;
    case 'nooo': lift=-1.44; spread=side*.49; bend=-1.83; break;
    case 'raise':
    case 'cheer':
    case 'flare': spread=side*(2.11+.16*Math.sin(time*12)); bend=-.25; break;
    case 'throw': {
     const release=T.MathUtils.smoothstep(time,.12,.29);
     const finish=1-T.MathUtils.smoothstep(time,.32,.83);
     lift=side>0?(-2.68+release*1.45)*finish:-.34*finish;
     spread=side*(.13+.52*finish);
     bend=side>0?-1.48*(1-release)-.16:-.28;
     break;
    }
    case 'dance': lift=-.58+side*Math.sin(time*10)*.7; spread=side*(.96+.5*Math.cos(time*10)); bend=-1.3; break;
    case 'carrot': lift=side>0?-1.13:-.28; spread=side>0?-.24:-.69; bend=side>0?-1.55:-.64; break;
    case 'gas': lift=side*Math.sin(time*19)*.74; spread=side*.29; bend=-1.05; break;
   }
   const armSwing=-Math.sin(phase)*side*.48*weight;
   const blend=walk||action==='stand'||action==='idle'?1:1-strength;
   shoulder.rotation.set((walk?0:lift*strength)+armSwing*blend,0,T.MathUtils.lerp(side*.13,spread,strength),'ZXY');
   elbow.rotation.set(T.MathUtils.lerp(-.14,bend,strength),0,0);
   if(parent.visible&&body.visible)poseGesture(arm,action==='upset'?strength:0);
  }
  torso.rotation.y=.11*Math.sin(phase)*weight;
  torso.rotation.z=dance?Math.sin(time*8)*.195*strength:.032*Math.cos(phase)*weight;
  torso.rotation.x=action==='gas'?.35*strength:0;
  if((action==='idle'||action==='stand')&&fitted&&standing>.99){
   arms[0].shoulder.rotation.z=-.23;
   arms[1].shoulder.rotation.z=.19;
  }
 }
 return {body,torso,dress,pose,arms,legs,shoe,rightHand:arms[1].elbow};
}
