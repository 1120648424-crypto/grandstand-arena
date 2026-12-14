import {faceDetails} from './avatar-details.js';
import * as T from './vendor/three.js';
import {ellipsoid, fabric, piping, pivot} from './avatar-body.js';
import {animalColors,smokeCue} from './avatar-options.mjs';

const hairTuft=new T.CapsuleGeometry(.4,1.2,5,12);
const pointedEar=new T.ConeGeometry(1,2,18);
const horn=new T.TorusGeometry(1,.31,10,25,Math.PI*1.42);
const dark=fabric('#292139'), white=fabric('#fffbf6'), glow=new T.MeshBasicMaterial({color:'#fff'});

export function makeHead(parent, skin) {
 const head=pivot(parent,0,.402,0);
 const faceMaterial=fabric('#edb597');
 const face=ellipsoid(head,faceMaterial,0,0,0,1,1,1,new T.SphereGeometry(1,32,24));
 const positions=face.geometry.attributes.position;
 const original=positions.array.slice();
 const hair=fabric('#30202a'), brow=fabric('#30202a'), lip=fabric('#843e4d');
 const iris=fabric('#3d2539'), blush=fabric('#dd8e7a');
 const innerEar=fabric('#d88b83'), muzzleColor=fabric('#f2c8bc'), noseColor=fabric('#673e49');
 const neck=ellipsoid(parent,skin,0,.237,0,.083,.105,.079);
 const eyes=[], ears=[], cheeks=[];
 for(const side of [-1,1]) {
  const eye=pivot(head,side*.08,.024,.176);
  ellipsoid(eye,white,0,0,0,.044,.044,.025);
  ellipsoid(eye,iris,-side*.004,0,.019,.026,.033,.015);
  ellipsoid(eye,dark,-side*.004,0,.030,.014,.022,.008);
  ellipsoid(eye,glow,-.012,.013,.035,.008,.009,.004);
  const eyebrow=ellipsoid(head,brow,side*.083,.085,.171,.043,.009,.012);
  eyebrow.rotation.z=side*-.15;
  eyes.push({side,eye,eyebrow});
  const ear=pivot(head,side*.19,-.005,-.008);
  ellipsoid(ear,skin,0,0,0,.037,.057,.035);
  ellipsoid(ear,innerEar,0,0,.025,.022,.035,.013);
  ears.push({side,ear});
  cheeks.push(ellipsoid(head,blush,side*.132,-.045,.156,.041,.019,.009));
 }
 const nose=ellipsoid(head,skin,0,-.035,.195,.034,.036,.035);
 const muzzle=ellipsoid(head,muzzleColor,0,-.065,.183,.117,.078,.076);
 const animalNose=ellipsoid(head,noseColor,0,-.025,.25,.038,.025,.022);
 const mouth=new T.Mesh(new T.BufferGeometry(),lip);
 head.add(mouth);
 const mouthOrigin=pivot(head,0,-.104,.185);
 const pursedMouth=ellipsoid(mouthOrigin,lip,0,0,.001,.019,.012,.006);
 pursedMouth.visible=false;
 let mouthKey='';
 const hairTop=ellipsoid(head,hair,0,.108,-.013,.199,.135,.176);
 const hairBack=ellipsoid(head,hair,0,-.006,-.088,.191,.195,.122);
 const fringes=[-.123,-.059,.014,.094].map((x,i)=>{
  const tuft=ellipsoid(head,hair,x,.119+(i===0?-.012:0),.105,.092,.083,.095,hairTuft);
  tuft.rotation.z=-.72;
  return tuft;
 });
 const sideLocks=[-1,1].map(side=>{
  const lock=ellipsoid(head,hair,side*.161,-.097,-.044,.067,.194,.096);
  lock.rotation.z=side*.14;
  return lock;
 });
 let styling;
 function addStyling(){
  const sweep=ellipsoid(head,hair,-.054,.142,.092,.174,.084,.119);
  sweep.rotation.z=.32;
  const temple=ellipsoid(head,hair,.143,.103,.044,.068,.124,.095);
  temple.rotation.z=.24;
  const pony=pivot(head,.05,.088,-.16);
  const tail=ellipsoid(pony,hair,.035,-.091,-.062,.086,.201,.099);
  tail.rotation.z=.34;
  const accessory=fabric('#efa55c',.34);
  ellipsoid(pony,accessory,.009,-.015,.001,.06,.037,.051);
  const gaze=eyes.map(({side,eye})=>piping(eye,dark,[
   [-side*.035,.013,.016],[0,.038,.018],[side*.032,.023,.017],[side*.052,.034,.011]
  ],.005));
  const earrings=ears.map(({ear})=>{
   const drop=pivot(ear,0,-.042,.015);
   ellipsoid(drop,accessory,0,-.007,0,.009,.01,.009);
   ellipsoid(drop,accessory,0,-.024,0,.014,.019,.01);
   return drop;
  });
  return {sweep,temple,pony,gaze,earrings};
 }
 const wool=Array.from({length:8},(_,i)=>{
  const angle=i*Math.PI/4;
  return ellipsoid(head,skin,Math.cos(angle)*.136,.155+Math.sin(angle)*.046,.018,.092,.086,.116);
 });
 const horns=[-1,1].map(side=>{
  const mesh=ellipsoid(head,fabric('#c19b72'),side*.171,.146,-.045,.061,.078,.069,horn);
  mesh.rotation.z=side*-.68;
  return mesh;
 });
 const wolfEars=[-1,1].map(side=>{
  const tip=pivot(head,side*.15,.171,-.03);
  tip.rotation.z=-side*.29;
  ellipsoid(tip,skin,0,0,0,.083,.127,.072,pointedEar);
  ellipsoid(tip,innerEar,0,.005,.036,.045,.074,.025,pointedEar);
  return tip;
 });
 const hat=pivot(head,0,.125,0);
 const hatFabric=fabric('#233c56'), hatEdge=fabric('#6a9bbb');
 const cap=ellipsoid(hat,hatFabric,0,.012,-.005,.211,.1,.184);
 const brim=ellipsoid(hat,hatEdge,0,-.025,.117,.166,.019,.142);
 const details=faceDetails(head);
 let shapeKey='';
 function style(data, skinColor) {
  const animal=animalColors[data.style], sleepy=data.style==='sleepy';
  const female=data.gender==='female'&&!animal;
  const width=(animal ? .229 : female ? .185 : .19)*(1+data.faceWidth*.0018);
  const depth=animal?.203:.183;
  const jaw=data.jawWidth*.0025+(female?-.24:0);
  const height=animal?.206:female?.212:.221;
  if(female&&!styling)styling=addStyling();
  lip.color.set(female?'#a74763':'#843e4d');
  iris.color.set(female?'#713d38':'#3d2539');
  skin.color.set(animal?.[0]??skinColor);
  faceMaterial.color.copy(skin.color);
  if(animal) {
   muzzleColor.color.set(animal[1]);
   noseColor.color.set(animal[2]);
  }
  blush.color.copy(skin.color).lerp(new T.Color('#ad3749'),.36);
  innerEar.color.copy(skin.color).lerp(new T.Color('#e47891'),.48);
  nose.visible=!animal;
  muzzle.visible=animalNose.visible=Boolean(animal);
  const key=[width,depth,jaw,height].join('/');
  if(shapeKey!==key) {
   shapeKey=key;
   for(let i=0;i<positions.count;i++) {
    const x=original[i*3], y=original[i*3+1], z=original[i*3+2];
    positions.setXYZ(i,x*width*(1+Math.max(0,-y)*jaw),y*height,z*depth);
   }
   positions.needsUpdate=true;
   face.geometry.computeVertexNormals();
   face.geometry.computeBoundingSphere();
  }
  const spacing=.079*(width/.19)*(1+data.eyeSpacing*.002);
  for(const {side,eye,eyebrow} of eyes) {
   eye.position.set(side*spacing,.028,depth*Math.sqrt(1-(spacing/width)**2)-.001);
   const size=1+data.eyeSize*.003;
   eye.scale.set(size*(female?1.08:1),size*(sleepy?.38:female?.94:1),size);
   eye.userData.normalHeight=eye.scale.y;
   eyebrow.position.set(eye.position.x,.083,eye.position.z-.006);
   eyebrow.scale.y=female?.006:.009;
  }
  for(const {side,ear} of ears) {
   ear.visible=data.style!=='wolf';
   ear.position.set(side*(width*(animal? .89:1)),animal?.108:-.008,-.021);
   ear.scale.setScalar(animal?1.75:1);
   ear.rotation.z=side*(data.style==='bear'?.25:.55);
  }
  details(data,width,spacing,depth,height,jaw,animal);
  cheeks.forEach((cheek,i)=>{
   cheek.visible=!animal&&(!data.paint||data.paint==='none');
   cheek.position.x=(i?1:-1)*width*.65;
   cheek.position.z=depth*.747;
  });
  nose.scale.set(female?.025:.031,female?.028:.032,female?.023:.027).multiplyScalar(1+data.noseSize*.004);
  nose.position.z=depth+.004;
  animalNose.scale.set(.038,.025,.022).multiplyScalar(1+data.noseSize*.004);
  const surfaceZ=depth*Math.sqrt(1-(.104/height)**2);
  mouthOrigin.position.z=animal?.253:surfaceZ+.006;
  const nextMouth=[data.smile,depth,Boolean(animal),sleepy].join('/');
  if(mouthKey!==nextMouth){
   mouthKey=nextMouth;
   const points=[-1,-.5,0,.5,1].map(x=>new T.Vector3(
    x*.043,-.104+x*x*(.011+data.smile*.00029),animal?.254:depth-.011
   ));
   mouth.geometry.dispose();
   mouth.geometry=new T.TubeGeometry(new T.CatmullRomCurve3(points),12,sleepy?.004:.007,8,false);
  }
  const hairstyle=data.hair??'short', long=hairstyle==='long', buzz=hairstyle==='buzz';
  hair.color.set(/^#[0-9a-f]{6}$/i.test(data.hairColor)?data.hairColor:'#30202a');
  brow.color.copy(animal?dark.color:hair.color);
  hairTop.visible=hairBack.visible=!animal&&hairstyle!=='none';
  hairTop.scale.set(width+.014,buzz?.116:.14,depth+.009);
  hairBack.scale.x=width+.004;
  fringes.forEach((tuft,i)=>{
   tuft.visible=hairTop.visible&&!buzz&&(!female||hairstyle==='spiky');
   tuft.position.y=(hairstyle==='spiky'?.16:.116)+i*.004;
   tuft.rotation.z=hairstyle==='spiky'?-.34:-.79;
  });
  sideLocks.forEach(lock=>lock.visible=hairTop.visible&&long&&!female);
  if(styling){
   styling.sweep.visible=styling.temple.visible=female&&hairTop.visible&&!buzz&&hairstyle!=='spiky';
   styling.sweep.scale.x=width*.97;
   styling.pony.visible=female&&long;
   for(const lash of styling.gaze)lash.visible=female;
   for(const earring of styling.earrings)earring.visible=female;
  }
  wool.forEach(curl=>curl.visible=data.style==='sheep'||sleepy);
  horns.forEach(mesh=>mesh.visible=data.style==='sheep'||sleepy);
  wolfEars.forEach(mesh=>mesh.visible=data.style==='wolf');
  hat.visible=!animal&&['cap','beanie','bucket'].includes(data.hat);
  cap.scale.y=data.hat==='beanie'?.132:.098;
  cap.material.color.set(data.hat==='beanie'?'#ad4460':'#233c56');
  brim.visible=data.hat==='cap'||data.hat==='bucket';
  brim.position.z=data.hat==='bucket'?0:.117;
  brim.scale.set(.193,.019,data.hat==='bucket'?.222:.142);
  neck.position.y=.244;
 }
 function express(action,strength,time){
  for(const {side,eye} of eyes){
   const squint=action==='dance'&&side<0?.84:action==='smoke'?.42:action==='gas'?.28:0;
   eye.scale.y=eye.userData.normalHeight*(1-squint*strength);
  }
  const smoking=action==='smoke'&&time>.44&&time<smokeCue+.68;
  mouth.visible=!smoking;
  pursedMouth.visible=smoking;
  pursedMouth.scale.y=.009+.008*T.MathUtils.smoothstep(time,smokeCue-.08,smokeCue+.14);
  if(styling)styling.pony.rotation.z=Math.sin(time*9)*strength*.15;
 }
 return {head,mouthOrigin,style,express};
}
