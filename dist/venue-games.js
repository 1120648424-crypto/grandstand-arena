import {hoop,basketballPath} from './basketball.mjs';
import {basketRim,buildThemeDecor} from './venue-theme-decor.js';
import {ballDuration,sports,keeperX,combatants,moves} from './minigame-rules.mjs';
import * as T from './vendor/three.js';
import {supporter,setSupporterAction} from './supporter.js';
import {roomForCapacity,cage,courtCenter} from './venue-layout.mjs';
import {batchStaticMeshes} from './render-batching.js';

const mat=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.7,...extra});
const orange=mat('#ff8c47'),steel=mat('#697c8c'),white=mat('#f5f1e8'),ink=mat('#131d29');
const postGeometry=new T.CylinderGeometry(.035,.035,1.5,8);
function mesh(parent,geometry,material,x=0,y=0,z=0){const object=new T.Mesh(geometry,material);object.position.set(x,y,z);parent.add(object);return object;}
function bar(parent,a,b,radius,material){const delta=new T.Vector3().subVectors(b,a);const object=mesh(parent,new T.CylinderGeometry(radius,radius,delta.length(),8),material);object.position.copy(a).add(b).multiplyScalar(.5);object.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());return object;}
function label(){const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;const texture=new T.CanvasTexture(canvas);const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,depthTest:false}));sprite.scale.set(1.35,.34,1);return {sprite,canvas,texture,key:''};}
function soccerMaterial(){const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#fafafa';ctx.fillRect(0,0,512,256);ctx.fillStyle='#16202b';for(let row=0;row<4;row++)for(let col=0;col<8;col++){const x=col*74+(row%2)*36,y=row*78;ctx.beginPath();for(let i=0;i<6;i++){const a=i*Math.PI/3;ctx.lineTo(x+22*Math.cos(a),y+22*Math.sin(a));}ctx.closePath();ctx.fill();}return mat('#fff',{map:new T.CanvasTexture(c)});}

export function createVenueGames(world){
 const cache=new Map();let active,theme,game,selfId,receivedAt=0,until=0,input;
 const marker=document.getElementById('shotTarget');
 const aimSpot=document.getElementById('aimSpot');
 function setVenue(nextTheme,capacity){
  theme=nextTheme;game=null;input=null;until=0;
  for(const group of cache.values())group.root.visible=false;
  const key=theme+':'+capacity;
  if(!cache.has(key)){
   const room=roomForCapacity(capacity),root=new T.Group();
   const z=courtCenter(room);
   root.position.z=z;world.add(root);
   const group={root,z,fighters:new Map()};
   // Each activity has its own floor and walls. No equipment is attached to the cinema.
   const hall=new T.Group();
   hall.position.z=-z;root.add(hall);
   buildThemeDecor(theme,room,hall,true);
   const floor=mat(theme==='basketball'?0xa26142:theme==='football'?0x255b41:0x293244);
   mesh(root,new T.BoxGeometry(40,.15,40),floor,0,-.098,0);
   const accent=new T.MeshBasicMaterial({color:theme==='football'?0x67ffc8:theme==='esports'?0x7a9aff:0xff9156});
   const wall=mat(0x202c40),pillar=mat(0x354660);
   const backdrop=new T.Group();root.add(backdrop);
   const center=theme==='basketball'?basketRim(room):new T.Vector3(0,0,theme==='football'?room.screenZ:z);
   backdrop.position.set(center.x,0,center.z-z);
   if(theme==='basketball')backdrop.rotation.y=hoop.yaw;
   if(theme==='basketball'){
    mesh(backdrop,new T.BoxGeometry(.18,2.98,.18),steel,0,1.49,-1.74);
    mesh(backdrop,new T.BoxGeometry(.45,.16,.5),ink,0,.08,-1.74);
   }
   const rear=theme==='esports'?-4.8:theme==='basketball'?-2.3:-1.25;
   mesh(backdrop,new T.BoxGeometry(44,10,.2),wall,0,4.9,rear);
   for(let k=-10;k<=10;k++){
    const x=k*2;
    mesh(backdrop,new T.BoxGeometry(.18,8,.2),pillar,x,4,rear+.17);
    mesh(backdrop,new T.BoxGeometry(.04,2.4,.03),accent,x,2.35,rear+.28);
    mesh(backdrop,new T.BoxGeometry(1.6,.055,.06),accent,x+1,.23,rear+.15);
    mesh(backdrop,new T.BoxGeometry(1.84,.18,.09),steel,x+1,4.14,rear+.14);
   }
   if(theme==='esports'){
    mesh(root,new T.CylinderGeometry(cage.deck,cage.deck,.075,8),ink,0,.0625);
    mesh(root,new T.CylinderGeometry(cage.deck,cage.deck,.025,8),orange,0,.0125);
    const lattice=[];
    const cap=new T.CylinderGeometry(.074,.074,.115,8);
    const padding=new T.CylinderGeometry(.064,.064,1.36,8);
    const band=new T.RingGeometry(1.84,1.87,8);
    mesh(root,band,orange,0,.105).rotation.x=-Math.PI/2;
    for(let i=0;i<8;i++){
     const a=i*Math.PI/4,b=(i+1)*Math.PI/4;
     const x=cage.fence*Math.cos(a),z=cage.fence*Math.sin(a);
     const nx=cage.fence*Math.cos(b),nz=cage.fence*Math.sin(b);
     mesh(root,postGeometry,steel,x,.84,z);
     mesh(root,padding,ink,x,.84,z);
     for(const y of [.155,cage.height])mesh(root,cap,i%2?steel:orange,x,y,z);
     for(const y of [.16,cage.height])bar(root,new T.Vector3(x,y,z),new T.Vector3(nx,y,nz),.032,steel);
     // Diamond weave, without triangulation diagonals or opaque faces.
     const point=(u,v)=>[x+(nx-x)*u,.16+(cage.height-.16)*v,z+(nz-z)*u];
     for(let j=0;j<12;j++)for(let k=0;k<10;k++){
       lattice.push(...point(j/12,k/10),...point((j+1)/12,(k+1)/10),
                    ...point(j/12,(k+1)/10),...point((j+1)/12,k/10));
     }
    }
    const net=new T.BufferGeometry();
    net.setAttribute('position',new T.Float32BufferAttribute(lattice,3));
    root.add(new T.LineSegments(net,new T.LineBasicMaterial({color:0xa7bac9,transparent:true,opacity:.18,depthWrite:false})));
    const c=document.createElement('canvas');c.width=512;c.height=128;const ctx=c.getContext('2d');ctx.fillStyle='#ff9d60';ctx.font='900 54px sans-serif';ctx.textAlign='center';ctx.fillText('GRANDSTAND',256,58);ctx.font='700 25px sans-serif';ctx.fillText('FIGHT CLUB',256,100);
    const emblem=mesh(root,new T.PlaneGeometry(2.1,.53),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true}),0,.12,0);emblem.rotation.x=-Math.PI/2;
   }else{
    const soccer=theme==='football';
    const target=soccer?new T.Vector3(0,.38,room.screenZ+.41):basketRim(room);
    const direction=soccer?new T.Vector3(0,0,1):new T.Vector3(Math.sin(hoop.yaw),0,Math.cos(hoop.yaw));
    const start=target.clone().addScaledVector(direction,soccer?3.25:hoop.launch);
    start.y=soccer?.25:hoop.ball+hoop.seam+.014;
    const camera=target.clone().addScaledVector(direction,soccer?6.65:8.1);
    camera.y=soccer?1.8:1.38;
    const lookAt=target.clone();
    lookAt.y=soccer?.16:.32;
    group.view={camera,lookAt};
    // Ball coordinates are local to the court. Camera coordinates are world space.
    target.z-=z;start.z-=z;
    const ball=mesh(root,new T.SphereGeometry(soccer?.24:hoop.ball,28,20),soccer?soccerMaterial():mat('#ed7c28'));
    if(!soccer)for(const rotation of [[0,0,0],[Math.PI/2,0,0],[0,Math.PI/2,0]]){
     const seam=mesh(ball,new T.TorusGeometry(hoop.ball+.001,hoop.seam-.001,6,40),ink);seam.rotation.set(...rotation);
    }
    ball.traverse(object=>object.userData.gameDynamic=true);
    ball.position.copy(start);
    if(soccer){
     const goalie=new T.Group();root.add(goalie);
     const kit=mat('#ffd439'),glove=mat('#aafff5');
     mesh(goalie,new T.BoxGeometry(.27,.31,.16),kit,0,.42);
     mesh(goalie,new T.BoxGeometry(.272,.11,.17),ink,0,.28);
     mesh(goalie,new T.BoxGeometry(.192,.026,.014),ink,0,.491,.083);
     mesh(goalie,new T.BoxGeometry(.045,.101,.014),white,0,.411,.083);
     mesh(goalie,new T.SphereGeometry(.115,16,12),mat('#ae6242'),0,.68);
     mesh(goalie,new T.SphereGeometry(.119,16,8,0,Math.PI*2,0,1.16),ink,0,.69);
     for(const dir of [-1,1]){
      mesh(goalie,new T.BoxGeometry(.122,.074,.191),ink,dir*.18,.047,.064);
      mesh(goalie,new T.SphereGeometry(.014,8,6),ink,dir*.043,.682,.105);
      bar(goalie,new T.Vector3(dir*.08,.31,0),new T.Vector3(dir*.18,.076,.02),.066,ink);
      bar(goalie,new T.Vector3(dir*.1,.51,0),new T.Vector3(dir*.36,.45,.015),.055,kit);
      mesh(goalie,new T.SphereGeometry(.076,10,8),glove,dir*.38,.45,.015);
     }
     goalie.traverse(o=>o.userData.gameDynamic=true);
     group.goalie=goalie;
    }
    const shadow=mesh(root,new T.CircleGeometry(.24,28),new T.MeshBasicMaterial({color:0x080b17,transparent:true,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;
    group.play={path:{},ball,shadow,start,target,direction,side:new T.Vector3(direction.z,0,-direction.x),end:target.clone()};
   }
   batchStaticMeshes(root,object=>!object.userData.gameDynamic);
   cache.set(key,group);
  }
  active=cache.get(key);active.root.visible=true;
  if(active.play)active.play.ball.position.copy(active.play.start);
  // A reused room must not retain fighters from a previous visit.
  for(const fighter of active.fighters.values()){fighter.model.removeFromParent();fighter.tag.sprite.removeFromParent();}
  active.fighters.clear();
 }
 function sync(state,roster,id){
  if(!active)return;
  game=state;selfId=id;receivedAt=performance.now();
  const moving=state?.fighters.length||Object.values(state?.balls||{}).some(shot=>state.serverTime-shot.at<ballDuration);
  until=moving?receivedAt+3100:0;
  const rosterFighters=state?combatants(state):[];
  const ids=new Set(rosterFighters.map(f=>f.id));
  for(const [id,actor] of active.fighters){if(!ids.has(id)){actor.model.removeFromParent();actor.tag.sprite.removeFromParent();active.fighters.delete(id);}}
  for(const fighter of rosterFighters){
   let actor=active.fighters.get(fighter.id);
   const member=roster.find(p=>p.id===fighter.id);
   if(!actor){const model=supporter(fighter.slot);model.scale.setScalar(.95);active.root.add(model);const tag=label();active.root.add(tag.sprite);actor={model,tag};active.fighters.set(fighter.id,actor);setSupporterAction(model,'stand');}
   const kit=member?.appearance||{jersey:fighter.id===selfId?'#fc7936':'#2375d9'};
   const appearance=JSON.stringify(kit);
   if(actor.appearance!==appearance){actor.appearance=appearance;actor.model.userData.setAppearance({...kit,jerseyColor:kit.jersey});}
   const text=(fighter.id===selfId?'你':fighter.name)+' '+fighter.hp+' HP · '+fighter.score+' KO';
   if(actor.tag.key!==text){actor.tag.key=text;const ctx=actor.tag.canvas.getContext('2d');ctx.clearRect(0,0,256,64);ctx.fillStyle='#09121de8';ctx.fillRect(0,0,256,64);ctx.fillStyle=fighter.id===selfId?'#ffb071':'#e4f0f8';ctx.font='bold 19px sans-serif';ctx.textAlign='center';ctx.fillText(text,128,26);ctx.fillStyle='#334354';ctx.fillRect(12,42,232,9);ctx.fillStyle=fighter.hp>30?'#67d5a1':'#ff7777';ctx.fillRect(12,42,232*fighter.hp/100,9);actor.tag.texture.needsUpdate=true;}
  }
 }
 function animateFight(time){
  const roster=combatants(game);
  const impact=game.impact;
  for(const [index,p] of roster.entries()){
   const actor=active.fighters.get(p.id);
   if(!actor)continue;
   const angle=roster.length===2?(index===0?-1:1)*Math.PI/2:p.slot*Math.PI/2-Math.PI/2;
   const move=moves[p.move],elapsed=time-p.last;
   const swing=move&&p.move!=='dodge'?Math.max(0,1-Math.abs(time-p.contactAt)/155):0;
   const wind=p.attack?.type==='heavy'?Math.sin(Math.PI*T.MathUtils.clamp(elapsed/(p.attack.at-p.last),0,1)):0;
   const slip=p.move==='dodge'?Math.sin(Math.PI*T.MathUtils.clamp(elapsed/Math.max(455,p.dodgeUntil-p.last),0,1)):0;
   const hit=impact?.target===p.id&&!impact.dodged?Math.max(0,1-(time-impact.at)/300):0;
   const radius=(roster.length===2?.59:.84)+slip*.24+hit*.19-swing*.14+wind*.08;
   const x=Math.sin(angle)*radius,z=Math.cos(angle)*radius;
   const model=actor.model;
   const down=p.hp===0?T.MathUtils.clamp((time-p.koAt)/335,0,1):0;
   const offset=T.MathUtils.lerp(radius,.24,down);
   model.position.set(Math.sin(angle)*offset,.108+down*.29,Math.cos(angle)*offset+slip*.16);
   const targetId=p.attack?.target||(swing&&impact?.actor===p.id?impact.target:null);
   const target=active.fighters.get(targetId)?.model.position;
   model.rotation.order='YXZ';
   model.rotation.y=target&&!down?Math.atan2(target.x-x,target.z-z):Math.atan2(-x,-z);
   model.rotation.x=-down*Math.PI/2;
   model.userData.animate(performance.now());
   model.userData.fightPose(swing,p.move==='heavy',slip,hit,wind);
   const labelX=roster.length>2&&p.slot%2?Math.cos(angle)*.72:Math.sin(angle)*1.02;
   actor.tag.sprite.position.set(labelX,1.92-down*.92,z);
   actor.tag.sprite.material.color.set(p.attack?.type==='heavy'?0xff8c65:0xffffff);
  }
 }
 function animate(now){
  if(!active||!game)return;
  const time=game.serverTime+(now-receivedAt);
  if(!active.play){animateFight(time);return;}
  const {ball,start,target,end,side,direction,shadow}=active.play;
  const shot=game.balls[theme],sport=sports[theme];
  const elapsed=shot?time-shot.at:Infinity;
  const soccer=theme==='football',inFlight=elapsed>=0&&elapsed<ballDuration;
  if(soccer){
   const goalie=active.goalie;
   const dive=inFlight?Math.sin(Math.PI*T.MathUtils.clamp((elapsed-160)/1040,0,1)):0;
   const dx=shot?shot.aim*.0165-shot.keeper:0;
   const saved=shot?.result==='saved';
   const reach=saved?dx*.65:-Math.sign(dx)*Math.max(0,1.05-Math.abs(dx));
   const blend=inFlight?T.MathUtils.clamp((elapsed-1200)/700,0,1):1;
   // Idle stands render only on demand. Don't jump the keeper when a chat or a camera move redraws the scene.
   const home=input?keeperX(time):0;
   const stop=inFlight?T.MathUtils.clamp(shot.keeper+reach*dive,-1.61,1.61):home;
   goalie.position.set(T.MathUtils.lerp(stop,home,blend),.12*dive,target.z+.67);
   goalie.rotation.z=-Math.sign(dx)*dive*.5;
  }
  if(!inFlight){
   ball.position.copy(start);
   if(!soccer&&input)ball.position.y+=input.power*.0105;
  }else if(!soccer){
   const path=basketballPath(active.play.path,shot,elapsed,sport.flight,ballDuration);
   ball.position.copy(target).addScaledVector(direction,path.forward).addScaledVector(side,path.side);
   ball.position.y=path.y;
  }else{
   end.copy(target);
   end.x=shot.aim*.0165;
   if(shot.result==='late'){end.y=1.33;end.z+=.58;end.x+=Math.sign(shot.aim)*.55;}
   if(['early','left','right'].includes(shot.result))end.addScaledVector(direction,1.22);
   if(shot.result==='saved')end.z+=1.04;
   if(elapsed<sport.flight){
    const p=elapsed/sport.flight;
    ball.position.lerpVectors(start,end,p);
    ball.position.y+=4*p*(1-p)*.26*(.65+shot.power/200);
   }else{
    const p=(elapsed-sport.flight)/(ballDuration-sport.flight);
    const fall=Math.min(1,p/.24);
    ball.position.lerpVectors(end,start,p);
    ball.position.y=start.y+(end.y-start.y)*(1-fall*fall)+Math.abs(Math.sin(p*Math.PI*2))*(1-p)*.22;
   }
  }
  if(inFlight){ball.rotation.x=elapsed*.009;ball.rotation.z=elapsed*.003;}
  shadow.position.set(ball.position.x,.022,ball.position.z);
  shadow.material.opacity=.36/(1+ball.position.y*.8);
  shadow.scale.setScalar(.85+ball.position.y*.14);
 }
 const projected=new T.Vector3();
 let aimScale=0;
 function positionButton(button,camera,height){
  const play=active?.play;
  marker.hidden=aimSpot.hidden=!input||!play||input.busy;
  if(!aimSpot.hidden){
   const football=theme==='football',target=input.target||0;
   // In crosswind the sight shows where the ball will land after drift.
   const project=(node,offset)=>{
    projected.copy(play.target).addScaledVector(play.side,offset);
    projected.z+=active.z;
    projected.project(camera);
    node.style.left=(projected.x+1)*50+'%';
    node.style.top=(1-projected.y)*50+'%';
   };
   project(marker,football?target*.0165:0);
   const center=projected.x;
   const step=football?.0165:.012;
   const offset=input.aim-target;
   project(aimSpot,(football?input.aim:offset)*step);
   // Project one horizontal unit at hoop/goal depth. Use the same mapping for
   // taps and the tolerance circle even when the camera FOV changes on mobile.
   if(Math.abs(offset)>.001)aimScale=(projected.x-center)/offset;
   else{
    projected.copy(play.target).addScaledVector(play.side,step);
    projected.z+=active.z;projected.project(camera);
    aimScale=projected.x;
   }
   const radius=Math.max(9,Math.min(70,Math.abs(aimScale)*height*camera.aspect*(input.tolerance||20)/2));
   marker.style.width=marker.style.height=radius*2+'px';
  }
  button.hidden=!play||!game;
  if(button.hidden)return;
  // The basketball lifts during a two-tap shot. Keep the initial tap and
  // the moving ball inside one stationary target for the release.
  const tapping=theme==='basketball'&&input?.tapping;
  button.toggleAttribute('data-tap-range',!!tapping);
  if(tapping){
   projected.copy(play.start);
   projected.z+=active.z;
  }else play.ball.getWorldPosition(projected);
  projected.applyMatrix4(camera.matrixWorldInverse);
  const distance=-projected.z;
  projected.applyMatrix4(camera.projectionMatrix);
  button.hidden=distance<=0||Math.abs(projected.x)>1||Math.abs(projected.y)>1||projected.z>1;
  if(button.hidden)return;
  const size=Math.min(128,Math.max(36,play.ball.geometry.parameters.radius*camera.projectionMatrix.elements[5]*height/distance+6));
  const x=(projected.x+1)*50,base=(1-projected.y)*.5;
  let rise=0;
  if(tapping){
   projected.copy(play.start);projected.z+=active.z;projected.y+=1.05;
   projected.project(camera);
   rise=base-(1-projected.y)*.5;
  }
  button.style.width=size+'px';
  button.style.height=(size+rise*height)+'px';
  button.style.left=x+'%';
  button.style.top=(base-rise/2)*100+'%';
  button.setAttribute('aria-label',theme==='football'?'点击足球射门':'点击篮球投篮');
 }
 return {aimAt(x){
  if(!input||Math.abs(aimScale)<.00001)return null;
  return x/aimScale+(theme==='football'?0:input.target||0);
 },setVenue,sync,animate,setInput(value){input=value;},needsFrame:now=>now<until||!!(input&&active?.goalie),positionButton,view:()=>active.view??{camera:new T.Vector3(0,2.7,active.z+4.05),lookAt:new T.Vector3(0,.97,active.z)}};
}
