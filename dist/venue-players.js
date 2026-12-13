import * as T from './vendor/three.js';
import {setSupporterAction, supporter} from './supporter.js';
import {roomForCapacity, walkwayHeight, movePlayer, chair} from './venue-layout.mjs';

export function createVenuePlayers(world, stage, roomGroups) {
  const players = new Map();
  let theme;
  const fighting=new Set();

  function updateVisibleCount() {
    stage.dataset.visiblePlayers = [...players.values()].filter(player => player.model.visible).length;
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
    player.target.set(x, height, seat ? z - .22 : z);
    player.model.rotation.y = seat ? Math.PI : Math.PI + position.yaw;
    player.model.userData.onFloor=!seat;
    // A snapshot may skip a corner, or arrive just after standing up. Never
    // interpolate straight through a chair, cage or other fixed structure.
    let snap=!player.model.visible || seat || player.wasSeated;
    if(!snap){
      const check=movePlayer(from.x,from.z,x-from.x,z-from.z,player.room.seats,theme);
      snap=Math.hypot(check.x-x,check.z-z)>.001;
    }
    if(snap)from.copy(player.target);
    player.wasSeated=Boolean(seat);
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
        player = {model, target: new T.Vector3(), action: null, actionUntil: 0, room};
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

  function animate(now, dt, camera, playing) {
    let changed=false;
    const smoothing = 1 - Math.exp(-16 * dt);
    for (const [id,player] of players) {
      if(!player.placed)continue;
      player.model.userData.animate?.(now);
      const pos=player.model.position;
      if(player.seat){
        const standing=player.model.userData.standing;
        pos.copy(player.target);
        pos.z-=.315*standing;
        pos.y=T.MathUtils.lerp(pos.y,player.seat.height,standing);
      }else{
        pos.lerp(player.target,smoothing);
        pos.y=walkwayHeight(pos.z,player.room.seats);
      }
      // Do not render a second copy of a fighter in the audience, or put the
      // lens inside another viewer when two clients arrive at the same door.
      const near=Math.hypot(camera.x-pos.x,camera.z-pos.z)<.48;
      const onCourt=playing && pos.z<player.room.seats[0].z-.65;
      const visible=!near&&!onCourt&&!fighting.has(id);
      if(player.model.visible!==visible){player.model.visible=visible;changed=true}
    }
    if(changed)updateVisibleCount();
  }

  function react(id, action, onExhale) {
    const player = players.get(id);
    if (!player) return;
    const duration = setSupporterAction(player.model, action, onExhale);
    player.action = action;
    player.actionUntil = performance.now() + duration + 150;
  }

  function needsFrame(now){
    for(const player of players.values()){
      if(player.model.visible&&(now<player.actionUntil||(!player.seat&&player.model.position.distanceToSquared(player.target)>.000001)))return true;
    }
    return false;
  }

  updateVisibleCount();
  return {needsFrame, sync, move, animate, react, setFighters, model: id => players.get(id)?.model};
}
