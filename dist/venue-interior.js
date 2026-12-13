import * as T from './vendor/three.js';
import {chair, rowFloorStart} from './venue-layout.mjs';

// One draw per geometry/finish type. Theme changes update only instance colours.
const unit = new T.BoxGeometry();
function cushion() {
  const path = new T.Shape();
  path.moveTo(-.5,-.48);
  path.lineTo(-.5,.34);
  path.lineTo(-.4,.5);
  path.lineTo(.4,.5);
  path.lineTo(.5,.34);
  path.lineTo(.5,-.48);
  path.closePath();
  const geo = new T.ExtrudeGeometry(path,{depth:.84,bevelThickness:.08,bevelSize:.036,bevelSegments:2});
  geo.center();
  geo.computeBoundingBox();
  const size = geo.boundingBox.getSize(new T.Vector3());
  return geo.scale(1/size.x,1/size.y,1/size.z);
}
const pad = cushion();

function numberPlates(group,seats) {
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=256;
  const ctx=canvas.getContext('2d');
  const points=[],uv=[],triangles=[];
  for(const [i,seat] of seats.entries()){
    const col=i%4, row=Math.floor(i/4);
    ctx.fillStyle='#121b28';ctx.fillRect(128*col,64*row,128,64);
    ctx.font='bold 45px monospace';ctx.textAlign='center';ctx.fillStyle='#f2f5fa';
    ctx.fillText(seat.label,128*col+64,64*row+48);
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      points.push(seat.x+(u-.5)*.32,seat.height+1.016+v*.16,seat.z+chair.back+.005);
      uv.push((col+u)/4,1-(row+1-v)/4);
    }
    const k=i*4;
    triangles.push(k,k+1,k+2,k,k+2,k+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(triangles);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  group.add(new T.Mesh(geo,new T.MeshBasicMaterial({map})));
}

// Baked falloff for contact shadows and light spill, shared across both halls.
function softPlane(additive) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'#ffffffff');
  gradient.addColorStop(.48,additive?'#ffffff62':'#ffffffaa');
  gradient.addColorStop(1,'#ffffff00');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,128,128);
  return new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,
    blending:additive?T.AdditiveBlending:T.NormalBlending,opacity:additive?.23:.6});
}
const plane=new T.PlaneGeometry(),shade=softPlane(false),spill=softPlane(true);

export function buildInterior(group,room) {
  const sets=new Map();
  const matte=new T.MeshStandardMaterial({roughness:.81}), light=new T.MeshBasicMaterial();
  function add(color,x,y,z,w,h,d,glow=false,geo=unit) {
    const key=geo===plane?(glow?'spill':'shade'):glow?'lit':geo===pad?'pad':'solid';
    if(!sets.has(key))sets.set(key,{geo,mat:geo===plane?(glow?spill:shade):(glow?light:matte),parts:[]});
    const object=new T.Object3D();
    object.position.set(x,y,z);object.scale.set(w,h,d);
    sets.get(key).parts.push({object,color});
    return object.rotation;
  }
  const {screenZ:front,screenWidth:sw,screenHeight:sh,maxZ:back,width,seats}=room;
  const half=width/2,mid=(front+back)/2,length=back-front,roof=sh+2.85;
  const graphite=0x161c2a,steel=0x45516a,shadow=0x0d121c;
  const rows=seats.filter((s,i)=>i===0||seats[i-1].row!==s.row);
  const last=rows.at(-1),floor=last.height;
  const beginning=rowFloorStart(rows[0].row,seats);
  add('floor',0,-.16,(front+beginning)/2,width,.32,beginning-front);
  add('wall',0,roof/2,front-.42,width,roof,.4);
  add(graphite,0,roof/2,back+.15,width,roof,.3);
  add(shadow,0,roof+.16,mid,width,.32,length+.5);
  // Frame and recessed LED surround. No strip crosses the video aperture.
  const center=sh/2+1, aperture=sw*9/16;
  add(graphite,0,center,front-.12,sw+.54,aperture+.54,.24);
  add(0x333e52,0,center,front+.01,sw+.16,aperture+.16,.03);
  add(shadow,0,center,front+.028,sw+.08,aperture+.08,.012);
  add(graphite,0,.47,front-.09,sw+.24,.94,.2);
  // Rear entrance. Keep the portal outside the navigable floor.
  add(shadow,0,floor+1.57,back-.02,3.06,3.14,.04);
  add(steel,0,floor+3.22,back-.06,3.36,.16,.12);
  add('rowMarker',0,floor+3.14,back-.126,2.75,.035,.018,true);
  for(const side of [-1,1]){
    const wallLight=side<0?'leftWallLight':'rightWallLight';
    const accent=side<0?'leftAisle':'rightAisle';
    const edge=side*(half-.22);
    add('wall',edge,roof/2,mid,.44,roof,length);
    add('pier',side*(half-.55),1.02,mid,.23,2.04,length);
    add(steel,side*(half-.67),2.05,mid,.12,.08,length);
    add(wallLight,side*(half-.73),2.053,mid,.012,.025,length,true);
    add(graphite,side*(half-.64),roof-.35,mid,.6,.72,length);
    add(wallLight,side*(half-1.08),roof-.27,mid,.08,.04,length-.3,true);
    add(steel,side*1.56,floor+1.57,back-.06,.16,3.14,.12);
    add(accent,side*1.48,floor+1.57,back-.122,.032,3.08,.016,true);
    for(let i=0;i<3;i++){
      const x=side*(sw/2+.36+i*.126);
      add(wallLight,x,center,front-.10,.056,aperture*(.83-.14*i),.08,true);
      add(graphite,x,center,front-.18,.098,aperture*(.83-.14*i)+.12,.12);
    }
    const bays=Math.round(length/2.55);
    for(let j=0;j<bays;j++){
      const z=front+(j+.5)*length/bays;
      const finish=j%2?'pier':'accentPier';
      add(finish,side*(half-.56),roof/2,z,.28,roof,.48);
      add(graphite,side*(half-.71),roof/2+.58,z,.04,roof-3.4,.34);
      if(j%2===0){
        const y=roof*.55+.32;
        add(graphite,side*(half-.74),y,z,.045,roof*.48,.21).x=-.24;
        add(wallLight,side*(half-.77),y,z,.028,roof*.46,.066,true).x=-.24;
        add(wallLight,side*(half-.797),y,z,1.36,roof*.69,1,true,plane).set(-.24,-side*Math.PI/2,0);
        add('pier',side*(half*.47),roof-.12,z,half*.94,.24,.32);
        add(wallLight,side*(half*.68),roof-.253,z,half*.28,.024,.075,true);
      }
      for(let i=0;i<4;i++)
        add(shadow,side*(half-.675),1.48+i*.085,z,.025,.048,.32);
    }
    // Split rails lead to the centre aisle; rear chevrons stay flush with the floor.
    for(let z=room.entrance.z-1.25;z>last.z+1.8;z-=1.65){
      add(accent,side*.124,floor+.011,z,.285,.012,.04,true).y=-side*.5;
    }
  }
  for(const [i,row] of rows.entries()){
    const start=rowFloorStart(row.row,seats);
    const end=rows[i+1]?rowFloorStart(rows[i+1].row,seats):back;
    const depth=end-start, z=(start+end)/2,y=row.height;
    add('tiers',0,(y-.26)/2,z,width,y+.26,depth);
    if(i) {
      add(graphite,0,y-.058,start-.009,width-1.45,.108,.018);
      add(steel,0,y-.012,start-.021,width-1.45,.024,.028);
    }
    for(const side of [-1,1]){
      const accent=side<0?'leftAisle':'rightAisle';
      const edge=room.sideAisleEdge;
      const rail=room.centerAisleHalfWidth;
      for(const x of [rail,edge]){
        add(graphite,side*x,y+.003,z,.094,.006,depth-.032);
        add(accent,side*x,y+.008,z,.032,.006,depth-.094,true);
      }
      add('rowMarker',side*(rail+.174),y+.009,row.approachZ,.19,.014,.056,true);
      add(graphite,side*(edge+.52),y+.006,row.approachZ,.74,.012,.14);
      for(let k=0;k<3;k++) add(accent,side*(edge+.32+k*.2),y+.015,row.approachZ,.156,.008,.043,true);
      add(graphite,side*(half-.724),y+.12,z,.116,.24,depth-.012);
      add(accent,side*(half-.786),y+.195,z,.012,.032,depth-.08,true);
      for(let k=0;k<Math.ceil(depth/2.2);k++){
        const stride=depth/Math.ceil(depth/2.2);
        add(accent,side*(half-.81),y+.006,start+stride*(k+.5),1.35,stride*1.45,1,true,plane).x=-Math.PI/2;
      }
      if(i) add(accent,side*(edge+.56),y-.074,start-.022,.92,.018,.01,true);
      for(let t=start+.02;t<end;t+=2.12){
        add(0x202630,side*(half+edge-.74)/2,y+.002,t,half-edge-.92,.004,.013);
      }
    }
  }
  for(const seat of seats){
    const part=(color,x,y,z,w,h,d,glow,geo)=>add(color,seat.x+x,seat.height+y,seat.z+z,w,h,d,glow,geo);
    const accent=seat.x<0?'leftAisle':'rightAisle';
    part(0x040711,0,.004,0,1.61,1.26,1,false,plane).x=-Math.PI/2;
    part(shadow,0,.014,0,.85,.028,.63);
    part(graphite,0,.195,0,.49,.34,.39);
    part(steel,0,.19,.2,.34,.205,.014);
    part(graphite,0,.34,-.023,1.01,.116,.64);
    part(0x35475c,0,chair.top-.06,-.09,.938,.12,.56,false,pad);
    part(0x202e42,0,.842,chair.back-.077,1.016,.984,.154,false,pad);
    part(0x3d5069,0,.842,.182,.914,.858,.116,false,pad);
    part(0x4b6079,0,1.172,.118,.724,.205,.088,false,pad);
    part(graphite,0,.826,chair.back+.001,.778,.209,.022,false,pad);
    for(const side of [-1,1]){
      part(0x29384d,side*.482,.474,-.02,.108,.315,.49);
      part(graphite,side*(chair.halfWidth-.058),.649,-.034,.116,.076,.59,false,pad);
      part(accent,side*.479,.613,-.334,.07,.017,.014,true);
      part(accent,side*.387,1.083,chair.back+.004,.028,.236,.012,true);
      part(steel,side*.32,.822,chair.back+.015,.023,.146,.01);
    }
    part(accent,0,.676,chair.back+.004,.534,.017,.012,true);
  }
  numberPlates(group,seats);
  const batches=[];
  for(const {geo,mat,parts} of sets.values()){
    const batch=new T.InstancedMesh(geo,mat,parts.length);
    parts.forEach(({object},i)=>{object.updateMatrix();batch.setMatrixAt(i,object.matrix)});
    batch.computeBoundingSphere();
    group.add(batch);batches.push({batch,parts});
  }
  return finish=>{
    for(const {batch,parts} of batches){
      parts.forEach(({color},i)=>batch.setColorAt(i,new T.Color(finish[color]??color)));
      batch.instanceColor.needsUpdate=true;
    }
  };
}
