import * as T from './vendor/three.js';
import {pivot,ellipsoid,fabric} from './avatar-body.js';

const rim=new T.TorusGeometry(1,.087,8,32);
const rod=new T.CylinderGeometry(1,1,1,8);
const up=new T.Vector3(0,1,0);
function makeFrames(head){
 const group=pivot(head,0,0,0);
 const trim=fabric('#1a2031',.32),lens=fabric('#16243b',.18),shine=fabric('#8db5d5');
 const bridge=ellipsoid(group,trim,0,.006,0,1,.005,.005);
 const pair=[-1,1].map(side=>{
  const ring=ellipsoid(group,trim,0,0,0,1,1,1,rim);
  const glass=ellipsoid(group,lens,0,0,0,1,1,.009);
  const glint=ellipsoid(group,shine,0,0,.009,.012,.003,.001);
  glint.rotation.z=.57;
  const arm=ellipsoid(group,trim,0,0,0,.004,1,.004,rod);
  return {side,ring,glass,glint,arm};
 });
 return (data,width,spacing,depth,animal)=>{
  group.visible=['round','team','sun'].includes(data.glasses);
  if(!group.visible)return;
  group.position.set(0,animal?.044:.028,depth+(animal?.068:.049));
  trim.color.set(data.glasses==='team'?data.jerseyColor:'#1a2031');
  const rx=Math.min(spacing-.007,.061+data.eyeSize*.00009);
  const ry=Math.min(.052+data.eyeSize*.00007,rx*1.1);
  bridge.scale.x=spacing-rx+.006;
  for(const {side,ring,glass,glint,arm} of pair){
   ring.position.x=glass.position.x=side*spacing;
   ring.scale.set(rx,ry,.055);
   glass.visible=glint.visible=data.glasses==='sun';
   glass.scale.set(rx,ry,.009);
   glint.position.set(side*spacing-rx*.36,ry*.38,.009);
   const start=new T.Vector3(side*(spacing+rx),0,0);
   const end=new T.Vector3(side*(width+.01),-.015,-group.position.z);
   arm.position.lerpVectors(start,end,.5);
   arm.scale.y=start.distanceTo(end);
   arm.quaternion.setFromUnitVectors(up,end.sub(start).normalize());
  }
 };
}

function makePaint(head){
 const group=pivot(head,0,0,0);
 const team=fabric('#ff8038'),white=fabric('#fff8ec'),gold=fabric('#ffbb26');
 const star=new T.Shape();
 for(let i=0;i<10;i++){
  const a=i*Math.PI/5,r=i%2?.013:.028;
  const x=Math.sin(a)*r,y=Math.cos(a)*r;
  if(i)star.lineTo(x,y);else star.moveTo(x,y);
 }
 star.closePath();
 const marks=[];
 for(const side of [-1,1]){
  for(const [material,offset] of [[team,.008],[white,-.008],[gold,0]]){
   const geometry=material===gold?new T.ShapeGeometry(star):new T.PlaneGeometry(.06,.012,8);
   const mesh=new T.Mesh(geometry,material);
   group.add(mesh);
   marks.push({mesh,side,offset,source:geometry.attributes.position.clone()});
  }
 }
 return (data,width,depth,height,jaw,animal)=>{
  group.visible=!animal&&['bars','star'].includes(data.paint);
  if(!group.visible)return;
  team.color.set(data.jerseyColor);
  for(const {mesh,side,offset,source} of marks){
   mesh.visible=(data.paint==='star')===(mesh.material===gold);
   if(!mesh.visible)continue;
   const g=mesh.geometry,pos=g.attributes.position;
   // Project the paint onto the same curved surface as the adjustable jaw.
   for(let i=0;i<pos.count;i++){
    const u=source.getX(i),x=side*width*.56+u*width/.19;
    const y=-.054+offset+source.getY(i)+side*u*.15;
    const z=depth*Math.sqrt(Math.max(0,1-(x/(width*(1-y/height*jaw)))**2-(y/height)**2));
    pos.setXYZ(i,x,y,z+.004);
   }
   pos.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();
  }
 };
}

export function faceDetails(head){
 let frames,paint;
 return (data,width,spacing,depth,height,jaw,animal)=>{
  if(!frames&&data.glasses&&data.glasses!=='none')frames=makeFrames(head);
  if(!paint&&data.paint&&data.paint!=='none')paint=makePaint(head);
  frames?.(data,width,spacing,depth,animal);
  paint?.(data,width,depth,height,jaw,animal);
 };
}
