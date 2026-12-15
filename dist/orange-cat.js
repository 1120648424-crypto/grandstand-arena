import * as T from './vendor/three.js';
import {pivot,ellipsoid,fabric} from './avatar-body.js';

// Bake the rigid details of each moving part into one vertex-coloured mesh.
function bake(part,material){
 const positions=[],normals=[],colors=[];
 const point=new T.Vector3();
 part.updateWorldMatrix(true,true);
 const inverse=part.matrixWorld.clone().invert();
 const meshes=[];
 part.traverse(node=>{if(node.isMesh&&!node.userData.baked)meshes.push(node);});
 for(const mesh of meshes){
   const transform=inverse.clone().multiply(mesh.matrixWorld);
   const normal=new T.Matrix3().getNormalMatrix(transform);
   const {index,attributes}=mesh.geometry;
   const {r,g,b}=mesh.material.color;
   for(let i=0;i<(index?.count??attributes.position.count);i++){
     const v=index?index.getX(i):i;
     point.fromBufferAttribute(attributes.position,v).applyMatrix4(transform);
     positions.push(point.x,point.y,point.z);
     point.fromBufferAttribute(attributes.normal,v).applyMatrix3(normal).normalize();
     normals.push(point.x,point.y,point.z);colors.push(r,g,b);
   }
 }
 meshes.forEach(m=>m.removeFromParent());
 const combined=new T.BufferGeometry();
 for(const [name,values] of [['position',positions],['normal',normals],['color',colors]])combined.setAttribute(name,new T.Float32BufferAttribute(values,3));
 const model=new T.Mesh(combined,material);
 model.userData.baked=true;part.add(model);
}
export function orangeCat(compact=false){
 const root=new T.Group(),body=pivot(root,0,.27,0),head=pivot(body,0,.39,.02);
 const orange=fabric('#ff8838'),cream=fabric('#fff3d8'),navy=fabric('#172138'),mint=fabric('#43eac9'),pink=fabric('#ed7157');
 const point=new T.ConeGeometry(1,1,4),arms=[];
 ellipsoid(body,navy,0,0,0,.235,.255,.21);
 ellipsoid(body,mint,0,.16,.025,.26,.072,.223);
 ellipsoid(body,mint,-.102,.044,.202,.047,.14,.024);
 ellipsoid(head,orange,0,0,0,.359,.288,.309);
 ellipsoid(head,cream,0,-.093,.197,.292,.16,.12);
 const band=new T.Mesh(new T.TorusGeometry(.345,.029,8,32,Math.PI),navy);
 head.add(band);
 for(const side of [-1,1]){
   const ear=ellipsoid(head,orange,side*.215,.25,0,.134,.29,.129,point);
   ear.rotation.z=-side*.33;
   ellipsoid(ear,pink,0,.02,.37,.63,.65,.72,point);
   ellipsoid(head,navy,side*.343,-.017,0,.066,.147,.142);
   ellipsoid(head,mint,side*.389,-.017,0,.04,.106,.113);
   ellipsoid(head,navy,side*.122,.026,.291,.046,.061,.022);
   ellipsoid(head,cream,side*.111,.05,.31,.013,.013,.008);
   ellipsoid(head,pink,side*.203,-.048,.253,.041,.016,.014);
   const arm=pivot(body,side*.194,.08,0);
   ellipsoid(arm,orange,0,-.106,0,.073,.146,.077);
   ellipsoid(arm,cream,0,-.22,0,.085,.083,.083);
   arms.push(arm);
   if(compact){
    ellipsoid(body,orange,side*.111,-.235,0,.084,.15,.085);
    ellipsoid(body,cream,side*.111,-.348,.046,.101,.074,.14);
   }else ellipsoid(body,cream,side*.115,-.17,.173,.105,.109,.127);
 }
 ellipsoid(head,navy,0,-.047,.316,.03,.021,.018);
 const smile=new T.Mesh(new T.TorusGeometry(.048,.008,6,16,Math.PI),navy);
 smile.rotation.z=Math.PI;smile.position.set(0,-.087,.318);head.add(smile);
 ellipsoid(head,navy,.2,-.123,.316,.07,.034,.03);
 const boom=new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(new T.Vector3(.38,0,.04),new T.Vector3(.43,-.16,.28),new T.Vector3(.2,-.123,.316)),10,.014,6),navy);
 head.add(boom);
 if(compact){
   const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.87});
   for(const part of [head,...arms,body])bake(part,material);
 }
 function pose(type,t){
   const amount=Math.sin(Math.PI*t),bounce=Math.abs(Math.sin(t*3*Math.PI))*amount;
   body.position.y=(compact?.42:.27)+(type==='cheer'?bounce*.24:type==='sad'?-.07*amount:0);
   head.rotation.y=type==='talk'?-.12*amount:.14*Math.sin(t*6)*amount;
   head.rotation.x=type==='sad'?.55*amount:-bounce*.12;
   smile.scale.y=1+(type==='talk'?bounce:0);
   arms.forEach((arm,i)=>{
     const lift=type==='sad'?2.65*amount:type==='high'?(i?0:2.5*amount):type==='cheer'?2.38*amount:0;
     arm.rotation.set(-.68-lift*.28,0,(i?1:-1)*(.27+lift));
   });
 }
 pose('',0);
 return {root,pose};
}

export function cinemaCat(button){
 let renderer,cat,frame,scene,cam,engaged=false;
 function draw(action=''){
   if(!document.body.classList.contains('seat-cinema')||button.hidden)return;
   if(!renderer){
     renderer=new T.WebGLRenderer({alpha:true,antialias:true});
     renderer.setSize(220,246,false);
     button.prepend(renderer.domElement);
     scene=new T.Scene();cat=orangeCat();scene.add(cat.root);
     cam=new T.OrthographicCamera(-.68,.68,.76,-.76,.1,10);cam.position.set(0,.61,3);
     const sun=new T.DirectionalLight(0xffeed5,2.2);
     sun.position.set(-2,3,4);
     scene.add(new T.HemisphereLight(0xffffff,0xffcfad,1.9),sun);
     cat.root.rotation.y=-1.85;
   }
   cancelAnimationFrame(frame);
   const start=performance.now(),reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
   const from=cat.root.rotation.y;
   function tick(){
     if(button.hidden||!document.body.classList.contains('seat-cinema'))return;
     const t=reduce?1:Math.min(1,(performance.now()-start)/1700);
     const f=Math.min(1,t*2.7);
     cat.root.rotation.y=from+((engaged?-.12:-1.85)-from)*f*f*(3-2*f);
     cat.pose(action,t);renderer.render(scene,cam);
     if(t<1)frame=requestAnimationFrame(tick);
   }
   tick();
 }
 new MutationObserver(()=>draw()).observe(document.body,{attributes:true,attributeFilter:['class']});
 draw.focus=value=>{engaged=value;draw();};
 return draw;
}
