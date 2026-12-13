import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {configure,cloudReply} from '../deepseek.mjs';
import {picks,scheduleQuery} from '../dist/match-picks.mjs';

test('verify before saving, preserve the previous key on failure, and never return secrets',async t=>{
  let stored=null, result;
  const store={
    async read(){return stored;},
    async save(key,cloud){stored={key,cloud};},
    async remove(){stored=null;}
  };
  const run=async body=>{
    await configure({},body,(status,data)=>{result={status,data};},store);
    assert.ok(!JSON.stringify(result).includes('sk-'));
    return result;
  };
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'https://api.deepseek.com/chat/completions');
    if(options.headers.Authorization==='Bearer sk-invalid-1234')return new Response('',{status:401});
    return Response.json({choices:[{message:{content:'OK'}}]});
  });
  const key='sk-example-1234';
  assert.equal((await run({action:'connect',key})).status,200);
  assert.deepEqual(stored,{key,cloud:true});
  assert.equal((await run({action:'connect',key:'sk-invalid-1234'})).status,401);
  assert.deepEqual(stored,{key,cloud:true});
  await run({action:'disconnect'});
  assert.deepEqual(stored,{key,cloud:false});
  await run({action:'resume'});
  assert.deepEqual(stored,{key,cloud:true});
  await run({action:'delete'});
  assert.equal(stored,null);
});

test('DeepSeek receives the fixture list and selected match, supports fallback',async t=>{
  const payload={context:'星河 vs 野狼',schedule:['东区联赛 19:00','公开赛 20:00'],messages:[{role:'user',content:'聊聊今晚'}]};
  const res=new EventEmitter();
  let calls=0;
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const body=JSON.parse(options.body);
    assert.equal(body.model,'deepseek-flash');
    assert.equal(options.headers.Authorization,'Bearer test-only');
    assert.match(body.messages[1].content,/东区联赛/);
    assert.match(body.messages[1].content,/星河/);
    if(calls++)return new Response('',{status:402});
    return Response.json({choices:[{message:{content:'一起看！'}}]});
  });
  assert.deepEqual(await cloudReply('test-only',payload,res),{provider:'deepseek',reply:'一起看！'});
  assert.deepEqual(await cloudReply('test-only',payload,res),{fallback:'余额不足'});
});

test('recommendations include other sports, filter by team, and label samples',()=>{
  const games=[
    {cls:'val',cat:'无畏契约',left:'EDG',right:'PRX',date:'今晚',example:true},
    {cls:'sports',cat:'篮球',left:'红队',right:'绿队',date:'今天'}
  ];
  const state={format:'bo3'};
  assert.equal(scheduleQuery('推荐一场比赛',games),true);
  assert.equal(picks(games,state)[0],games[1]);
  assert.deepEqual(picks(games,state,'有EDG吗'),[games[0]]);
  assert.deepEqual(picks(games,state,'明天有没有篮球'),[]);
});

test('model ranking must reference a real entry of the supplied schedule',async t=>{
  const payload={intent:'pick',context:'',schedule:['第一场','第二场'],messages:[{role:'user',content:'推荐一场'}]};
  let index=1;
  t.mock.method(globalThis,'fetch',async ()=>Response.json({choices:[{
    message:{content:JSON.stringify({index,reason:'看中场的争夺。'})}
  }]}));
  assert.equal((await cloudReply('test',payload,new EventEmitter())).index,1);
  index=9;
  assert.equal((await cloudReply('test',payload,new EventEmitter())).index,null);
});
