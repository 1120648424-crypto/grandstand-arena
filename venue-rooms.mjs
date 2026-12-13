import {wornGear} from './dist/fan-gear.mjs';
import {createFanHub,fanReaction} from './fan-room.mjs';
import {advanceFight,nextFightEvent,createMiniGame,gameSnapshot,applyMiniGame,removeFighter} from './dist/minigame-rules.mjs';
import {avatarOptions} from './dist/avatar-options.mjs';
import {randomUUID} from 'node:crypto';
import {isAtSeatApproach, isWalkable, ROOM_CAPACITIES, seatsForRoom} from './dist/venue-layout.mjs';
import {DEFAULT_THEME, VENUE_THEMES} from './dist/venue-themes.mjs';

const reactionTypes = new Set(['cheer', 'oooh', 'clap', 'nooo', 'flare', 'smoke', 'betel', 'sit', 'stand', 'walk', 'raise', 'throw', 'dance']);

function sendEvent(response, event, data) {
  response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function openStream(response) {
  response.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no',
  });
}

function appearanceFrom(params) {
  const team = params.get('team');
  const jersey = params.get('jersey');
  return {
    ...avatarOptions(Object.fromEntries(params)),
    ...wornGear(params),
    gender:params.get('gender')==='female'?'female':'male',
    hair:['none','buzz','short','long','spiky'].includes(params.get('hair'))?params.get('hair'):'short',
    hairColor:/^#[\da-f]{6}$/i.test(params.get('hairColor')||'')?params.get('hairColor'):'#1a1a1a',
    hat:['none','cap','beanie','bucket'].includes(params.get('hat'))?params.get('hat'):'none',
    backName:(params.get('backName')||'').slice(0,8),
    faction: params.get('faction') === 't' ? 't' : 'ct',
    team: /^[a-z\d .-]{1,40}$/i.test(team || '') ? team : '自由配色',
    jersey: /^#[\da-f]{6}$/i.test(jersey || '') ? jersey : '#ff8038',
  };
}

function broadcast(room, event, data) {
  for (const {response} of room.members.values()) sendEvent(response, event, data);
}

// Activities share spectators and their seats, but each has its own clock and scores.
function activity(room,kind){
  room.activities??={};
  return room.activities[kind]??=createMiniGame();
}
function snapshot(room,kind){
  return {...gameSnapshot(activity(room,kind)),activity:kind};
}
function scheduleFight(room) {
  clearTimeout(room.fightTimer);
  const game=room.activities?.esports;
  if(!game)return;
  const due=nextFightEvent(game);
  if(!Number.isFinite(due))return;
  room.fightTimer=setTimeout(()=>{
    advanceFight(game);
    broadcast(room,'game',snapshot(room,'esports'));
    scheduleFight(room);
  },Math.max(1,due-Date.now()));
  room.fightTimer.unref();
}

function publishSeats(room) {
  const players = Array.from(room.members.values(), member => member.player);
  if(!players.length)return;
  const games=Object.fromEntries(Object.keys(VENUE_THEMES).map(kind=>[kind,snapshot(room,kind)]));
  for (const {response, player} of room.members.values()) {
    sendEvent(response, 'room', {theme: room.theme, capacity: room.capacity, scope:room.scope, source:room.source, games, game:games[room.theme], selfId: player.id, players});
  }
}

function join(room, session, response,hub) {
  openStream(response);
  const existing = room.members.get(session);
  if (!existing && room.members.size === room.capacity) {
    sendEvent(response, 'full', {theme: room.theme, capacity: room.capacity});
    response.end();
    return;
  }

  const numbersInUse = new Set(Array.from(room.members.values(), ({number}) => number));
  const number = Array.from({length: room.capacity}, (_, i) => i + 1)
    .find(value => !numbersInUse.has(value));
  const member = existing ?? {
    number,
    player: {id: randomUUID(), name: `观众 ${number}`, seatId: null, seated: false, appearance: null, position: null},
    lastReaction: 0,
  };
  member.response = response;
  room.members.set(session, member);
  if (existing) existing.closeStream();

  const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), 15000);
  member.closeStream = () => response.end();
  response.on('close', () => {
    clearInterval(heartbeat);
    if (room.members.get(session)?.response !== response) return;
    room.members.delete(session);
    hub.leave(room,member);
    for(const game of Object.values(room.activities||{})){
      removeFighter(game,member.player.id);
      delete game.scores[member.player.id];
    }
    if(!room.members.size)room.activities={};
    scheduleFight(room);
    publishSeats(room);
  });
  publishSeats(room);
}

function applyAction(room, member, params) {
  const {player} = member;
  const seatId = params.get('seatId');

  switch (params.get('action')) {
    case 'reserve':
      if (!room.seats.some(seat => seat.label === seatId)) return 400;
      if (Array.from(room.members.values()).some(other => other !== member && other.player.seatId === seatId)) {
        return 409;
      }
      if (player.seatId === seatId) return 204;
      player.seatId = seatId;
      player.seated = false;
      break;
    case 'sit': {
      if (!seatId || player.seatId !== seatId) return 409;
      const seat = room.seats.find(position => position.label === seatId);
      if (!player.position || !isAtSeatApproach(player.position.x, player.position.z, seat.index, room.seats)) return 409;
      player.position = {
        x: seat.approachX,
        z: seat.approachZ,
        yaw: player.position.yaw,
      };
      player.seated = true;
      break;
    }
    case 'release':
      if (seatId !== player.seatId) return 204;
      player.seatId = null;
      player.seated = false;
      break;
    case 'appear':
      player.appearance = appearanceFrom(params);
      break;
    case 'move': {
      if (player.seated) return 204;
      const x = Number.parseFloat(params.get('x'));
      const z = Number.parseFloat(params.get('z'));
      const yaw = Number.parseFloat(params.get('yaw'));
      if (!isWalkable(x, z, room.seats, room.theme) || !Number.isFinite(yaw)) return 400;
      player.position = {x, z, yaw};
      broadcast(room, 'move', {id: player.id, position: player.position});
      return 204;
    }
    case 'chat': {
      const message = (params.get('message') || '').trim().slice(0, 120);
      if (message) broadcast(room, 'chat', {id: player.id, name: player.name, message, voice: params.get('voice') === '1' ? '1' : '0'});
      return 204;
    }
    case 'game': {
      const kind=params.get('activity')??room.theme;
      if(!Object.hasOwn(VENUE_THEMES,kind))return 400;
      const game=activity(room,kind),before=game.seq;
      const status=applyMiniGame(game,player,kind,params.get('command'),Object.fromEntries(params));
      if(status===204||game.seq!==before){
        broadcast(room,'game',snapshot(room,kind));
        if(kind==='esports')scheduleFight(room);
      }
      return status;
    }
    case 'reaction': {
      const type = params.get('type');
      if (!reactionTypes.has(type)) return 400;
      const now = Date.now();
      if (now - member.lastReaction >= 300) {
        member.lastReaction = now;
        fanReaction(room,member);
        broadcast(room, 'reaction', {id: player.id, type});
      }
      return 204;
    }
    default:
      return 400;
  }

  publishSeats(room);
  return 204;
}

export function createVenueRoomHandler() {
  const hub=createFanHub();
  const rooms = new Map(Object.keys(VENUE_THEMES).flatMap(theme => ROOM_CAPACITIES.map(capacity => [
    `${theme}:${capacity}`, {theme, capacity, seats: seatsForRoom(capacity), members: new Map()},
  ])));
  return function handleVenueRoom(request, response, url) {
    if (!url.pathname.startsWith('/arena-room/')) return false;

    const {searchParams} = url;
    const theme = searchParams.get('theme') ?? DEFAULT_THEME;
    const capacity=Number(searchParams.get('capacity'));
    const scope=searchParams.get('scope')||'default';
    const valid=Object.hasOwn(VENUE_THEMES,theme)&&ROOM_CAPACITIES.includes(capacity)&&/^[\w:.-]{1,100}$/.test(scope);
    const key=`${scope}:${theme}:${capacity}`;
    let room=rooms.get(key);
    if(valid&&!room&&url.pathname==='/arena-room/events'&&request.method==='GET'){
      room={theme,capacity,scope,seats:seatsForRoom(capacity),members:new Map()};rooms.set(key,room);
    }
    if(!valid)room=undefined;
    const platform=searchParams.get('platform'),roomId=searchParams.get('roomId');
    if(room&&!room.source&&['huya','bili','douyin','douyu'].includes(platform)&&/^[\w-]{1,64}$/.test(roomId||''))room.source={platform,roomId};
    const session = searchParams.get('session');
    const origin = request.headers.origin;
    const sameOrigin = !origin || ['http://', 'https://'].some(scheme => origin === scheme + request.headers.host);
    let status = 404;

    if (!sameOrigin) {
      status = 403;
    } else if (!room || !/^[a-f\d]{32}$/.test(session || '')) {
      status = 400;
    } else if (url.pathname === '/arena-room/events' && request.method === 'GET') {
      join(room, session, response,hub);
      return true;
    } else if (url.pathname === '/arena-room/action' && request.method === 'POST') {
      const member = room.members.get(session);
      const selfId = searchParams.get('selfId');
      if(member&&selfId===member.player.id&&searchParams.get('action')==='fan'){
        void hub.post(request,response,room,member);
        return true;
      }
      status = member && (selfId === null || member.player.id === selfId)
        ? applyAction(room, member, searchParams)
        : 403;
    }

    response.writeHead(status).end();
    return true;
  };
}
