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
// Both the preview and the room use this trajectory. No player ID or
// camera data participates in the calculation after release.
export function launch(origin,item,{yaw,pitch,power}){
 const speed=(5+power*10)*item.speed;
 const forward=speed*Math.cos(pitch);
 return {x:origin.x,y:origin.y+(origin.seated?1.12:1.46),z:origin.z,
  vx:Math.sin(yaw)*forward,vz:Math.cos(yaw)*forward,vy:speed*Math.sin(pitch),gravity:12};
}
export function pointAt(path,t){
 return {x:path.x+path.vx*t,z:path.z+path.vz*t,y:path.y+path.vy*t-path.gravity*t*t/2};
}
export function contact(point,body){
 return Math.hypot(point.x-body.x,point.z-body.z)<.44&&point.y>=body.y&&point.y<=body.y+(body.seated?1.46:1.94);
}
