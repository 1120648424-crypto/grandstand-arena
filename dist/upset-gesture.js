import * as T from './vendor/three.js';

// Avatar space: +X is the wearer's left, +Z points towards the other spectators.
// The upward left palm faces out. The right palm faces in, behind the left thumb.
const oval=new T.SphereGeometry(1,14,10);
const digit=new T.CapsuleGeometry(1,5,5,12);
export function gestureOffset(side){
 return new T.Vector3(.065*side,-.013*side,.024*side);
}
export function gestureHand(parent,skin,side){
 const hand=new T.Group();
 hand.name='upset-hand';
 parent.add(hand);
 function part(name,x,y,z,w,h,d,angle=0,geometry=oval){
  const mesh=new T.Mesh(geometry,skin);
  mesh.name=name;
  mesh.position.set(side*x,side*y,side*z);
  mesh.scale.set(w,h,d);
  mesh.rotation.z=angle;
  hand.add(mesh);
  return mesh;
 }
 part('palm',0,0,0,.063,.064,.032);
 part('index',-.038,.097,0,.015,.022,.016,-.02,digit);
 part('middle',-.007,.101,0,.0155,.023,.016,-.02,digit);
 // Curl the ring and little fingers back onto the palm.
 for(const i of [0,1]){
  const x=.023+i*.026,y=.056-i*.012;
  part('knuckle',x,y-.016,0,.016,.038,.018);
  part('fold',x,y,.014,.016,.017,.025).rotation.x=-.45;
  part('tip',x,y-.022,.031,.015,.029,.015,.08);
 }
 part('thenar',-.029,-.018,.019,.035,.036,.022);
 part('thumb',-.074,-.001,.018,.019,.014,.018,1.19,digit);
 return hand;
}

const down=new T.Vector3(0,-1,0);
export function poseGesture(arm,strength){
 const {elbow,shoulder,side,grip,handSkin,palm,thumb}=arm;
 if(!strength&&!arm.sign)return;
 const hand=arm.sign??=gestureHand(elbow,handSkin,side);
 hand.visible=strength>.12;
 palm.visible=thumb.visible=!hand.visible;
 if(!hand.visible)return;
 // Bend the elbows outwards while bringing both wrists together in front of the chest.
 const a=-elbow.position.y,b=-grip;
 const delta=gestureOffset(side);
 delta.x+=side*.05*(1-strength)-(arm.offset??shoulder.position.x);
 delta.y-=.055;
 delta.z+=Math.min(.33,(a+b)*.73);
 const length=Math.min(delta.length(),a+b-.002);
 delta.normalize();
 const along=(a*a-b*b+length*length)/(2*length);
 const joint=new T.Vector3(side,-1,0);
 joint.addScaledVector(delta,-joint.dot(delta)).normalize()
  .multiplyScalar(Math.sqrt(Math.max(0,a*a-along*along))).addScaledVector(delta,along);
 const upper=new T.Quaternion().setFromUnitVectors(down,joint.clone().normalize());
 const lower=delta.multiplyScalar(length).sub(joint).applyQuaternion(upper.clone().invert()).divide(shoulder.scale);
 shoulder.quaternion.slerp(upper,strength);
 elbow.quaternion.slerp(new T.Quaternion().setFromUnitVectors(down,lower.normalize()),strength);
 hand.position.set(0,grip,0);
 hand.quaternion.copy(shoulder.quaternion).multiply(elbow.quaternion).invert();
 hand.scale.set(1,.46+.54*strength,1);
}
