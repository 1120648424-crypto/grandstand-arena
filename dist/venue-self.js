import * as T from './vendor/three.js';
import {supporter,setSupporterAction,advanceGait} from './supporter.js';
import {walkwayHeight,chair} from './venue-layout.mjs';
import {angleBetween} from './view-motion.mjs';

export function viewerRig(world,stage){
 const follow=new T.PerspectiveCamera(),aim=new T.Vector3();
 let avatar,appearance,key,placed=false,enabled=false,until=0,turn=0,bodyYaw=0;
 function ensure(){
  if(!avatar){
   avatar=supporter(0);
   avatar.userData.onFloor=true;
   avatar.visible=false;
   world.add(avatar);
  }
  if(appearance){avatar.userData.setAppearance(appearance);appearance=null;}
  return avatar;
 }
 function set(value){
  enabled=value;
  stage.dataset.perspective=value?'third':'first';
  placed=false;
  if(!enabled&&avatar)avatar.visible=false;
 }
 function update(cam,room,yaw,pitch,allowed,now,dt,paired,seat){
  const active=enabled&&allowed;
  if(!active&&!paired){
   if(avatar)avatar.visible=false;
   placed=false;turn=0;
   return cam;
  }
  const m=ensure(),p=m.position,{x,z}=cam.position;
  m.visible=active;
  m.userData.onFloor=!seat;
  if(seat){
   // Same chair anchor and standing reactions as the other spectators.
   placed=false;
   turn=0;
   m.rotation.y=Math.PI;
   advanceGait(m,0,dt);
   m.userData.animate(now);
   const stand=m.userData.standing;
   p.set(seat.x,seat.height+(chair.top-.38)*(1-stand),seat.z-.22-.315*stand);
  }else{
   if(!placed){p.copy(cam.position);m.rotation.y=Math.PI+yaw;placed=true;}
   const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
   advanceGait(m,d,dt);
   if(d>.0001)turn=angleBetween(m.rotation.y,Math.atan2(dx,dz));
   const step=turn*(1-Math.exp(-17*dt));
   m.rotation.y+=step;
   turn-=step;
   bodyYaw=m.rotation.y-Math.PI;
   p.set(x,walkwayHeight(z,room.seats),z);
   m.userData.animate(now);
  }
  if(!active)return cam;
  // Camera orbit never changes the player's network position or collision body.
  const clip=T.MathUtils.clamp;
  // Look past the chair back toward the screen from the aisle side.
  const orbit=seat ? yaw-Math.sign(x)*.58 : yaw;
  const lift=seat ? clip(1.26-pitch*1.3,.63,2.25) : clip(.7-pitch*1.6,-.36,2.25);
  const floor=seat?.height??p.y;
  const range=seat?1.86:2.6;
  follow.position.set(clip(x+Math.sin(orbit)*range,-room.width/2+.36,room.width/2-.36),
   floor+1.35+lift,clip(z+Math.cos(orbit)*range,room.screenZ+.5,room.maxZ-.24));
  const distance=follow.position.distanceTo(p);
  follow.aspect=cam.aspect;
  follow.fov=Math.max(cam.fov,clip(83-distance*8,55,79));
  follow.updateProjectionMatrix();
  aim.set(x,floor+1.26+pitch*.43,z);
  if(seat){
   aim.x-=Math.sin(yaw)*2.45;
   aim.z-=Math.cos(yaw)*2.45;
   aim.y+=.24;
  }
  follow.lookAt(aim);
  return follow;
 }
 return {set,update,ensure,
  heading:()=>enabled&&placed?bodyYaw:undefined,
  active:()=>enabled&&!!avatar?.visible,
  busy:now=>enabled&&avatar?.visible&&(now<until||Math.abs(turn)>.001||avatar?.userData.gait?.weight),
  appearance(data){
   if(!data)return;
   const next=JSON.stringify(data);
   if(key!==next){key=next;appearance={...data,jerseyColor:data.jerseyColor??data.jersey};}
  },
  react(type,onExhale){
   const m=ensure();
   until=performance.now()+setSupporterAction(m,type,onExhale)+100;
  },
  reset(){placed=false;until=turn=0;if(avatar){avatar.visible=false;avatar.userData.action='idle';avatar.userData.gait=null;avatar.userData.onExhale=undefined;}}
 };
}
