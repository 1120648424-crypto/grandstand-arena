import * as T from './vendor/three.js';
import {buildCigarette,makeEmberTrail,makeSmokePuffs,smokingContact} from './avatar-smoking.js';
import {handColor,smokeCue,smokeDuration} from './avatar-options.mjs';
import {ellipsoid,fabric,pivot} from './avatar-body.js';

// Render only the foreground gesture while the venue's renderer is asleep in cinema mode.
function foreground(canvas){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
 renderer.setSize(480,360,false);
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-4,4,3,-3,.1,30);
 camera.position.z=10;
 const key=new T.DirectionalLight(0xffe2c1,2.1),rim=new T.DirectionalLight(0x9acbff,2.6);
 key.position.set(-3,5,3);rim.position.set(4,2,-5);
 scene.add(key,rim,new T.HemisphereLight(0xffeee1,0x9586b5,1.6));
 const hand=pivot(scene,0,0,0);
 const skin=fabric('#df9e75'),jersey=fabric('#ff8046'),trim=fabric('#222c42');
 const joint=new T.SphereGeometry(1,18,12),up=new T.Vector3(0,1,0);
 function segment(a,b,r1,r2,mat){
  const start=new T.Vector3(...a),end=new T.Vector3(...b);
  const v=end.sub(start);
  const piece=new T.Mesh(new T.CylinderGeometry(r2,r1,v.length(),16),mat);
  piece.position.copy(start).addScaledVector(v,.5);
  piece.quaternion.setFromUnitVectors(up,v.normalize());
  hand.add(piece);
 }
 function finger(points,r){
  for(let i=0;i<points.length;i++){
   const a=points[i],radius=r*(1-i*.072);
   ellipsoid(hand,skin,...a,radius,radius,radius,joint);
   if(i)segment(points[i-1],a,radius+r*.072,radius,skin);
  }
 }
 // Wrist, ribbed cuff and the curled fingers below the grip.
 const wrist=[1.03,-1.61,.21];
 segment([.63,-1.04,.1],wrist,.42,.4,skin);
 segment(wrist,[3.35,-4.62,1.3],.53,.76,jersey);
 segment([.93,-1.48,.16],[1.12,-1.73,.25],.49,.55,trim);
 segment([1.14,-1.75,.26],[1.19,-1.82,.28],.55,.56,trim);
 const palm=ellipsoid(hand,skin,.62,-.95,.04,.61,.81,.41,joint);
 palm.rotation.z=.48;
 finger([[.27,-1,.2],[-.03,-.8,.24],[-.16,-.53,.16],[-.1,-.39,.09]],.192);
 finger([[.99,-.92,.03],[1.03,-.58,.02],[.85,-.46,-.16],[.72,-.63,-.32]],.138);
 finger([[.77,-.7,-.05],[.79,-.33,-.06],[.58,-.19,-.23],[.43,-.45,-.35]],.157);
 finger([[.5,-.59,-.01],[.39,-.23,-.095],[.18,.06,-.23],[.11,.23,-.34]],.163);
 finger([[.2,-.61,.16],[.075,-.22,.2],[-.13,.09,.17],[-.23,.29,.048]],.158);
 const stick=pivot(hand,0,0,0);
 const along=new T.Vector3(-.85,.32,-.41).normalize();
 stick.quaternion.setFromUnitVectors(up,along);
 stick.scale.set(11,15,11);
 stick.position.copy(along).multiplyScalar(.37);
 const glow=buildCigarette(stick),trail=makeEmberTrail(scene,stick);
 const steam=pivot(scene,0,0,0);
 steam.scale.setScalar(4.3);
 const exhale=makeSmokePuffs(steam);
 const origin=new T.Vector3(-.29,-.42,0),direction=new T.Vector3(-.38,.86,-.3).normalize();
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 return (time,appearance)=>{
  const contact=smokingContact(time),ease=T.MathUtils.smoothstep;
  const enter=ease(time,0,.32),leave=ease(time,2.02,2.59);
  const lift=enter*(1-leave);
  const approach=contact*(reduced.matches ? .22 : 1);
  skin.color.set(handColor(appearance));
  if(appearance?.jerseyColor)jersey.color.set(appearance.jerseyColor);
  hand.position.set(1.01-1.43*approach+1.32*(1-lift),-.41-.77*approach-3.3*(1-lift),0);
  hand.rotation.set(.09+approach*.18,-.12+approach*.28,.13-.25*approach-.27*leave);
  hand.scale.setScalar(.94+.22*approach);
  if(!reduced.matches)hand.rotation.z+=.024*Math.sin(5*time);
  glow(contact,time);
  trail(time,lift*(1-contact));
  exhale(time,origin,direction);
  renderer.render(scene,camera);
 };
}

export function smokeView(host,button,onExhale){
 let canvas,draw,frame,start,breath,seated,exhaled=false;
 function stop(){
  if(!frame)return;
  cancelAnimationFrame(frame);frame=0;
  breath?.stop();
  breath=undefined;
  if(canvas)canvas.hidden=true;
  button.removeAttribute('aria-busy');
  button.style.removeProperty('--remaining');
  host.querySelector('[data-reaction-effect="smoke"]')?.remove();
 }
 function animate(now){
  const elapsed=Math.max(0,now-start);
  if(elapsed>=smokeDuration||document.hidden||document.body.matches('.playing,.cinema-leaving')||
     seated!==document.body.classList.contains('seat-cinema')){stop();return;}
  if(!exhaled&&elapsed>=smokeCue*1000){
   exhaled=true;
   if(elapsed<smokeCue*1000+300)breath=onExhale();
  }
  button.style.setProperty('--remaining',1-elapsed/smokeDuration);
  draw?.(elapsed/1000,window.ARENA_APPEARANCE);
  frame=requestAnimationFrame(animate);
 }
 return {
  active:()=>!!frame,
  start(){
   if(frame||document.hidden)return;
   if(!canvas){
    canvas=document.createElement('canvas');
    canvas.id='smokeView';canvas.setAttribute('aria-hidden','true');
    try{draw=foreground(canvas);host.append(canvas);}
    catch(error){console.warn('手持动作无法渲染',error);}
   }
   seated=document.body.classList.contains('seat-cinema');
   canvas.hidden=false;start=performance.now();exhaled=false;
   button.setAttribute('aria-busy','true');
   frame=requestAnimationFrame(animate);
  },
  stop
 };
}
