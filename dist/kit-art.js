import * as T from './vendor/three.js';

const maps=new Map();
function paint(width,height,draw){
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=height;
 draw(canvas.getContext('2d'),width,height);
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;
 return map;
}
function polygon(ctx,color,points){
 ctx.fillStyle=color;
 ctx.beginPath();
 points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
 ctx.closePath();ctx.fill();
}
export function fabricMap(kit,color){
 const key=[kit.team,color].join('|');
 const shared=color===kit.color;
 if(shared&&maps.has(key))return maps.get(key);
 const map=paint(512,256,(ctx,w,h)=>{
  ctx.fillStyle=color;ctx.fillRect(0,0,w,h);
  // The front of the torso is centered at u=.5. Side seams are at .25 and .75.
  const accents=kit.team==='BLG'?ctx.createLinearGradient(0,65,0,232):kit.accent;
  if(kit.team==='BLG'){
   accents.addColorStop(0,'#25addd');
   accents.addColorStop(1,'#e99cc9');
  }
  ctx.fillStyle=accents;
  for(const x of [128,384]){
   ctx.globalAlpha=kit.sport==='basketball'?.94:.72;
   ctx.fillRect(x-10,45,20,193);
   ctx.fillStyle='#ffffff';
   ctx.fillRect(x-13,45,2,193);
   ctx.fillRect(x+11,45,2,193);
   ctx.fillStyle=accents;
  }
  ctx.globalAlpha=kit.team==='T1'?.98:kit.team==='BLG'?.88:.66;
  if(kit.team==='T1'||kit.team==='BLG'||kit.style==='fang'||kit.style==='raglan'){
   polygon(ctx,accents,[[136,149],[172,83],[223,44],[237,52],[185,93],[159,162]]);
   polygon(ctx,accents,[[376,149],[340,83],[289,44],[275,52],[327,93],[353,162]]);
  }else if(kit.style==='sash'||kit.style==='wave'){
   polygon(ctx,accents,[[180,223],[302,53],[323,60],[201,228]]);
  }else if(kit.style==='stripes'||kit.style==='pin'){
   ctx.globalAlpha=kit.style==='stripes'?.75:.38;
   for(let x=0;x<w;x+=32)ctx.fillRect(x+10,40,kit.style==='stripes'?13:2,190);
  }else if(kit.style==='hoops'||kit.style==='band'){
   ctx.globalAlpha=.65;
   ctx.fillRect(0,137,w,17);ctx.fillRect(0,157,w,5);
  }else if(kit.style==='chevron'||kit.style==='sleeves'){
   polygon(ctx,accents,[[139,72],[256,124],[373,72],[355,93],[256,140],[157,93]]);
  }
  if(kit.team==='BLG'){
   for(const x of [162,350]){
    polygon(ctx,accents,[[x-5,91],[x+4,104],[x+1,226],[x-9,236]]);
   }
  }
  ctx.globalAlpha=.11;
  for(let y=0;y<h;y+=5){
   ctx.fillStyle=y%2?'#61728c':'#191f31';
   for(let x=y%3;x<w;x+=5)ctx.fillRect(x,y,1,2);
  }
  ctx.globalAlpha=.29;
  ctx.fillStyle='#5b687a';ctx.fillRect(0,228,w,2);
  ctx.fillStyle='#fff';ctx.fillRect(0,231,w,2);
 });
 if(shared)maps.set(key,map);
 return map;
}

function print(ctx,label,x,y,width,size,color,outline='#151b36'){
 ctx.font='900 '+size+'px Arial, sans-serif';
 ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.lineJoin='round';ctx.strokeStyle=outline;ctx.lineWidth=Math.max(3,size*.07);
 ctx.strokeText(label,x,y,width);
 ctx.fillStyle=color;ctx.fillText(label,x,y,width);
}

export function kitFront(kit,logo){
 return paint(512,420,ctx=>paintFront(ctx,kit,logo));
}

export function paintFront(ctx,kit,logo){
  ctx.clearRect(0,0,512,420);
  const {team,label,accent,number,sport}=kit;
  const image=logo.image;
  if(sport==='basketball'){
   const warriors=team==='Golden State Warriors';
   if(warriors){
    ctx.drawImage(image,126,29,260,250);
    print(ctx,number,256,320,230,148,accent);
   }else{
    print(ctx,label.toUpperCase(),256,105,470,80,accent,'#fff5e2');
    print(ctx,number,256,260,265,188,accent,'#fff5e2');
   }
  }else if(team==='BLG'){
   ctx.drawImage(image,196,0,120,117);
   const gradient=ctx.createLinearGradient(64,0,448,0);
   gradient.addColorStop(0,'#159cce');gradient.addColorStop(1,'#e695c0');
   print(ctx,'BILIBILI',256,171,440,95,gradient,'#f5fbff');
   print(ctx,'GAMING',256,268,440,95,gradient,'#f5fbff');
  }else{
   ctx.drawImage(image,155,14,202,202);
   print(ctx,label.toUpperCase(),256,267,464,63,'#f7fbff');
  }
}

export function kitBack(kit,name,number){
 return paint(512,450,ctx=>{
  if(kit.sport==='basketball'){
   print(ctx,name,256,76,475,78,kit.accent,'#fff4df');
   print(ctx,number||kit.number,256,267,370,285,kit.accent,'#fff4df');
  }else{
   print(ctx,name,256,106,475,88,'#fff');
   if(number||kit.sport==='football')print(ctx,number||kit.number,256,272,355,214,'#fff');
  }
 });
}
