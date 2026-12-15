import {test} from 'node:test';
import assert from 'node:assert/strict';
import {liveBoard} from '../live.mjs';

test('weekly schedule and room share live scores, cache failures and recover',async t=>{
  let now=Date.UTC(2026,11,15,12),score=1,offline=false,requests=0;
  t.mock.method(Date,'now',()=>now);
  t.mock.method(globalThis,'fetch',async url=>{
    requests++;
    if(offline)throw Error('offline');
    const date=new URL(url).searchParams.get('dates');
    const events=url.includes('/soccer/')&&(!date||date==='20261215')?[{
      id:'44',date:'2026-12-15T10:00:00Z',
      status:{clock:1200,period:1,type:{state:date?'pre':'in'},displayClock:'20′'},
      competitions:[{competitors:['A','B'].map((displayName,i)=>({
        team:{displayName},score:i||date?0:score
      }))}]
    }]:[];
    return Response.json({events});
  });
  const [schedule,room]=await Promise.all([liveBoard(true),liveBoard()]);
  assert.deepEqual(schedule.games,room.games);
  assert.equal(schedule.games.length,1);
  assert.equal(schedule.games[0].a,1);
  const initial=requests;
  await liveBoard(true);
  assert.equal(requests,initial);
  now+=21000;
  offline=true;
  const stale=await liveBoard(true);
  assert.equal(stale.games[0].a,1);
  assert.equal(stale.games[0].stale,true);
  assert.ok(stale.partial.includes('英超'));
  now+=21000;
  offline=false;
  score=2;
  const fresh=await liveBoard(true);
  assert.equal(fresh.games[0].a,2);
  assert.equal(fresh.games[0].stale,false);
});
