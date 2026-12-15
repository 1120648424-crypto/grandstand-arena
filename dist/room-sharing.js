import {screenCast} from './screen-cast.js';
import {sharedSource} from './shared-source.mjs';

const el=id=>document.getElementById(id);
export function roomSharing(media,send,notify){
 const box=el('shareBox'),input=el('sharedUrl'),note=el('shareNote'),follow=el('followLink');
 let share,self,seq=0,role='local',waiting=false;
 const cast=screenCast(media,send,notify);
 async function publish(href){
  const source=sharedSource(href);
  if(!source||source.kind==='external'){
   media.feedback('此链接不支持直接播放，请打开原站后选择投屏给好友。');return;
  }
  if(share?.href===source.href){media.endCast();media.retry();return;}
  if(await send({kind:'share',href:source.href}))el('panel').hidden=true;
 }
 function room(next){
  if(next.status!=='joined')return;
  role=next.hostId===next.selfId?'host':next.scope.startsWith('private:')?'guest':'local';
  media.policy(role,publish);
  if(role==='guest'){
   el('linkForm').hidden=true;
   box.open=true;
   if(next.hostId==null&&!waiting)media.waiting();
   if(next.hostId&&waiting)media.resumeRoom();
   waiting=next.hostId==null;
  }
  label();
 }
 const watching=()=>!!share&&media.following(share.key);
 media.onSourceChange(label);
 const own=()=>share&&self===share.owner;
 function label(){
  media.readOnly(role==='guest'||(watching()&&!own()));
  follow.textContent=watching()?'退出跟看':'加入观看';
  el('roomShare').lastChild.textContent=role==='guest'?'跟随房主':share?(own()?'管理共享':'加入共享'):'房间共享';
  el('roomShare').classList.toggle('live-share',!!share);
 }
 function toggle(){
  if(!share||role!=='local')return;
  if(watching())media.endShared(share.key);
  else{
   const source=sharedSource(share.href);
   if(!source||source.kind==='external')return;
   media.watchShared(source,share.key);
   el('panel').hidden=true;
  }
  label();
 }
 el('linkForm').onsubmit=async e=>{
  e.preventDefault();
  const source=sharedSource(input.value);
  if(!source){note.textContent='请输入完整的 HTTPS 视频或网页链接。';return;}
  if(role==='guest')return;
  if(!await send({kind:'share',href:source.href}))note.textContent='已有其他人在共享，或房间尚未连接。';
 };
 el('stopLink').onclick=()=>{if(own())void send({kind:'share',key:share.key,stop:true});};
 follow.onclick=toggle;
 function playback({key,playback}){
  if(!share||key!==share.key||own()||!playback||playback.seq<=(share.playback?.seq||0))return;
  share.playback=playback;
  if(watching())media.syncPlayback(key,playback);
 }
 media.onSharedVideo((key,video,signal)=>{
  if(!watching()||key!==share?.key)return;
  if(own()){
   const publish=()=>{
    if(share?.key===key&&Number.isFinite(video.duration))
     void send({kind:'playback',key,seq:++seq,paused:video.paused,time:video.currentTime});
   };
   for(const type of ['play','pause','seeked','ended'])video.addEventListener(type,publish,{signal});
   if(role==='host'){
    const timer=setInterval(()=>{if(!video.paused)publish();},5000);
    signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
   }
   publish();
  }else if(share.playback)media.syncPlayback(key,share.playback);
 });
 function sync(next,id,people,screen){
  self=id;
  const changed=share?.key!==next?.key;
  if(changed&&watching()&&(!next||role==='local'||sharedSource(next.href)?.kind==='external'))media.endShared(share.key);
  share=next;
  const source=next&&sharedSource(next.href);
  const name=people.find(p=>p.id===share?.owner)?.name||'房友';
  el('linkForm').hidden=role==='guest'||!!share&&!own();
  el('stopLink').hidden=!own();
  follow.hidden=role!=='local'||!source||source.kind==='external';
  const open=el('openShared');
  open.hidden=!source;
  if(source)open.href=source.href;else open.removeAttribute('href');
  note.textContent=source?(own()?'你':name)+' 正在共享 '+source.host+
    (source.kind==='external'?' · 此网页请在原站打开':source.kind==='video'?' · 点播支持同步进度':' · 各自加载官方播放器'):
    '全房限一人共享。只发送链接，不录屏。请勿粘贴私人或带密钥的地址。';
  if(role!=='local'){
   if(screen)note.textContent=role==='host'?'正在将投屏画面发送给房内好友。':'正在跟随房主投屏，画面由房主控制。';
   else if(!source)note.textContent=role==='host'?'好友会自动跟随你的直播源。需要同一画面时，点「投屏给好友」。':'自动跟随房主，直播源与投屏由房主控制。';
  }
  if(changed&&source){
   box.open=true;
   box.classList.add('sharing');
   if(role!=='local'&&source.kind!=='external'){
    media.watchShared(source,share.key);
    if(role==='host')el('panel').hidden=true;
   }else if(own()&&source.kind!=='external')toggle();
   else notify(note.textContent+'，点「直播源」查看。',5500);
  }
  if(changed&&!source){box.classList.remove('sharing');notify('房间共享已结束');}
  cast.sync(screen,id,people);
  label();
 }
 return {room,sync,playback,signal:cast.signal,clear(){
  cast.clear();
  if(role==='host'){media.policy('local');media.endCast();}
  else media.policy('local');
  role='local';waiting=false;
  sync(null,null,[]);box.open=false;input.value='';
 }};
}
