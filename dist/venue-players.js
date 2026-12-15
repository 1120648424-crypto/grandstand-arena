import {bodyPoint} from './throwables.mjs';
import {batchSpectators} from './render-batching.js';
import * as T from './vendor/three.js';
import {angleBetween} from './view-motion.mjs';
import {setSupporterAction, supporter,advanceGait} from './supporter.js';
import {roomForCapacity, walkwayHeight, movePlayer, isWalkable, chair} from './venue-layout.mjs';

export function createVenuePlayers(world, stage, roomGroups) {
  const players = new Map();
  const clearBatches=batchSpectators(world,players);
  let theme;
  const fighting=new Set(),awayIds=new Set();

  function updateVisibleCount() {
    stage.dataset.visiblePlayers = [...players.values()].filter(player => player.model.visible).length;
  }

  function sampleMotion(player, now, out) {
    const {start,duration,from}=player.motion;
    const t=T.MathUtils.clamp((now-start)/duration,0,1);
    out.lerpVectors(from,player.target,t);
    return t;
  }

  function place(player, position) {
    const seat = player.seat;
    player.placed=!!(seat||position);
    if (!player.placed) {
      player.model.visible = false;
      return;
    }

    const {x, z} = seat ?? position;
    const height = seat ? seat.height + chair.top - .38 : walkwayHeight(z, player.room.seats);
    const from=player.logical;
    const now=performance.now();
    const moved=player.target.x!==x||player.target.z!==z;
    // Rebase at packet arrival, even when two packets arrive between paints.
    if(moved&&player.motion)sampleMotion(player,now,player.motion.from);
    player.target.set(x, height, seat ? z - .22 : z);
    player.heading=seat ? Math.PI : Math.PI + position.yaw;
    if(!player.initialized||seat||player.wasSeated)player.model.rotation.y=player.heading;
    player.model.userData.onFloor=!seat;
    // A snapshot may skip a corner, or arrive just after standing up. Never
    // interpolate straight through a chair, cage or other fixed structure.
    let snap=!player.initialized || seat || player.wasSeated || from.distanceToSquared(player.target)>12;
    if(!snap){
      const check=movePlayer(from.x,from.z,x-from.x,z-from.z,player.room.seats,theme);
      snap=Math.hypot(check.x-x,check.z-z)>.001;
    }
    if(snap){
      from.copy(player.target);player.model.position.copy(from);player.offset.set(0,0,0);player.motion=null;player.travelYaw=null;
      player.model.userData.gait=null;
    }else if(moved){
      // Smooth the 10 Hz network samples, allowing a short buffer for jitter.
      const gap=now-(player.lastAt??now);
      const duration=T.MathUtils.clamp(gap,80,140);
      player.motion={start:now,duration,from:player.motion?.from??from.clone()};
    }
    if(moved)player.lastAt=now;
    player.initialized=true;player.wasSeated=Boolean(seat);
    player.model.visible = true;
  }

  function sync(roster, selfId, capacity, nextTheme) {
    theme=nextTheme;
    const room = roomForCapacity(capacity);
    const group = roomGroups.get(capacity);
    const active = new Set();
    for(const id of awayIds)if(!roster.some(p=>p.id===id))awayIds.delete(id);
    for (const member of roster) {
      if (member.id === selfId || !member.appearance) continue;
      active.add(member.id);
      let player = players.get(member.id);
      if (!player) {
        const model = supporter(0);
        model.name = `viewer-${member.id}`;
        model.visible = false;
        group.add(model);
        player = {model, logical:new T.Vector3(),offset:new T.Vector3(), target: new T.Vector3(), actionUntil: 0, room};
        players.set(member.id, player);
      }
      if (player.room !== room) {
        group.add(player.model);
        player.room = room;
      }
      const appearanceKey=JSON.stringify(member.appearance);
      if(player.appearanceKey!==appearanceKey){
        player.appearanceKey=appearanceKey;
        player.model.userData.setAppearance({...member.appearance,jerseyColor:member.appearance.jerseyColor ?? member.appearance.jersey});
      }
      player.dirty=true;
      player.seat = member.seated ? room.seats.find(seat => seat.label === member.seatId) : undefined;
      place(player, member.position);
    }

    for (const [id, player] of players) {
      if (active.has(id)) continue;
      player.model.removeFromParent();
      player.model.traverse(object => object.material?.dispose());
      players.delete(id);
    }
    if(!players.size)clearBatches();
    updateVisibleCount();
  }

  function move(id, position) {
    const player = players.get(id);
    if (!player || player.seat) return;
    const wasVisible = player.model.visible;
    place(player, position);
    if (player.model.visible !== wasVisible) updateVisibleCount();
  }

  function setFighters(roster) {
    fighting.clear();
    for(const fighter of roster??[])fighting.add(fighter.id);
  }

  // Keep the interpolation, gait and reserved seat in room coordinates.
  // Only the displayed mesh (also used for picking and throws) yields space.
  const entranceSpots=[[.67,-1.5],[-.67,-1.5],[1.86,-1.88],[-1.86,-1.88],[0,-2.4]];
  const occupied=[],goal=new T.Vector3(),candidate=new T.Vector3();
  function blocker(x,z){
    for(const point of occupied){
      if((point.x-x)**2+(point.z-z)**2 < .72**2)return point;
    }
  }
  function separate(player,dt,yaw){
    const {logical:p,offset,model,room:{seats}}=player;
    function fits(delta){
      const x=p.x+delta.x,z=p.z+delta.z;
      if(blocker(x,z)||!isWalkable(x,z,seats,theme))return false;
      const end=movePlayer(p.x,p.z,delta.x,delta.z,seats,theme);
      return Math.hypot(end.x-x,end.z-z)<.001;
    }
    const obstacle=blocker(p.x,p.z);
    if(!obstacle&&!offset.lengthSq()){
      model.position.copy(p);
      player.adjusting=false;
      return;
    }
    goal.set(0,0,0);
    if(obstacle){
      // Spawn to either side of the line of sight. Never bind an offset to
      // the camera after that, so turning around won't drag the other player.
      const c=Math.cos(yaw),s=Math.sin(yaw);
      if(player.lastX===p.x&&player.lastZ===p.z&&!blocker(p.x+offset.x,p.z+offset.z)&&!player.adjusting){
        model.position.copy(p).add(offset);
        model.position.y=walkwayHeight(model.position.z,seats);
        return;
      }
      if(fits(offset))goal.copy(offset);
      else {
        let best=Infinity;
        const atDoor=!player.rendered&&Math.hypot(p.x-obstacle.x,p.z-obstacle.z)<.15;
        if(atDoor){
          for(const [x,z] of entranceSpots){
            candidate.set(x*c+z*s,0,z*c-x*s);
            if(fits(candidate)){goal.copy(candidate);break}
          }
        }
        if(!goal.lengthSq()){
          for(let i=0;i<48;i++){
            const angle=i*Math.PI/8;
            const radius=.8+Math.floor(i/16)*.64;
            candidate.set(Math.sin(angle)*radius,0,-Math.cos(angle)*radius);
            const score=candidate.distanceToSquared(offset);
            if(score>=best||!fits(candidate))continue;
            goal.copy(candidate);
            if(score<.01)break;
            best=score;
          }
        }
      }
    }
    candidate.lerpVectors(offset,goal,1-Math.exp(-dt*14));
    // Slide along the contact circle instead of jumping a full body width
    // when a moving spectator crosses another's path.
    const contact=blocker(p.x+candidate.x,p.z+candidate.z);
    if(contact&&player.rendered){
      const x=p.x+candidate.x-contact.x,z=p.z+candidate.z-contact.z;
      const r=Math.hypot(x,z);
      if(r>.01)candidate.set(contact.x-p.x+.73*x/r,0,contact.z-p.z+.73*z/r);
    }
    if(!player.rendered||candidate.distanceToSquared(goal)<.00001||!fits(candidate))offset.copy(goal);
    else offset.copy(candidate);
    player.lastX=p.x;player.lastZ=p.z;
    player.adjusting=!offset.equals(goal);
    model.position.copy(p).add(offset);
    model.position.y=walkwayHeight(model.position.z,seats);
  }

  function animate(now, dt, camera, playing, viewer=camera, yaw=0) {
    occupied.length=0;
    occupied.push(viewer);
    if(camera!==viewer)occupied.push(camera);
    for(const player of players.values())if(player.placed&&player.seat)occupied.push(player.target);
    let changed=false;
    let walking=0;
    for (const [id,player] of players) {
      if(!player.placed)continue;
      const pos=player.logical;
      const beforeX=pos.x,beforeZ=pos.z;
      const moving=player.motion||player.model.userData.gait?.weight;
      const animate=player.dirty||moving||now<player.actionUntil;
      player.dirty=Boolean(moving||now<player.actionUntil);
      if(player.seat){
        advanceGait(player.model,0,dt);
        if(animate)player.model.userData.animate(now);
        const standing=player.model.userData.standing;
        pos.copy(player.target);
        pos.z-=.315*standing;
        pos.y=T.MathUtils.lerp(pos.y,player.seat.height,standing);
      }else{
        if(player.motion&&sampleMotion(player,now,pos)===1)player.motion=null;
        pos.y=walkwayHeight(pos.z,player.room.seats);
        const dx=pos.x-beforeX,dz=pos.z-beforeZ;
        const distance=Math.hypot(dx,dz);
        const gait=advanceGait(player.model,distance,dt);
        if(gait.weight>.04)walking++;
        if(distance>dt*.25)player.travelYaw=Math.atan2(dx,dz);
        const heading=gait.weight>.04&&player.travelYaw!=null?player.travelYaw:player.heading;
        const turn=angleBetween(player.model.rotation.y,heading);
        player.model.rotation.y+=turn*(1-Math.exp(-dt*14));
        player.turning=Math.abs(turn)>.002;
        if(animate)player.model.userData.animate(now);
      }
      const onCourt=playing && pos.z<player.room.seats[0].z-.65;
      const visible=!onCourt&&!fighting.has(id)&&!awayIds.has(id);
      if(player.seat||!visible)player.model.position.copy(pos);
      else {
        separate(player,dt,yaw);
        player.rendered=true;
        occupied.push(player.model.position);
      }
      if(player.model.visible!==visible){player.model.visible=visible;changed=true}
    }
    if(changed)updateVisibleCount();
    if(stage.dataset.walkingPlayers!==String(walking))stage.dataset.walkingPlayers=walking;
  }

  function react(id, action, onExhale) {
    const player = players.get(id);
    if (!player) return;
    const duration = setSupporterAction(player.model, action, onExhale);
    player.actionUntil = performance.now() + duration + 150;
  }

  function needsFrame(now){
    for(const player of players.values()){
      if(player.motion||player.model.visible&&(now<player.actionUntil||(!player.seat&&(player.turning||player.model.userData.gait?.weight||player.adjusting||player.logical.distanceToSquared(player.target)>.000001))))return true;
    }
    return false;
  }

  updateVisibleCount();
  const ray=new T.Raycaster(),bounds=new T.Box3(),hit=new T.Vector3();
  function pick(pointer,camera){
    ray.setFromCamera(pointer,camera);
    let selected,nearest=Infinity;
    for(const [id,{model,placed}] of players){
      if(!placed||!model.visible)continue;
      const p=model.position;
      bounds.min.set(p.x-.38,p.y,p.z-.38);
      bounds.max.set(p.x+.38,p.y+(model.userData.onFloor?1.92:1.49),p.z+.38);
      if(!ray.ray.intersectBox(bounds,hit))continue;
      const distance=hit.distanceTo(camera.position);
      if(distance<nearest){nearest=distance;selected=id;}
    }
    return selected;
  }
  function aimPoint(pointer,camera){
    const player=players.get(pick(pointer,camera));
    // The visual overlap offset isn't part of the room collision body.
    if(player)return bodyPoint(player.logical,!!player.seat);
  }
  return {aimPoint,away(id,on){if(on)awayIds.add(id);else awayIds.delete(id);},pick,needsFrame, sync, move, animate, react, setFighters, model: id => players.get(id)?.model};
}
