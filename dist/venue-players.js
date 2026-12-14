import * as T from './vendor/three.js';
import {angleBetween} from './view-motion.mjs';
import {setSupporterAction, supporter,advanceGait} from './supporter.js';
import {roomForCapacity, walkwayHeight, movePlayer, chair} from './venue-layout.mjs';

export function createVenuePlayers(world, stage, roomGroups) {
  const players = new Map();
  let theme;
  const fighting=new Set();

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
    const from=player.model.position;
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
      from.copy(player.target);player.motion=null;player.travelYaw=null;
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
    for (const member of roster) {
      if (member.id === selfId || !member.appearance) continue;
      active.add(member.id);
      let player = players.get(member.id);
      if (!player) {
        const model = supporter(0);
        model.name = `viewer-${member.id}`;
        model.visible = false;
        group.add(model);
        player = {model, target: new T.Vector3(), actionUntil: 0, room};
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
      player.seat = member.seated ? room.seats.find(seat => seat.label === member.seatId) : undefined;
      place(player, member.position);
    }

    for (const [id, player] of players) {
      if (active.has(id)) continue;
      player.model.removeFromParent();
      player.model.traverse(object => object.material?.dispose());
      players.delete(id);
    }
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

  function animate(now, dt, camera, playing, viewer=camera) {
    let changed=false;
    let walking=0;
    for (const [id,player] of players) {
      if(!player.placed)continue;
      const beforeX=player.model.position.x,beforeZ=player.model.position.z;
      const pos=player.model.position;
      if(player.seat){
        advanceGait(player.model,0,dt);
        player.model.userData.animate(now);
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
        player.model.userData.animate(now);
      }
      // Do not render a second copy of a fighter in the audience, or put the
      // lens inside another viewer when two clients arrive at the same door.
      const near=Math.hypot(camera.x-pos.x,camera.z-pos.z)<.48||
        (camera!==viewer&&Math.hypot(viewer.x-pos.x,viewer.z-pos.z)<.42);
      const onCourt=playing && pos.z<player.room.seats[0].z-.65;
      const visible=!near&&!onCourt&&!fighting.has(id);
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
      if(player.motion||player.model.visible&&(now<player.actionUntil||(!player.seat&&(player.turning||player.model.userData.gait?.weight||player.model.position.distanceToSquared(player.target)>.000001))))return true;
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
      bounds.max.set(p.x+.38,p.y+1.92,p.z+.38);
      if(!ray.ray.intersectBox(bounds,hit))continue;
      const distance=hit.distanceTo(camera.position);
      if(distance<nearest){nearest=distance;selected=id;}
    }
    return selected;
  }
  return {pick,needsFrame, sync, move, animate, react, setFighters, model: id => players.get(id)?.model};
}
