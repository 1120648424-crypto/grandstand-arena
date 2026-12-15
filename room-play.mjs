import {randomUUID} from 'node:crypto';
import {items,bodyAt,launch,pointAt,contact,releaseMs} from './dist/throwables.mjs';
import {walkwayHeight,roomForCapacity} from './dist/venue-layout.mjs';

const zone=m=>m.plaza?.zone??-2;
const body=(room,m)=>m.plaza||bodyAt(m.player,room.seats);
const who=m=>({id:m.player.id,name:m.fan.name});
export function presence(m){
 return {type:'plaza',...who(m),pose:m.plaza||null};
}
export function plazaMove(m,b,sendAll){
 if(!Number.isSafeInteger(b.seq)||b.seq<=(m.plazaSeq||0))return 409;
 if(b.zone!==null){
  const {zone,x,y,z,yaw,pose}=b;
  if(!Number.isInteger(zone)||zone< -1||zone>8||![x,y,z,yaw].every(Number.isFinite)||
    Math.abs(x)>7||Math.abs(z)>6||y<-.1||y>2||Math.abs(yaw)>10||
    !['stand','sit','toast','cheer','high','dance'].includes(pose))return 400;
  m.plaza={zone,x,y,z,yaw,pose,seated:pose==='sit'||pose==='toast'};
 }else m.plaza=null;
 m.plazaSeq=b.seq;
 sendAll(presence(m));
 return 204;
}
export function toss(room,m,b,emit){
 const item=items.find(i=>i.id===b.item),origin=body(room,m);
 if(!item||'target' in b||![b.yaw,b.pitch,b.power].every(Number.isFinite)||
    Math.abs(b.yaw)>Math.PI||b.pitch<-.8||b.pitch>1.15||b.power<0||b.power>1)return 400;
 if(item.cost&&!m.props?.has(item.id))return 403;
 const area=zone(m);
 if(!origin||b.zone!==area||Date.now()-(m.thrownAt||0)<950)return 409;
 m.thrownAt=Date.now();
 const started=m.thrownAt,path=launch(origin,item,b),key=randomUUID(),from=who(m);
 const meta={key,from,zone:area,item:item.id};
 emit({...meta,type:'flight',path});
 const bounds=roomForCapacity(room.capacity);
 let t=0;
 // Substeps keep the fastest props from skipping a spectator between ticks.
 const tick=setInterval(()=>{
  const now=(Date.now()-started)/1000;
  const end=Math.min(2.6,now-releaseMs/1000);
  if(!room.members.size){clearInterval(tick);return;}
  while(t<end){
   t=Math.min(end,t+.012);
   const point=pointAt(path,t);
   const floor=area===-2?walkwayHeight(point.z,room.seats):0;
   const wall=area===-2?Math.abs(point.x)>bounds.width/2||point.z<bounds.screenZ||point.z>bounds.maxZ:
     Math.abs(point.x)>(area===-1?6.2:5)||Math.abs(point.z)>(area===-1?5.2:4);
   let target;
   if(!wall&&point.y>floor&&Math.hypot(point.x-path.x,point.z-path.z)>.48){
    for(const member of room.members.values()){
     if(member===m||!member.fan||zone(member)!==area)continue;
     const pos=body(room,member);
     if(pos&&contact(point,pos)){target=who(member);break;}
    }
   }
   if(target||point.y<=floor+.07||wall||t>=2.6){
    clearInterval(tick);
    emit({...meta,type:'land',point,target});
    return;
   }
  }
 },25);
 tick.unref();
 return 204;
}
