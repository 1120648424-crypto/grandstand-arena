import {bodyPoint} from './throwables.mjs';
import * as T from './vendor/three.js';
import {supporter,setSupporterAction,advanceGait} from './supporter.js';
import {batchSpectators} from './render-batching.js';

function label(name){
 const canvas=document.createElement('canvas');canvas.width=384;canvas.height=64;
 const ctx=canvas.getContext('2d');
 ctx.font='bold 36px system-ui';ctx.textAlign='center';
 const w=Math.min(380,ctx.measureText(name).width+32);
 ctx.fillStyle='#101c2eec';ctx.beginPath();ctx.roundRect((384-w)/2,3,w,57,22);ctx.fill();
 ctx.fillStyle='#86ffe2';ctx.fillText(name,192,44,350);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 const tag=new T.Sprite(new T.SpriteMaterial({map,depthTest:false,depthWrite:false}));
 tag.scale.set(3.34,.56,1);tag.position.y=2.16;tag.renderOrder=25;
 return tag;
}
export function plazaPeers(scene,host,start){
 const peers=new Map(),clear=batchSpectators(scene,peers);
 const status=document.getElementById('nearFans');
 function sync(zone,players,poses){
  const visible=players.filter(p=>poses.get(p.id)?.zone===zone);
  for(const [id,peer] of peers)if(!visible.some(p=>p.id===id)){
   peer.model.removeFromParent();
   peer.tag.material.map.dispose();
   peer.model.traverse(o=>o.material?.dispose());
   peers.delete(id);
  }
  if(!peers.size)clear();
  for(const p of visible){
   const data=poses.get(p.id);
   let peer=peers.get(p.id);
   if(!peer){
    const model=supporter(0);
    model.scale.setScalar(.88);model.position.copy(data);
    scene.add(model);
    peer={model,to:new T.Vector3()};
    peers.set(p.id,peer);
   }
   if(peer.name!==p.name){
    if(peer.tag){peer.tag.removeFromParent();peer.tag.material.map.dispose();peer.tag.material.dispose();}
    peer.name=p.name;peer.tag=label(p.name);peer.model.add(peer.tag);
   }
   if(peer.look!==p.appearance&&p.appearance){
    peer.look=p.appearance;
    peer.model.userData.setAppearance({...p.appearance,jerseyColor:p.appearance.jersey});
   }
   peer.to.copy(data);peer.yaw=data.yaw;peer.seated=data.seated;
   if(peer.pose!==data.pose){
    peer.pose=data.pose;
    setSupporterAction(peer.model,peer.pose);
   }
  }
  host.dataset.peers=peers.size;
  const note='同区 '+(peers.size+1)+' 人';
  if(status.textContent!==note)status.textContent=note;
  start();
 }
 function animate(now,dt){
  let moving=false;
  for(const {model,to,yaw,seated} of peers.values()){
   const p=model.position,d=p.distanceTo(to);
   if(d<.002)p.copy(to);else p.lerp(to,1-Math.exp(-dt*20));
   const angle=yaw-model.rotation.y;
   model.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-dt*17));
   const gait=advanceGait(model,Math.max(0,d-p.distanceTo(to)),dt);
   model.userData.animate(now,!seated);
   if(d>.002||gait.weight||model.userData.until>now)moving=true;
  }
  return moving;
 }
 function pick(ray){
  const hit=ray.intersectObjects([...peers.values()].map(v=>v.model),true)[0];
  for(let o=hit?.object;o;o=o.parent)for(const [id,peer] of peers)if(o===peer.model)return id;
 }
 function aimPoint(ray){
  const peer=peers.get(pick(ray));
  if(peer)return bodyPoint(peer.model.position,peer.seated,peer.model.scale.y);
 }
 return {sync,animate,pick,aimPoint,model:id=>peers.get(id)?.model};
}
