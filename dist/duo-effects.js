import {throwable} from './throwables.mjs';
import {projectile} from './throw-effects.js';
import * as T from './vendor/three.js';
import {fabric,ellipsoid} from './avatar-body.js';

const duration=2150;
const white=fabric('#fffef2');
const glass=fabric('#fff1ce'),gold=fabric('#ffab25');
const cylinder=new T.CylinderGeometry(.092,.077,.235,16);
const ring=new T.TorusGeometry(.067,.015,6,16);
function mug(){
 const cup=new T.Group();
 ellipsoid(cup,gold,0,.125,0,1,1,1,cylinder);
 ellipsoid(cup,white,0,.245,0,.098,.029,.098);
 ellipsoid(cup,glass,.1,.133,0,1,1,1,ring);
 return cup;
}
export function duoEffects(world,model,react,isSelf=()=>false){
 const events=new Set(),facing=new Map();
 // Temporary turns sit on top of the movement pose, without changing travel
 // direction or feeding last frame's gesture back into the locomotion solver.
 function restoreFacing(){
  for(const [m,angle] of facing)m.rotation.y=angle;
  facing.clear();
 }
 const centre=new T.Vector3(),contact=new T.Vector3(),toward=new T.Vector3();
 function remove(e){
  e.root.removeFromParent();
  events.delete(e);
 }
 function play(kind,a,b){
  const root=new T.Group(),start=performance.now();
  const prop=throwable(kind);
  for(const e of events){
   if(e.shot)continue;
   if(e.a===a||e.b===a||(!prop&&b!=null&&(e.a===b||e.b===b)))remove(e);
  }
  const item={kind,a,b,start,root};
  if(kind==='喝酒'){
   react(a,'toast');
   item.solo=mug();
   root.add(item.solo);
  }else if(prop){
   react(a,'throw');
   item.shot=projectile(root,prop);
   root.name='throw-'+prop.id;
  }else{
   const action=kind==='碰杯'?'toast':kind==='击掌'?'high':'hug';
   react(a,action);react(b,action);
   if(action==='toast'){item.cups=[mug(),mug()];root.add(...item.cups);}
  }
  world.add(root);events.add(item);
 }
 function animate(now,camera){
  for(const e of events){
   const ms=Math.max(0,now-e.start),t=ms/(e.shot?2350:duration),a=model(e.a),b=e.solo?null:model(e.b);
   if(t>=1||!a||(!e.solo&&!b)){remove(e);continue;}
   if(e.solo){
    if(a.userData.action!=='toast'){remove(e);continue;}
    e.solo.visible=a.visible;
    if(a.visible){
     const lift=T.MathUtils.smoothstep(t,.14,.42)*(1-T.MathUtils.smoothstep(t,.65,.92));
     a.userData.holdDrink(e.solo,lift);
     e.solo.scale.multiplyScalar(T.MathUtils.smoothstep(t,0,.12)*(1-T.MathUtils.smoothstep(t,.87,1)));
    }
    continue;
   }
   if(e.shot){
    e.shot(ms,a,b,camera,isSelf(e.a)&&!a.visible,()=>{
     const state=b.userData;
     if(!['toast','high','hug','smoke','throw'].includes(state.action))react(e.b,'nooo');
    });
    if(ms>940)continue;
   }
   const face=(m,n)=>{
    if(facing.has(m))return;
    if(m.userData.onFloor&&m.position.distanceToSquared(n.position)>.01){
     const blend=e.shot
      ?T.MathUtils.smoothstep(ms,0,195)*(1-T.MathUtils.smoothstep(ms,410,930))
      :T.MathUtils.smoothstep(t,0,.18)*(1-T.MathUtils.smoothstep(t,.68,.98));
     facing.set(m,m.rotation.y);
     const target=Math.atan2(n.position.x-m.position.x,n.position.z-m.position.z);
     const delta=target-m.rotation.y;
     m.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*blend*(1-(m.userData.gait?.weight||0));
    }
   };
   face(a,b);
   if(e.shot)continue;
   face(b,a);
   // Reach for the same contact point only within arm's reach. Keep the
   // normal raised-hand gesture across aisles, without sliding either player.
   let pair=0;
   if((e.cups||e.kind==='击掌')&&a.userData.onFloor&&b.userData.onFloor){
    const distance=a.position.distanceTo(b.position);
    const moving=Math.max(a.userData.gait?.weight||0,b.userData.gait?.weight||0);
    pair=T.MathUtils.smoothstep(distance,.32,.5)*(1-T.MathUtils.smoothstep(distance,.78,1.08))*(1-moving);
    centre.lerpVectors(a.position,b.position,.5);
    toward.subVectors(b.position,a.position).normalize();
   }
   if(e.kind==='击掌'&&pair){
    const press=pair*T.MathUtils.smoothstep(t,.16,.34)*(1-T.MathUtils.smoothstep(t,.39,.59));
    centre.y+=1.26;
    if(press&&a.userData.action==='high'&&b.userData.action==='high'){
     a.userData.reach(contact.copy(centre).addScaledVector(toward,-.045),press);
     b.userData.reach(contact.copy(centre).addScaledVector(toward,.045),press);
    }
   }
   if(e.cups){
    const clink=pair*T.MathUtils.smoothstep(t,.1,.26)*(1-T.MathUtils.smoothstep(t,.31,.45));
    const lift=T.MathUtils.smoothstep(t,.37,.57)*(1-T.MathUtils.smoothstep(t,.74,.96));
    centre.y+=.95;
    for(const [i,m] of [a,b].entries()){
     const cup=e.cups[i];
     cup.visible=m.visible&&m.userData.action==='toast';
     if(!cup.visible)continue;
     if(clink)contact.copy(centre).addScaledVector(toward,i ? .096 : -.096);
     m.userData.holdDrink(cup,lift,contact,clink);
     cup.scale.multiplyScalar(T.MathUtils.smoothstep(t,0,.12)*(1-T.MathUtils.smoothstep(t,.87,1)));
    }
   }
  }
 }
 return {restoreFacing,play,animate,active:()=>events.size>0,clear(){restoreFacing();for(const e of events)remove(e);}};
}
