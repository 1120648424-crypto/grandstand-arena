import {throwTray} from './throw-tray.js';
import {throwable,releaseMs} from './throwables.mjs';
const el=id=>document.getElementById(id);
function button(label,fn){
 const b=document.createElement('button');
 b.textContent=label;b.onclick=fn;
 return b;
}
export function spectatorUI({arena,controls,send,notify,effects,bar}){
 const panel=el('spectatorPanel'),list=el('spectatorList'),request=el('cageRequest');
 let selected,people=[],self,invite,timer,anchor;
 const reply=el('gestureReply');
 const others=()=>people.filter(p=>p.id!==self);
 const tray=throwTray({choose,act,others,notify});
 let replyTo,replyTimer;
 function clearReply(){
  clearTimeout(replyTimer);
  replyTo=null;reply.hidden=true;reply.onclick=null;
 }
 function offerReply(who,value){
  if(document.hidden||document.body.matches('.watch-focus,.playing'))return;
  const item=throwable(value);
  const verb=item?'扔回'+value.slice(1):{击掌:'再击个掌',碰杯:'回请一轮 · 2 积分',拥抱:'回抱'}[value];
  if(!verb)return;
  replyTo=who.id;
  reply.textContent=who.name+' · '+verb;
  reply.onclick=()=>act(who,value);
  replyTimer=setTimeout(()=>{
   reply.hidden=false;
   replyTimer=setTimeout(clearReply,5000);
  },item?releaseMs+item.flight:2150);
 }
 function choose(id,point){
  anchor=point;
  const peers=others();
  const who=peers.find(p=>p.id===id);
  selected=who?.id;
  el('spectatorName').textContent=who?.name||(tray.selected()?tray.selected().value+' · 选房友':'同房互动');
  list.replaceChildren();
  if(who){
   list.append(tray.row(who));
   for(const value of ['碰杯','击掌','拥抱']){
    list.append(button(value==='碰杯'?'碰杯 · 2 积分':value,()=>act(who,value)));
   }
   list.append(button('邀请进八角笼',()=>act(who,'八角笼')),button('换个人',()=>choose(null,anchor)));
  }else{
   for(const [index,p] of peers.entries()){
    const label=p.name+(peers.some(q=>q!==p&&q.name===p.name)?' · '+(index+1)+' 号':'')+(p.mic?' · 语音中':'');
    list.append(button(label,()=>{if(!tray.target(p))choose(p.id,anchor);}));
   }
   if(!peers.length)list.textContent='等朋友进房后，点击人物就能互动。';
   list.append(button('好友与语音',()=>{panel.hidePopover();el('fanToggle').click();el('fanNav').querySelector('[data-tab-f="social"]').click();}));
  }
  if(!panel.matches(':popover-open'))panel.showPopover();
  const w=panel.offsetWidth,h=panel.offsetHeight;
  const right=point&&point.x+w+90<innerWidth,left=point&&point.x>w+90;
  const x=right?point.x+80:left?point.x-w-80:(point?.x??innerWidth-16)-w/2;
  const y=point?point.y-(left||right?h*.65:h+65):innerHeight-h-95;
  panel.style.left=Math.max(8,Math.min(innerWidth-w-8,x))+'px';
  panel.style.top=Math.max(8,Math.min(innerHeight-h-8,y))+'px';
 }
 async function act(who,value){
  clearReply();tray.disarm();
  panel.hidePopover();
  if(value==='碰杯'){
   await bar.round(()=>send({kind:'gesture',target:who.id,value}));
   return;
  }
  const cage=value==='八角笼';
  if(await send({kind:cage?'cage':'gesture',target:who.id,value})&&cage)notify('已邀请 '+who.name+' 进入八角笼');
 }
 function dismiss(){clearTimeout(timer);invite=null;request.hidden=true;}
 function receive(msg){
  const {type,from,target,value}=msg;
  if(type==='gesture'){
   if(document.hidden||document.body.matches('.watch-focus,.playing'))return;
   arena?.interact(value,from.id,target.id);
   const involved=self===from.id||self===target.id;
   const item=throwable(value);
   if(!involved){if(item)tray.observe(item,from,target);return;}
   const other=self===from.id?target:from;
   clearReply();
   if(self===target.id)offerReply(other,value);
   if(item){
    const name=value.slice(1);
    notify(self===from.id?'向 '+other.name+' 扔了'+name:other.name+' 向你扔了'+name,1800);
    if(self===from.id)bar.paired(value,other.id);
    else tray.incomingHit(item,other,()=>!arena?.thirdPerson());
   }else{
    if(!bar.paired(value,other.id))effects(({击掌:'high',拥抱:'hug',碰杯:'cup'})[value]);
    notify('和 '+other.name+' '+value+'！');
   }
  }else if(type==='cage'){
   dismiss();invite=msg;request.hidden=false;
   request.querySelector('strong').textContent=from.name+' 邀你进八角笼';
   timer=setTimeout(dismiss,20000);
  }else if(type==='cageResult'){
   dismiss();
   if(!msg.accepted){notify('本次邀请已取消');return;}
   for(const p of document.querySelectorAll('aside:not([hidden])'))p.hidden=true;
   if(document.body.classList.contains('watch-focus'))el('watchBack').click();
   if(!controls().play('esports','room'))notify('当前暂时无法进入，请结束其他活动。');
  }
 }
 for(const [id,accepted] of [['cageYes',true],['cageNo',false]])el(id).onclick=()=>{
  if(invite)void send({kind:'cageAnswer',accepted,target:invite.from.id,key:invite.key});
  dismiss();
 };
 el('stage').addEventListener('spectator-select',e=>{
  const who=others().find(p=>p.id===e.detail.id);
  if(!tray.target(who))choose(e.detail.id,e.detail);
 });
 el('spectatorClose').onclick=()=>{tray.disarm();panel.hidePopover();};
 el('presence').onclick=el('roomSocial').onclick=el('chooseViewer').onclick=()=>choose();
 function pause(){
  clearReply();tray.clear();bar.stop();
  anchor=selected=null;
  panel.hidePopover();
 }
 return {choose,receive,act,pause,update(id,roster){
  // Score and cheer updates should not rebuild a menu under the pointer.
  const changed=people.length!==roster.length||roster.some((p,i)=>
   p.id!==people[i].id||p.name!==people[i].name||p.mic!==people[i].mic);
  self=id;people=roster;tray.sync(others());
  if(replyTo&&!people.some(p=>p.id===replyTo))clearReply();
  if(invite&&!people.some(p=>p.id===invite.from.id))dismiss();
  if(changed&&panel.matches(':popover-open'))choose(selected,anchor);
 },clear(){pause();people=[];dismiss();}};
}
