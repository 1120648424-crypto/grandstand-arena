import {drill,sports,ballDuration,combatants,stamina} from './minigame-rules.mjs';

export function initMiniGameUI({action,arena,seatPending}){
 const el=id=>document.getElementById(id);
 const buttons=[...document.querySelectorAll('[data-game-command]')];
 const meter=el('shotMeter'),cue=el('matchCue'),aimSpot=el('aimSpot');
 const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
 let venue,returnTarget,joining=false;
 let room,active=false,revision=0,offset=0,frame=0,charge,aim=0,targetId;
 let message='',messageUntil=0,busy=false,observed=0,sound,submitted=false;
 const arrows=new Set();
 let previousTick=0,visibleScores={},scorePending=false;
 const sport=()=>sports[room?.theme];
 const me=()=>room?.game?.fighters.find(p=>p.id===room.selfId);
 const opponents=()=>combatants(room.game).filter(p=>p.id!==room.selfId&&p.hp);
 const shot=()=>room?.game?.balls[room.theme];
 const serverTime=()=>performance.now()+offset;
 const clamp=n=>Math.min(100,Math.max(-100,n));
 const round=()=>drill(room.theme,visibleScores[room.selfId]);
 const powerAt=now=>100-Math.abs(100-((now-charge.start)/charge.tempo)%200);

 function audio(){
  if(!window.AudioContext||el('mute').getAttribute('aria-pressed')==='true')return;
  sound??=new AudioContext();
  if(sound.state==='suspended')void sound.resume();
 }
 function tone(freq,end,length,volume=.07){
  if(!sound||!active||document.hidden||el('mute').getAttribute('aria-pressed')==='true')return;
  const osc=sound.createOscillator(),gain=sound.createGain(),now=sound.currentTime;
  osc.type='triangle';osc.frequency.value=freq;
  osc.frequency.exponentialRampToValueAtTime(end,now+length);
  gain.gain.value=volume;gain.gain.exponentialRampToValueAtTime(.0001,now+length);
  osc.connect(gain).connect(sound.destination);osc.start();osc.stop(now+length);
 }
 function feedback(value){
  message=value;messageUntil=performance.now()+1350;
  text(el('gameStatus'),value);text(el('gameFeedback'),value);
  if(!frame)tick();
 }
 function hint(){
  if(sport()){
   const d=round(),football=room.theme==='football';
   const side=d.target>0?'右':'左';
   const goal=football?'打'+side+'靶，避开门将':'侧风'+(d.target>0?'←':'→')+Math.abs(d.target)+' · 向'+side+'修正';
   return 'Lv.'+d.level+' '+goal+' · '+(charge?.latched?'绿区再点一次':'拖动或 ← → 瞄准');
  }
  return me()?'快拳接重击 · 闪避后出拳反击':'加入八角笼，单人也有陪练';
 }
 function render(){
  if(!room)return;
  const s=sport(),p=me(),game=room.game;
  const fighters=game?.fighters||[],full=!p&&fighters.length>=4;
  const score=visibleScores[room.selfId];
  el('gameHud').hidden=room.status!=='joined';
  el('matchOverlay').hidden=!active;
  el('gameFight').hidden=el('hudFight').hidden=!!s;
  el('gameSports').hidden=el('hudSports').hidden=!s;
  el('gameAdjust').hidden=active;
  el('energyBar').hidden=!p;
  el('cycleTarget').hidden=!p||opponents().length<2;
  el('gameReturn').textContent=typeof returnTarget==='function'?'返回探索':p?'退出八角笼':'返回看台';
  el('gameMode').textContent=s?s.label+' · '+s.key.toUpperCase()+' 键':'八角笼 · 最多 4 人同场格斗';
  el('sportInstructions').textContent=hint()+'。也可以点一下开始蓄力，再点一下出手。';
  el('gameHudTitle').textContent=s?(room.theme==='football'?'点球挑战':'投篮挑战')+' · '+(score?.[room.theme]||0)+' 分'
    :p?'八角笼 · '+p.hp+' HP · '+p.score+' KO':'八角笼 · '+fighters.length+' / 4 人';
  el('matchKind').textContent=s?(room.theme==='football'?'PENALTY / 点球':'SHOOTING / 投篮'):game?.bot?'SPARRING / 单人陪练':'OCTAGON / 多人对战';
  el('matchScore').textContent=s?'连中 '+(score?.streak||0)+'  ·  最佳 '+(score?.best||0):'';
  for(const b of buttons){
   const cmd=b.dataset.gameCommand;
   if(cmd==='kick'||cmd==='shoot'){
    b.hidden=cmd!==s?.command;
    b.disabled=busy;
    if(!b.hidden)text(b,busy?'回球中…':charge?.latched?'点按出手':charge?'松手出球':('按住'+s.label+' '+s.key.toUpperCase()));
   }else if(cmd==='join'){
    b.hidden=!!p?.hp;
    b.disabled=full||busy;
    text(b,full?'八角笼已满':p?'重新加入八角笼':'加入八角笼');
   }else b.hidden=cmd==='leave'?!p:!p?.hp;
  }
  el('playBall').disabled=busy;
  meter.hidden=!s||!active||busy;
  if(s){
   const d=round();
   meter.style.setProperty('--low',(d.power-d.window)+'%');
   meter.style.setProperty('--window',d.window*2+'%');
  }
  const lines=s?Object.values(visibleScores).sort((a,b)=>b[room.theme]-a[room.theme]).map(x=>x.name+' · '+x[room.theme]+' 分 · 最佳连中 '+x.best)
   :fighters.map(x=>x.name+(x===p?'（你）':'')+' · '+x.hp+' HP · '+x.score+' KO');
  el('gameRoster').replaceChildren(...lines.map(value=>{const li=document.createElement('li');li.textContent=value;return li;}));
  if(!lines.length)el('gameRoster').textContent=s?'本房间还没有出手记录。':'当前无人上场，加入即可开始练习。';
  text(el('gameFeedback'),active?hint():'');
  if(!active&&busy&&s)text(el('gameFeedback'),'球在空中，稍等回球');
 }
 function show(value,toneName=''){
  text(cue,value);
  if(cue.dataset.tone!==toneName)cue.dataset.tone=toneName;
 }
 function contest(now,p){
  const others=opponents();
  const target=others.find(x=>x.id===targetId)||others[0];
  targetId=target?.id;
  const energy=stamina(p,now);
  el('energyBar').firstElementChild.style.transform='scaleX('+energy/100+')';
  text(el('matchScore'),(target?'对手 '+target.name+'  ·  '+target.hp+' HP':'等待对手')+'  /  体力 '+Math.floor(energy));
  const threat=others.find(x=>x.attack?.target===p.id&&x.attack.type==='heavy');
  const impact=room.game.impact;
  if(!p.hp)return show(busy?'倒地 · '+Math.ceil((p.koAt+4000-now)/1000)+' 秒':'可以重新上场','bad');
  if(threat)return show(p.dodgeUntil>=threat.attack.at?'闪避中':'重击来袭 · 按 L 闪避','warn');
  if(now<p.counterUntil)return show('闪避成功 · 出拳反击','good');
  if(impact&&now-impact.at<(p.comboUntil>now?280:620)&&(impact.actor===p.id||impact.target===p.id)){
   const mine=impact.actor===p.id;
   if(impact.dodged)return show(mine?'对手闪开了':'闪避成功',mine?'warn':'good');
   const label=impact.ko?'KO':impact.counter?'反击':impact.combo?'连击':mine?'命中':'受击';
   return show(label+'  −'+impact.damage,mine?'good':'bad');
  }
  if(!target)return show('KO · 等待下一回合','good');
  if(now<p.comboUntil&&now>=p.readyAt)return show('按 K 接重击','good');
  if(p.attack)return show(p.attack.type==='heavy'?'重击蓄力':'快拳');
  show(energy<13?'体力恢复中':'');
 }
 function court(now,dt){
  const s=sport(),ball=shot(),elapsed=ball?serverTime()-ball.at:Infinity;
  const power=charge?powerAt(now):0;
  if(charge||arrows.size){
   aim=clamp(aim+dt*.2*(Number(arrows.has('arrowright'))-Number(arrows.has('arrowleft'))));
   setInput(power);
  }
  if(elapsed<ballDuration){
   if(elapsed<s.flight)return show(ball.actor===room.selfId?'出手！':ball.name+' 出手');
   if(observed!==ball.id){
    observed=ball.id;
    if(ball.scored)tone(570,1140,.28);
    else tone(175,65,.17);
   }
   const words={left:'偏左',right:'偏右',early:room.theme==='football'?'力度不足':'出手偏早',late:room.theme==='football'?'高出横梁':'出手偏晚',saved:'被扑出',perfect:room.theme==='football'?'漂亮进球':'空心入网',good:'命中'};
   return show(words[ball.result]+(ball.scored?'  +'+s.points:''),ball.scored?'good':'warn');
  }
  if(!charge)return show('');
  const d=round(),delta=power-d.power;
  if(Math.abs(aim-d.target)>d.tolerance)return show(aim<d.target?'向右调整 →':'← 向左调整','warn');
  show(Math.abs(delta)<=d.window?'松手！':delta<0?'蓄力中':'力度过大',Math.abs(delta)<=d.window?'good':'');
 }
 function setInput(power=0){
  if(!active||!sport())return;
  const d=round();
  arena?.gameInput({aim,power,busy,tapping:!!charge?.latched,target:d.target,tolerance:d.tolerance});
  meter.style.setProperty('--charge',power/100);
  const delta=Math.abs(power-d.power);
  aimSpot.style.setProperty('--ring',1+delta/31);
  aimSpot.dataset.ready=String(delta<=d.window&&Math.abs(aim-d.target)<=d.tolerance);
 }
 function isBusy(){
  return sport()?!!shot()&&serverTime()-shot().at<ballDuration:me()?.hp===0&&serverTime()-me().koAt<4000;
 }
 function tick(){
  frame=0;
  if(!room)return;
  if(scorePending&&serverTime()-shot().at>=sport().flight){
   visibleScores=room.game.scores;scorePending=false;render();
  }
  if(busy!==isBusy()){busy=isBusy();render();setInput();}
  const now=performance.now();
  if(active){
   if(sport())court(now,Math.min(50,now-previousTick));
   else if(me())contest(serverTime(),me());
   else show('观战中');
   previousTick=now;
   text(el('gameFeedback'),now<messageUntil?message:hint());
  }else if(!busy&&now>=messageUntil)text(el('gameFeedback'),'');
  if(active||busy||now<messageUntil)frame=requestAnimationFrame(tick);
 }
 function sync(){
  offset=(room.game?.serverTime??Date.now())-performance.now();
  busy=isBusy();
  // The server resolves a shot immediately. Reveal the score at contact.
  scorePending=!!shot()&&serverTime()-shot().at<sport().flight;
  if(!scorePending)visibleScores=room.game?.scores||{};
  if(busy)charge=null;
  const hit=room.game?.impact;
  if(hit&&observed!==hit.id&&serverTime()-hit.at<180){
   observed=hit.id;
   if(!hit.dodged)tone(hit.type==='heavy'?155:235,42,.16,.16);
  }
  arena?.syncGame(room.game,room.players,room.selfId);
  render();setInput();
  if(!frame)tick();
 }
 function allowed(){
  if(room?.status!=='joined')return false;
  const state=arena?.state();
  if(state?.seatedSeat&&!returnTarget&&!active)return false;
  if(seatPending()||state?.destination||(state?.transitioning&&!state.cameraTransition)){feedback('请先停止自动入座。');return false;}
  return true;
 }
 function focus(){
  if(!allowed())return;
  el('gamesPanel').hidden=true;
  if(active)return;
  audio();active=true;document.body.classList.add('playing');
  el('matchOverlay').dataset.theme=room.theme;
  arena?.focusGame(room.theme);
  arena?.syncGame({...room.game,serverTime:serverTime()},room.players,room.selfId);
  render();setInput();
  if(!frame)tick();
 }
 function leaveView(){
  charge=null;arrows.clear();active=false;aim=0;targetId=undefined;
  document.body.classList.remove('playing');
  el('matchOverlay').hidden=aimSpot.hidden=el('shotTarget').hidden=true;
  arena?.exitGame();
  const back=returnTarget;
  returnTarget=null;
  if(back&&venue){
   selectActivity(venue.theme);
   if(typeof back==='function')back();
  }else render();
 }
 async function send(command,fields={}){
  if(!room||command!=='leave'&&!allowed())return;
  const attempt=revision;
  if(command==='join'){
   if(joining)return;
   audio();joining=true;el('gameReturn').disabled=true;
  }
  const status=await action('game',{activity:room.theme,command,...fields});
  if(attempt!==revision)return;
  if(command==='join'){joining=false;el('gameReturn').disabled=false;}
  submitted=false;
  if(status===204){
   if(command==='join'){
    if(!allowed()){void send('leave');return;}
    focus();
   }
   if(command==='leave')leaveView();
  }else if(status===429)feedback('动作恢复中');
  else if(status===422)feedback('体力不足，稍等恢复');
  else if(status===409)feedback(sport()?'同伴正在出手，请稍候':'等待对手或角色恢复');
  else feedback('操作未完成，请重试。');
 }
 function begin(source,x){
  if(!sport()||!allowed()||busy||submitted)return;
  focus();
  if(charge?.latched){release();return;}
  if(charge)return;
  charge={source,start:performance.now(),tempo:round().tempo,x,aim};
  render();
 }
 function release(){
  if(!charge)return;
  const power=Math.round(powerAt(performance.now()));
  charge=null;submitted=true;render();
  tone(125,43,.12);
  void send(sport().command,{power,aim:Math.round(aim)});
 }
 function finish(source){
  if(!charge||charge.source!==source||charge.latched)return;
  if(performance.now()-charge.start<190){charge.latched=true;render();}
  else release();
 }
 function cancel(){
  arrows.clear();
  if(charge){charge=null;render();setInput();}
 }
 for(const b of [...buttons,el('playBall')]){
  const command=b.dataset.gameCommand;
  if(command&&!['kick','shoot'].includes(command)){
   b.onclick=()=>send(command,{target:targetId||''});continue;
  }
  b.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary)return;
   e.preventDefault();b.setPointerCapture(e.pointerId);begin(e.pointerId,e.clientX);
  };
  b.onclick=e=>{if(!e.detail&&!e.pointerType){begin('assist');finish('assist');}};
  b.oncontextmenu=e=>e.preventDefault();
 }
 window.addEventListener('pointermove',e=>{
  if(sport()&&charge?.source===e.pointerId&&!charge.latched)
   aim=clamp(charge.aim+(e.clientX-charge.x)*100/Math.min(165,innerWidth*.32));
 });
 // Tap the pitch to pick a side between attempts or while the meter is running.
 el('stage').addEventListener('pointerdown',e=>{
  if(!active||!sport()||busy||e.target.tagName!=='CANVAS'||e.button!==0)return;
  const bounds=el('stage').getBoundingClientRect();
  const x=e.clientX-bounds.left-bounds.width/2;
  aim=clamp(arena?.aimAt(2*x/bounds.width)??x*100/Math.min(bounds.width*.2,bounds.height*.24));
  setInput(charge?powerAt(performance.now()):0);
 });
 window.addEventListener('pointerup',e=>finish(e.pointerId));
 window.addEventListener('pointercancel',e=>{if(charge?.source===e.pointerId)cancel();});
 window.addEventListener('blur',cancel);
 el('gameReturn').onclick=()=>me()?send('leave'):leaveView();
 el('gameAdjust').onclick=el('gameFocus').onclick=focus;
 el('cycleTarget').onclick=()=>{
  const list=opponents();
  targetId=list[(list.findIndex(p=>p.id===targetId)+1)%list.length]?.id;
 };
 document.addEventListener('keydown',e=>{
  if(!room||document.body.classList.contains('watch-focus')||e.repeat||e.ctrlKey||e.metaKey||e.altKey||document.body.classList.contains('seat-cinema')||
   e.target.closest('input,textarea,select,[contenteditable]')||document.querySelector('#home:not([hidden]),dialog[open]'))return;
  const key=e.key.toLowerCase();
  if(key==='escape'&&active&&!document.querySelector('aside:not([hidden])')){e.preventDefault();el('gameReturn').click();return;}
  if(document.querySelector('aside:not([hidden]):not(#gamesPanel)'))return;
  if(active&&sport()&&['arrowleft','arrowright'].includes(key)){e.preventDefault();arrows.add(key);return;}
  if(sport()?.key===key){e.preventDefault();begin(key);return;}
  if(!me()?.hp)return;
  if(key==='q'){el('cycleTarget').click();return;}
  const command={j:'punch',k:'heavy',l:'dodge'}[key];
  if(command){e.preventDefault();void send(command,{target:targetId||''});}
 });
 document.addEventListener('keyup',e=>{const key=e.key.toLowerCase();arrows.delete(key);finish(key);});
 function clear(){
  revision++;cancelAnimationFrame(frame);frame=0;
  joining=false;el('gameReturn').disabled=false;
  scorePending=false;visibleScores={};
  venue=returnTarget=room=undefined;message='';messageUntil=0;busy=submitted=false;observed=0;
  leaveView();
  el('gameHud').hidden=el('playBall').hidden=true;
  text(el('gameStatus'),'');text(el('gameFeedback'),'');
 }
 function selectActivity(kind){
  revision++;charge=null;submitted=false;observed=0;messageUntil=0;
  visibleScores={};arrows.clear();aim=0;
  // The last activity snapshot may predate a completed shot. Keep the room clock.
  room={...venue,theme:kind,game:{...venue.games[kind],serverTime:serverTime()}};
  sync();
 }
 return {
  open(kind,back){
   if(active||!arena||venue?.status!=='joined'||!venue.games?.[kind])return false;
   returnTarget=back;
   if(!allowed()){returnTarget=null;return false;}
   selectActivity(kind);
   focus();
   if(kind==='esports'&&!me()&&room.game.fighters.length<4)void send('join');
   return true;
  },
  update(next){
   if(venue&&(venue.theme!==next.theme||venue.capacity!==next.capacity||venue.scope!==next.scope||venue.selfId!==next.selfId))clear();
   venue=next;
   const kind=returnTarget?room.theme:next.theme;
   room={...next,theme:kind,game:next.games?.[kind]??next.game};sync();
  },
  receive(game){
   if(!venue)return;
   const kind=game.activity??venue.theme;
   if(venue.games)venue.games[kind]=game;
   if(kind===room.theme){room={...room,game};sync();}
  },
  clear,
 };
}
