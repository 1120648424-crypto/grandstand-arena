import * as T from './vendor/three.js';
import {ellipsoid,fabric} from './avatar-body.js';
import {releaseMs} from './throwables.mjs';

const colours={
 shell:'#fff3d7',white:'#fffaf0',yolk:'#ffb823',leaf:'#7edc42',vein:'#d3f674',stem:'#27823d',
 red:'#f43921',pulp:'#ff6139',seed:'#ffe783',water:'#39b9f9',cap:'#1760c4',glass:'#b9f3ff'
};
const mat=Object.fromEntries(Object.entries(colours).map(([k,v])=>[k,fabric(v)]));
const templates=new Map();
const shapes={
 bottle:new T.CylinderGeometry(.068,.071,.245,16),
 neck:new T.CylinderGeometry(.032,.068,.061,16),
 band:new T.CylinderGeometry(.072,.072,.078,16),
 cap:new T.CylinderGeometry(.037,.037,.044,16),
 ring:new T.TorusGeometry(.069,.008,6,16)
};
function leaf(parent){
 for(let i=-1;i<=1;i++){
  const blade=ellipsoid(parent,mat.leaf,i*.064,.018-Math.abs(i)*.053,0,.101,.177,.036);
  blade.rotation.z=-i*.47;
 }
 ellipsoid(parent,mat.vein,0,-.06,.035,.019,.185,.012);
 for(let j=0;j<3;j++)for(const side of [-1,1]){
  const rib=ellipsoid(parent,mat.vein,side*.055,j*.063-.084,.034,.009,.073,.008);
  rib.rotation.z=-side*.95;
 }
}
function build(id){
 const prop=new T.Group();
 if(id==='egg')ellipsoid(prop,mat.shell,0,0,0,.087,.125,.087);
 if(id==='leaf')leaf(prop);
 if(id==='tomato'){
  ellipsoid(prop,mat.red,0,0,0,.135,.118,.135);
  for(let i=0;i<5;i++){
   const angle=i*2*Math.PI/5;
   const tip=ellipsoid(prop,mat.stem,.05*Math.sin(angle),.109,.05*Math.cos(angle),.021,.012,.067);
   tip.rotation.y=angle;
  }
  ellipsoid(prop,mat.stem,0,.128,0,.017,.04,.017).rotation.z=-.3;
 }
 if(id==='bottle'){
  ellipsoid(prop,mat.glass,0,-.04,0,1,1,1,shapes.bottle);
  ellipsoid(prop,mat.glass,0,.112,0,1,1,1,shapes.neck);
  ellipsoid(prop,mat.water,0,-.023,0,1,1,1,shapes.band);
  ellipsoid(prop,mat.cap,0,.162,0,1,1,1,shapes.cap);
  for(const y of [-.136,-.1,.054])ellipsoid(prop,mat.water,0,y,0,1,1,1,shapes.ring).rotation.x=Math.PI/2;
 }
 return prop;
}
export function propModel(id){
 if(!templates.has(id))templates.set(id,build(id));
 return templates.get(id).clone();
}
function impact(root,id){
 const stain=new T.Group();
 root.add(stain);
 const bits=[];
 if(id==='leaf'){
  leaf(stain);
  stain.rotation.x=-1.29;
  stain.scale.setScalar(1.45);
 }else if(id!=='bottle'){
  const egg=id==='egg',base=egg?mat.white:mat.red;
  ellipsoid(stain,base,0,0,0,.223,.048,.214);
  ellipsoid(stain,egg?mat.yolk:mat.pulp,0,.034,0,.103,.067,.105);
  for(let i=0;i<7;i++){
   const theta=i*2.4;
   ellipsoid(stain,base,.165*Math.cos(theta),-.025,.165*Math.sin(theta),.078,.025+i*.012,.065);
  }
 }
 const palette={egg:[mat.white,mat.yolk],tomato:[mat.red,mat.pulp,mat.seed],leaf:[mat.leaf,mat.vein],bottle:[mat.water,mat.glass]}[id];
 for(let i=0;i<(id==='bottle'?16:9);i++){
  const bit=ellipsoid(root,palette[i%palette.length],0,0,0,.03,.065,.027);
  bits.push(bit);
 }
 return {stain,bits};
}

// Flight and impact lifetimes are independent of the participants' upper-body
// poses, so incoming throws never erase a return throw already in the air.
export function projectile(root,item){
 const {id,flight,arc}=item;
 const prop=propModel(id),splash=new T.Group();
 root.add(prop,splash);
 const {stain,bits}=impact(splash,id);
 const origin=new T.Vector3(),dest=new T.Vector3(),point=new T.Vector3();
 let released=false,hit=false;
 const smooth=T.MathUtils.smoothstep;
 return (ms,a,b,camera,firstPerson,onHit)=>{
  const t=T.MathUtils.clamp((ms-releaseMs)/flight,0,1);
  if(!released){
   if(firstPerson){
    origin.set(.16,-.18,-.59).applyQuaternion(camera.quaternion).add(camera.position);
   }else a.userData.handPoint(origin);
   if(t>0)released=true;
  }
  b.userData.headPoint(dest);
  dest.y+=.27;
  const flutter=id==='leaf',bottle=id==='bottle';
  const after=(ms-releaseMs-flight)/1000;
  prop.visible=ms>(firstPerson?releaseMs:60)&&t<1;
  splash.visible=t===1&&b.visible;
  if(t<1){
   prop.position.lerpVectors(origin,dest,t);
   prop.position.y+=4*arc*t*(1-t);
   if(flutter)prop.position.x+=.32*Math.sin(t*3*Math.PI)*Math.sin(t*Math.PI);
   prop.rotation.set(t*(bottle?10:4),t*(flutter?6:2),t*(bottle?7:10));
   prop.scale.setScalar(smooth(ms,40,170));
   return;
  }
  if(!hit){
   hit=true;
   point.copy(dest);
   if(after<.3)onHit();
  }
  const fade=1-smooth(after,.55,1.08);
  stain.position.copy(dest);
  stain.position.y-=(flutter ? .46 : .09)*smooth(after,.15,1);
  stain.rotation.z=.18+after*(flutter?3:.1);
  stain.scale.setScalar((flutter?1.5:1)*fade*(1+.18*Math.sin(after*24)*Math.exp(-after*7)));
  for(let i=0;i<bits.length;i++){
   const bit=bits[i],angle=i*2.4;
   const radius=.04+after*(.7+.22*(i%4));
   bit.position.set(point.x+radius*Math.cos(angle),point.y+after*(1.2+(i%5)*.37-5*after),point.z+radius*Math.sin(angle));
   bit.rotation.z=angle+after*8;
   const size=1-smooth(after,.25,.74);
   bit.scale.set(.028*size,(bottle ? .084 : .046)*size,.023*size);
  }
  if(bottle&&b.visible&&after<.72){
   prop.visible=true;
   prop.position.copy(point);
   prop.position.x+=after*1.3;
   prop.position.y+=after*(2-5.3*after);
   prop.rotation.z=7+after*11;
   prop.scale.setScalar(1-smooth(after,.4,.72));
  }
 };
}
