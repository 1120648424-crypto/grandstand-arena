import {floorPlan} from './plaza-motion.mjs';
import {charm} from './fan-charms.js';
import * as T from './vendor/three.js';
import {batchStaticMeshes} from './render-batching.js';

const cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,16,12),tube=new T.CylinderGeometry(1,1,1,16);
const metal=0x3a4862,ink=0x131b2c,white=0xf4f4ec,amber=0xff9a53,gold=0xffbd3e,mint=0x54ecce;
export const accents=[0xff8e48,0xbb9bff,0x4fddca,0xfbcb63,0xff9292,0xf68856,0x6dce88,0x6695ff,0xffcd68];
const cache=new Map(),paints=new Map();
function model(path){
 if(!cache.has(path))cache.set(path,import('./vendor/loader.js').then(({GLTFLoader})=>
  new GLTFLoader().loadAsync('assets/quaternius/glTF/'+path+'.gltf')).then(g=>g.scene));
 return cache.get(path);
}
export function interior(i,title,refresh){
 const root=new T.Group(),walls=[],seats=[],drinks=[],hits=[],displays=[],accent=accents[i];
 const block=(x,z,w,d)=>walls.push([x,z,w/2+.32,d/2+.32]);
 function piece(geo,x,y,z,w,h,d,color,lit=false){
  const key=color+':'+lit;
  if(!paints.has(key))paints.set(key,lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color}));
  const mesh=new T.Mesh(geo,paints.get(key));
  mesh.scale.set(w,h,d);mesh.position.set(x,y,z);root.add(mesh);return mesh;
 }
 const box=(...args)=>piece(cube,...args);
 const ball=(x,y,z,r,c)=>piece(sphere,x,y,z,r,r,r,c);
 const can=(x,y,z,r,h,c)=>piece(tube,x,y,z,r,h,r,c);
 const stripe=(x,z,w,d,c=white)=>box(x,.012,z,w,.014,d,c,true);
 function loop(x,y,z,r,c,width=.024){
  const mesh=piece(new T.TorusGeometry(r,width,8,48),x,y,z,1,1,1,c,true);
  mesh.rotation.x=Math.PI/2;return mesh;
 }
 function label(text,x,y,z,width,c=white){
  const board=document.createElement('canvas');board.width=1024;board.height=160;
  const ctx=board.getContext('2d');
  ctx.fillStyle='#0c1322';ctx.fillRect(0,0,1024,160);
  ctx.font='900 90px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#'+c.toString(16).padStart(6,'0');ctx.fillText(text,512,79,945);
  const texture=new T.CanvasTexture(board);texture.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(width,width*160/1024),new T.MeshBasicMaterial({map:texture}));
  mesh.position.set(x,y,z);root.add(mesh);
 }
 function prop(path,x,z,w,h,d){
  model(path).then(src=>{
   const obj=src.clone(),bounds=new T.Box3().setFromObject(obj),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
   obj.scale.set(w/size.x,h/size.y,d/size.z);
   obj.position.set(x-center.x*obj.scale.x,-bounds.min.y*obj.scale.y,z-center.z*obj.scale.z);
   root.add(obj);refresh();
  }).catch(()=>{}); // The built-in geometry also works offline without the optional trim.
 }
 const hit=(type,x,y,z,w,h,d,data)=>hits.push({type,data,bounds:new T.Box3(
   new T.Vector3(x-w/2,y-h/2,z-d/2),new T.Vector3(x+w/2,y+h/2,z+d/2))});
 function seat(x,y,z,yaw,ax,az){
  const place={x,y,z,yaw,approach:{x:ax,z:az},number:seats.length+1};
  seats.push(place);
  hit('sit',x,y,z,.9,.62,.86,place);
  return place;
 }
 function drink(x,y,z,place){
  const cup=new T.Group(),base=new T.Vector3(x,y,z);
  const liquid=new T.Mesh(tube,new T.MeshStandardMaterial({color:gold}));
  const foam=new T.Mesh(tube,new T.MeshStandardMaterial({color:white}));
  const glass=new T.Mesh(tube,new T.MeshStandardMaterial({color:0xffefd8,transparent:true,opacity:.27,depthWrite:false}));
  glass.scale.set(.098,.27,.098);glass.position.y=.135;
  const handle=new T.Mesh(new T.TorusGeometry(.069,.015,6,16),glass.material);
  handle.position.set(.1,.137,0);
  cup.add(glass,handle,liquid,foam);cup.position.copy(base);
  const mug={cup,base,place,left:3,fill(count){
   this.left=count;
   const level=.074*count;
   liquid.visible=foam.visible=!!count;
   liquid.scale.set(.093,level,.093);liquid.position.y=.012+level/2;
   foam.position.y=.024+level;foam.scale.set(.098,.033,.098);
  }};
  mug.fill(3);drinks.push(mug);place.mug=mug;
  hit('drink',x,y+.16,z,.48,.48,.48,mug);
 }
 const floor=i===6?0x217954:i===5?0x9a553a:0x27354c;
 box(0,-.11,0,9.6,.22,8,floor);
 box(0,1.89,-4,9.6,3.78,.15,ink);
 for(let x=-4;x<=4;x++){
  box(x,1.77,-3.89,.96,3.54,.08,x%2?0x233049:0x202c40);
  if(i!==6&&i!==5)stripe(x,0,.013,7.9,metal);
  if(i===6&&x%2)box(x,.003,0,1,.005,8,0x2b895f);
 }
 label('0'+(i+1)+'    /    '+title,0,3.1,-3.73,4.5,accent);
 for(const s of [-1,1]){
  box(s*4.74,1.76,0,.12,3.52,8,ink);
  box(s*4.61,.16,0,.09,.07,8,accent,true);
  box(s*3.46,3.1,-3.7,2,.046,.08,accent,true);
  for(const z of [-3.55,-1.2,1.2,3.55]){
   box(s*4.56,1.78,z,.23,3.56,.24,metal);
   box(s*4.43,1.95,z,.035,2.58,.09,accent,true);
  }
  prop('Props/Prop_Light_Floor',s*4.1,2.94,.68,.16,.48);
  block(s*4.1,2.94,.68,.48);
 }
 function jersey(x,z,c,n){
  box(x,1.56,z,.81,1.2,.19,c);
  box(x,1.94,z,1.28,.43,.19,c);
  box(x,2.12,z,.31,.15,.21,ink);
  label(n,x,1.58,z+.102,.71);
 }
 if(i===0){
  box(0,1.3,-3.74,3.12,2.6,.12,0x070b11);
  prop('Platforms/Door_Frame_Square',0,-3.52,3.2,2.7,.38);
  stripe(0,0,3,7.8,0x512433);
  hit('main',0,1.3,-3.52,3,2.6,.32);
  block(0,-3.65,3.26,.6);
  for(const s of [-1,1]){
   stripe(s*1.55,0,.055,7.8,amber);
   for(let j=0;j<6;j++){
    const z=-3.1+j*1.17;
    box(s*2.39,1.23,z,.38,2.46,.98,metal);
    hit('dress',s*2.39,1.23,z,.42,2.46,.98);
    box(s*2.19,1.32,z,.03,1.97,.84,j%2?0x386b91:0xa63249);
    for(let k=0;k<3;k++)box(s*2.16,2.01-k*.08,z,.02,.032,.57,ink);
    can(s*1.55,.025,z,.086,.05,amber);
   }
   block(s*3.45,0,2.86,8);
   box(s*1.56,1.32,-3.24,.042,2.56,.05,amber,true);
  }
 }else if(i===1){
  for(const h of [1.3,1.98]){
   box(0,h,-3.48,7.4,.085,.52,amber);
   for(let k=-8;k<=8;k++){
    const c=[mint,amber,0xc65790,0x65a6ff][(k+8)%4];
    can(k*.39,h+.19,-3.38,.092,.31,c);can(k*.39,h+.38,-3.38,.047,.13,c);
   }
  }
  box(0,.53,-1.89,7,1.06,.95,0x733f49);box(0,1.1,-1.89,7.3,.12,1.11,0xd0986c);
  block(0,-2.65,7.3,2.7);
  for(let j=-2;j<=2;j++){
   const x=1.36*j;
   box(x,.65,-1.409,.056,.74,.025,accent,true);
   can(x,.36,-.64,.066,.72,metal);can(x,.72,-.64,.33,.13,accent);can(x,.03,-.64,.32,.06,ink);
   drink(x,1.16,-1.53,seat(x,.785,-.64,-.28,x,.22));
   block(x,-.64,.66,.66);
  }
 }else if(i===2||i===3){
  for(let k=-2;k<=2;k++){
   const x=k*1.62,c=[0xff7456,mint,gold,0xcd77fc,0x7aa2f5][k+2];
   box(x,1.27,-2.83,1.54,2.54,1.22,metal);
   box(x,1.4,-2.2,1.42,2.1,.04,ink);
   box(x,2.42,-2.05,1.4,.045,.28,c,true);
   hit(i===2?'dress':'trophy',x,1.35,i===2?-2:-1.42,1.38,2.5,i===2?.32:1.02,k+3);
   if(i===2)jersey(x,-2.01,c,['23','10','07','11','30'][k+2]);
   else{
    const y=1.26-Math.abs(k)*.19;
    box(x,y/2,-1.42,1.13,y,1.03,0x39435a);
    box(x,y,-1.42,1.18,.06,1.07,c,true);
    const finish=k===0?gold:Math.abs(k)===1?0xc6d8ed:0xc77d46;
    can(x,y+.13,-1.42,.28,.2,ink);can(x,y+.4,-1.42,.092,.44,finish);
    piece(new T.CylinderGeometry(.38,.12,.51,20),x,y+.77,-1.42,1,1,1,finish);
    for(const side of [-1,1])loop(x+.29*side,y+.82,-1.42,.162,finish,.038).rotation.x=0;
   }
  }
  block(0,-2.36,8,i===2?1.27:3.16);
  if(i===2)for(const s of [-1,1]){
   box(s*3,.39,.64,1.87,.78,1.23,metal);block(s*3,.64,1.87,1.23);
   box(s*3,.81,.64,1.92,.058,1.27,ink);
   box(s*3,.72,1.26,1.8,.028,.02,mint,true);
   for(const dir of [-1,1]){
    const id=(s<0?['duck','bunny']:['ufo','frog'])[dir===1?1:0];
    const x=s*3+.46*dir;
    can(x,.87,.64,.39,.08,metal);loop(x,.914,.64,.36,mint,.012);
    const item=charm(id);
    item.position.set(x,.96,.64);item.scale.setScalar(2.12);
    item.rotation.y=-s*.29;
    displays.push({id,item});
   }
  }
 }else if(i===4){
  box(0,1.58,-3.68,5.35,2.13,.14,ink);label('G R A N D S T A N D    /    V I P',0,1.56,-3.59,5,amber);
  stripe(0,.14,7.52,4,0x593350);
  hit('main',0,1.58,-3.68,5.35,2.13,.15);
  for(const s of [-1,1]){
   for(const z of [-.96,.06,1.08]){
    box(3.1*s,.33,z,1.33,.64,1,0xae4053);
    box(3.7*s,.88,z,.32,1.24,1,0xd55462);
    const place=seat(s*2.59,.65,z,-s*1.49,s*1.81,z);
    hit('sit',s*3.3,.61,z,.92,1.12,.98,place);
    if(z===.06)drink(s*.92,.53,0,place);
   }
   const mug=drinks.at(-1);
   for(const place of seats.slice(-3))place.mug=mug;
   block(s*3.08,.06,1.61,3.17);
  }
  box(0,.47,0,2.76,.12,1.27,0xb57450);box(0,.23,0,2,.46,.81,metal);block(0,0,2.76,1.27);

 }else if(i===5){
  hit('main',1.92,.26,.72,.85,.85,.85);
  hit('main',0,2.06,-3.05,2.1,1.65,1.56);
  for(let k=-9;k<=9;k++)stripe(.49*k,0,.012,7.8,0xb9784a);
  box(0,1.2,-3.58,.21,2.4,.24,metal);box(0,2.29,-3.19,2.08,1.22,.1,white);
  box(0,2.2,-3.128,.92,.65,.024,amber);box(0,2.2,-3.11,.81,.54,.022,white);
  loop(0,1.98,-2.67,.42,0xff521c,.042);
  for(let j=0;j<6;j++)loop(0,1.94-j*.09,-2.67,.4-j*.024,white,.012);
  block(0,-3.12,2.08,1.28);loop(0,.032,.16,1.57,white);
  for(const s of [-1,1])stripe(s*1.57,-1.82,.045,4);
  stripe(0,.16,3.14,.04);ball(1.92,.26,.72,.26,amber);block(1.92,.72,.5,.5);
  for(const r of [0,Math.PI/2])loop(1.92,.26,.72,.26,ink,.009).rotation.x=r;
 }else if(i===6){
  const ballX=-.86;
  hit('main',ballX,.27,.54,.85,.85,.85);
  hit('main',0,1.21,-2.86,5.36,2.45,.31);
  for(const s of [-1,1]){
   box(s*2.58,1.19,-2.86,.11,2.38,.11,white);stripe(s*3.39,-1.49,.06,4.6);
  }
  box(0,2.39,-2.86,5.28,.12,.11,white);
  for(let k=-12;k<=12;k++)box(k*.21,1.16,-3.04,.014,2.32,.015,white);
  for(let k=1;k<=11;k++)box(0,k*.21,-3.04,5.17,.014,.014,white);
  block(0,-3.29,5.32,1.04);stripe(0,.79,6.8,.055);loop(0,.032,.74,1.56,white);
  ball(ballX,.27,.54,.27,white);block(ballX,.54,.54,.54);
  for(let j=0;j<6;j++)ball(ballX+.224*Math.sin(j*1.047),.277,.54+.224*Math.cos(j*1.047),.078,ink);
 }else if(i===7){
  for(const side of [-1,1]){
   const x=side*2.53;
   box(x,.52,-2.28,3.5,1.04,1.11,metal);block(x,-2.35,3.52,1.24);
   for(const dir of [-1,1]){
    const a=x+.81*dir,c=side===dir?mint:0xf26cf5;
    box(a,1.32,-2.53,.106,.56,.11,ink);
    box(a,1.81,-2.53,1.4,.85,.1,ink);label('READY   /   01',a,1.83,-2.47,1.37,c);
    box(a,1.07,-1.93,.89,.05,.25,c,true);
    can(a,.32,-.91,.078,.64,metal);box(a,.63,-.91,.81,.12,.8,ink);
    box(a,.9,-.57,.79,.69,.17,ink);box(a,.9,-.48,.12,.57,.015,c,true);
    block(a,-.91,.85,.93);
    const place=seat(a,.69,-1.12,Math.PI,a-dir*.81,-.91);
    hit('sit',a,.92,-.57,.82,.77,.19,place);
    hit('main',a,1.76,-2.5,1.44,1,.4);
   }
  }
 }else{
  box(0,1.37,-2.08,6.81,2.74,.16,metal);block(0,-2.73,6.96,1.86);
  label('✦    GRANDSTAND    ✦',0,2.23,-1.98,5,accent);
  for(const s of [-1,1]){
   for(let k=0;k<6;k++)box(s*(2.31+k*.16),1.23,-1.98,.083,2.4,.065,k%2?amber:mint,true).rotation.z=-s*.24;
   can(s*3.82,1.07,-.57,.052,2.12,metal);ball(s*3.82,2.14,-.57,.28,white);block(s*3.82,-.57,.4,.4);
  }
  hit('main',.86,.61,.05,.82,1.28,.82);
  loop(0,.04,0,1.95,accent);block(.86,.05,.54,.56);
 }
 batchStaticMeshes(root);
 for(const {item} of displays)root.add(item);
 for(const {cup} of drinks)root.add(cup);
 return {root,displays,seats,drinks,hits,...floorPlan(walls)};
}
