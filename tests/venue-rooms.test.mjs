import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import test from 'node:test';
import {createVenueRoomHandler} from '../venue-rooms.mjs';

async function startServer(t) {
  const handle = createVenueRoomHandler();
  const server = createServer((req, res) => handle(req, res, new URL(req.url, 'http://localhost')));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = `http://127.0.0.1:${server.address().port}/arena-room/`;
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });

  return async function connect(capacity, theme, {status = 200, session = randomBytes(16).toString('hex'), scope} = {}) {
    const query = new URLSearchParams({capacity, session});
    if (theme !== undefined) query.set('theme', theme);
    if (scope !== undefined) query.set('scope', scope);
    const controller = new AbortController();
    const stream = await fetch(`${address}events?${query}`, {signal: controller.signal});
    assert.equal(stream.status, status);
    if (!stream.ok) return;
    const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = '';

    async function nextEvent() {
      while (!pending.includes('\n\n')) {
        const chunk = await reader.read();
        assert.equal(chunk.done, false);
        pending += chunk.value;
      }
      const end = pending.indexOf('\n\n');
      const [event, data] = pending.slice(0, end).split('\n');
      pending = pending.slice(end + 2);
      return {type: event.slice(7), data: JSON.parse(data.slice(6))};
    }

    return {
      first: await nextEvent(),
      nextEvent,
      close: () => controller.abort(),
      send: (action, fields = {}, body) => fetch(
        `${address}action?${new URLSearchParams({...Object.fromEntries(query), ...fields, action})}`,
        {method: 'POST',body},
      ),
    };
  };
}

test('separates rooms of the same capacity by theme and defaults old clients to esports', {timeout: 8000}, async t => {
  const connect = await startServer(t);
  const esports = await connect(6, 'esports');
  const football = await connect(6, 'football');
  assert.equal(esports.first.data.players.length, 1);
  assert.equal(football.first.data.players.length, 1);
  assert.equal(esports.first.data.theme, 'esports');
  assert.equal(football.first.data.theme, 'football');
  assert.equal((await esports.send('reserve', {seatId: 'B04'})).status, 204);
  assert.equal((await football.send('reserve', {seatId: 'B04'})).status, 204);

  const legacy = await connect(6);
  assert.equal(legacy.first.data.theme, 'esports');
  assert.equal(legacy.first.data.players.length, 2);
  assert.equal((await legacy.send('reserve', {seatId: 'B04'})).status, 409);
  assert.equal((await esports.send('reserve', {theme: 'football', seatId: 'B05'})).status, 403);
  assert.equal((await legacy.send('reserve', {theme: 'toString', seatId: 'B04'})).status, 400);
  await connect(6, 'unknown', {status: 400});
});

test('ignores delayed actions from the member before an automatic reconnect', {timeout: 8000}, async t => {
  const connect = await startServer(t);
  const session = randomBytes(16).toString('hex');
  const first = await connect(6, 'football', {session});
  const observer = await connect(6, 'football');
  first.close();
  assert.equal((await observer.nextEvent()).data.players.length, 1);

  const reconnected = await connect(6, 'football', {session});
  assert.notEqual(reconnected.first.data.selfId, first.first.data.selfId);
  const delayed = await reconnected.send('reserve', {selfId: first.first.data.selfId, seatId: 'B04'});
  assert.equal(delayed.status, 403);
  assert.equal((await observer.send('reserve', {seatId: 'B04'})).status, 204);
  assert.equal((await reconnected.send('reserve', {selfId: reconnected.first.data.selfId, seatId: 'B05'})).status, 204);
});

test('keeps 6- and 16-person rooms separate and caps admissions', {timeout: 8000}, async t => {
  const connect = await startServer(t);
  for (const capacity of [6, 16]) {
    for (let i = 0; i < capacity; i++) {
      const player = await connect(capacity);
      assert.equal(player.first.type, 'room');
      assert.equal(player.first.data.players.length, i + 1);
      assert.equal(player.first.data.capacity, capacity);
    }
    const extra = await connect(capacity);
    assert.equal(extra.first.type, 'full');
    assert.equal((await extra.send('reserve', {seatId: 'A01'})).status, 403);
  }
});

test('only reserves seats in the selected room layout', {timeout: 8000}, async t => {
  const connect = await startServer(t);
  const small = await connect(6);
  const large = await connect(16);

  assert.equal((await small.send('reserve', {seatId: 'B03'})).status, 400);
  assert.equal((await large.send('reserve', {seatId: 'A01'})).status, 400);
  assert.equal((await small.send('reserve', {seatId: 'B04'})).status, 204);
  assert.equal((await large.send('reserve', {seatId: 'B03'})).status, 204);
});

test('admits a single claimant for a seat and releases it when that viewer leaves', {timeout: 8000}, async t => {
  const connect = await startServer(t);
  const first = await connect(6);
  const second = await connect(6);
  await first.nextEvent();

  const responses = await Promise.all([
    first.send('reserve', {seatId: 'B04'}),
    second.send('reserve', {seatId: 'B04'}),
  ]);
  assert.deepEqual(responses.map(response => response.status).sort(), [204, 409]);
  const winner = responses[0].status === 204 ? first : second;
  const observer = winner === first ? second : first;
  const reservation = await observer.nextEvent();
  const reserved = reservation.data.players.find(player => player.seatId === 'B04');
  assert.equal(reserved.id, winner.first.data.selfId);
  assert.equal(reserved.seated, false);

  assert.equal((await winner.send('appear', {faction: 't', team: 'NAVI', jersey: '#e0aa04'})).status, 204);
  const appearance = await observer.nextEvent();
  assert.deepEqual(appearance.data.players.find(player => player.id === reserved.id).appearance,
    {style:'fan',outfit:'jersey',faceWidth:0,jawWidth:0,eyeSize:0,eyeSpacing:0,noseSize:0,smile:0,gender:'male',hair:'short',hairColor:'#1a1a1a',hat:'none',backName:'',faction: 't', team: 'NAVI', jersey: '#e0aa04'});

  assert.equal((await winner.send('sit', {seatId: 'B04', x: -1.3, z: -0.45})).status, 409);
  assert.equal((await winner.send('move', {x: -1.3, z: -1.4, yaw: 0})).status, 400);
  assert.equal((await winner.send('move', {x: -1.3, z: -0.45, yaw: 0})).status, 204);
  assert.equal((await observer.nextEvent()).type, 'move');
  assert.equal((await winner.send('sit', {seatId: 'B04'})).status, 204);
  assert.equal((await observer.nextEvent()).data.players.find(player => player.seatId === 'B04').seated, true);
  winner.close();
  assert.equal((await observer.nextEvent()).data.players.length, 1);
  assert.equal((await observer.send('reserve', {seatId: 'B04'})).status, 204);
});


test('keeps invitations separate and broadcasts avatar details and voice in the selected room', {timeout:8000}, async t=>{
 const connect=await startServer(t);
 const host=await connect(6,'esports',{scope:'private:ABC123'});
 const other=await connect(6,'esports',{scope:'private:DEF456'});
 const guest=await connect(6,'esports',{scope:'private:ABC123'});
 assert.equal(guest.first.data.players.length,2);
 assert.equal(other.first.data.players.length,1);
 await host.nextEvent();
 assert.equal((await host.send('appear',{style:'milk-dragon',gender:'female',team:'自由配色',jersey:'#12ab34',backName:'Arena',eyeSize:500})).status,204);
 const roster=await guest.nextEvent();
 const avatar=roster.data.players.find(p=>p.id===host.first.data.selfId).appearance;
 assert.equal(avatar.style,'milk-dragon');assert.equal(avatar.backName,'Arena');assert.equal(avatar.eyeSize,100);
 assert.equal((await host.send('chat',{message:'kskbl',voice:'1'})).status,204);
 const chat=await guest.nextEvent();assert.equal(chat.type,'chat');assert.equal(chat.data.voice,'1');
 assert.equal((await host.send('chat',{scope:'private:DEF456',message:'wrong room'})).status,403);
});

test('multiplayer positions respect the active venue fixtures', async t => {
  const connect=await startServer(t);
  const esports=await connect(6,'esports');
  const football=await connect(6,'football');
  const position={x:0,z:-5.44,yaw:0};
  assert.equal((await esports.send('move',position)).status,204);
  assert.equal((await football.send('move',position)).status,204);
  assert.equal((await football.send('move',{...position,z:-8})).status,400);
  esports.close();
  football.close();
});

test('room observers see equipped fan gear and removing it clears all slots', {timeout:8000},async t=>{
 const connect=await startServer(t);
 const owner=await connect(6,'football');
 const peer=await connect(6,'football');
 const look=async gear=>{
  assert.equal((await owner.send('appear',gear)).status,204);
  return (await peer.nextEvent()).data.players.find(p=>p.id===owner.first.data.selfId).appearance;
 };
 const worn=await look({charm:'duck',shoes:'rose',scarf:'fire'});
 assert.deepEqual([worn.charm,worn.shoes,worn.scarf],['duck','rose','fire']);
 const cleared=await look({charm:'fire',shoes:'duck',scarf:'unknown'});
 assert.deepEqual([cleared.charm,cleared.shoes,cleared.scarf],[undefined,undefined,undefined]);
});

test('plaza games share a room without moving players or mixing scores', {timeout:8000},async t=>{
  const connect=await startServer(t);
  const host=await connect(6,'esports');
  const guest=await connect(6,'esports');
  await host.nextEvent();
  assert.equal((await host.send('game',{activity:'unknown',command:'join'})).status,400);
  for(const [kind,command] of [['football','kick'],['basketball','shoot']]){
    const fields={activity:kind,command,power:74,aim:10};
    assert.equal((await host.send('game',fields)).status,204);
    const event=await guest.nextEvent();
    assert.equal(event.type,'game');
    assert.equal(event.data.activity,kind);
    assert.equal(event.data.balls[kind].actor,host.first.data.selfId);
    assert.equal(event.data.scores[host.first.data.selfId].attempts,1);
    assert.equal((await guest.send('game',fields)).status,409);
  }
  assert.equal((await guest.send('game',{activity:'esports',command:'join'})).status,204);
  const fight=await guest.nextEvent();
  assert.equal(fight.data.fighters[0].id,guest.first.data.selfId);
  assert.deepEqual(fight.data.balls,{});
  const peer=await connect(6,'esports');
  assert.equal(peer.first.data.players.length,3);
  assert.equal(peer.first.data.games.basketball.scores[host.first.data.selfId].basketball,2);
  host.close();
  const after=await peer.nextEvent();
  assert.equal(after.data.games.football.scores[host.first.data.selfId],undefined);
  guest.close();peer.close();
});

test('late and duplicate movements cannot rewind the room snapshot', async t => {
  const connect=await startServer(t);
  const walker=await connect(6,'esports');
  const position={x:0,z:9,yaw:0};
  for(const [seq,z] of [[1,10],[3,9],[2,9.5],[3,10]]){
    assert.equal((await walker.send('move',{...position,z,seq})).status,204);
  }
  const observer=await connect(6,'esports');
  const peer=observer.first.data.players.find(p=>p.id===walker.first.data.selfId);
  assert.deepEqual(peer.position,position);
});

test('room voice checks identity, audio type, size, duplicate sends and room scope', {timeout:8000}, async t=>{
  const connect=await startServer(t);
  const host=await connect(6,'esports',{scope:'private:VOICE1'});
  const listener=await connect(6,'esports',{scope:'private:VOICE1'});
  const other=await connect(6,'esports',{scope:'private:VOICE2'});
  await host.nextEvent();
  const fields={selfId:host.first.data.selfId};
  const audio=new Blob(['OggS',new Uint8Array(80)],{type:'audio/ogg'});
  const send=(data,body=audio)=>host.send('voiceNote',data,body).then(r=>r.status);
  assert.equal(await send({}),403);
  assert.equal(await send({selfId:listener.first.data.selfId}),403);
  assert.equal(await send({...fields,scope:'private:VOICE2'}),403);
  assert.equal(await send(fields,new Blob(['incorrect'],{type:'text/plain'})),415);
  assert.equal(await send(fields,new Blob(['broken'],{type:'audio/webm'})),400);
  assert.equal(await send(fields,new Blob([new Uint8Array(262145)],{type:'audio/mp4'})),413);
  assert.equal(await send(fields),204);
  const event=await listener.nextEvent();
  assert.equal(event.type,'voiceNote');
  assert.equal(event.data.id,fields.selfId);
  assert.equal(event.data.audio,'data:audio/ogg;base64,'+Buffer.from(await audio.arrayBuffer()).toString('base64'));
  assert.deepEqual(await host.nextEvent(),event);
  assert.equal(await send(fields),429);
  await other.send('chat',{message:'isolated'});
  assert.equal((await other.nextEvent()).data.message,'isolated');
});
