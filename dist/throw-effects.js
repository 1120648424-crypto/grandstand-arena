import * as T from './vendor/three.js';
import {ellipsoid,fabric} from './avatar-body.js';
import {releaseMs,launch,pointAt} from './throwables.mjs';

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
 const sphere=(...args)=>ellipsoid(prop,...args);
 const pink=fabric('#ff83ac'),dark=fabric('#392737'),purple=fabric('#9b82ff');
 const ring=(color,r,w)=>sphere(color,0,0,0,1,1,1,new T.TorusGeometry(r,w,10,24));
 if(id==='duck'){
  sphere(mat.yolk,0,0,0,.17,.12,.21);
  sphere(mat.yolk,0,.13,.09,.12,.12,.12);
  sphere(mat.pulp,0,.11,.21,.085,.038,.068);
  for(const sign of [-1,1])sphere(dark,.064*sign,.15,.18,.02,.021,.021);
 }else if(id==='donut'){
  ring(pink,.145,.067);
  for(let i=0;i<10;i++)sphere(i%2?mat.yolk:mat.glass,.15*Math.cos(i*.63),.15*Math.sin(i*.63),.064,.014,.026,.011).rotation.z=i;
 }else if(id==='planet'||id==='ufo'){
  sphere(id==='planet'?purple:mat.glass,0,.01,0,.155,.145,.155);
  ring(id==='planet'?mat.yolk:mat.water,.21,id==='planet'?.025:.06).rotation.x=1.3;
 }else if(id==='pig'||id==='ghost'){
  const skin=id==='pig'?pink:mat.white;
  sphere(skin,0,0,0,.17,.17,.16);
  for(const sign of [-1,1]){
   sphere(dark,sign*.07,.04,.147,.022,.03,.02);
   sphere(skin,sign*.118,id==='pig'?.135:-.118,0,.065,.08,.08);
   sphere(mat.white,sign*.18,.04,0,.071,.12,.044).rotation.z=-sign*.75;
  }
  sphere(id==='pig'?mat.pulp:dark,0,-.035,.156,.063,.039,.032);
 }else if(id==='melon'){
  sphere(mat.stem,0,0,0,.18,.21,.18);
  for(let i=0;i<8;i++)sphere(mat.leaf,.15*Math.cos(i*.785),0,.15*Math.sin(i*.785),.04,.18,.04);
 }else if(id==='pudding'){
  sphere(mat.yolk,0,0,0,1,1,1,new T.CylinderGeometry(.115,.18,.21,20));
  sphere(dark,0,.1,0,.123,.024,.123);
  sphere(mat.red,0,.14,0,.045,.045,.045);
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
 }else if(id==='egg'||id==='tomato'){
  const egg=id==='egg',base=egg?mat.white:mat.red;
  ellipsoid(stain,base,0,0,0,.223,.048,.214);
  ellipsoid(stain,egg?mat.yolk:mat.pulp,0,.034,0,.103,.067,.105);
  for(let i=0;i<7;i++){
   const theta=i*2.4;
   ellipsoid(stain,base,.165*Math.cos(theta),-.025,.165*Math.sin(theta),.078,.025+i*.012,.065);
  }
 }
 const palette={egg:[mat.white,mat.yolk],tomato:[mat.red,mat.pulp,mat.seed],leaf:[mat.leaf,mat.vein],bottle:[mat.water,mat.glass]}[id]||[mat.yolk,mat.glass,mat.pulp,mat.leaf];
 for(let i=0;i<(id==='bottle'?16:9);i++){
  const bit=ellipsoid(root,palette[i%palette.length],0,0,0,.03,.065,.027);
  bits.push(bit);
 }
 return {stain,bits};
}

// The dotted guide samples exactly the path used by the room simulation.
export function freeThrows(scene,canvas,camera,origin,invalidate,react,floor=()=>0){
 const flights=new Map(),ray=new T.Raycaster(),aimPoint=new T.Vector3();
 const dots=new T.InstancedMesh(new T.SphereGeometry(1,8,6),
  new T.MeshBasicMaterial({color:0xffcb75,depthTest:false}),32);
 dots.visible=false;dots.renderOrder=40;dots.frustumCulled=false;
 scene.add(dots);
 const matrix=new T.Matrix4(),up=new T.Plane(new T.Vector3(0,1,0),-1.24);
 function aim(item,x,y,power){
  if(!item){dots.visible=false;invalidate();return;}
  const r=canvas.getBoundingClientRect(),eye=camera(),p=origin();
  if(!p||!r.width||!r.height)return;
  ray.setFromCamera({x:2*(x-r.left)/r.width-1,y:1-2*(y-r.top)/r.height},eye);
  let pitch;
  if(eye.isOrthographicCamera||canvas.closest('#fMap')){
   if(!ray.ray.intersectPlane(up,aimPoint))return;
   pitch=.32;
  }else{
   ray.ray.at(eye.position.distanceTo(new T.Vector3(p.x,p.y+1.46,p.z))+4,aimPoint);
   pitch=T.MathUtils.clamp(Math.asin(ray.ray.direction.y)+.23,-.8,1.15);
  }
  const params={yaw:Math.atan2(aimPoint.x-p.x,aimPoint.z-p.z),pitch,power};
  const path=launch(p,item,params);
  dots.visible=true;dots.count=0;
  for(let i=1;i<=32;i++){
   const q=pointAt(path,i*.055);
   if(q.y<floor(q.z)+.07)break;
   // Keep the first-person guide readable even next to the camera.
   const scale=eye.isOrthographicCamera?1:Math.min(1,eye.position.distanceTo(q)/4.5);
   const size=(i%4===0?.071:.041)*scale;
   dots.setMatrixAt(dots.count++,matrix.makeScale(size,size,size).setPosition(q.x,q.y,q.z));
  }
  dots.instanceMatrix.needsUpdate=true;invalidate();
  return params;
 }
 function remove(f){scene.remove(f.root);flights.delete(f.key);}
 function receive(msg){
  const {key,from,target,item:id}=msg;
  if(msg.type==='flight'){
   const root=new T.Group(),prop=propModel(id);
   root.name='throw-'+id;root.add(prop);scene.add(root);
   flights.set(key,{root,prop,key,path:msg.path,start:performance.now()});
   react(from.id,'throw');
  }else{
   const f=flights.get(key);
   if(f)remove(f);
   const root=new T.Group();
   root.position.copy(msg.point);
   scene.add(root);
   flights.set(key,{root,key,...impact(root,id),start:performance.now()});
   if(target)react(target.id,'nooo');
  }
  invalidate();
 }
 function animate(now){
  for(const f of flights.values()){
   const age=now-f.start;
   if(f.prop){
    if(age>3100){remove(f);continue;}
    const t=(age-releaseMs)/1000;
    f.prop.visible=t>=0;
    if(t>=0){
     f.prop.position.copy(pointAt(f.path,t));
     f.prop.rotation.set(t*6,t*4,t*9);
    }
   }else{
    const t=age/1000;
    if(t>.76){remove(f);continue;}
    f.root.scale.setScalar(1-T.MathUtils.smoothstep(t,.38,.76));
    f.bits.forEach((bit,i)=>{
     const r=t*(1+i%4*.3);
     bit.position.set(r*Math.sin(i*2.4),t*(1.5+i%5*.35-4*t),r*Math.cos(i*2.4));
     bit.rotation.z=t*9+i;
    });
   }
  }
 }
 return {aim,receive,animate,active:()=>flights.size>0,clear(){
  dots.visible=false;for(const f of flights.values())remove(f);
 }};
}
