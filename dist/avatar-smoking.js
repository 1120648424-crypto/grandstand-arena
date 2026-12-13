import * as T from './vendor/three.js';
import {ellipsoid, fabric, pivot} from './avatar-body.js';
import {smokeCue} from './avatar-options.mjs';

const paper=fabric('#fff8e9',.8);
const filter=fabric('#ce8b4d');
const ash=fabric('#615150');
const stickGeometry=new T.CylinderGeometry(1,1,1,12);
const fingersGeometry=new T.CapsuleGeometry(1,1,4,8);
const down=new T.Vector3(0,-1,0);
const forward=new T.Vector3(0,0,1);
let smokeTexture;

export function smokingContact(time){
 const ease=T.MathUtils.smoothstep;
 return ease(time,.08,.58)*(1-ease(time,.94,1.26));
}

function cottonSmoke(){
 if(smokeTexture)return smokeTexture;
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=96;
 const ctx=canvas.getContext('2d');
 for(const [x,y,r] of [[47,47,45],[36,37,29],[61,55,27],[51,31,23],[36,62,25]]){
  const falloff=ctx.createRadialGradient(x,y,0,x,y,r);
  falloff.addColorStop(0,'#fff9');
  falloff.addColorStop(.35,'#f9fbff60');
  falloff.addColorStop(.7,'#dce7f524');
  falloff.addColorStop(1,'#dce7f500');
  ctx.fillStyle=falloff;
  ctx.fillRect(0,0,96,96);
 }
 smokeTexture=new T.CanvasTexture(canvas);
 smokeTexture.colorSpace=T.SRGBColorSpace;
 return smokeTexture;
}

export function makeSmokePuffs(parent){
 const plume=pivot(parent,0,0,0);
 plume.visible=false;
 const puffs=Array.from({length:9},(_,i)=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({
   map:cottonSmoke(),transparent:true,depthWrite:false,rotation:i*1.8
  }));
  plume.add(sprite);
  return sprite;
 });
 return (time,origin,direction)=>{
  plume.visible=time>=smokeCue&&time<smokeCue+1.26;
  if(!plume.visible)return;
  plume.position.copy(origin);
  plume.quaternion.setFromUnitVectors(forward,direction);
  for(const [i,sprite] of puffs.entries()){
   const age=time-smokeCue-i*.038;
   sprite.visible=age>=0&&age<.94;
   if(!sprite.visible)continue;
   const swirl=Math.sin(i*2.4);
   sprite.position.set(swirl*age*.17,.09*age+.17*age*age+Math.cos(i*1.6)*age*.1,.025+age*(.62+i*.045));
   const size=.075+age*(.36+i*.022);
   sprite.scale.set(size,size*.82,1);
   sprite.material.opacity=Math.min(1,age*31)*(1-age/.94)**1.4*.65;
  }
 };
}

// A thin curl from the tip stays separate from the larger breath plume.
export function makeEmberTrail(scene,stick){
 const tip=new T.Vector3();
 const wisps=Array.from({length:8},()=>{
  const puff=new T.Sprite(new T.SpriteMaterial({map:cottonSmoke(),transparent:true,depthWrite:false}));
  scene.add(puff);
  return puff;
 });
 return (time,strength)=>{
  stick.localToWorld(tip.set(0,.066,0));
  const phase=time*2.7;
  for(const [i,puff] of wisps.entries()){
   const t=(i+1)/(wisps.length+1);
   puff.position.copy(tip);
   puff.position.x+=t*(.14*Math.sin(phase-5*t)-.12);
   puff.position.y+=t*.94;
   puff.scale.set(.08+.24*t,.21+.32*t,1);
   puff.material.rotation=.32*Math.cos(phase-5*t);
   puff.material.opacity=.4*strength*(1-t);
  }
 };
}

export function buildCigarette(cigarette){
 cigarette.name='cigarette';
 ellipsoid(cigarette,filter,0,-.043,0,.008,.035,.008,stickGeometry);
 ellipsoid(cigarette,paper,0,.015,0,.008,.081,.008,stickGeometry);
 ellipsoid(cigarette,fabric('#c59a52'),0,-.022,0,.0082,.002,.0082,stickGeometry);
 const emberMat=new T.MeshBasicMaterial();
 const ember=ellipsoid(cigarette,emberMat,0,.058,0,.0081,.005,.0081,stickGeometry);
 ellipsoid(cigarette,ash,0,.063,0,.0079,.006,.0079,stickGeometry);
 const spark=ellipsoid(cigarette,emberMat,0,.066,0,.006,.001,.006,stickGeometry);
 return (contact,time)=>{
  const intensity=contact*(.92+.08*Math.sin(time*29));
  ember.scale.y=.004+.002*intensity;
  spark.scale.x=spark.scale.z=.003+.003*intensity;
  emberMat.color.setRGB(.65+.35*intensity,.068+.37*intensity,.01+.04*intensity);
 };
}

export function makeSmoking(model){
 const handProp=new T.Group();
 handProp.visible=false;
 const skin=fabric('#ffffff');
 const fingers=[-.028,.008].map(z=>{
  const finger=ellipsoid(handProp,skin,-.014,.066,z,.015,.038,.015,fingersGeometry);
  finger.rotation.z=.16;
  return finger;
 });
 const cigarette=pivot(handProp,0,.095,-.01);
 cigarette.rotation.z=-Math.PI/2;
 const glow=buildCigarette(cigarette);
 const smoke=makeSmokePuffs(model);

 const mouthWorld=new T.Vector3(), palm=new T.Vector3(), target=new T.Vector3();
 const shoulderPos=new T.Vector3(), bend=new T.Vector3(), axis=new T.Vector3();
 const delta=new T.Vector3(), elbowPos=new T.Vector3(), pole=new T.Vector3(.75,-1,.12);
 const desired=new T.Quaternion(), modelRotation=new T.Quaternion();
 const origin=new T.Vector3(), direction=new T.Vector3();
 let emitted=false;
 return (action,time,anchors)=>{
  if(action!=='smoke'){
   handProp.visible=false;
   emitted=false;
   smoke(-1,origin,direction);
   return;
  }
  const {shoulder,hand,grip,handSkin,mouth}=anchors;
  if(handProp.parent!==hand)hand.add(handProp);
  handProp.position.set(0,grip,0);
  skin.color.copy(handSkin.color);
  const contact=smokingContact(time);
  const weight=T.MathUtils.smoothstep(time,0,.16)*(1-T.MathUtils.smoothstep(time,2.1,2.42));
  handProp.visible=time<2.42;
  for(const finger of fingers)finger.rotation.x=.15*(1-contact);
  glow(contact,time);

  mouth.getWorldPosition(mouthWorld);
  const parent=shoulder.parent;
  shoulderPos.copy(shoulder.position);
  palm.set(0,grip,0);
  hand.localToWorld(palm);
  parent.worldToLocal(palm);
  target.copy(mouthWorld);
  parent.worldToLocal(target);
  // The filter tip sits just to the outside of the lips at full contact.
  target.add(delta.set(.067,-.093,.031));
  palm.addScaledVector(delta.set(.006,.074,.124),weight);
  palm.lerp(target,contact);
  axis.copy(palm).sub(shoulderPos);
  const upperLength=hand.position.length(), lowerLength=Math.abs(grip);
  const reach=T.MathUtils.clamp(axis.length(),Math.abs(upperLength-lowerLength)+.001,upperLength+lowerLength-.002);
  axis.normalize();
  bend.copy(pole).addScaledVector(axis,-pole.dot(axis)).normalize();
  const along=(upperLength**2-lowerLength**2+reach**2)/(2*reach);
  elbowPos.copy(axis).multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,upperLength**2-along**2)));
  shoulder.quaternion.setFromUnitVectors(down,delta.copy(elbowPos).normalize());
  delta.copy(axis).multiplyScalar(reach).sub(elbowPos);
  delta.applyQuaternion(desired.copy(shoulder.quaternion).invert()).divide(shoulder.scale).normalize();
  hand.quaternion.setFromUnitVectors(down,delta);
  model.getWorldQuaternion(modelRotation);
  desired.setFromAxisAngle(forward,-.36*(1-contact));
  modelRotation.multiply(desired);
  hand.getWorldQuaternion(desired).invert();
  handProp.quaternion.copy(desired.multiply(modelRotation));

  if(time>=smokeCue&&!emitted){
   origin.copy(mouthWorld);
   model.worldToLocal(origin);
   direction.set(0,.065,1).normalize();
   emitted=true;
  }
  if(time<smokeCue)emitted=false;
  smoke(time,origin,direction);
 };
}
