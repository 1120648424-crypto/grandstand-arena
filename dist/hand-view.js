import {gestureHand,gestureOffset} from './upset-gesture.js';
import {handColor} from './avatar-options.mjs';
import {throwable,releaseMs} from './throwables.mjs';
import {propModel} from './throw-effects.js';
import * as T from './vendor/three.js';
import {ellipsoid,fabric,pivot} from './avatar-body.js';

const smooth=T.MathUtils.smoothstep;
const up=new T.Vector3(0,1,0);
function segment(group,mat,a,b,r1,r2=r1){
 const delta=b.clone().sub(a);
 const mesh=new T.Mesh(new T.CylinderGeometry(r2,r1,delta.length(),16),mat);
 mesh.quaternion.setFromUnitVectors(up,delta.normalize());
 mesh.position.lerpVectors(a,b,.5);
 group.add(mesh);
}
function arm(scene,side){
 const mirror=pivot(scene,0,0,0);
 mirror.scale.x=side;
 const root=pivot(mirror,0,0,0),open=pivot(root,0,0,0),grip=pivot(root,0,0,0);
 const guest=side===-1;
 const skin=fabric('#e7ab80'),shirt=fabric('#ff8448'),band=fabric(guest?'#147b7e':'#172339'),stripe=fabric('#f9e8cf');
 function bone(parent,material,a,b,r,s){
  segment(parent,material,new T.Vector3(...a),new T.Vector3(...b),r,s);
 }
 function finger(parent,points,r){
  for(const [i,p] of points.entries()){
   const radius=r*(1-i*.063);
   ellipsoid(parent,skin,...p,radius,radius,radius);
   if(i)bone(parent,skin,points[i-1],p,radius+.063*r,radius);
  }
 }
 // Forearm continues off the edge of the view. Both wrists carry team colours.
 const wrist=guest?[.99,-.61,-.06]:[.77,-.99,0];
 const end=guest?[13.5,-4.5,-3.3]:[4.6,-4.05,-.5];
 const onArm=t=>wrist.map((v,i)=>v+t*(end[i]-v));
 const cuff=t=>wrist.map((v,i)=>v+t*(v-[.13,-.31,0][i]));
 bone(root,shirt,onArm(guest ? .008 : .02),end,.382,guest ? 1.52 : .82);
 bone(root,skin,[.13,-.31,0],wrist,.28,.31);
 bone(root,band,cuff(-.34),cuff(.2),.355,.412);
 bone(root,stripe,cuff(-.21),cuff(-.13),.378,.386);
 if(guest)bone(root,stripe,onArm(.043),onArm(.056),.434,.453);
 ellipsoid(open,skin,0,-.05,0,.39,.54,.215).rotation.z=.22;
 const heights=[1.02,1.14,1.03,.8];
 heights.forEach((h,i)=>{
  const x=(i-1.5)*.178;
  finger(open,[[x,.2,0],[x*1.18,.5,.022],[x*1.47,h*.8,.074],[x*1.63,h,.13]],i===3?.086:.099);
 });
 finger(open,[[-.21,-.22,.06],[-.45,-.07,.07],[-.59,.16,.11],[-.6,.29,.16]],.135);
 ellipsoid(grip,skin,.12,-.15,-.04,.36,.45,.31);
 const amber=fabric('#f49626'),foam=fabric('#fff5d6'),glass=fabric('#d6e6ec');
 const cup=pivot(grip,-.52,0,0);
 bone(cup,amber,[0,-.58,0],[0,.59,0],.41,.48);
 bone(cup,glass,[0,-.65,0],[0,-.55,0],.43,.43);
 bone(cup,foam,[0,.48,0],[0,.64,0],.48,.5);
 for(let i=0;i<7;i++){
  const a=i*Math.PI*2/7;
  ellipsoid(cup,foam,.28*Math.cos(a),.63,.28*Math.sin(a),.225,.09+.044*(i%3),.22);
 }
 ellipsoid(cup,foam,0,.66,0,.31,.14,.31);
 for(const x of [-.29,-.18,.24]){
  const z=Math.sqrt(.45**2-x*x);
  bone(cup,foam,[x,-.42,z*.956],[x,.37,z*1.048],.018);
 }
 const handle=new T.Mesh(new T.TorusGeometry(.29,.056,10,28),glass);
 handle.position.set(.48,-.03,0);cup.add(handle);
 for(let i=0;i<4;i++){
  const y=.16-i*.168;
  finger(grip,[[.22,y,.07],[.078,y,.275],[-.15,y,.341],[-.245,y+.03,.29]],.097-i*.004);
 }
 finger(grip,[[.23,.06,.16],[.06,.25,.22],[-.19,.32,.29],[-.34,.27,.39]],.125);
 const offset=gestureOffset(-side);
 const scale=7.3;
 let sign;
 return {root,pose(kind,t,look){
  const gesture=kind==='以下犯上';
  skin.color.set(handColor(look));
  if(gesture&&!sign){
   // Undo the arm's X mirror and view the same 3D hand from behind.
   sign=gestureHand(root,skin,-side);
   sign.rotation.y=Math.PI;
   sign.scale.set(side*scale,scale,scale);
   // Smooth the join from the forearm to the palm on the inside of the wrist.
   ellipsoid(sign,skin,-side*.037,-.038,0,.045,.045,.034);
  }
  if(sign)sign.visible=gesture;
  const cheers=kind==='碰杯',solo=kind==='喝酒',hug=kind==='拥抱';
  grip.visible=cheers||solo;open.visible=!grip.visible&&!gesture;
  shirt.color.set(look?.jerseyColor||look?.jersey|| (side===1?'#ff8046':'#3fa4aa'));
  const enter=smooth(t,0,.2)*(1-smooth(t,.76,1));
  const tap=smooth(t,.14,cheers ? .27 : .34)*(1-smooth(t,cheers ? .33 : .39,.56));
  const sip=smooth(t,solo ? .14 : .37,solo ? .42 : .57)*(1-smooth(t,.69,.93));
  open.rotation.y=0;
  if(gesture){
   root.position.set(-side*offset.x*scale+1.4*(1-enter),
    -.5+offset.y*scale-3*(1-enter)+.045*Math.sin(t*10),-offset.z*scale);
   root.rotation.set(0,0,.45*(1-enter));
   root.scale.setScalar(1);
  }else if(throwable(kind)){
   const push=smooth(t,.06,.44);
   root.position.set(2.4-1.5*push,-1.65+1.45*push-3.7*smooth(t,.48,1),0);
   root.rotation.set(.42+.64*push,-.33,.69-.48*push);
   root.scale.setScalar(1.14-.42*push);
  }else if(grip.visible){
   const approach=side===1?sip:0;
   root.position.set((solo?1.73:2.02)-tap*1.005-approach*1.18+2*(1-enter),
    -.55+.38*tap-.46*approach-3*(1-enter),0);
   root.rotation.set(.02+approach*1.02,.04,.08-.08*tap-.21*sip);
   root.scale.setScalar(1+approach*.47-.16*(side===-1?sip:0));
  }else if(hug){
   root.position.set(3.65-1.48*enter,-1.75+.96*enter,0);
   root.rotation.set(.12,.52,guest ? .26 : .93);
   root.scale.setScalar(1.42);
  }else{
   root.position.set(1.86-1.64*tap+1.8*(1-enter),-.42+.78*tap-3*(1-enter),0);
   open.rotation.y=-1.25*tap;
   root.rotation.set(.05,-.23,guest?-.16+.16*tap:.38-.38*tap);
   root.scale.setScalar(1.15);
  }
 }};
}

function rendererFor(canvas){
 const gl=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
 let aspect=0;
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-4,4,2.5,-2.5,.1,32);
 cam.position.z=12;
 const light=new T.DirectionalLight(0xffebce,2.25),rim=new T.DirectionalLight(0xabdbff,2.4);
 light.position.set(-4,6,5);rim.position.set(1,4,-3);
 scene.add(light,rim,new T.HemisphereLight(0xfff6ec,0xa69aaf,1.46));
 const own=arm(scene,1),other=arm(scene,-1);
 const props=new Map();
 const flash=pivot(scene,0,0,2);
 const gold=new T.MeshBasicMaterial({color:0xffde8f});
 for(let i=0;i<5;i++){
  const angle=(i-2)*.66;
  const ray=ellipsoid(flash,gold,.51*Math.sin(angle),.51*Math.cos(angle),0,.033,.154,.04);
  ray.rotation.z=-angle;
 }
 return (kind,t,partner)=>{
  const ratio=canvas.clientWidth/Math.max(1,canvas.clientHeight);
  if(aspect!==ratio){
   aspect=ratio;
   cam.right=2.5*ratio;cam.left=-cam.right;
   cam.updateProjectionMatrix();
   const width=Math.min(1920,Math.round(560*ratio));
   gl.setSize(width,Math.round(width/ratio),false);
  }
  const look=window.ARENA_APPEARANCE;
  own.pose(kind,t,look);
  const item=throwable(kind);
  if(item&&!props.has(item.id)){
   const obj=propModel(item.id);
   scene.add(obj);
   props.set(item.id,obj);
  }
  for(const [id,obj] of props){
   obj.visible=id===item?.id&&t<.42;
   if(obj.visible){
    const lift=smooth(t,0,.42);
    obj.position.copy(own.root.position);
    obj.position.x-=.54;
    obj.position.y+=.57;
    obj.position.z=.31;
    obj.rotation.z=.34-lift*.93;
    obj.scale.setScalar(4.6-lift*2.7);
   }
  }
  other.root.visible=kind!=='喝酒'&&!item;
  if(other.root.visible)other.pose(kind,t,kind==='以下犯上'?look:partner);
  const hit=t-(kind==='击掌' ? .34 : .27);
  flash.visible=(kind==='碰杯'||kind==='击掌')&&hit>=0&&hit<.115;
  if(flash.visible){
   flash.position.y=kind==='击掌'?1.58:.51;
   flash.scale.setScalar(Math.sin(hit/.115*Math.PI));
  }
  gl.render(scene,cam);
 };
}

// Independent of the venue camera, including when the seated player is a video.
export function handView(){
 const canvas=document.getElementById('handView');
 let frame,draw;
 function stop(){
  cancelAnimationFrame(frame);
  canvas.hidden=true;
  delete canvas.dataset.gesture;
 }
 function show(kind,partner){
  stop();
  if(document.hidden)return;
  try{draw??=rendererFor(canvas);}catch{return;}
  const start=performance.now(),duration=throwable(kind)?releaseMs/.42:2150;
  canvas.dataset.gesture=kind;
  canvas.hidden=false;
  function tick(now){
   const t=Math.max(0,(now-start)/duration);
   if(t>=1||document.hidden){stop();return;}
   draw(kind,t,partner);
   frame=requestAnimationFrame(tick);
  }
  tick(start);
 }
 return {show,stop};
}
