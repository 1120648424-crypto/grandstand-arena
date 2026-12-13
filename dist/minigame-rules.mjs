export const sports = {
 football: {command:'kick',key:'f',label:'射门',points:1,power:66,window:17,flight:680},
 basketball: {command:'shoot',key:'g',label:'投篮',points:2,power:74,window:9,flight:940},
};
export const ballDuration=1900;
// The same drill is projected on court and adjudicated from server-owned attempts.
export function drill(theme,score){
 const n=score?.attempts||0,level=Math.min(3,1+Math.floor(n/3));
 const football=theme==='football';
 const target=football?[-76,64,-48,79,-68,52][n%6]:[10,-14,42,-58,24,-38,66,-46][n%8];
 const power=football?[66,78,58,74,63,81][n%6]:[74,76,71,83,65,79,73,84][n%8];
 const tolerance=(football?24:19)-3*(level-1);
 return {level,target,power,tolerance,window:sports[theme].window-(level-1),tempo:12-level};
}
export const keeperX=now=>1.29*Math.sin(now/790);
export const combatants=game=>game.bot?[...game.fighters,game.bot]:game.fighters;
export const stamina=(p,now)=>Math.min(100,p.energy+Math.max(0,now-p.last-350)*.03);
export const moves={
 punch:{cost:13,windup:155,recovery:340,damage:12},
 heavy:{cost:32,windup:535,recovery:910,damage:24},
 dodge:{cost:18,windup:0,recovery:320},
};

export function createMiniGame(){return {fighters:[],scores:{},balls:{},impact:null,seq:0};}
export function gameSnapshot(game,now=Date.now()){return {...game,serverTime:now};}
function fighter(player,slot){
 return {id:player.id,name:player.name,hp:100,energy:100,last:0,readyAt:0,slot,score:0};
}
function matchPlayers(game,now){
 for(const p of game.fighters)delete p.attack;
 game.impact=null;
 game.bot=null;
 if(game.fighters.length===1){
  game.bot=fighter({id:'practice',name:'陪练'},(game.fighters[0].slot+2)%4);
  game.bot.next=now+2000;
  game.bot.turn=0;
 }
 game.seq++;
}
export function removeFighter(game,id,now=Date.now()){
 const index=game.fighters.findIndex(p=>p.id===id);
 if(index<0)return;
 game.fighters.splice(index,1);
 matchPlayers(game,now);
}
function startMove(game,p,type,now,targetId){
 const move=moves[type];
 if(!move||!Object.hasOwn(moves,type))return 400;
 if(now<p.readyAt)return 429;
 const available=stamina(p,now);
 if(available<move.cost)return 422;
 const others=combatants(game).filter(t=>t!==p&&t.hp>0);
 const target=others.find(t=>t.id===targetId)||others[0];
 if(!target)return 409;
 p.energy=available-move.cost;
 p.last=now;p.readyAt=now+move.recovery;p.move=type;
 if(type==='dodge'){
  p.dodgeUntil=now+(game.bot&&p!==game.bot?760:455);
 }else{
  const counter=now<(p.counterUntil||0);
  const combo=type==='heavy'&&now<(p.comboUntil||0)&&p.comboTarget===target.id;
  p.contactAt=now+(p===game.bot&&type==='heavy'?860:move.windup);
  p.attack={target:target.id,type,at:p.contactAt,damage:move.damage+(counter?10:combo?6:0),counter,combo};
  p.counterUntil=p.comboUntil=0;
 }
 game.seq++;
 return 204;
}

// The room wakes only for a pending hit, a practice move or a respawn.
export function nextFightEvent(game){
 let due=Infinity;
 for(const p of combatants(game))if(p.attack)due=Math.min(due,p.attack.at);
 if(game.bot&&game.fighters[0].hp>0)due=Math.min(due,game.bot.next);
 return due;
}
export function advanceFight(game,now=Date.now()){
 const roster=combatants(game);
 for(const p of roster){
  const attack=p.attack;
  if(!attack||attack.at>now)continue;
  delete p.attack;
  const target=roster.find(t=>t.id===attack.target);
  if(!target?.hp||!p.hp)continue;
  const dodged=target.dodgeUntil>=attack.at;
  if(dodged){
   target.counterUntil=now+850;
   target.readyAt=now;
   target.dodgeUntil=0;
  }
  else{
   target.hp=Math.max(0,target.hp-attack.damage);
   if(attack.type==='punch'){p.comboUntil=now+800;p.comboTarget=target.id;}
   if(!target.hp){
    target.koAt=now;p.score++;delete target.attack;
    if(target===game.bot)target.next=now+3000;
   }
  }
  game.impact={...attack,id:++game.seq,actor:p.id,at:now,dodged,ko:!target.hp};
 }
 const bot=game.bot;
 if(!bot||!game.fighters[0].hp||now<bot.next)return;
 if(!bot.hp){matchPlayers(game,now);return;}
 const move=['heavy','punch','dodge','heavy','punch'][bot.turn++%5];
 startMove(game,bot,move,now);
 bot.next=now+(move==='dodge'?820:1500+Math.random()*550);
}

export function applyMiniGame(game,player,theme,command,fields={},now=Date.now()){
 if(theme==='esports'){
  advanceFight(game,now);
  const me=game.fighters.find(p=>p.id===player.id);
  if(command==='join'){
   if(me){
    if(me.hp)return 204;
    if(now-me.koAt<4000)return 409;
    const revived=fighter(player,me.slot);
    revived.score=me.score;
    game.fighters[game.fighters.indexOf(me)]=revived;
    if(game.bot)matchPlayers(game,now);
   }else{
    if(game.fighters.length>=4)return 409;
    const slot=[0,2,1,3].find(i=>!game.fighters.some(p=>p.slot===i));
    if(game.bot){
     // Start a fresh duel when a real opponent takes the practice slot.
     const solo=game.fighters[0];
     game.fighters[0]=fighter(solo,solo.slot);
    }
    game.fighters.push(fighter(player,slot));
    matchPlayers(game,now);
   }
   return 204;
  }
  if(command==='leave'){removeFighter(game,player.id,now);return 204;}
  if(!me?.hp)return 409;
  return startMove(game,me,command,now,fields.target);
 }
 const sport=sports[theme];
 if(!sport||sport.command!==command)return 400;
 if(game.balls[theme]&&now-game.balls[theme].at<ballDuration)return 409;
 const power=Number(fields.power),aim=Number(fields.aim);
 if(!Number.isFinite(power)||!Number.isFinite(aim)||power<0||power>100||aim< -100||aim>100)return 400;
 const challenge=drill(theme,game.scores[player.id]);
 const error=power-challenge.power;
 const miss=aim-challenge.target;
 const perfect=Math.abs(error)<=4;
 const keeper=keeperX(now);
 const saved=theme==='football'&&Math.abs(aim*.0165-keeper)<(perfect?.41:.63);
 const onTarget=Math.abs(error)<=challenge.window;
 const wide=Math.abs(miss)>challenge.tolerance;
 const scored=onTarget&&!saved&&!wide;
 const result=!onTarget?(error<0?'early':'late'):saved?'saved':wide?(miss<0?'left':'right'):perfect?'perfect':'good';
 game.balls[theme]={id:++game.seq,actor:player.id,name:player.name,at:now,power,aim,scored,result,keeper};
 const score=game.scores[player.id]??={name:player.name,[theme]:0,streak:0,attempts:0,best:0};
 score.attempts++;
 score.streak=scored?score.streak+1:0;
 score.best=Math.max(score.streak,score.best);
 if(scored)score[theme]+=sport.points;
 return 204;
}
