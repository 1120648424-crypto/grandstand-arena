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
