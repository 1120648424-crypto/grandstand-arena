import {teams} from './dist/team-kits.mjs';
import {normalizeLiveRoom} from './dist/room-entry.mjs';
import {wornGear} from './dist/fan-gear.mjs';
import {createFanHub,fanReaction} from './fan-room.mjs';
import {advanceFight,nextFightEvent,createMiniGame,gameSnapshot,applyMiniGame,removeFighter} from './dist/minigame-rules.mjs';
import {avatarOptions} from './dist/avatar-options.mjs';
import {randomUUID} from 'node:crypto';
import {isAtSeatApproach, isWalkable, ROOM_CAPACITIES, seatsForRoom} from './dist/venue-layout.mjs';
import {DEFAULT_THEME, VENUE_THEMES} from './dist/venue-themes.mjs';

import {reactionTypes} from './dist/reaction-types.mjs';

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
    team: Object.hasOwn(teams,team) || /^[a-z\d .-]{1,40}$/i.test(team || '') ? team : '自由配色',
    jersey: /^#[\da-f]{6}$/i.test(jersey || '') ? jersey : '#ff8038',
  };
}

function broadcast(room, event, data) {
  for (const {response} of room.members.values()) sendEvent(response, event, data);
}

// Voice notes travel only on the current room stream. No recording in URLs or history.
const voiceFormats = new Map([
  ['audio/webm', b => b.readUInt32BE(0) === 0x1a45dfa3],
  ['audio/ogg', b => b.toString('ascii',0,4) === 'OggS'],
  ['audio/mp4', b => b.toString('ascii',4,8) === 'ftyp'],
  ['audio/wav', b => b.toString('ascii',0,4) === 'RIFF' && b.toString('ascii',8,12) === 'WAVE'],
]);
async function postVoice(request,response,room,session,member,label) {
  const mime = request.headers['content-type']?.split(';')[0].toLowerCase();
  const valid = voiceFormats.get(mime);
  const reject = status => {request.resume();response.writeHead(status).end();};
  const limit = 256 * 1024;
  if (!valid) return reject(415);
  if (+request.headers['content-length'] > limit) return reject(413);
  if (member.recording || Date.now() < member.nextNote) return reject(429);
  member.recording = true;
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > limit) return reject(413);
      chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks);
    if (size < 48 || !valid(bytes)) return reject(400);
    if (room.members.get(session) !== member) return reject(403);
    member.nextNote = Date.now() + 1200;
    broadcast(room,'voiceNote',{
      id:member.player.id,name:member.fan?.name||member.player.name,
      message:['我 Chovy','Niceee！'].includes(label) ? label : '语音消息',
      audio:'data:'+mime+';base64,'+bytes.toString('base64')
    });
    response.writeHead(204).end();
  } catch {
    if (!response.headersSent) response.writeHead(400).end();
  } finally {
    member.recording = false;
  }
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
    sendEvent(response, 'room', {theme: room.theme, capacity: room.capacity, scope:room.scope, hostId:room.hostId, source:room.source, games, game:games[room.theme], selfId: player.id, players});
  }
}

function join(room, session, response,hub,host,onEmpty) {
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
  if(host){
    room.hostKey=host.key;
    room.hostId=member.player.id;
    room.source=host.source;
    room.share=null;room.cast=null;
  }
  member.response = response;
  room.members.set(session, member);
  if (existing) existing.closeStream();

  const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), 15000);
  member.closeStream = () => response.end();
  response.on('close', () => {
    clearInterval(heartbeat);
    if (room.members.get(session)?.response !== response) return;
    room.members.delete(session);
    if(room.hostId===member.player.id){
      room.hostId=null;room.source=null;room.cast=null;
    }
    hub.leave(room,member);
    if(!room.members.size)onEmpty();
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
      const seq=Number(params.get('seq'));
      if(Number.isSafeInteger(seq)&&seq>0){
        if(seq<=(member.moveSeq||0))return 204;
        member.moveSeq=seq;
      }
      player.position = {x, z, yaw};
      broadcast(room, 'move', {id: player.id, position: player.position});
      return 204;
    }
    case 'chat': {
      const message = (params.get('message') || '').trim().slice(0, 120);
      if (message) broadcast(room, 'chat', {id: player.id, name: member.fan?.name||player.name, message, voice: params.get('voice') === '1' ? '1' : '0'});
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
  const rooms = new Map(), hosted=new Map();
  return function handleVenueRoom(request, response, url) {
    if (!url.pathname.startsWith('/arena-room/')) return false;

    const {searchParams} = url;
    const theme = searchParams.get('theme') ?? DEFAULT_THEME;
    const capacity=Number(searchParams.get('capacity'));
    const scope=searchParams.get('scope')||'default';
    const valid=Object.hasOwn(VENUE_THEMES,theme)&&ROOM_CAPACITIES.includes(capacity)&&/^[\w:.-]{1,100}$/.test(scope);
    const key=`${scope}:${theme}:${capacity}`;
    let room=rooms.get(key);
    const session = searchParams.get('session');
    const origin = request.headers.origin;
    const sameOrigin = !origin || ['http://', 'https://'].some(scheme => origin === scheme + request.headers.host);
    const joining=valid&&sameOrigin&&/^[a-f\d]{32}$/.test(session||'')&&url.pathname==='/arena-room/events'&&request.method==='GET';
    const platform=searchParams.get('platform'),roomId=searchParams.get('roomId');
    const hostKey=searchParams.get('hostKey');
    const requestHost=joining&&/^private:[A-Z0-9]{4,16}$/.test(scope)&&/^[a-f0-9]{32}$/.test(hostKey||'')&&
      roomId&&normalizeLiveRoom(platform,roomId)===roomId;
    // An invitation code resolves to the host's hall, including non-default capacity/theme.
    if(joining&&hosted.has(scope)){
      const active=hosted.get(scope);
      if(!requestHost||active.hostKey!==hostKey||active.members.size>1)room=active;
    }
    if(joining&&!room){
      room={theme,capacity,scope,seats:seatsForRoom(capacity),members:new Map()};rooms.set(key,room);
    }
    if(!valid)room=undefined;
    let status = 404;

    if (!sameOrigin) {
      status = 403;
    } else if (!room || !/^[a-f\d]{32}$/.test(session || '')) {
      status = 400;
    } else if (url.pathname === '/arena-room/events' && request.method === 'GET') {
      const host=requestHost&&(!room.hostKey||room.hostKey===hostKey)&&
        (!room.hostId||room.members.get(session)?.player.id===room.hostId)
        ?{key:hostKey,source:{platform,roomId}}:null;
      join(room,session,response,hub,host,()=>{
        rooms.delete(`${room.scope}:${room.theme}:${room.capacity}`);
        if(hosted.get(scope)===room)hosted.delete(scope);
      });
      if(host&&room.hostKey)hosted.set(scope,room);
      return true;
    } else if (url.pathname === '/arena-room/action' && request.method === 'POST') {
      const member = room.members.get(session);
      const selfId = searchParams.get('selfId');
      if(searchParams.get('action')==='voiceNote'){
        if(!member || selfId!==member.player.id) response.writeHead(403).end();
        else void postVoice(request,response,room,session,member,searchParams.get('label'));
        return true;
      }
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
