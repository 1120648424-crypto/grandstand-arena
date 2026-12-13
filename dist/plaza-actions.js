import * as T from './vendor/three.js';
import {setSupporterAction} from './supporter.js';

const ease=t=>T.MathUtils.smoothstep(t,0,1);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const nearest=(list,p)=>list.reduce((a,b)=>!a||distance(b.approach,p)<distance(a.approach,p)?b:a,null);

export function plazaActions(host,player,start,interact){
 const panel=document.getElementById('fInteract'),p=player.position;
 let space,seat,drink,phase='',since=0,after,walk=[],lastLabel;
 function add(label,action){
  const b=document.createElement('button');
  b.type='button';b.textContent=label;
  b.onclick=()=>{host.querySelector('canvas').focus({preventScroll:true});action();};
  panel.append(b);return b;
 }
 const sit=add('坐下',()=>{
  if(phase==='approach')stop();
  else if(seat)stand();
  else approach(nearest(space.seats,p));
  start();
 });
 const sip=add('喝一口',()=>{
  const mug=seat?.mug||nearest(space.drinks.map(d=>d.place),p).mug;
  approach(seat?.mug===mug?seat:mug.place,mug);
 });
 const info=document.createElement('span');info.setAttribute('role','status');panel.prepend(info);
 function refresh(){
  const place=seat||nearest(space?.seats||[],p);
  panel.hidden=!place;
  const mug=place?.mug||space?.drinks[0];
  const moving=phase==='approach';
  const label=phase==='sit'?'入座中':phase==='stand'?'起身中':phase==='sip'?'举杯中':moving?'前往座位':
    place?(seat?'已坐下':'座位')+' · '+place.number+' 号'+(seat?.mug?' · '+seat.mug.left+'/3':''):'';
  if(label===lastLabel)return;
  lastLabel=label;info.textContent=label;
  host.dataset.motion=phase||(seat?'seated':'free');
  host.dataset.seat=seat?String(seat.number):'';
  host.dataset.sips=seat?.mug?String(seat.mug.left):'';
  sit.textContent=moving?'取消':seat?'起身':'坐下';
  sip.hidden=!mug;
  sip.textContent=mug?.left?'喝一口':'续杯';
  sit.disabled=!!phase&&!moving;sip.disabled=!!phase;
 }
 function resetCup(){
  if(!drink)return;
  drink.cup.position.copy(drink.base);drink.cup.rotation.set(0,0,0);drink.cup.scale.setScalar(1);
  drink=null;
 }
 function reset(next){
  resetCup();space=next;seat=null;after=null;walk=[];phase='';lastLabel=null;refresh();
 }
 function begin(next){
  phase=next;since=performance.now();refresh();start();
 }
 function stand(done){
  if(phase||!seat)return;
  after=done;begin('stand');
 }
 function use(mug){
  if(!mug.left){mug.fill(3);refresh();start();return;}
  drink=mug;begin('sip');
 }
 function approach(place,mug){
  if(!place||phase&&phase!=='approach')return;
  if(place===seat){if(mug)use(mug);else stand();return;}
  if(seat){stand(()=>approach(place,mug));return;}
  const steps=space.route(p,place.approach);
  if(!steps)return;
  walk=steps;after=()=>{
   seat=place;
   player.rotation.y=seat.yaw;
   setSupporterAction(player,'sit');
   after=mug?()=>use(mug):null;
   begin('sit');
  };
  begin('approach');
 }
 function stop(){
  if(phase==='approach'||!phase){walk=[];after=null;phase='';refresh();}
 }
 function ground(point){
  if(!space)return;
  stop();
  if(seat){stand(()=>ground(point));return;}
  walk=space.route(p,point)||[];start();
 }
 function update(now,dt){
  if(!space)return false;
  if(walk.length){
   const goal=walk[0],len=distance(p,goal),step=Math.min(dt*3.75,len);
   if(len>.0001){
    const x=(goal.x-p.x)/len,z=(goal.z-p.z)/len;
    p.x+=x*step;p.z+=z*step;player.rotation.y=Math.atan2(x,z);
    if(player.userData.action!=='walk'||now>player.userData.until-180)setSupporterAction(player,'walk');
   }
   if(len-step<.0001)walk.shift();
   if(!walk.length){
    setSupporterAction(player,'stand');
    const done=after;after=null;done?.();
   }
   refresh();return true;
  }
  if(!phase)return false;
  const elapsed=now-since;
  if(phase==='sip'){
   const t=elapsed/2050;
   const reach=ease(t/.23)*(1-ease((t-.78)/.22));
   const lift=ease((t-.19)/.22)*(1-ease((t-.61)/.21));
   player.rotation.y=seat.yaw*(1-(Math.abs(seat.yaw)>1?.15:.66)*reach);
   player.userData.animate(now,true);
   player.userData.holdDrink(drink.cup,lift);
   drink.cup.position.lerp(drink.base,1-reach);
   drink.cup.position.y+=.36*Math.sin(Math.PI*reach);
   if(t>=1){drink.fill(drink.left-1);resetCup();phase='';refresh();}
   return true;
  }
  const exiting=phase==='stand',t=elapsed/410,f=exiting?1-ease(t):ease(t);
  const a=seat.approach;
  p.set(a.x+(seat.x-a.x)*f,(seat.y-.38*player.scale.x)*f+.08*Math.sin(f*Math.PI),a.z+(seat.z-a.z)*f);
  if(exiting&&t>.32&&player.userData.action!=='stand')setSupporterAction(player,'stand');
  if(t>=1){
   if(exiting)seat=null;
   phase='';const done=after;after=null;done?.();refresh();
  }
  return true;
 }
 return {
  reset,refresh,update,ground,stop,
  busy:()=>!!phase||!!walk.length,
  seated:()=>!!seat,
  drinking:()=>!!drink,
  move(){
   stop();
   if(seat&&!phase)stand();
   return !!seat||!!phase;
  },
  key(key){
   if(!space?.seats.length)return false;
   if(key==='e')sit.click();
   else if(key==='r'&&!sip.hidden)sip.click();
   else return false;
   return true;
  },
  hit(ray){
   let hit,best=Infinity;
   const test=new T.Vector3();
   for(const item of space?.hits||[]){
    if(!ray.intersectBox(item.bounds,test))continue;
    const d=test.distanceTo(ray.origin);
    if(d<best){best=d;hit=item;}
   }
   if(!hit)return false;
   if(hit.type==='sit')approach(hit.data);
   else if(hit.type==='drink')approach(seat?.mug===hit.data?seat:hit.data.place,hit.data);
   else interact(hit.type,hit.data);
   return true;
  }
 };
}
