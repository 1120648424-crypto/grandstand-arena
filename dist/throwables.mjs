import {walkwayHeight} from './venue-layout.mjs';
export const items=[
 ['egg','鸡蛋','🥚',0,1],['leaf','菜叶','🥬',0,.76],['tomato','番茄','🍅',0,.95],['bottle','水瓶','💧',0,1.08],
 ['duck','尖叫鸭','🐥',4,.89],['donut','甜甜圈','🍩',6,.97],['ufo','飞碟','🛸',9,1.2],['planet','迷你土星','🪐',12,.85],
 ['ghost','小幽灵','👻',15,.8],['melon','大西瓜','🍉',18,.7],['pig','飞天猪','🐷',22,.92],['pudding','焦糖布丁','🍮',25,.82]
].map(([id,name,icon,cost,speed])=>({id,value:'扔'+name,name,icon,cost,speed}));
export const releaseMs=300;
export const throwable=value=>items.find(item=>item.value===value);

export function bodyAt(player,seats){
 const seat=player.seated&&seats.find(s=>s.label===player.seatId);
 if(seat)return {x:seat.x,y:seat.height,z:seat.z-.22,seated:true};
 const p=player.position;
 return p&&{x:p.x,y:walkwayHeight(p.z,seats),z:p.z};
}
// Snapshot only coordinates. Neither client nor server follows an avatar.
export function bodyPoint({x,y,z},seated,scale=1){
 return {x,y:y+scale*(seated ? .92 : 1.18),z};
}
export function playBounds(room,zone){
 if(zone===-2)return {width:room.width/2,back:room.maxZ,front:room.screenZ};
 return zone===-1?{width:6.2,back:5.2,front:-5.2}:{width:4.8,back:4,front:-4};
}
// Intersect each tread independently, nearest first. Rays above the horizon
// and beyond the walkable floor fall on the far edge, never outside the room.
export function groundPoint({origin:o,direction:d},bounds,seats=[]){
 const {width,front,back}=bounds;
 const tx=d.x?(Math.sign(d.x)*width-o.x)/d.x:Infinity;
 const tz=d.z?((d.z>0?back:front)-o.z)/d.z:Infinity;
 let t=Math.max(0,Math.min(tx,tz));
 if(d.y<0){
  for(const h of new Set([0,...seats.map(s=>s.height)])){
   const hit=(h-o.y)/d.y;
   if(hit>=0&&hit<t&&walkwayHeight(o.z+d.z*hit,seats)===h)t=hit;
  }
 }
 if(!Number.isFinite(t))return;
 const x=Math.max(-width,Math.min(width,o.x+d.x*t));
 const z=Math.max(front,Math.min(back,o.z+d.z*t));
 return {x,y:walkwayHeight(z,seats),z};
}
export function launch(origin,item,aim){
 const {x,z}=origin,y=origin.y+(origin.seated?1.12:1.46);
 const dx=aim.x-x,dz=aim.z-z;
 const duration=Math.min(1.9,(.26+Math.hypot(dx,dz)/15)/item.speed);
 // Solve the vertical velocity for the chosen arrival time. Cap the apex
 // on long throws so even slow props stay below the roof.
 const gravity=Math.min(12,10/(duration*duration));
 return {x,y,z,vx:dx/duration,vz:dz/duration,vy:(aim.y-y)/duration+gravity*duration/2,gravity,duration};
}
export function pointAt(path,t){
 return {x:path.x+path.vx*t,z:path.z+path.vz*t,y:path.y+path.vy*t-path.gravity*t*t/2};
}
export function contact(point,body){
 return Math.hypot(point.x-body.x,point.z-body.z)<.44&&point.y>=body.y&&point.y<=body.y+(body.seated?1.46:1.94);
}
