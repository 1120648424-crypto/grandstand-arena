import test from 'node:test';
import assert from 'node:assert/strict';
import {drill,advanceFight,nextFightEvent,createMiniGame,applyMiniGame,removeFighter} from '../dist/minigame-rules.mjs';
const a={id:'a',name:'甲'},b={id:'b',name:'乙'};
test('cage applies damage, dodge, cooldown and knockout on server state',()=>{
 const game=createMiniGame();
 assert.equal(applyMiniGame(game,a,'esports','join',{},10000),204);
 assert.equal(applyMiniGame(game,b,'esports','join',{},10000),204);
 assert.equal(applyMiniGame(game,a,'esports','punch',{},11000),204);
 assert.equal(game.fighters[1].hp,100);
 assert.equal(applyMiniGame(game,a,'esports','punch',{},11001),429);
 advanceFight(game,11156);
 assert.equal(game.fighters[1].hp,88);
 applyMiniGame(game,a,'esports','heavy',{},11500);
 applyMiniGame(game,b,'esports','dodge',{},11850);
 advanceFight(game,12040);
 assert.equal(game.impact.dodged,true);
 applyMiniGame(game,b,'esports','punch',{},12200);
 advanceFight(game,12360);
 assert.equal(game.fighters[0].hp,78);
 assert.equal(game.fighters[1].hp,88);
 for(let time=13000;time<18000;time+=1000)applyMiniGame(game,a,'esports','heavy',{},time);
 advanceFight(game,17900);
 assert.equal(game.fighters[1].hp,0);assert.equal(game.fighters[0].score,1);
 assert.equal(applyMiniGame(game,b,'esports','punch',{},18000),409);
 applyMiniGame(game,b,'esports','join',{},22000);assert.equal(game.fighters[1].hp,100);
 removeFighter(game,a.id);assert.equal(game.fighters.length,1);
});
test('each court accepts only its sport and shares one ball across players',()=>{
 for(const [theme,command,wrong,points] of [['football','kick','shoot',1],['basketball','shoot','kick',2]]){
  const game=createMiniGame();
  const fields={power:70,aim:theme==='football'?-95:0};
  assert.equal(applyMiniGame(game,b,theme,wrong,fields,10000),400);
  assert.equal(applyMiniGame(game,a,theme,command,fields,10000),204);
  assert.deepEqual(Object.keys(game.balls),[theme]);
  assert.equal(game.scores.a[theme],points);
  assert.equal(applyMiniGame(game,b,theme,command,fields,11000),409);
  assert.equal(applyMiniGame(game,b,theme,command,{power:20,aim:80},12600),204);
  assert.equal(game.scores.b[theme],0);
  assert.equal(applyMiniGame(game,a,theme,command,{power:500,aim:0},15500),400);
 }
});
test('cage limits participant count and rejects sports commands',()=>{
 const game=createMiniGame();for(let i=0;i<4;i++)applyMiniGame(game,{id:String(i),name:'人'},'esports','join',{},10000);
 assert.equal(applyMiniGame(game,a,'esports','join',{},10000),409);
 assert.equal(applyMiniGame(game,a,'esports','kick',{power:60,aim:0},10000),409);
});

test('practice partner attacks only when alone and yields to real players',()=>{
 const game=createMiniGame();
 applyMiniGame(game,a,'esports','join',{},1000);
 advanceFight(game,nextFightEvent(game));
 assert.equal(game.bot.attack.target,a.id);
 applyMiniGame(game,b,'esports','join',{},3200);
 assert.equal(game.bot,null);
 assert.equal(nextFightEvent(game),Infinity);
 removeFighter(game,b.id,4000);
 advanceFight(game,nextFightEvent(game));
 advanceFight(game,nextFightEvent(game));
 assert.equal(game.fighters[0].hp,76);
 removeFighter(game,a.id,7000);
 assert.equal(nextFightEvent(game),Infinity);
});
test('combos reward timing and stamina limits repeated attacks',()=>{
 const game=createMiniGame();
 for(const p of [a,b])applyMiniGame(game,p,'esports','join',{},1000);
 applyMiniGame(game,a,'esports','punch',{},1100);
 applyMiniGame(game,a,'esports','heavy',{},1500);
 advanceFight(game,2100);
 assert.equal(game.fighters[1].hp,58);
 assert.equal(game.impact.combo,true);
 const player=game.fighters[0];
 player.energy=2;
 assert.equal(applyMiniGame(game,a,'esports','heavy',{},2410),422);
 assert.equal(applyMiniGame(game,a,'esports','heavy',{},4000),204);
});
test('goalkeeper saves central attempts, timing and misses control streaks',()=>{
 const game=createMiniGame();
 applyMiniGame(game,a,'football','kick',{power:66,aim:0},0);
 assert.equal(game.balls.football.result,'saved');
 for(const [i,power,result] of [[1,74,'perfect'],[2,77,'perfect'],[3,60,'early'],[4,98,'late']]){
  applyMiniGame(game,b,'basketball','shoot',{power,aim:0},i*2200);
  assert.equal(game.balls.basketball.result,result);
 }
 assert.equal(game.scores.b.best,2);
 assert.equal(game.scores.b.streak,0);
});

test('court drills change sides, timing and speed by personal attempts',()=>{
 for(const theme of ['football','basketball']){
  const game=createMiniGame(),command=theme==='football'?'kick':'shoot';
  for(let n=0;n<9;n++){
   const d=drill(theme,game.scores.a);
   assert.equal(d.level,1+Math.floor(n/3));
   const miss=n===2||n===7;
   // At each multiple of a keeper cycle the center is covered.
   const now=Math.round(790*Math.PI*2*(n+1));
   const aim=miss?-d.target:d.target;
   assert.equal(applyMiniGame(game,a,theme,command,{aim,power:d.power},now),204);
   assert.equal(game.balls[theme].scored,!miss);
   if(miss)assert.equal(game.balls[theme].result,aim<0?'left':'right');
  }
  assert.equal(game.scores.a.attempts,9);
  assert.equal(game.scores.a.best,4);
  assert.ok(drill(theme,game.scores.a).tempo<drill(theme,game.scores.b).tempo);
 }
});
