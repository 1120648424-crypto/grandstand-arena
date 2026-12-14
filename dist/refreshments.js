import {handView} from './hand-view.js';

const el=id=>document.getElementById(id);
const prices={single:1,round:2};
const duration=3000;

export function refreshments({data,save,controls,arena,room,stopSmoke}){
 const hands=handView(),feedback=el('sipFeedback');
 let lock=0,clearFeedback,clearBlur,roundPending=false;
 const triggers=document.querySelectorAll('[data-drink]');
 function message(text,ms=1900){
  clearTimeout(clearFeedback);
  feedback.textContent=text;
  feedback.hidden=false;
  clearFeedback=setTimeout(()=>feedback.hidden=true,ms);
 }
 function update(){
  el('storePoints').textContent=data.points+' 积分';
  el('fPoints').textContent=data.points+' 积分  ·  '+data.tickets.length+' 场纪念票';
  el('drinkBalance').textContent='余额 '+data.points+' 积分';
  el('drinkProgress').textContent='喝酒 '+(data.cups||0)+'/10 · 抽烟 '+(data.smokes||0)+'/5';
  for(const b of triggers)b.title='喝酒 · 1 积分 / 杯 · 余额 '+data.points+' · B';
 }
 function count(drinking){
  const key=drinking?'cups':'smokes',limit=drinking?10:5;
  const n=((data[key]||0)+1)%limit;
  data[key]=n;
  save();update();
  if(!n){
   clearTimeout(clearBlur);
   document.body.dataset.haze=key;
   message((drinking?'微醺':'烟雾缭绕')+' · 视野模糊 3 秒',duration);
   clearBlur=setTimeout(()=>delete document.body.dataset.haze,duration);
  }else if(drinking){
   message('已喝 '+n+'/10 杯 · 余 '+data.points+' 积分');
  }else if(n===4)message('已抽 4/5 次 · 下次视野会模糊 3 秒');
 }
 function available(cost){
  if(!['joined','local'].includes(room()?.status)||document.hidden)return false;
  if(lock>performance.now()||roundPending)return false;
  if(!Number.isFinite(data.points)||data.points<cost){
   message('积分不足 · 需要 '+cost+' 积分，完成观赛可获得积分');
   return false;
  }
  return true;
 }
 function foreground(){
  return !arena?.thirdPerson()||document.body.matches('.playing,.watch-focus,.seat-cinema');
 }
 function single(table=false){
  if(!available(prices.single))return false;
  if(!controls().send('reaction',{type:'drink'}))return false;
  lock=performance.now()+(table?2000:2150);
  data.points-=prices.single;
  count(true);
  stopSmoke();
  if(!table&&foreground())hands.show('喝酒');
  else hands.stop();
  return true;
 }
 // Reserve both cups until the room confirms the partner is still present.
 async function round(send){
  if(!available(prices.round))return false;
  roundPending=true;
  data.points-=prices.round;
  update();
  let accepted=false;
  try{
   accepted=await send();
   if(accepted){
    lock=performance.now()+2150;
    count(true);
   }
   return accepted;
  }finally{
   roundPending=false;
   if(!accepted){data.points+=prices.round;save();update();}
  }
 }
 function paired(kind,id){
  if(!foreground())return false;
  stopSmoke();
  const other=room()?.players.find(p=>p.id===id);
  hands.show(kind,other?.appearance);
  return true;
 }
 function clear(){
  hands.stop();
  clearTimeout(clearFeedback);clearTimeout(clearBlur);
  delete document.body.dataset.haze;
  feedback.hidden=true;
 }
 for(const b of triggers)b.onclick=()=>single();
 document.addEventListener('keydown',event=>{
  if(event.code!=='KeyB'||event.repeat||event.ctrlKey||event.altKey||event.metaKey||
     !el('home').hidden||event.target.closest('input,textarea,select,[contenteditable]')||
     document.querySelector('dialog[open]'))return;
  event.preventDefault();single();
 });
 update();
 return {single,round,paired,update,clear,stop:hands.stop,
  gesture(){if(foreground())hands.show('以下犯上');},
  endGesture(){if(el('handView').dataset.gesture==='以下犯上')hands.stop();},
  smoke(){hands.stop();count(false);}};
}
