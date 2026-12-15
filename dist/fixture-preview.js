import {observeScores,asFixture} from './schedule-sync.js';
import {angle,formatOf} from './match-picks.mjs';
import {percentages} from './forecast.mjs';

const el=id=>document.getElementById(id);
const text=(id,value)=>{el(id).textContent=value;};
// One reproducible sample from a neutral matchup. The seed distinguishes
// fixtures without assigning a team a stronger rating based on its name.
function scenario(match,key){
 const format=formatOf(match);
 let seed=Array.from(key).reduce((hash,c)=>(Math.imul(hash,31)+c.codePointAt(0))>>>0,17);
 function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
 }
 function goals(rate){
  let p=Math.exp(-rate),sum=p,n=0;
  const draw=random();
  while(draw>sum&&n<30){p*=rate/++n;sum+=p;}
  return n;
 }
 function possessions(count){
  let total=0;
  for(let i=0;i<count;i++){
   const draw=random();
   total+=draw<.48?0:draw<.54?1:draw<.85?2:3;
  }
  return total;
 }
 const base=match.score||[0,0];
 let score,method;
 if(format==='bo3'||match.cat==='网球'){
  score=[...base];
  while(Math.max(...score)<2)score[random()<.5?0:1]++;
  method='三局两胜';
 }else if(format==='basketball'){
  score=[possessions(98),possessions(98)];
  if(score[0]===score[1])score[random()<.5?0:1]+=2;
  method='每队 98 回合';
 }else{
  const rate=({足球:1.3,冰球:3,棒球:4.4})[match.cat];
  if(typeof rate==='number'){
   score=[goals(rate),goals(rate)];
   method='每队均值 '+rate;
  }else{
   const profile=({美式橄榄球:[23,7],橄榄球:[22,8],板球:[156,24],澳式橄榄球:[84,16]})[match.cat];
   if(!Array.isArray(profile))return null;
   score=base.map(()=>Math.round(profile[0]+(random()+random()-1)*profile[1]));
   method='示例情景';
  }
 }
 if(score.some((x,i)=>x<base[i]))return null;
 let explanation='同实力模拟 · '+method;
 if(format){
  const [a,draw,b]=percentages({format,a:0,b:0,minute:0});
  explanation+=' · 左胜 '+a+'%'+(draw?' / 平 '+draw+'%':'')+' / 右胜 '+b+'%';
 }
 return {score,explanation};
}
let current;
observeScores(({games})=>{
 const dialog=el('fixturePreview');
 if(!dialog?.open||!dialog.dataset.game)return;
 const game=games.find(g=>g.id===dialog.dataset.game);
 if(!game)return;
 const {match,watch}=current;
 if(game.a===match.a&&game.b===match.b&&game.phase===match.phase&&game.clock===match.clock&&!!game.stale===!!match.stale)return;
 preview(asFixture(game),watch,true);
});
export function preview(m,watch,updating=false){
 const dialog=el('fixturePreview'),form=el('fixtureForm'),del=el('fixtureDelete');
 if(dialog.parentElement!==document.body)document.body.append(dialog);
 const a=el('predictionA'),b=el('predictionB');
 current={match:m,watch};
 if(m.source==='ESPN'&&m.id)dialog.dataset.game=m.id;
 else delete dialog.dataset.game;
 const key='arena.pick.v1.'+JSON.stringify([m.cat,m.event,m.left,m.right,m.id||m.ts||m.day,m.time]);
 const sim=scenario(m,key);
 const ended=/^(ft|aet|ap|finished|match finished|final|after penalties|ended)$/i.test(m.status||'');
 const cancelled=/postponed|cancelled|canceled|abandoned/i.test(m.status||'');
 const closed=ended||cancelled;
 const status=cancelled?'赛程变更':ended?'已结束':m.score?'进行中':'赛事预览';
 text('fixtureMeta',[m.cat,status,m.clock,m.stale?'缓存':null,m.example?'示例赛程':m.source||(m.cls==='sports'?'TheSportsDB':'Liquipedia')].filter(Boolean).join('  ·  '));
 text('fixtureTitle',m.event);
 text('fixtureA',m.left);text('fixtureB',m.right);
 text('fixtureVS',m.score?m.score.join(' ∶ '):'VS');
 text('fixtureTime',[m.date,m.time,m.platform==='直播'?'':m.platform].filter(Boolean).join('   ·   '));
 text('fixtureAngle',closed?'':angle(m));
 text('fixtureLabel',cancelled?'赛程变更':ended?'最终比分':'比分预测');
 text('fixtureScore',closed?(m.score?.join(' ∶ ')||'—'):sim?.score.join(' ∶ ')||'你来预测');
 text('fixtureMethod',closed?(cancelled?'本场预测已关闭。':m.score?'全场结束':'暂未公布比分'):(sim?'赛前参考 · '+sim.explanation:'输入你看好的双方得分。'));
 form.hidden=closed;
 const note=(pair)=>{
  del.hidden=!pair;
  text('fixtureNote',pair?'我的预测  '+pair.join(' ∶ '):closed?'':'按上方对阵顺序填写，保存在本机。');
 };
 function set(pair){
  a.value=pair?.[0]??'';b.value=pair?.[1]??'';
 }
 a.setAttribute('aria-label',m.left+' 预测得分');b.setAttribute('aria-label',m.right+' 预测得分');
 let saved;
 try{saved=JSON.parse(localStorage.getItem(key));}catch{}
 if(!Array.isArray(saved)||saved.length!==2||!saved.every(Number.isInteger))saved=null;
 if(!updating)set(saved||sim?.score);
 if(!updating||closed)note(saved);
 form.onsubmit=e=>{
  e.preventDefault();
  const pair=[a.valueAsNumber,b.valueAsNumber];
  if(m.score&&pair.some((v,i)=>v<m.score[i])){text('fixtureNote','预测的终场得分不能低于当前比分。');return;}
  if(formatOf(m)==='bo3'&&(Math.max(...pair)!==2||pair[0]===pair[1])){
   text('fixtureNote','三局两胜，胜方为 2，另一方为 0 或 1。');return;
  }
  if(m.cat==='篮球'&&pair[0]===pair[1]){text('fixtureNote','请预测加时后的胜负比分。');return;}
  try{localStorage.setItem(key,JSON.stringify(pair));note(pair);}
  catch{text('fixtureNote','浏览器无法保存，请检查本地存储设置。');}
 };
 del.onclick=()=>{
  try{localStorage.removeItem(key);set(sim?.score);note(null);}
  catch{text('fixtureNote','删除失败，请检查本地存储设置。');}
 };
 el('fixtureClose').onclick=()=>dialog.close();
 const broadcast=!closed&&!m.example&&m.end>Date.now()&&m.broadcast;
 const roomId=broadcast?.roomId, channel=broadcast?.channel;
 const direct=!!watch&&/^\d{1,12}$/.test(roomId);
 const tv=['cctv5','cctv5plus'].includes(channel);
 const official=el('fixtureOfficial'),enter=el('fixtureWatch');
 el('fixtureBroadcast').hidden=!(direct||tv);
 enter.hidden=!direct;
 enter.onclick=direct?()=>{dialog.close();watch('public');}:null;
 el('fixtureHost').hidden=!watch||!(direct||tv);
 el('fixtureHost').onclick=()=>{dialog.close();watch('host');};
 official.removeAttribute('href');
 if(direct||tv){
  official.href=direct?'https://www.huya.com/'+roomId:'https://tv.cctv.com/live/'+channel+'/';
  official.textContent=direct?'虎牙原站 ↗':'打开 '+m.platform+' 免费频道 ↗';
  text('fixtureGuide',(Date.now()<m.ts?'尚未到播出时间，打开后会显示当前节目。':'')+
    (direct?'虎牙公开赛事房 · '+roomId:'按央视节目单转播，网络版权以原站为准。'));
 }
 el('fixtureEnter').hidden=closed||direct||tv||el('home').hidden;
 el('fixtureEnter').onclick=()=>{
  if(!el('statsPanel').hidden)el('statsPanel').hidden=true;
  dialog.close();document.querySelector('.home-tab[data-tab="public"]').click();
  const platform=({'虎牙':'huya','哔哩哔哩':'bili','斗鱼':'douyu'})[m.platform];
  if(platform)el('publicPlatform').value=platform;
  el('publicRoomId').focus();el('publicRoomId').scrollIntoView({block:'center'});
 };
 if(!updating){dialog.showModal();dialog.scrollTop=0;}
}
