import {initMiniGameUI} from './minigame-ui.js';
import {ROOM_CAPACITIES, ROW_COUNT, SEATS_PER_ROW, isSeatWithinReach, seatsForRoom} from './venue-layout.mjs';
import {createVenueRoom} from './venue-room.js';
import {DEFAULT_THEME, VENUE_THEMES} from './venue-themes.mjs';

const seatStateNames = {available: '空座', reserved: '前往中', occupied: '已占用', mine: '我的座位'};
const chooseHint = '点空座自动入座。点已占用的座位查看观众。';

export function initVenueControls({arena, onSeated, getAppearance, receive, clearRoomActivity, onSource, onSelection, hub}) {
  const el = id => document.getElementById(id);
  const dialog = el('seatMap');
  const roomSelect = el('roomCapacity');
  const themeSelect = el('venueTheme');
  const status = el('seatStatus');
  const walkToggle = el('walkToggle');
  const walkTools = el('walkTools');
  let channel;
  let entry;
  let sourceKey;
  let room;
  let announcedId;
  let joinedId;
  let inspectedSeat;
  let selectedSeat;
  let lastPosition, moving;
  // At most one routine movement request in flight per session. On the
  // next tick sample the latest pose, never replay a backlog of old steps.
  async function publishMove(position,fields){
    const id=room.selfId;
    moving=id;
    lastPosition=position;
    const result=await client.action('move',fields);
    if(moving===id){
      moving=null;
      if(result!==204&&lastPosition===position)lastPosition=null;
    }
  }
  let appearanceTimer;
  let nearbySeat;
  let seatNotice;
  const seatButtons = new Map();

  for (const capacity of ROOM_CAPACITIES) {
    roomSelect.add(new Option(`${capacity} 人房`, String(capacity)));
  }
  for (const [theme, label] of Object.entries(VENUE_THEMES)) {
    themeSelect.add(new Option(label, theme));
  }
  themeSelect.value = DEFAULT_THEME;

  function renderSeatMap(capacity) {
    const seats = seatsForRoom(capacity);
    const rows = el('seatMapRows');
    rows.replaceChildren();
    seatButtons.clear();
    for (let row = 0; row < ROW_COUNT; row++) {
      const rowSeats = seats.filter(seat => seat.row === row);
      if (!rowSeats.length) continue;
      const line = document.createElement('div');
      line.className = 'seat-map-row';
      line.style.setProperty('--seats-per-side', rowSeats.length / 2);
      const label = document.createElement('span');
      label.className = 'seat-map-row-label';
      label.textContent = rowSeats[0].label[0];
      label.setAttribute('aria-label', `${label.textContent}排`);
      line.append(label);
      for (const seat of rowSeats) {
        if (seat.column === SEATS_PER_ROW / 2) {
          const aisle = document.createElement('span');
          aisle.className = 'seat-map-aisle';
          aisle.setAttribute('aria-hidden', 'true');
          line.append(aisle);
        }
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = seat.label;
        button.dataset.seat = seat.label;
        button.addEventListener('click', () => void chooseSeat(seat, true));
        seatButtons.set(seat.label, button);
        line.append(button);
      }
      rows.append(line);
    }
  }

  function refreshSeatMap() {
    const localSeat = room.status === 'local' && (selectedSeat?.label || arena?.state().seatedSeat);
    const occupants = new Map(room.players.filter(player => player.seatId).map(player => [player.seatId, player]));
    for (const [label, button] of seatButtons) {
      const occupant = occupants.get(label);
      let state = 'available';
      if (label === localSeat || (occupant && occupant.id === room.selfId)) state = 'mine';
      else if (occupant) state = occupant.seated ? 'occupied' : 'reserved';
      if(button.dataset.state!==state){
        button.dataset.state=state;
        button.setAttribute('aria-label',`${label} ${seatStateNames[state]}`);
      }
      button.disabled = !arena || room.status === 'full' || room.status === 'connecting';
    }

    const occupant = occupants.get(inspectedSeat);
    let details = chooseHint;
    if (room.status === 'full') details = '房间已满。可重新加入，或关闭座位图后切换主题或人数。';
    else if (room.status === 'connecting') details = '正在连接房间。';
    else if (!arena) details = '三维场景暂时无法加载。';
    else if (occupant) {
      const name = occupant.id === room.selfId ? '你' : occupant.name;
      const team = occupant.appearance?.team;
      details = `${inspectedSeat} · ${name} · ${occupant.seated ? '已入座' : '正在前往'}${team && team !== '自由配色' ? ` · ${team}` : ''}`;
    } else if (inspectedSeat && inspectedSeat === localSeat) details = `${localSeat} · 你 · 已入座`;
    el('seatMapDetails').textContent = details;
  }

  function openLocalChannel() {
    if (typeof BroadcastChannel !== 'function') return;
    const name = room.theme === DEFAULT_THEME ? 'grandstand-audience' : `grandstand-audience:${room.theme}`;
    const connection = new BroadcastChannel(room.scope==='default'&&room.capacity===ROOM_CAPACITIES[0]?name:`${name}:${room.capacity}:${room.scope}`);
    channel = connection;
    connection.onmessage = ({data}) => {
      if (channel === connection && (data.theme ?? DEFAULT_THEME) === room.theme &&
          (data.capacity ?? ROOM_CAPACITIES[0]) === room.capacity) receive(data.kind, data.data, false);
    };
  }

  function update(next) {
    const changedRoom = room && (room.theme !== next.theme || room.capacity !== next.capacity || room.scope !== next.scope);
    const changedIdentity = next.status === 'joined' && joinedId && joinedId !== next.selfId;
    if (changedRoom || changedIdentity) {
      selectedSeat = null;
      inspectedSeat = null;
      lastPosition = null;
      seatNotice = null;
      if (dialog.open) dialog.close();
    }
    if (changedRoom) {
      joinedId = undefined;
      arena?.reset();
      clearRoomActivity();
    } else if (changedIdentity) arena?.reset();
    if (!room || changedRoom) {
      renderSeatMap(next.capacity);
      arena?.setVenue(next.theme, next.capacity);
    }
    room = next;
    const hosted=room.hostId!==undefined;
    themeSelect.disabled=roomSelect.disabled=hosted&&(room.hostId!==room.selfId||room.players.length>1);
    if(hosted&&(themeSelect.value!==room.theme||Number(roomSelect.value)!==room.capacity)){
      themeSelect.value=room.theme;roomSelect.value=String(room.capacity);
      onSelection?.({theme:room.theme,capacity:room.capacity});
    }
    if(room.source&&JSON.stringify(room.source)!==sourceKey){sourceKey=JSON.stringify(room.source);onSource?.(room.source);}
    if (room.status === 'local') openLocalChannel();
    if (room.status === 'joined' && room.selfId) joinedId = room.selfId;
    arena?.syncPlayers(room.players, room.selfId, room.capacity);
    miniGame.update(room);
    if (room.status === 'joined' && room.selfId !== announcedId) {
      announcedId = room.selfId;
      clearTimeout(appearanceTimer);
      void client.action('appear', getAppearance());
    }
    const counts = `${room.players.length} / ${room.capacity} 人`;
    const summary = {joined: counts, local: '本地预览', full: '房间已满', connecting: '正在连接房间'}[room.status];
    if(el('presence').textContent!==summary)el('presence').textContent=summary;
    if(el('seatMapRoom').textContent!==summary)el('seatMapRoom').textContent=summary;
    el('retryRoom').hidden = !['full','local'].includes(room.status);
    el('chatStatus').textContent=room.status==='joined'?'':room.status==='local'?'本地预览只同步同一浏览器的标签页，跨设备请使用联机服务。':summary;
    refreshSeatMap();
    hub.room(next);
    syncControls();
  }

  const client = createVenueRoom({update, receive(type, data) {
    if(type==='chat'||type==='voiceNote'){receive('chat',data,data.id===room.selfId);return;}
    if(type==='fan'){hub.receive(data);return;}
    if(type==='game'){miniGame.receive(data);return;}
    if (type === 'move') {
      hub.move(data);
      arena?.movePlayer(data.id, data.position);
    } else if (data.id !== room.selfId) {
      receive(type, data, false);
    }
  }});

  const miniGame=initMiniGameUI({action:(type,data)=>client.action(type,data),arena,seatPending:()=>!!selectedSeat});

  function nearestAvailableSeat(view) {
    if (!view.entered || view.seatedSeat || view.destination || view.transitioning || selectedSeat) return;
    if (room.status !== 'joined' && room.status !== 'local') return;

    const seats = seatsForRoom(room.capacity);
    let nearest;
    let nearestDistance = Infinity;
    for (const seat of seats) {
      if (seatButtons.get(seat.label).dataset.state !== 'available') continue;
      const distance = Math.hypot(view.x - seat.approachX, view.z - seat.approachZ);
      if (distance >= nearestDistance || !isSeatWithinReach(view.x, view.z, seat, seats)) continue;
      nearest = seat;
      nearestDistance = distance;
    }
    return nearest;
  }

  function showSeatNotice(message, fromMap) {
    if (fromMap && dialog.open) {
      el('seatMapDetails').textContent = message;
      return;
    }
    seatNotice = {message, expiresAt: performance.now() + 3500};
    syncControls();
  }

  async function chooseSeat(seat, fromMap = false) {
    if (fromMap) {
      inspectedSeat = seat.label;
      refreshSeatMap();
    }
    if (seatButtons.get(seat.label)?.dataset.state !== 'available') return;
    if (selectedSeat || arena.state().transitioning || document.body.classList.contains('playing')) {
      showSeatNotice('当前入座或离座动作正在进行。', fromMap);
      return;
    }

    const selection = {label: seat.label};
    seatNotice = null;
    selectedSeat = selection;
    syncControls();
    const reserved = await client.action('reserve', {seatId: seat.label});
    if (selectedSeat !== selection) return;
    if (reserved !== 204) {
      selectedSeat = null;
      const message = reserved === 409 ? `${seat.label} 刚被其他观众选中。` : '选座失败，请重试。';
      showSeatNotice(message, fromMap);
      return;
    }

    if (fromMap && dialog.open) dialog.close();
    const {x, z} = arena.state();
    const inReach = fromMap || isSeatWithinReach(x, z, seat, seatsForRoom(room.capacity));
    const arrived = inReach && await arena.goToSeat(seat.index);
    if (selectedSeat !== selection) return;
    let result;
    if (arrived) {
      const {yaw} = arena.state();
      result = await client.action('move', {x: seat.approachX, z: seat.approachZ, yaw});
      if (selectedSeat !== selection) return;
      if (result === 204) result = await client.action('sit', {seatId: seat.label});
      if(selectedSeat!==selection)return;
      if(result===204)await onSeated();
    } else {
      result = await client.action('release', {seatId: seat.label});
    }
    if (selectedSeat !== selection) return;
    selectedSeat = null;
    if (arrived && result !== 204) {
      arena.leaveSeat();
      void client.action('release', {seatId: seat.label});
      if (fromMap && !dialog.open) dialog.showModal();
      refreshSeatMap();
      showSeatNotice('入座失败，请重新选座。', fromMap);
      return;
    }
    refreshSeatMap();
    if (!inReach) showSeatNotice(`走到 ${seat.label} 旁可入座。`, fromMap);
    syncControls();
  }

  function syncControls() {
    const view = arena?.state();
    if (!view) {
      walkToggle.hidden = true;
      status.textContent = '平面观赛';
      return;
    }
    const {x, z, yaw, entered, seatedSeat, destination, transitioning} = view;
    const coordinate=`${x.toFixed(2)},${z.toFixed(2)}`;
    if(status.dataset.playerPosition!==coordinate)status.dataset.playerPosition=coordinate;
    if (seatNotice && performance.now() >= seatNotice.expiresAt) seatNotice = null;
    nearbySeat = nearestAvailableSeat(view);
    let text = entered ? '在过道' : '在入口';
    if (destination) text = `正在前往 ${destination}`;
    else if (seatedSeat) text = selectedSeat ? `正在入座 ${seatedSeat}` : `${seatedSeat} · 已入座`;
    else if (transitioning) text = view.cameraTransition?'正在前往互动区':'正在离座';
    else if (seatNotice) text = seatNotice.message;
    if (status.textContent !== text) status.textContent = text;
    let action = '';
    if (destination) action = '停止前往';
    else if (seatedSeat) action = '离座';
    else if (nearbySeat) action = `坐下 · ${nearbySeat.label}`;
    if (walkToggle.textContent !== action) walkToggle.textContent = action;
    const autoSeat=el('autoSeat');
    el('watchNow').disabled=Boolean(selectedSeat||destination||transitioning);
    autoSeat.disabled=!arena||!['joined','local'].includes(room.status)||Boolean(selectedSeat)||transitioning;
    const autoLabel=selectedSeat?'正在入座…':seatedSeat?'换个座位':'一键入座';
    if(autoSeat.textContent!==autoLabel)autoSeat.textContent=autoLabel;
    walkToggle.title=destination?'按 WASD 或点击停止前往可取消自动入座':'';
    walkToggle.classList.toggle('sit-action', Boolean(nearbySeat));
    walkToggle.hidden = !action;
    walkToggle.disabled = transitioning || Boolean(seatedSeat && selectedSeat);
    el('viewToggle').disabled=Boolean(selectedSeat||destination||transitioning);
    walkTools.hidden = !entered || Boolean(seatedSeat || destination || transitioning);

    if (room?.status === 'joined' && entered && !seatedSeat && !transitioning) {
      // Orbiting the third-person camera should not spin the remote avatar.
      const heading=view.bodyYaw??yaw;
      const position = [x, z, heading].map(value => value.toFixed(3)).join(',');
      if (position !== lastPosition&&moving!==room.selfId) {
        hub.locate({x,z,yaw});
        void publishMove(position,{x,z,yaw:heading});
      }
    }
  }

  walkToggle.addEventListener('click', () => {
    const view = arena?.state();
    if (!view || view.transitioning) return;
    if (view.destination) arena.stopWalking();
    else if (view.seatedSeat && arena.leaveSeat()) {
      void client.action('release', {seatId: view.seatedSeat});
      refreshSeatMap();
    } else if (nearbySeat && isSeatWithinReach(view.x, view.z, nearbySeat, seatsForRoom(room.capacity))) {
      void chooseSeat(nearbySeat);
    }
    syncControls();
  });
  for (const button of walkTools.querySelectorAll('button')) {
    const direction=button.dataset.step;
    button.style.touchAction='none';
    button.onpointerdown=event=>{
      if(event.button!==0)return;
      button.setPointerCapture(event.pointerId);
      arena?.pad(direction,true);
    };
    button.onpointerup=()=>arena?.pad(direction,false);
    button.onpointercancel=()=>arena?.pad(direction,false,true);
    button.onlostpointercapture=()=>arena?.pad(direction,false);
    button.onclick=event=>{
      if(event.detail||event.pointerType)return;
      arena?.pad(direction,true);
      arena?.pad(direction,false);
    };
  }

  function autoSeat(friend){
    if(!arena||selectedSeat)return;
    const view=arena.state();
    const seats=seatsForRoom(room.capacity);
    const peer=seats.find(s=>s.label===room.players.find(p=>p.id===friend)?.seatId);
    const side=hub.side();
    const cost=s=>peer?Math.hypot(s.x-peer.x,s.z-peer.z)+(s.row===peer.row?0:2):Math.hypot(s.approachX-view.x,s.approachZ-view.z)+(side&&side!==(s.x<0?'red':'blue')?100:0);
    const seat=seats
      .filter(seat=>seatButtons.get(seat.label)?.dataset.state==='available')
      .sort((a,b)=>cost(a)-cost(b))[0];
    if(seat)void chooseSeat(seat,true);
    else showSeatNotice('当前没有空座，可稍后再试或切换人数。',false);
  }
  el('autoSeat').addEventListener('click',()=>autoSeat());
  el('openSeatMap').addEventListener('click', () => {
    inspectedSeat = null;
    refreshSeatMap();
    dialog.showModal();
  });
  el('closeSeatMap').addEventListener('click', () => dialog.close());
  function joinSelectedRoom() {
    if (!entry) return;
    onSelection?.({theme:themeSelect.value,capacity:Number(roomSelect.value)});
    channel?.close();
    channel = undefined;
    void client.join({theme: themeSelect.value, capacity: Number(roomSelect.value),...entry});
    arena?.enter();
  }
  roomSelect.addEventListener('change', joinSelectedRoom);
  themeSelect.addEventListener('change', joinSelectedRoom);
  el('retryRoom').addEventListener('click', joinSelectedRoom);
  el('presence').textContent='请选择观赛厅';
  setInterval(() => { if (room&&!document.hidden&&!document.body.classList.contains('watch-focus')) syncControls(); }, 100);
  return {
    async sendVoice(blob,label){
      if(room?.status!=='local')return client.action('voiceNote',{blob,label});
      const local=channel;
      if(!local)return 503;
      const audio=await new Promise(resolve=>{
        const reader=new FileReader();
        reader.onloadend=()=>resolve(reader.result);
        reader.readAsDataURL(blob);
      });
      if(local!==channel||!audio)return 503;
      const data={name:'本地观众',audio,message:label||'语音消息'};
      local.postMessage({kind:'chat',data,theme:room.theme,capacity:room.capacity});
      receive('chat',data,true);
      return 204;
    },
    autoSeat,play:miniGame.open,fan:data=>client.action('fan',data),
    leave(){
      hub.leave();
      clearTimeout(appearanceTimer);
      channel?.close();channel=undefined;
      client.leave();miniGame.clear();
      const capacity=room?.capacity;
      room=undefined;entry=undefined;selectedSeat=null;inspectedSeat=null;
      joinedId=announcedId=undefined;lastPosition=null;sourceKey=undefined;seatNotice=null;
      if(dialog.open)dialog.close();
      arena?.reset();
      if(capacity)arena?.syncPlayers([],null,capacity);
      clearRoomActivity();
      el('presence').textContent='请选择观赛厅';
    },
    enter(selection){
      sourceKey=undefined;
      themeSelect.value=selection.theme;
      roomSelect.value=String(selection.capacity);
      entry={scope:selection.mode==='public'?`public:${selection.platform}:${selection.roomId}`:`private:${selection.room}`,...(selection.platform?{platform:selection.platform,roomId:selection.roomId}:{})};
      if(selection.mode==='host'){
        const key='arena.host.'+selection.room;
        const fresh=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
        try{
          entry.hostKey=sessionStorage.getItem(key)||fresh;
          sessionStorage.setItem(key,entry.hostKey);
        }catch{entry.hostKey=fresh;}
      }
      joinSelectedRoom();
    },
    appearanceChanged() {
      clearTimeout(appearanceTimer);
      appearanceTimer=setTimeout(()=>{
        if(room?.status==='joined')void client.action('appear',getAppearance());
      },100);
    },
    send(kind, data) {
      if (room?.status !== 'joined' && room?.status !== 'local') return false;
      // Show online messages only once the room stream confirms delivery.
      if(kind!=='chat'||room.status==='local')receive(kind, {...data, id: room.selfId}, true);
      if (room.status === 'local') channel?.postMessage({kind, data, theme: room.theme, capacity: room.capacity});
      else {
        const id=room.selfId;
        void client.action(kind,data).then(code=>{
          if(kind==='chat'&&room?.selfId===id){
            el('chatStatus').textContent=code===204?'':'弹幕未送达，请检查连接后重发。';
            if(code!==204&&!el('msg').value)el('msg').value=data.message;
          }
        });
      }
      return true;
    },
  };
}
