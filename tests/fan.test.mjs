import {bodyAt,bodyPoint,groundPoint,launch,pointAt,playBounds,items} from '../dist/throwables.mjs';
import {roomForCapacity} from '../dist/venue-layout.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {unpack,dotaGame,liveGame} from '../live.mjs';
import {applyScore,createFanHub} from '../fan-room.mjs';
import {recap} from '../dist/fan-ticket.js';
function viewer(id){
 const log=[];
 return {player:{id,name:id},fan:{uid:id,guesses:{},hits:0,points:0,total:0,cheers:0,taps:0},log,
   response:{write(data){log.push(JSON.parse(data.split('data: ')[1]));}}};
}
function fixture(){
 const a=viewer('a'),b=viewer('b');
 const match={sport:'football',source:'手动',a:0,b:0,phase:'pre',owner:'a',session:'1',left:'红',right:'蓝',seconds:0};
 const room={members:new Map([['a',a],['b',b]]),match};
 const hub=createFanHub();
 async function post(m,body){
   const req=(async function*(){yield Buffer.from(JSON.stringify({session:'1',...body}));})();
   let status;
   await hub.post(req,{writeHead(s){status=s;return {end(){}};}},room,m);
   return status;
 }
 return {a,b,room,post};
}

test('score feed respects quarter clocks, identifies threes by stats and flags a lead change',()=>{
 const score=unpack({id:'123',status:{clock:42,period:4,type:{state:'in'},displayClock:'0:42'},
   competitions:[{competitors:['A','B'].map((name,i)=>({team:{displayName:name},score:95-i,
     statistics:[{name:'threePointFieldGoalsMade',displayValue:String(13+i)}]}))}]},'basketball');
 assert.equal(score.seconds,2838);
 const {room,a}=fixture();
 room.match={...score,a:92,b:94,threes:['12','14']};
 applyScore(room,score);
 assert.equal(a.log.at(-1).event,'three');
 assert.equal(a.log.at(-1).clutch,true);
 assert.equal(a.log.at(-1).overturn,true);
});
test('ambiguous score changes do not settle first scorer, correct final picks pay once',async()=>{
 const {a,b,room,post}=fixture();
 const pick=(key,value)=>post(b,{kind:'pick',key,value});
 assert.equal(await pick('winner','red'),204);
 assert.equal(await pick('winner','blue'),409);
 assert.equal(await pick('next','blue'),204);
 assert.equal(await pick('mvp','小林'),204);
 const both={kind:'score',event:'',a:1,b:1,minute:12};
 assert.equal(await post(b,both),409);
 assert.equal(await post(a,both),204);
 assert.equal(b.fan.total,0);
 assert.equal(await post(a,{...both,a:0}),400);
 assert.equal(await post(a,{...both,session:'stale'}),409);
 const end={...both,event:'end',a:2,minute:90,mvp:'小林'};
 assert.equal(await post(a,end),204);
 assert.equal(await post(a,end),409);
 assert.equal(b.fan.points,20);
 const report=recap(room.match,b.fan,[b.fan],{started:Date.now(),botHits:0,botTotal:1});
 assert.equal(report.earned,25);
 assert.equal(report.hits,2);
});
test('OpenDota kill counts cannot be substituted for the winner or edited by hand',async()=>{
 const {room,a,post}=fixture();
 const match=dotaGame({match_id:'123',activate_time:1760000000,game_time:1520,team_name_radiant:'AA',team_name_dire:'BB',radiant_score:26,dire_score:15});
 room.match={...room.match,...match,result:'blue'};
 assert.equal(await post(a,{kind:'score',a:2,b:1,event:'end',minute:0}),403);
 assert.equal(match.metric,'kills');
 const report=recap(room.match,a.fan,[a.fan],{started:Date.now()});
 assert.match(report.review,/BB获胜/);
 assert.equal(await liveGame('bad-123'),undefined);
});
test('voice signalling only reaches the specified opt-in peer',async()=>{
 const {a,b,post}=fixture();
 const signal={kind:'signal',target:'b',sdp:{type:'offer',sdp:'test'}};
 assert.equal(await post(a,signal),409);
 a.fan.mic=b.fan.mic=true;
 assert.equal(await post(a,signal),204);
 assert.equal(b.log.at(-1).type,'signal');
 assert.equal(a.log.length,0);
});

test('one link owner, ordered playback, no takeover, release on departure',async()=>{
 const {room,post,a,b}=fixture();
 const href='https://video.test/movie.mp4';
 for(const bad of ['data:text/html,hello','http://video.test/movie.mp4','https://a:pass@video.test/']){
  assert.equal(await post(a,{kind:'share',href:bad}),400);
 }
 assert.equal(await post(a,{kind:'share',href}),204);
 const key=room.share.key;
 assert.equal(await post(b,{kind:'share',href}),409);
 assert.equal(await post(b,{kind:'share',stop:true,key}),409);
 const play={kind:'playback',key,paused:true,time:12,seq:2};
 assert.equal(await post(b,play),409);
 assert.equal(await post(a,play),204);
 assert.equal(await post(a,{...play,seq:1,time:1}),409);
 assert.equal(room.share.playback.time,12);
 assert.equal(await post(a,{kind:'share',stop:true,key}),204);
 assert.equal(await post(b,{kind:'share',href}),204);
 room.members.delete('b');
 createFanHub().leave(room,b);
 assert.equal(room.share,null);
});
test('targeted gestures reach observers, cage invitations stay between the pair',async()=>{
 const {room,post,a,b}=fixture(),c=viewer('c');
 room.members.set('c',c);
 for(const target of ['a','other'])assert.equal(await post(a,{kind:'gesture',value:'扔鸡蛋',target}),409);
 assert.equal(await post(a,{kind:'gesture',value:'抽烟',target:'b'}),400);
 assert.equal(await post(a,{kind:'gesture',value:'扔鸡蛋',target:'b'}),400);
 assert.equal(await post(a,{kind:'gesture',value:'击掌',target:'b'}),204);
 assert.equal(c.log.at(-1).target.id,'b');
 assert.equal(await post(a,{kind:'cage',target:'b'}),204);
 const key=b.log.at(-1).key;
 assert.equal(await post(c,{kind:'cageAnswer',key,accepted:true,target:'a'}),409);
 assert.equal(await post(b,{kind:'cageAnswer',key,accepted:true,target:'a'}),204);
 assert.equal(a.log.at(-1).type,'cageResult');
 assert.equal(c.log.at(-1).type,'gesture');
 assert.equal(await post(b,{kind:'cageAnswer',key,accepted:true,target:'a'}),409);
});
test('ESPN elapsed seconds use football seconds and five-minute NBA overtime',()=>{
 const event={id:'7',status:{clock:5340,period:2,displayClock:"89'",type:{state:'in'}},
  competitions:[{competitors:['A','B'].map(displayName=>({team:{displayName},score:0}))}]};
 assert.equal(unpack(event,'football').seconds,5340);
 event.status={clock:285,period:5,type:{state:'in'}};
 assert.equal(unpack(event,'basketball').seconds,2895);
});

test('throwing cannot specify a victim, spoof purchases or inject coordinates',async()=>{
 const {room,post,a,b}=fixture();
 room.capacity=6;room.seats=[];
 a.player.position={x:0,z:3};
 const aim={kind:'toss',zone:-2,item:'egg',aim:{x:0,y:0,z:0}};
 assert.equal(await post(a,{...aim,target:'b'}),400);
 assert.equal(await post(a,{...aim,aim:{x:0,y:0,z:999}}),400);
 assert.equal(await post(a,{...aim,item:'duck'}),403);
 assert.equal(await post(a,{...aim,x:99}),204);
 assert.equal(await post(a,aim),409);
 assert.equal(b.log.at(-1).path.x,0);
 assert.equal(b.log.at(-1).target,undefined);
});
test('the same flight can hit, miss, or be intercepted after release',async t=>{
 const {room,post,a,b}=fixture(),c=viewer('c');
 room.capacity=6;room.seats=[];room.members.set('c',c);
 let time=10000;
 t.mock.method(Date,'now',()=>time);
 let tick;
 t.mock.method(globalThis,'setInterval',fn=>{tick=fn;return {unref(){}};});
 t.mock.method(globalThis,'clearInterval',()=>{tick=null;});
 for(const result of ['b',undefined,'c']){
  a.player.position={x:0,z:6};
  b.player.position={x:0,z:2};
  c.player.position={x:3,z:3};
  const aim={kind:'toss',item:'egg',zone:-2,aim:{x:0,y:1.18,z:2}};
  assert.equal(await post(a,aim),204);
  time+=430;tick();
  if(!result)b.player.position.x=1;
  if(result==='c')c.player.position.x=0;
  time+=1200;tick();
  assert.equal(tick,null);
  for(const p of [a,b,c]){
   assert.equal(p.log.at(-1).type,'land');
   assert.equal(p.log.at(-1).target?.id,result);
  }
 }
 // The same patch of empty floor can hit a player arriving in time.
 for(const enters of [false,true]){
  b.player.position={x:1,z:2};
  c.player.position={x:3,z:3};
  assert.equal(await post(a,{kind:'toss',item:'egg',zone:-2,aim:{x:0,y:0,z:2}}),204);
  time+=620;tick();
  if(enters)b.player.position.x=0;
  time+=510;tick();
  assert.equal(tick,null);
  for(const p of [a,b,c]){
   const land=p.log.at(-1);
   assert.equal(land.type,'land');
   assert.equal(land.target?.id,enters?'b':undefined);
   if(!enters)assert.ok(Math.abs(land.point.z-2)<1e-8);
  }
 }
});

test('only the host can publish a source or offer screen tracks for the active cast',async()=>{
 const {a,b,room,post}=fixture();
 room.hostId='a';
 const share={kind:'share',href:'https://www.huya.com/660000'};
 assert.equal(await post(b,share),403);
 assert.equal(await post(a,share),204);
 const cast={kind:'cast',on:true,seq:1};
 assert.equal(await post(b,cast),403);
 assert.equal(await post(a,cast),204);
 const offer={kind:'screenSignal',target:'b',key:room.cast.key,sdp:{type:'offer',sdp:'test'}};
 assert.equal(await post(a,offer),204);
 assert.equal(b.log.at(-1).type,'screenSignal');
 assert.equal(await post(b,{...offer,target:'a'}),400);
 assert.equal(await post(b,{...offer,target:'a',sdp:{type:'answer',sdp:'ok'}}),204);
 assert.equal(await post(a,{...cast,seq:2,on:false}),204);
 assert.equal(await post(a,cast),409);
 assert.equal(await post(a,offer),409);
 room.hostId=null;
 assert.equal(await post(b,share),403);
});

test('rays land on the visible stair and every prop crosses the snapshot',()=>{
 for(const size of [6,16]){
  const room=roomForCapacity(size);
  const origin={x:0,y:9,z:room.entrance.z};
  if(size===16){
   const occluded=groundPoint({origin:{...origin,y:3},direction:{x:0,y:-3,z:.15-origin.z}},playBounds(room,-2),room.seats);
   assert.equal(occluded.y,1.08);
  }
  for(const seat of room.seats){
   const direction={x:0,y:seat.height-origin.y,z:seat.z-origin.z};
   const ground=groundPoint({origin,direction},playBounds(room,-2),room.seats);
   assert.equal(ground.y,seat.height);assert.ok(Math.abs(ground.z-seat.z)<1e-8);
   const body=bodyAt({seated:true,seatId:seat.label},room.seats);
   for(const aim of [ground,bodyPoint(body,true),bodyPoint(body,false)]){
    for(const item of items){
     const path=launch({x:1,y:1,z:8},item,aim);
     const actual=pointAt(path,path.duration);
     for(const axis of ['x','y','z'])assert.ok(Math.abs(actual[axis]-aim[axis])<1e-8);
    }
   }
  }
 }
});
