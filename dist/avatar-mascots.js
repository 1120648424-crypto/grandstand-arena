import {poseGesture} from './upset-gesture.js';
import * as T from './vendor/three.js';
import {ellipsoid, fabric, pivot} from './avatar-body.js';
import {mascotHands,smokeCue} from './avatar-options.mjs';

const fur=fabric(mascotHands['faker-squirrel']);
const mask=fabric('#e5c6a7');
const membrane=fabric('#b78466');
const paw=fabric('#5d463d',.65);
const pink=fabric('#ef9e96');
const ivory=fabric('#fff2d8',.38);
const ink=fabric('#301d26',.46);
const charcoal=fabric('#22212a',.47);
const knit=fabric('#312634');
const trim=fabric('#564251');
const horn=fabric('#42313e',.53);
const red=fabric(mascotHands['theshy-goat'],.56);
const darkRed=fabric('#812530',.66);
const gold=fabric(mascotHands['milk-dragon'],.48);
const cream=fabric('#ffda82',.54);
const orange=fabric('#de7c22',.54);
const blush=fabric('#ee9466',.64);
const green=fabric('#208459',.36);
const amber=fabric('#d89136',.42);
const shine=new T.MeshBasicMaterial({color:'#fff4e7'});
const detail=new T.SphereGeometry(1,12,8);
const glasses=new T.TorusGeometry(1,.095,8,32);
const sides=[-1,1];

function small(parent,material,x,y,z,sx,sy,sz){
 return ellipsoid(parent,material,x,y,z,sx,sy,sz,detail);
}

// Revolve a smooth silhouette, then paint the front markings on the same surface.
function profile(points,segments=28,samples=26){
 const outline=new T.SplineCurve(points.map(([radius,y])=>new T.Vector2(radius,y)));
 const geometry=new T.LatheGeometry(outline.getPoints(samples),segments);
 const triangles=[];
 const {array: indices}=geometry.index;
 for(let i=0;i<indices.length;i+=6){
  const row=(i/6)%samples;
  if(row!==0)triangles.push(indices[i],indices[i+1],indices[i+2]);
  if(row!==samples-1)triangles.push(indices[i+3],indices[i+4],indices[i+5]);
 }
 geometry.setIndex(triangles);
 const normals=geometry.attributes.normal;
 for(let i=0;i<=segments;i++){
  normals.setXYZ(i*(samples+1),0,-1,0);
  normals.setXYZ(i*(samples+1)+samples,0,1,0);
 }
 return geometry;
}

function paintedMesh(parent,geometry,base,accent,blendAt){
 const positions=geometry.attributes.position;
 const colors=new Float32Array(positions.count*3);
 const color=new T.Color();
 for(let i=0;i<positions.count;i++){
  const blend=blendAt(positions.getX(i),positions.getY(i),positions.getZ(i));
  color.copy(base.color).lerp(accent.color,blend).toArray(colors,i*3);
 }
 geometry.setAttribute('color',new T.BufferAttribute(colors,3));
 const material=base.clone();
 material.color.set(0xffffff);
 material.vertexColors=true;
 const mesh=new T.Mesh(geometry,material);
 parent.add(mesh);
 return mesh;
}

function sweptShape(parent,material,points,radii,flatten=1,accent){
 const curve=new T.CatmullRomCurve3(points.map(point=>new T.Vector3(...point)));
 const rings=24, segments=12;
 const geometry=new T.TubeGeometry(curve,rings,1,segments);
 const positions=geometry.attributes.position;
 const section=new T.SplineCurve(radii.map((radius,i)=>new T.Vector2(i,radius)));
 const center=new T.Vector3();
 for(let ring=0;ring<=rings;ring++){
  curve.getPointAt(ring/rings,center);
  const radius=Math.max(0,section.getPoint(ring/rings).y);
  for(let j=0;j<=segments;j++){
   const i=ring*(segments+1)+j;
   positions.setXYZ(i,
    center.x+(positions.getX(i)-center.x)*radius*flatten,
    center.y+(positions.getY(i)-center.y)*radius,
    center.z+(positions.getZ(i)-center.z)*radius);
  }
 }
 // The two end rings collapse to the poles. Keep only the triangles with area there.
 const {array: indices}=geometry.index;
 const triangles=[];
 for(let i=0;i<indices.length;i+=6){
  if(i>=segments*6)triangles.push(indices[i],indices[i+1],indices[i+2]);
  if(i<(rings-1)*segments*6)triangles.push(indices[i+3],indices[i+4],indices[i+5]);
 }
 geometry.setIndex(triangles);
 geometry.computeVertexNormals();
 const normals=geometry.attributes.normal;
 const normal=new T.Vector3(), acrossSeam=new T.Vector3();
 for(let ring=0;ring<=rings;ring++){
  const start=ring*(segments+1), end=start+segments;
  if(ring===0||ring===rings){
   curve.getTangentAt(ring/rings,normal);
   normal.x/=flatten;
   normal.normalize().multiplyScalar(ring===0?-1:1);
   for(let i=start;i<=end;i++)normals.setXYZ(i,...normal);
  }else{
   normal.fromBufferAttribute(normals,start);
   acrossSeam.fromBufferAttribute(normals,end);
   normal.add(acrossSeam).normalize();
   normals.setXYZ(start,...normal);
   normals.setXYZ(end,...normal);
  }
 }
 if(accent)return paintedMesh(parent,geometry,material,accent.material,accent.blendAt);
 const mesh=new T.Mesh(geometry,material);
 parent.add(mesh);
 return mesh;
}

function eyes(head,{x,y,z,iris,width,height,tilt=0,gaze=0}){
 return sides.map(side=>{
  const eye=pivot(head,side*x,y,z);
  eye.rotation.set(0,side*.16,side*tilt);
  ellipsoid(eye,ivory,0,0,0,width,height,.027);
  const irisX=gaze-side*width*.13;
  small(eye,iris,irisX,-.002,.021,width*.66,height*.77,.015);
  small(eye,ink,irisX,-.001,.032,width*.37,height*.55,.009);
  small(eye,shine,irisX-.01,.013,.04,.011,.011,.004);
  small(eye,shine,irisX+.011,-.012,.04,.0045,.0045,.003);
  return {eye,side};
 });
}

function grin(parent,x,y,z,width,height,tilt=.08){
 const mouth=pivot(parent,x,y,z);
 mouth.rotation.z=tilt;
 ellipsoid(mouth,ink,0,0,0,width,height,.026);
 small(mouth,pink,.008,-height*.37,.023,width*.51,height*.36,.006);
 return mouth;
}

function flyingSquirrel(head,root){
 ellipsoid(head,fur,0,.013,-.019,.25,.222,.203);
 for(const side of sides){
  const ear=pivot(head,side*.172,.163,-.032);
  ear.rotation.set(-.16,side*.24,-side*.36);
  ellipsoid(ear,fur,0,.052,0,.077,.11,.058);
  ellipsoid(ear,mask,0,.06,.033,.057,.084,.031);
  ellipsoid(ear,pink,0,.067,.055,.039,.07,.011);
  ellipsoid(head,mask,side*.102,-.005,.137,.123,.103,.071);
  ellipsoid(head,mask,side*.082,-.089,.157,.105,.085,.076);
  const lens=ellipsoid(head,charcoal,side*.102,.018,.217,.087,.079,.055,glasses);
  lens.rotation.y=side*.14;
  small(head,charcoal,side*.179,.028,.171,.044,.01,.01).rotation.y=side*.63;
 }
 const pupils=eyes(head,{x:.102,y:.019,z:.196,iris:paw,width:.055,height:.06,gaze:.003});
 small(head,charcoal,0,.019,.217,.031,.012,.014).rotation.z=.1;
 const hair=ellipsoid(head,charcoal,0,.171,.055,.224,.09,.174);
 hair.rotation.z=.1;
 for(const [x,y,z,w,s] of [[-.117,.165,.136,.099,.32],[-.047,.153,.165,.104,.38],[.036,.146,.164,.109,.48]]){
  ellipsoid(head,charcoal,x,y,z,w,.047,.069).rotation.z=s;
 }
 ellipsoid(head,mask,0,-.081,.195,.059,.064,.06);
 small(head,paw,0,-.074,.249,.037,.024,.019);
 const mouth=grin(head,0,-.143,.213,.064,.039,.14);
 for(const side of sides){
  small(mouth,ivory,side*.014,.016,.023,.014,.016,.007);
  for(const [dx,dy] of [[.071,0],[.097,.011],[.09,-.015]]){
   small(head,paw,side*dx,-.1+dy,.233,.0055,.0055,.004);
  }
 }
 const tail=pivot(root,.02,.045,-.133);
 sweptShape(tail,fur,[[0,0,0],[.03,.018,-.14],[.065,.14,-.28],[.083,.305,-.31],
  [.056,.46,-.235],[-.015,.484,-.15]],[0,.065,.101,.117,.079,0],.9,{
   material:mask,
   blendAt:(x,y,z)=>T.MathUtils.smoothstep(-z+.55*y,.41,.46)*
    (1-T.MathUtils.smoothstep(Math.abs(x-.065),.052,.085))
  });
 return {pupils,mouth,tail};
}

function redGoat(head,root){
 ellipsoid(head,knit,0,.024,-.034,.248,.237,.21);
 ellipsoid(head,red,0,-.022,.098,.178,.204,.132);
 for(const side of sides){
  const x=value=>side*value;
  ellipsoid(head,darkRed,x(.13),-.048,.157,.068,.089,.071).rotation.z=side*.22;
  const ear=pivot(head,x(.214),.053,-.027);
  ear.rotation.set(-.28,-side*.14,side*1.02);
  ellipsoid(ear,knit,0,.038,0,.054,.098,.046);
  ellipsoid(ear,darkRed,0,.057,.023,.036,.068,.024);
  sweptShape(head,horn,[[x(.117),.145,-.065],[x(.175),.229,-.079],[x(.25),.252,-.08],
   [x(.325),.205,-.069],[x(.348),.134,-.046],[x(.315),.081,-.022]],
   [0,.068,.061,.049,.035,0]);
  ellipsoid(head,charcoal,x(.164),.068,.106,.047,.132,.076).rotation.z=side*.24;
  small(head,ink,x(.083),.082,.207,.069,.019,.025).rotation.z=side*.24;
 }
 const pupils=eyes(head,{x:.081,y:.028,z:.203,iris:amber,width:.047,height:.028,tilt:.18,gaze:.008});
 ellipsoid(head,red,0,-.028,.208,.044,.063,.061);
 ellipsoid(head,red,0,-.092,.179,.113,.061,.063);
 const mouth=grin(head,.012,-.126,.218,.086,.033,-.11);
 small(mouth,ivory,.003,.012,.024,.067,.011,.008);
 ellipsoid(head,darkRed,0,-.168,.146,.101,.065,.082);
 ellipsoid(head,charcoal,0,-.201,.17,.056,.059,.047);
 const tail=pivot(root,0,.014,-.15);
 sweptShape(tail,knit,[[0,0,0],[0,.014,-.064],[0,.081,-.11],[0,.147,-.095]],
  [0,.059,.043,0],1.15);
 return {pupils,mouth,tail};
}

function yellowDragon(head,root){
 const geometry=profile([
  [0,-.229],[.102,-.214],[.186,-.169],[.237,-.102],[.258,-.015],
  [.259,.081],[.223,.189],[.147,.27],[.067,.296],[0,.301]
 ],36,38);
 const positions=geometry.attributes.position;
 for(let i=0;i<positions.count;i++){
  const y=positions.getY(i), z=positions.getZ(i);
  const muzzle=Math.exp(-((y+.083)**2)/.014);
  positions.setZ(i,z*(z>0?.88+.25*muzzle:.88)+.019*muzzle);
 }
 geometry.computeVertexNormals();
 const normals=geometry.attributes.normal, normal=new T.Vector3(), seam=new T.Vector3();
 for(let j=1;j<38;j++){
  normal.fromBufferAttribute(normals,j);
  seam.fromBufferAttribute(normals,36*39+j);
  normal.add(seam).normalize();
  normals.setXYZ(j,...normal);
  normals.setXYZ(36*39+j,...normal);
 }
 for(let i=0;i<=36;i++){
  normals.setXYZ(i*39,0,-1,0);
  normals.setXYZ(i*39+38,0,1,0);
 }
 head.add(new T.Mesh(geometry,gold));
 const pupils=eyes(head,{x:.108,y:.041,z:.204,iris:green,width:.052,height:.075,tilt:-.08});
 for(const side of sides){
  small(head,orange,side*.061,-.05,.287,.014,.009,.006).rotation.z=side*.22;
  ellipsoid(head,blush,side*.175,-.077,.221,.042,.029,.012).rotation.y=side*.51;
  small(head,cream,side*.129,.132,.185,.037,.012,.012).rotation.z=-side*.24;
 }
 const mouth=grin(head,0,-.125,.269,.084,.047,.05);
 small(mouth,ivory,.041,.026,.019,.016,.017,.01).rotation.z=-.15;
 for(const [y,z,w,h] of [[.235,-.13,.037,.054],[.173,-.18,.041,.069],[.085,-.208,.044,.057]]){
  ellipsoid(head,orange,0,y,z,w,h,.052).rotation.x=-.46;
 }
 const tail=pivot(root,0,-.014,-.15);
 sweptShape(tail,gold,[[0,.021,0],[0,-.02,-.113],[0,-.044,-.259],
  [0,-.023,-.406],[0,.047,-.479]],[0,.117,.086,.048,0],1.1);
 for(const [y,z,s] of [[.07,-.147,.044],[.033,-.244,.038],[.026,-.326,.028]]){
  small(tail,orange,0,y,z,s*.65,s,s);
 }
 return {pupils,mouth,tail};
}

function hoodNeck(torso){
 ellipsoid(torso,trim,0,.449,.009,.147,.037,.105);
 ellipsoid(torso,knit,0,.428,-.125,.148,.114,.108).rotation.x=.29;
 const zipper=new T.Mesh(new T.BoxGeometry(.01,.255,.008),trim);
 zipper.position.set(0,.187,.161);
 zipper.rotation.x=-.12;
 torso.add(zipper);
 small(torso,trim,0,.307,.148,.018,.024,.011);
}

const specs={
 'faker-squirrel':{
  head:flyingSquirrel, skin:fur, belly:mask, form:[.249,.288,.259,.226,.169],
  shoulder:.217, arm:.199, leg:.191, waist:.43, headHeight:.569, depth:.74,
  armRadii:[.084,.078,.06], legRadii:[.104,.084,.066], hand:[.079,.072,.066], foot:[.103,.055,.129]
 },
 'theshy-goat':{
  head:redGoat, skin:knit, form:[.203,.243,.225,.26,.201],
  shoulder:.229, arm:.231, leg:.329, waist:.582, headHeight:.565, depth:.71,
  armRadii:[.09,.075,.063], legRadii:[.109,.083,.073], hand:[.077,.079,.067], foot:[.092,.054,.113]
 },
 'milk-dragon':{
  head:yellowDragon, skin:gold, belly:cream, form:[.247,.326,.325,.278,.193],
  shoulder:.245, arm:.165, leg:.136, waist:.342, headHeight:.6, depth:.84,
  armRadii:[.095,.085,.065], legRadii:[.102,.083,.068], hand:[.084,.073,.072], foot:[.112,.055,.126]
 }
};

function makeTorso(torso,spec){
 const [hips,bottom,belly,ribs,shoulders]=spec.form;
 const geometry=profile([
  [0,-.19],[hips*.7,-.165],[bottom,-.072],[belly,.077],[ribs,.238],
  [shoulders,.361],[.107,.465],[0,.51]
 ],40,32);
 const shell=spec.belly?paintedMesh(torso,geometry,spec.skin,spec.belly,(x,y,z)=>{
  const oval=(x/(belly*.68))**2+((y-.063)/.234)**2;
  return T.MathUtils.smoothstep(z,.025,.11)*(1-T.MathUtils.smoothstep(oval,.72,1.23));
 }):new T.Mesh(geometry,spec.skin);
 shell.scale.z=spec.depth;
 torso.add(shell);
}

function limb(parent,material,x,y,length,lowerLength,[top,middle,tip]){
 const span=length+lowerLength;
 const geometry=profile([
  [0,-span-.025],[tip*.76,-span-.012],[tip,-span*.89],[middle,-length],
  [top,-length*.31],[top*.88,.014],[top*.54,.047],[0,.064]
 ],20,24);
 const positions=geometry.attributes.position;
 const indices=new Uint16Array(positions.count*4);
 const weights=new Float32Array(positions.count*4);
 for(let i=0;i<positions.count;i++){
  const lower=T.MathUtils.smoothstep(-positions.getY(i),length-middle*.7,length+middle*.7);
  indices[i*4+1]=1;
  weights[i*4]=1-lower;
  weights[i*4+1]=lower;
 }
 geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
 geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));

 const mesh=new T.SkinnedMesh(geometry,material);
 const upper=new T.Bone(), lower=new T.Bone();
 lower.position.y=-length;
 upper.add(lower);
 mesh.add(upper);
 mesh.position.set(x,y,0);
 parent.add(mesh);
 mesh.bind(new T.Skeleton([upper,lower]));
 // Walk and raise can exceed the rest pose bounds.
 mesh.frustumCulled=false;
 return {upper,lower};
}

function makeFigure(parent,spec,style){
 const root=new T.Group();
 const torso=pivot(root,0,spec.waist,0);
 makeTorso(torso,spec);
 const head=pivot(torso,0,spec.headHeight,0);
 const expression=spec.head(head,root);
 const {x,y,z}=expression.mouth.position;
 const mouthOrigin=pivot(head,x,y,z+.031);
 const pursedMouth=small(mouthOrigin,ink,0,0,-.006,.022,.012,.019);
 pursedMouth.visible=false;
 expression.tail.position.y+=spec.waist;
 const goat=style==='theshy-goat', squirrel=style==='faker-squirrel';
 if(goat)hoodNeck(torso);
 const arms=[], legs=[];
 for(const side of sides){
  const {upper:shoulder,lower:elbow}=limb(torso,spec.skin,side*spec.shoulder,.245,
   spec.arm,spec.arm*.69,spec.armRadii);
  const grip=-spec.arm*.81;
  const handMaterial=goat?red:spec.skin;
  const palm=ellipsoid(elbow,handMaterial,0,grip,.021,...spec.hand);
  const thumb=small(elbow,handMaterial,-side*.045,grip+.027,.048,.037,.046,.039);
  thumb.rotation.z=-side*.37;
  if(goat){
   const cuff=ellipsoid(elbow,trim,0,grip+.065,0,.069,.025,.066);
   cuff.rotation.x=.12;
  }
  if(squirrel){
   const wing=ellipsoid(shoulder,membrane,-side*.051,-spec.arm*.47,-.042,.101,.154,.038);
   wing.rotation.z=side*.24;
  }
  arms.push({side,palm,thumb,shoulder,elbow,grip,handSkin:handMaterial,offset:side*spec.shoulder});

  const {upper:hip,lower:knee}=limb(root,spec.skin,side*spec.form[1]*.49,spec.waist-.114,
   spec.leg*.57,spec.leg*.63,spec.legRadii);
  const foot=pivot(knee,0,-spec.leg*.68,.018);
  ellipsoid(foot,goat?charcoal:spec.skin,0,0,.04,...spec.foot);
  if(goat){
   small(foot,trim,0,-.026,.04,.095,.028,.116);
  }else{
   const toeMaterial=squirrel?mask:gold;
   for(const toe of [-1,0,1]){
    small(foot,toeMaterial,toe*.047,-.014,.131-Math.abs(toe)*.015,.034,.035,.051);
    small(foot,squirrel?paw:cream,toe*.047,-.009,.172-Math.abs(toe)*.015,.012,.014,.016);
   }
  }
  hip.name=side<0?'hipL':'hipR';
  knee.name=side<0?'kneeL':'kneeR';
  legs.push({hip,knee,foot});
 }
 const smokeOrigin=new T.Vector3(0,spec.waist+.04,-spec.form[1]*spec.depth);
 parent.add(root);
 return {root,torso,head,arms,legs,spec,smokeOrigin,mouthOrigin,pursedMouth,...expression};
}

export function makeMascots(parent,reference){
 const models=new Map();
 let active;
 function select(style){
  if(active)active.root.visible=false;
  active=null;
  if(!Object.hasOwn(specs,style))return false;
  if(!models.has(style))models.set(style,makeFigure(parent,specs[style],style));
  active=models.get(style);
  active.root.visible=true;
  return true;
 }
 function anchors(){
  if(!active)return;
  const {shoulder,elbow:hand,grip,handSkin}=active.arms[1];
  return {shoulder,hand,grip,handSkin,mouth:active.mouthOrigin,smokeOrigin:active.smokeOrigin};
 }
 function pose(action,strength,time,standing,gait){
  if(!active)return;
  const {root,torso,head,arms,legs,tail,mouth,pupils,spec,pursedMouth}=active;
  const dance=action==='dance', gas=action==='gas', walk=action==='walk';
  const bounce=dance?(1+Math.sin(time*16))*.028*strength:0;
  const sitting=.605-spec.waist;
  const upright=.114+spec.leg*1.25+spec.foot[1]-spec.waist;
  root.position.y=T.MathUtils.lerp(sitting,upright,standing)-bounce+(gait?.rise||0);
  torso.rotation.copy(reference.torso.rotation);
  for(const [index,arm] of arms.entries()){
   arm.shoulder.rotation.copy(reference.arms[index].shoulder.rotation);
   arm.elbow.rotation.copy(reference.arms[index].elbow.rotation);
   poseGesture(arm,action==='upset'?strength:0);
  }
  for(const [index,leg] of legs.entries()){
   leg.hip.rotation.copy(reference.legs[index].hip.rotation);
   leg.knee.rotation.copy(reference.legs[index].knee.rotation);
   leg.foot.rotation.copy(reference.legs[index].ankle.rotation);
  }
  const swing=Math.sin(time*(dance?14:9))*strength;
  tail.rotation.y=swing*(walk?.23:.37);
  tail.rotation.x=-swing*.12;
  head.rotation.set((action==='nooo'?.24:0)*strength,dance?swing*.19:0,swing*.064);
  const smoking=action==='smoke'&&time>.44&&time<smokeCue+.68;
  mouth.visible=!smoking;
  pursedMouth.visible=smoking;
  pursedMouth.scale.y=.009+.01*T.MathUtils.smoothstep(time,smokeCue-.08,smokeCue+.14);
  mouth.scale.y=1+(gas?.34:Math.abs(swing)*.32)*strength;
  for(const {eye,side} of pupils){
   const wink=dance&&side<0?.82:gas?.38:smoking?.32:0;
   eye.scale.y=1-wink*strength;
  }
 }
 return {select,pose,anchors,head:()=>active?.head};
}
