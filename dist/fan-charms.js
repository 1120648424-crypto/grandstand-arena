import * as T from './vendor/three.js';
import {catalog} from './fan-gear.mjs';

// Share geometry and materials across players, including wardrobe changes.
const sphere=new T.SphereGeometry(1,16,12),ring=new T.TorusGeometry(1,.14,8,32);
const paints=new Map();
const ink=0x191b31,milk=0xfff7e6,pink=0xff95ac,yellow=0xffca31,red=0xff4439,sky=0x78ecff;
export function charm(id){
 const root=new T.Group();
 function shape(color,x,y,z,w,h=w,d=w,geometry=sphere){
  if(!paints.has(color))paints.set(color,new T.MeshStandardMaterial({color,roughness:.52}));
  const m=new T.Mesh(geometry,paints.get(color));
  m.position.set(x,y,z);m.scale.set(w,h,d);root.add(m);return m;
 }
 const orbit=(c,r,y,tilt=0)=>{const m=shape(c,0,y,0,r,r,r,ring);m.rotation.set(Math.PI/2,tilt,0);return m;};
 const pair=fn=>{for(const s of [-1,1])fn(s);};
 const eyes=(x,y,z)=>pair(s=>shape(ink,s*x,y,z,.013,.018,.012));
 switch(id){
  case 'sprout':
   shape(0x5bb843,0,.06,0,.012,.08,.012);
   pair(s=>shape(0x9bed56,.062*s,.132,0,.087,.035,.047).rotation.z=.48*s);break;
  case 'egg':
   shape(milk,0,0,0,.182,.03,.16);shape(yellow,0,.025,0,.094,.067,.09);eyes(.034,.052,.079);break;
  case 'planet':case 'ufo':
   shape(id==='planet'?0xad7afa:sky,0,.1,0,.115);
   orbit(id==='planet'?yellow:0x929dcc,.16,.1,id==='planet'?.4:0);
   if(id==='ufo'){
    shape(0x8490b2,0,.083,0,.17,.053,.17);eyes(.044,.155,.09);
    for(let i=0;i<8;i++)shape(yellow,.164*Math.sin(i*.785),.094,.164*Math.cos(i*.785),.016);
   }
   break;
  case 'halo':orbit(yellow,.168,.08);break;
  case 'donut':
   for(const [color,y] of [[0xdc8745,.026],[pink,.06]])shape(color,0,y,0,.11,.11,.095,donutGeometry).rotation.x=Math.PI/2;
   for(let i=0;i<13;i++)shape([milk,sky,yellow][i%3],Math.sin(i*.48)*.11,.105,Math.cos(i*.48)*.11,.016,.007,.007).rotation.y=i;break;
  case 'cloud':
   for(let j=-1;j<=1;j++)shape(milk,j*.09,.128-.025*Math.abs(j),0,.086);
   for(let j=-1;j<=1;j++)shape(sky,j*.081,-.012,0,.012,.026,.012);break;
  case 'crown':
   orbit(yellow,.139,.027);
   for(let j=0;j<8;j++){
    const x=.138*Math.sin(j*.785),z=.138*Math.cos(j*.785);
    shape(yellow,x,.076,z,.044,.073,.044);shape(j%2?red:sky,x,.148,z,.025);
   }break;
  case 'shroom':
   shape(milk,0,.064,0,.087,.09,.076);eyes(.035,.056,.071);
   shape(red,0,.141,0,.159,.105,.144);
   for(let i=-1;i<=1;i++)shape(milk,i*.1,.18,.127-Math.abs(i)*.042,.03);break;
  case 'duck':case 'snow':
   shape(id==='duck'?yellow:milk,0,.067,-.025,.126,.09,.112);
   shape(id==='duck'?yellow:milk,0,.165,.036,.087);eyes(.04,.175,.112);
   shape(0xff7628,0,.14,.129,.059,.022,.043);
   if(id==='snow')orbit(red,.08,.117);break;
  case 'bee':
   shape(yellow,0,.1,0,.104,.102,.139);eyes(.045,.114,.125);
   orbit(ink,.104,0).rotation.x=0;
   pair(s=>shape(milk,s*.106,.169,0,.078,.04,.054).rotation.z=s*.66);break;
  case 'crab':case 'frog':
   shape(id==='frog'?0x73d84c:red,0,.06,0,.138,.082,.092);
   pair(s=>{
    shape(milk,s*.068,.133,.038,.045);
    if(id==='crab')shape(red,s*.158,.118,0,.04,.061,.042).rotation.z=s*.5;
   });
   eyes(.068,.136,.08);break;
  case 'pig':case 'bunny':case 'panda':
   shape(id==='pig'?pink:milk,0,.091,0,.123,.104,.106);
   pair(s=>{
    const rabbit=id==='bunny';
    shape(id==='panda'?ink:pink,s*.081,.179,0,.046,rabbit?.106:.05,.038).rotation.z=-s*.32;
    if(id==='panda')shape(ink,s*.046,.105,.095,.034,.032,.018);
   });
   if(id==='pig')shape(0xff557c,0,.07,.098,.05,.032,.027);
   if(id==='panda')pair(s=>shape(milk,.046*s,.111,.113,.009));
   else eyes(.046,.11,.099);break;
 }
 return root;
}
const donutGeometry=new T.TorusGeometry(1,.51,10,28);
export function wearCharm(){
 let current,object;
 return (id,head,height)=>{
  if(id!==current){
   object?.removeFromParent();
   current=id;
   object=catalog.get(id)?.slot==='charm'?charm(id):null;
  }
  if(object){
   if(object.parent!==head)head.add(object);
   object.position.y=height;
  }
 };
}
