import {groundPoint,playBounds} from './throwables.mjs';
import {freeThrows} from './throw-effects.js';
import {mountWalkStick} from './walk-stick.js';
import {viewerRig} from './venue-self.js';
import {duoEffects} from './duo-effects.js';
import {angleBetween,turnTowards,easeVelocity} from './view-motion.mjs';
import {orangeCat} from './orange-cat.js';
import {createVenueGames} from './venue-games.js';
import {batchStaticMeshes} from './render-batching.js';
export {initJerseyPreview} from './supporter.js';
import * as T from './vendor/three.js';
import {CSS3DRenderer,CSS3DObject} from './vendor/css3d.js';
import {buildInterior} from './venue-interior.js';
import {ROOM_CAPACITIES, walkAisle, roomForCapacity, routeToSeat, walkwayHeight} from './venue-layout.mjs';
import {createVenuePlayers} from './venue-players.js';
import {DEFAULT_THEME, VENUE_THEMES} from './venue-themes.mjs';
import {buildThemeDecor, VENUE_FINISHES} from './venue-theme-decor.js';
export function initScene(stage,screenElement){
 let renderDirty=true, sceneVisible=false, wasAnimating=false;
 let frame, previousFrame=performance.now();
 let gameView=null;
 let cinemaMode=false, cinemaAnimation=null, cinemaRevision=0;
 const world=new T.Scene(), cssScene=new T.Scene(), cam=new T.PerspectiveCamera(53,1,.1,100);
 const gl=new T.WebGLRenderer({antialias:true,alpha:true}), css=new CSS3DRenderer();
 world.background=new T.Color();world.fog=new T.FogExp2();
 gl.setPixelRatio(Math.min(devicePixelRatio,1.6));
 for(const el of [gl.domElement,css.domElement]){Object.assign(el.style,{position:'absolute',inset:'0',overflow:'hidden'});stage.append(el)}
 css.domElement.style.pointerEvents='none';
 css.domElement.classList.add('arena-screen-layer');
 css.domElement.firstElementChild.classList.add('screen-viewport');
 const screenCamera=css.domElement.firstElementChild.firstElementChild;
 screenCamera.classList.add('screen-camera');
 // CSS3DRenderer normally moves this node on its first draw, reloading
 // an already connected iframe. Mount it once before any source is opened.
 screenCamera.append(screenElement);
 Object.assign(screenElement.style,{width:'960px',height:'540px',pointerEvents:'auto'});
 const panel=new CSS3DObject(screenElement);cssScene.add(panel);
 // Cut a depth-tested window through the canvas to the live player behind it.
 // Otherwise the CSS player paints over the basket from the stands.
 const screenWindow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
   color:0x000000,fog:false,transparent:true,opacity:0,blending:T.NoBlending,depthWrite:false,
 }));
 screenWindow.renderOrder=-1;
 world.add(screenWindow);
 world.add(cam);
 const ambient=new T.HemisphereLight(0xffffff,0xffffff,2.3);
 const sun=new T.DirectionalLight(0xffffff,2);sun.position.set(-5,10,-5);
 world.add(ambient,sun);
 const court=new T.Scene(),courtCam=cam.clone();
 court.background=new T.Color(0x101829);
 court.add(ambient.clone(),sun.clone());
 const miniGames=createVenueGames(court);
 const playBall=stage.querySelector("#playBall");playBall.hidden=true;
 const roomGroups=new Map(),roomStyles=new Map();
 function buildRoom(capacity){
   const room=roomForCapacity(capacity),group=new T.Group();
   world.add(group);roomGroups.set(capacity,group);
   const decorations=new Map();
   roomStyles.set(capacity,{applyFinish:buildInterior(group,room),decorations});
   for(const theme of Object.keys(VENUE_THEMES)){
     if(theme===DEFAULT_THEME)continue;
     const decor=new T.Group();
     buildThemeDecor(theme,room,decor);
     batchStaticMeshes(decor);
     decorations.set(theme,decor);
     group.add(decor);
   }
 }
 for(const capacity of ROOM_CAPACITIES)buildRoom(capacity);
 let activeTheme, activeRoom, activeSeats;
 function setVenue(theme, capacity) {
   if (activeTheme === theme && activeRoom?.capacity === capacity) return;
   renderDirty=true;
   const hadRoom = Boolean(activeRoom);
   activeTheme = theme;
   activeRoom = roomForCapacity(capacity);
   activeSeats = activeRoom.seats;

   stage.dataset.venueTheme = theme;
   stage.dataset.roomWidth=String(activeRoom.width);
   stage.dataset.roomDepth=String(activeRoom.depth);
   stage.dataset.screenWidth=String(activeRoom.screenWidth);
   for(const [roomCapacity,group] of roomGroups)group.visible=roomCapacity===capacity;
   const finish=VENUE_FINISHES[theme];
   const {applyFinish,decorations}=roomStyles.get(capacity);
   applyFinish(finish);
   for(const [decorTheme,group] of decorations)group.visible=decorTheme===theme;
   world.background.setHex(finish.backdrop);
   world.fog.color.setHex(finish.fog);
   world.fog.density=finish.fogDensity;
   ambient.color.setHex(finish.sky);
   ambient.groundColor.setHex(finish.ground);
   sun.color.setHex(finish.keyLight);
   screenWindow.position.set(0,activeRoom.screenHeight/2+1,activeRoom.screenZ+.055);
   screenWindow.scale.set(activeRoom.screenWidth,activeRoom.screenWidth*9/16,1);
   panel.scale.setScalar(activeRoom.screenWidth/960);
   panel.position.copy(screenWindow.position);
   if (hadRoom) reset();
 }
 setVenue(DEFAULT_THEME, ROOM_CAPACITIES[0]);

 function invalidate(){renderDirty=true;}
 window.addEventListener('supporter-art-ready',invalidate);
 const cat=orangeCat(true);
 world.add(cat.root);
 let catStart=-Infinity,catPose='',catOn=true,roster=[];
 let listening=false,catTurning=false,catSpeed=0,catPlaced=false;
 function placeCat(now,dt){
   cat.root.visible=catOn&&!gameView;
   if(!cat.root.visible){catTurning=catPlaced=false;return;}
   const z=activeSeats.at(-1).z+1.08;
   cat.root.position.set(activeRoom.sideAisleEdge+.14,walkwayHeight(z,activeSeats),z);
   cat.root.scale.setScalar(1.23);
   const origin=cat.root.position;
   const facing=listening?cam.position:{x:0,z:activeRoom.screenZ};
   const goal=Math.atan2(facing.x-origin.x,facing.z-origin.z);
   const turn=turnTowards(catPlaced&&!reducedMotion.matches?cat.root.rotation.y:goal,catSpeed,goal,dt);
   cat.root.rotation.y=turn.angle;
   catSpeed=turn.speed;catTurning=!turn.settled;catPlaced=true;
   const gaze=listening?'viewer':'screen';
   if(stage.dataset.catFacing!==gaze)stage.dataset.catFacing=gaze;
   cat.pose(catPose,Math.min(1,(now-catStart)/1600));
 }
 const roomPlayers = createVenuePlayers(world, stage, roomGroups);
 const self=viewerRig(world,stage);
 let selfId,viewCam=cam,tap;
 const duo=duoEffects(world,id=>id===selfId?self.ensure():roomPlayers.model(id),
  (id,type)=>id===selfId?self.react(type):roomPlayers.react(id,type));
 const canvas = gl.domElement;
 const throws=freeThrows(world,canvas,()=>viewCam,(ray,pointer)=>{
   if(!sceneVisible||gameView||cinemaMode||transition)return;
   return roomPlayers.aimPoint(pointer,viewCam)||
     groundPoint(ray.ray,playBounds(activeRoom,-2),activeSeats);
 },invalidate,(id,type)=>id===selfId?self.react(type):roomPlayers.react(id,type));
 const pressed = new Set();
 const particles = [];
 const ball = new T.SphereGeometry(1, 10, 8);
 const standingHeight = z => 1.8 + walkwayHeight(z,activeSeats);
 // Ease the eye across each tread without changing the walkable floor.
 function eyeHeight(z) {
   let y=1.8, previous=0;
   for(const seat of activeSeats){
     if(seat.height<=previous)continue;
     const edge=seat.z-.65;
     y+=(seat.height-previous)*T.MathUtils.smoothstep(z,edge-.49,edge+.49);
     previous=seat.height;
   }
   return y;
 }
 const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
 let yaw = 0, pitch = 0, entered = true, seatedSeat = null, transition = null, route = null, drag = null;
 let mouseLookEnabled = true;
 let movementBasis=0, followTarget=null, turnSpeed=0, forwardSpeed=0, sideSpeed=0;
 const padKeys=new Map();
 const stick=mountWalkStick(document.getElementById('walkTools'),
   ()=>sceneVisible&&entered&&!seatedSeat&&!route&&!transition&&!gameView&&!cinemaMode&&
     !document.querySelector('dialog[open],aside:not([hidden])'),
   beginMotion,()=>{
     if(!pressed.size&&!padKeys.size)forwardSpeed=sideSpeed=0;
   });

 function clearMotion(){
   pressed.clear();padKeys.clear();stick.reset();
   forwardSpeed=sideSpeed=turnSpeed=0;
   followTarget=null;
 }
 function beginMotion(){
   if(!pressed.size&&!padKeys.size&&!stick.active&&followTarget===null)movementBasis=yaw;
 }
 cam.rotation.order = 'YXZ';

 function look(horizontal, vertical) {
   followTarget=null;turnSpeed=0;
   renderDirty=true;
   yaw += horizontal;
   pitch = T.MathUtils.clamp(pitch + vertical, -1.15, 1.15);
 }

 function animateTo(destination, onComplete, target=new T.Vector3(0,activeRoom.screenHeight/2+1,activeRoom.screenZ)) {
   followTarget=null;
   const dx=target.x-destination.x,dz=target.z-destination.z;
   transition = {
     start: performance.now(), duration: reducedMotion.matches ? 80 : 380,
     from: cam.position.clone(), to: destination, fromYaw: yaw, fromPitch: pitch,
     yawDelta: angleBetween(yaw, Math.atan2(-dx, -dz)),
     toPitch: Math.atan2(target.y-destination.y,Math.hypot(dx,dz)), onComplete,
   };
 }

 function enter() {
   entered = true;
   canvas.focus({preventScroll: true});
 }

 async function setCinemaMode(enabled, animate=true) {
   if(enabled===cinemaMode&&!cinemaAnimation&&animate)return true;
   const attempt=++cinemaRevision;
   cinemaAnimation?.cancel();cinemaAnimation=null;
   cinemaMode=enabled;
   syncRendering();
   endDrag();clearMotion();
   if(!animate){
     document.body.classList.remove('seat-cinema','cinema-leaving');
     delete document.body.dataset.seatTransition;
     renderDirty=true;
     return true;
   }
   if(enabled)document.body.classList.add('seat-cinema');
   document.body.classList.toggle('cinema-leaving',!enabled);
   document.body.dataset.seatTransition=enabled?'entering':'leaving';
   cinemaAnimation=css.domElement.animate(enabled?[
     {opacity:0,transform:'scale(.94)'},{opacity:1,transform:'scale(1)'}
   ]:[{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.94)'}],
     {duration:reducedMotion.matches?0:420,easing:'cubic-bezier(.22,.7,.2,1)'});
   try{await cinemaAnimation.finished}catch{}
   if(attempt!==cinemaRevision)return false;
   cinemaAnimation=null;
   if(!enabled)document.body.classList.remove('seat-cinema');
   document.body.classList.remove('cinema-leaving');
   delete document.body.dataset.seatTransition;
   renderDirty=true;
   return true;
 }
 function leaveSeat() {
   const seat=seatedSeat;
   if(!seat||transition||cinemaAnimation)return false;
   seatedSeat=null;
   const finish=()=>{
     animateTo(new T.Vector3(seat.approachX,standingHeight(seat.approachZ),seat.approachZ));
     canvas.focus({preventScroll:true});
   };
   if(cinemaMode)void setCinemaMode(false).then(completed=>{if(completed)finish()});
   else finish();
   return true;
 }

 async function goToSeat(index) {
   const seat = activeSeats.find(candidate => candidate.index === index);
   if (!seat || transition || route || cinemaAnimation) return false;
   if (seat === seatedSeat) return Promise.resolve(true);

   clearMotion();
   const points = routeToSeat(seatedSeat?.approachX ?? cam.position.x,
     seatedSeat?.approachZ ?? cam.position.z, index, activeSeats, activeTheme);
   if (!points) return Promise.resolve(false);
   enter();
   if(seatedSeat){
     if(cinemaMode&&!(await setCinemaMode(false)))return false;
     if(!leaveSeat())return false;
   }
   canvas.focus({preventScroll: true});
   return new Promise(resolve => { route = {seat, points, resolve}; });
 }

 function stopWalking() {
   if (!route || transition) return;
   const stopped = route;
   route = null;
   stopped.resolve(false);
 }

 function reset() {
   throws.clear();
   self.reset();duo.clear();tap=null;
   listening=catPlaced=catTurning=false;catSpeed=0;
   gameView=null;miniGames.setInput(null);playBall.hidden=true;delete stage.dataset.activity;
   void setCinemaMode(false,false);
   renderDirty=true;
   clearMotion();movementBasis=0;
   const previousRoute = route;
   route = null;
   transition = null;
   seatedSeat = null;
   entered = true;
   endDrag();
   pressed.clear();
   for (const {obj} of particles) removeParticle(obj);
   particles.length = 0;
   cam.position.set(activeRoom.entrance.x, standingHeight(activeRoom.entrance.z), activeRoom.entrance.z);
   yaw = 0;
   pitch = Math.atan2(activeRoom.screenHeight/2+1 - cam.position.y, cam.position.z-activeRoom.screenZ);
   previousRoute?.resolve(false);
 }

 reset();
 canvas.tabIndex = -1;
 canvas.style.touchAction = 'none';
 function endDrag(event) {
   if(event&&drag&&event.pointerId!==drag.id)return;
   const active=drag;
   drag=null;
   if(active&&stage.hasPointerCapture(active.id))stage.releasePointerCapture(active.id);
   stage.classList.remove('is-looking');
   stage.style.cursor=mouseLookEnabled?'grab':'';
 }
 function edgeSpeed(value, minimum, maximum) {
   const zone=24;
   if(value<minimum+zone)return Math.min(1,(minimum+zone-value)/zone);
   if(value>maximum-zone)return -Math.min(1,(value-maximum+zone)/zone);
   return 0;
 }
 function updateDragEdge(event) {
   if(event.pointerType!=='mouse'){drag.edgeX=drag.edgeY=0;return;}
   drag.edgeX=edgeSpeed(event.clientX,drag.bounds.left,drag.bounds.right);
   drag.edgeY=edgeSpeed(event.clientY,drag.bounds.top,drag.bounds.bottom);
 }
 stage.addEventListener('pointerdown',e=>{
   tap=sceneVisible&&!gameView&&!cinemaMode&&!transition&&e.button===0&&
    !e.target.closest('button,input,a,video,iframe,select')?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;
 });
 stage.addEventListener('pointermove',e=>{
   if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>6)tap=null;
 });
 stage.addEventListener('pointercancel',()=>{tap=null;});
 stage.addEventListener('click',e=>{
   if(!tap||Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>6)return;
   tap=null;
   const rect=stage.getBoundingClientRect();
   const pointer=new T.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height);
   if(cat.root.visible){
    const ray=new T.Raycaster();
    ray.setFromCamera(pointer,viewCam);
    if(ray.intersectObject(cat.root,true).length){
     stage.dispatchEvent(new Event('orange-select'));return;
    }
   }
   const id=roomPlayers.pick(pointer,viewCam);
   if(id)stage.dispatchEvent(new CustomEvent('spectator-select',{detail:{id,x:e.clientX,y:e.clientY}}));
 });
 stage.onpointerdown = event => {
   if (!sceneVisible||gameView||cinemaMode||!mouseLookEnabled||event.button!==0||drag||transition||
       event.target.closest('button,a,input,select,textarea,video,iframe,[contenteditable]'))return;
   event.preventDefault();
   canvas.focus({preventScroll:true});
   drag={id:event.pointerId,x:event.clientX,y:event.clientY,bounds:stage.getBoundingClientRect(),edgeX:0,edgeY:0};
   updateDragEdge(event);
   stage.setPointerCapture(event.pointerId);
   stage.classList.add('is-looking');
   stage.style.cursor='grabbing';
 };
 function moveView(event) {
   if(drag?.id!==event.pointerId)return;
   look((drag.x-event.clientX)*.0035,(drag.y-event.clientY)*.0035);
   drag.x=event.clientX;drag.y=event.clientY;
   updateDragEdge(event);
 }
 function setMouseLook(enabled) {
   mouseLookEnabled=Boolean(enabled);
   clearMotion();movementBasis=yaw;
   endDrag();
 }
 stage.addEventListener('pointermove',moveView);
 stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=endDrag;
 function key(e){if(gameView||!sceneVisible||e.target.closest?.('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open],aside:not([hidden])'))return;
 const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){e.preventDefault();if(route&&!transition)stopWalking();beginMotion();pressed.add(k)}}
 function up(e){pressed.delete(e.key.toLowerCase())}function blur(){clearMotion();endDrag()}
 window.addEventListener('keydown',key);window.addEventListener('keyup',up);window.addEventListener('blur',blur);
 let stageHeight=0;
 const resize=new ResizeObserver(()=>{const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;stageHeight=h;gl.setSize(w,h);css.setSize(w,h);cam.aspect=w/h;cam.fov=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(53/2))*Math.max(1,1.25/cam.aspect)));cam.updateProjectionMatrix();renderDirty=true});resize.observe(stage);

 function walk(forward, side, distance, basis=yaw) {
   renderDirty=true;
   const dx = distance * (side * Math.cos(basis) - forward * Math.sin(basis));
   const dz = distance * (-forward * Math.cos(basis) - side * Math.sin(basis));
   const {x, z} = walkAisle(cam.position.x, cam.position.z, dx, dz, activeSeats, activeTheme);
   if(!mouseLookEnabled&&Math.hypot(x-cam.position.x,z-cam.position.z)>.00001){
     followTarget=Math.atan2(cam.position.x-x,cam.position.z-z);
   }
   cam.position.x = x;
   cam.position.z = z;
 }

 function pad(direction,down,cancel=false){
   if(!down){
     const key=padKeys.get(direction);
     if(!key)return;
     if(cancel||performance.now()>=key.until)padKeys.delete(direction);
     else key.held=false;
     return;
   }
   if(!entered||seatedSeat||transition||route||gameView||!sceneVisible)return;
   beginMotion();
   // Even a quick tap travels a short distance over several frames.
   padKeys.set(direction,{held:true,until:performance.now()+135});
 }
 function walkFrame(now,dt){
   for(const [name,key] of padKeys)if(!key.held&&now>=key.until)padKeys.delete(name);
   const held=(dir,key,arrow=dir)=>Number(padKeys.has(dir)||pressed.has(key)||pressed.has('arrow'+arrow));
   const forward=held('forward','w','up');
   const backward=held('back','s','down');
   const f=forward-backward+stick.forward;
   const s=held('right','d')-held('left','a')+stick.side;
   const length=Math.max(1,Math.hypot(f,s));
   if(stick.active&&!f&&!s)forwardSpeed=sideSpeed=0;
   forwardSpeed=mouseLookEnabled&&!f ? 0 : easeVelocity(forwardSpeed,f/length,dt);
   sideSpeed=mouseLookEnabled&&!s ? 0 : easeVelocity(sideSpeed,s/length,dt);
   if(forwardSpeed||sideSpeed)walk(forwardSpeed,sideSpeed,dt*4,mouseLookEnabled?yaw:movementBasis);
 }

 function state() {
   const {x, z} = gameView?.position??cam.position;
   return {entered, seatedSeat: seatedSeat?.label, destination: route?.seat.label, transitioning: Boolean(transition||cinemaAnimation), cameraTransition:transition?.kind==='game', x, z, bodyYaw:self.heading(), yaw:gameView?.yaw??yaw};
 }
 function removeParticle(obj) {
   obj.removeFromParent();
   obj.material.dispose();
 }

 function betelEffect(id,self){
   const anchor=self?cam:roomPlayers.model(id);
   if(!anchor?.visible)return;
   const obj=new T.Mesh(ball,new T.MeshBasicMaterial({color:0x87401d,depthWrite:false}));
   obj.position.set(self ? .06 : 0, self ? -.13 : 1.32, self ? -.54 : .15);
   obj.scale.set(.028,.019,.035);
   anchor.add(obj);
   if(!self)world.attach(obj);
   particles.push({obj,start:performance.now()});
 }

 function animateEffects(now, dt) {
   for (let index = particles.length - 1; index >= 0; index--) {
     const {obj, start} = particles[index];
     const elapsed = (now - start) / 1000;
     if (elapsed < 0) continue;
     if (elapsed > 1.55) {
       removeParticle(obj);
       particles.splice(index, 1);
       continue;
     }
     obj.position.z -= dt * .8;
     obj.position.y += dt * (.26 - 2.4 * elapsed);
   }
 }

 function followRoute(dt) {
   const point = route.points[0];
   if (!point) {
     const arrival = route;
     const {x, z, height} = arrival.seat;
     animateTo(new T.Vector3(x, height + 1.28, z - .08), () => {
       seatedSeat = arrival.seat;
       route = null;
       arrival.resolve(true);
     });
     return;
   }

   const dx = point.x - cam.position.x, dz = point.z - cam.position.z;
   const distance = Math.hypot(dx, dz);
   const fraction = distance ? Math.min(5.2 * dt / distance, 1) : 1;
   if (distance && !drag && !reducedMotion.matches) {
     yaw += angleBetween(yaw, Math.atan2(-dx, -dz)) * (1 - Math.exp(-6 * dt));
   }
   cam.position.x += dx * fraction;
   cam.position.z += dz * fraction;
   if (fraction === 1) route.points.shift();
 }

 function syncRendering(){
   const run=sceneVisible&&!document.hidden&&(!cinemaMode||gameView);
   if(!run){
     cancelAnimationFrame(frame);
     frame=undefined;
   }else if(frame===undefined){
     previousFrame=performance.now();
     frame=requestAnimationFrame(render);
   }
 }
 function render(now) {
   const dt = Math.max(0, Math.min((now - previousFrame) / 1000, .05));
   previousFrame = now;
   frame=undefined;
   if(!sceneVisible || document.hidden || (cinemaMode&&!gameView))return;
   frame=requestAnimationFrame(render);
   if(gameView){
     if(!renderDirty&&!miniGames.needsFrame(now))return;
     renderDirty=false;
     courtCam.aspect=cam.aspect;courtCam.fov=cam.fov;courtCam.updateProjectionMatrix();
     miniGames.animate(now,dt);
     gl.render(court,courtCam);
     miniGames.positionButton(playBall,courtCam,stageHeight);
     return;
   }
   const animating=Boolean(catTurning || now<catStart+1600 || transition || route || pressed.size || padKeys.size || stick.forward || stick.side || forwardSpeed || sideSpeed || particles.length ||
     throws.active() || duo.active() || self.busy(now) || roomPlayers.needsFrame(now) || drag?.edgeX || drag?.edgeY || followTarget!==null ||
     (!gameView&&entered&&!seatedSeat&&Math.abs(cam.position.y-eyeHeight(cam.position.z))>.001));
   if(!renderDirty&&!animating&&!wasAnimating)return;
   renderDirty=false;wasAnimating=animating;
   if (transition) {
     const active = transition;
     const progress = T.MathUtils.clamp((now - active.start) / active.duration, 0, 1);
     const smooth = progress * progress * (3 - 2 * progress);
     cam.position.copy(active.from).lerp(active.to, smooth);
     // Lift over the chair shells during seat changes and over the cage on entry.
     const lift=active.kind==='game'?1.15:.32;
     cam.position.y+=4*lift*smooth*(1-smooth);
     yaw = active.fromYaw + active.yawDelta * smooth;
     pitch = T.MathUtils.lerp(active.fromPitch, active.toPitch, smooth);
     if (progress === 1) {
       transition = null;
       active.onComplete?.();
     }
   } else if (entered && !seatedSeat && !gameView) {
     if (route) {
       followRoute(dt);
     } else {
       walkFrame(now,Math.min(dt,.033));
     }
     cam.position.y = T.MathUtils.lerp(cam.position.y,eyeHeight(cam.position.z),1-Math.exp(-14*dt));
   }
   if(!mouseLookEnabled&&followTarget!==null&&!transition&&!route){
     const turn=turnTowards(yaw,turnSpeed,followTarget,dt);
     yaw=turn.angle; turnSpeed=turn.speed;
     pitch=T.MathUtils.lerp(pitch,0,1-Math.exp(-6*dt));
     if(turn.settled&&Math.abs(pitch)<.001){pitch=0;followTarget=null;}
   }
   if(drag&&(drag.edgeX||drag.edgeY))look(drag.edgeX*dt*1.1,drag.edgeY*dt*.7);
   cam.rotation.set(pitch, yaw, 0, 'YXZ');
   duo.restoreFacing();
   viewCam=self.update(cam,activeRoom,yaw,pitch,!transition,now,dt,duo.active(),seatedSeat);
   roomPlayers.animate(now, dt, viewCam.position, Boolean(gameView), cam.position, yaw);
   duo.animate(now);
   throws.animate(now);
   animateEffects(now, dt);
   screenWindow.visible=!gameView;
   placeCat(now,dt);
   gl.render(world, viewCam);
   css.render(cssScene, viewCam);

 }
 syncRendering();

 return {
   away(id,value){roomPlayers.away(id,value);invalidate();},
   throws,enter, goToSeat, leaveSeat, stopWalking, state, pad, look, reset, setVenue, setMouseLook, setCinemaMode,
   syncGame(...args){if(gameView){miniGames.sync(...args);renderDirty=true;}},
   focusGame(kind){
     if(gameView)return;
     stopWalking();blur();
     gameView={position:cam.position.clone(),yaw};
     miniGames.setVenue(kind,ROOM_CAPACITIES[0]);
     miniGames.setInput({aim:0,power:0});
     const {camera,lookAt}=miniGames.view();
     courtCam.position.copy(camera);courtCam.lookAt(lookAt);
     stage.dataset.activity=kind;
     document.body.classList.remove('seat-cinema');
     renderDirty=true;syncRendering();
     canvas.focus({preventScroll:true});
   },
   aimAt(x){return miniGames.aimAt(x);},
   gameInput(input){miniGames.setInput(input);renderDirty=true;},
   exitGame(){
     if(!gameView)return;
     miniGames.setInput(null);gameView=null;
     playBall.hidden=true;delete stage.dataset.activity;
     document.body.classList.toggle('seat-cinema',cinemaMode);
     renderDirty=true;syncRendering();
   },
   cancelInput:blur,
   setVisible(visible){sceneVisible=visible;renderDirty=true;if(!visible)blur();syncRendering()},
   catFocus(value){listening=value;renderDirty=true;},
   catEnabled(value){catOn=value;renderDirty=true;},
   catAction(action){if(!reducedMotion.matches&&catOn){catStart=performance.now();catPose=action;renderDirty=true;}},
   setThirdPerson(value){self.set(value);renderDirty=true;},
   thirdPerson(){return self.active()&&!cinemaMode;},
   interact(kind,a,b){if(!cinemaMode&&!gameView){duo.play(kind,a,b);renderDirty=true;}},
   syncPlayers(...args){
     // Stagger real entrance coordinates so nearby avatars have distinct
     // positions on every client and in the room collision simulation.
     if(args[1]&&args[1]!==selfId&&!seatedSeat&&!route&&!transition&&
        Math.hypot(cam.position.x,cam.position.z-activeRoom.entrance.z)<.02){
       const n=args[0].findIndex(p=>p.id===args[1]);
       if(n>0){
        const column=[0,0,-1.85,1.85,-3.1,3.1][n%6];
        const z=activeRoom.entrance.z-(n%6===1?1.18:0)-Math.floor(n/6)*2.36;
        cam.position.set(column,standingHeight(z),z);
       }
     }
     roster=args[0];
     selfId=args[1];
     const ratio=Math.min(devicePixelRatio,roster.length>=6?1:roster.length>=4?1.25:1.6);
     if(gl.getPixelRatio()!==ratio)gl.setPixelRatio(ratio);
     self.appearance(roster.find(p=>p.id===selfId)?.appearance);roomPlayers.sync(...args,activeTheme);renderDirty=true},
   movePlayer(...args){roomPlayers.move(...args);renderDirty=true},
   react(type, id, local = false, onExhale) {
     renderDirty=true;
     if(type==='drink'){
       if(!gameView&&!cinemaMode&&(!local||self.active()))duo.play('喝酒',local?selfId:id);
       return;
     }
     if(type==='betel')betelEffect(id,local);
     if(!local)roomPlayers.react(id,type,onExhale);
     else if(self.active()&&!cinemaMode)self.react(type,onExhale);
   },
   dispose() {
     sceneVisible=false;
     cancelAnimationFrame(frame);
     reset();
     roomPlayers.sync([]);
     stick.dispose();
     window.removeEventListener('keydown', key);
     window.removeEventListener('keyup', up);
     window.removeEventListener('blur', blur);
     stage.onpointerdown = null;
     stage.onpointerup = stage.onpointercancel = stage.onlostpointercapture = null;
     stage.removeEventListener('pointermove', moveView);
     resize.disconnect();
     window.removeEventListener('supporter-art-ready',invalidate);
     gl.dispose();
     css.domElement.remove();
     canvas.remove();
   },
 };
}
