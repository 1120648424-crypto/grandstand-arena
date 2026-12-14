function routes(m){
 const {roomId,channel}=m.broadcast||{};
 if(m.example||!(m.end>Date.now()))return [];
 if(channel==='cctv5'||channel==='cctv5plus')
  return [{name:m.platform,channel,official:'https://tv.cctv.com/live/'+channel+'/'}];
 if(!/^\d{1,12}$/.test(roomId))return [];
 const lines=[{name:'虎牙',src:'https://liveshare.huya.com/iframe/'+roomId,official:'https://www.huya.com/'+roomId}];
 // The Bilibili player requires the full room id, not the public alias 6.
 if(roomId==='660000'&&m.cls==='lol'&&/解说主持杯/.test(m.event)){
  lines.unshift({name:'哔哩哔哩',src:'https://www.bilibili.com/blackboard/live/live-activity-player.html?cid=7734200&autoplay=1',
   official:'https://live.bilibili.com/6'});
 }
 return lines;
}

export function schedulePlayer(home){
 const pane=document.querySelector('#schedulePlayer');
 const find=s=>pane.querySelector(s),button=name=>find('[data-mini="'+name+'"]');
 const select=find('select'),screen=find('.mini-screen'),status=find('small'),official=find('a');
 const tab=button('tab');
 tab.hidden=!navigator.mediaDevices?.getDisplayMedia;
 button('full').hidden=!screen.requestFullscreen;
 let active,stream,timer,revision=0,refresh;
 function reset(){
  revision++;
  clearTimeout(timer);
  screen.replaceChildren();
  stream?.getTracks().forEach(t=>t.stop());
  stream=null;
  tab.textContent='接入标签页';
 }
 function close(focus=false,switching=false){
  if(!active)return;
  reset();
  if(focus)active.trigger.focus({preventScroll:true});
  active.trigger.setAttribute('aria-expanded','false');
  active.trigger.textContent='▶ 小窗看';
  active=null;pane.hidden=true;
  if(switching)return;
  home.removeAttribute('data-mini');
  if(refresh){const render=refresh;refresh=null;render();}
 }
 function note(message){
  if(!active)return;
  const m=active.match;
  const prefix=Date.now()<m.ts?m.date+' '+m.time+' 开播，当前为频道节目。':Date.now()>=m.end?'本场预告时段已结束。':'';
  status.textContent=prefix+message;
 }
 function play(){
  reset();
  const route=active.lines[select.selectedIndex];
  official.href=route.official;
  const frame=document.createElement('iframe');
  frame.title=route.name+' · 赛事小窗';
  frame.allow='autoplay; fullscreen; encrypted-media; picture-in-picture';
  frame.allowFullscreen=true;
  if(route.channel){
   // Keep broadcaster code isolated from the app and room data.
   frame.sandbox='allow-scripts';
   frame.srcdoc=document.querySelector('#tvMiniDocument').innerHTML.replace('CHANNEL_ID',route.channel);
  }else{
   frame.src=route.src;
   frame.onload=()=>{
    if(frame!==screen.firstChild||stream)return;
    clearTimeout(timer);
    note(active.lines.length>1?'无画面时可切换上方线路。':'无画面时可打开原站。');
   };
  }
  note('正在连接'+route.name+'…');
  timer=setTimeout(()=>note('加载较慢，请切换线路或打开原站。'),12000);
  screen.append(frame);
 }
 window.addEventListener('message',event=>{
  if(!active||event.origin!=='null'||!event.source||event.source!==screen.querySelector('iframe[sandbox]')?.contentWindow)return;
  const message={playing:'',restricted:'本节目有版权限制，请以原站为准。',failed:'播放器连接失败，可重试或打开原站。'};
  const key=event.data?.tvMini;
  if(typeof key!=='string'||!Object.hasOwn(message,key))return;
  clearTimeout(timer);note(message[key]);
 });
 select.onchange=button('reload').onclick=play;
 button('close').onclick=()=>close(true);
 button('full').onclick=()=>screen.requestFullscreen().catch(()=>note('请使用播放器内的全屏键。'));
 tab.onclick=async()=>{
  if(stream){play();return;}
  const token=++revision;
  clearTimeout(timer);
  note('请选择已在原站播放的标签页，仅在本机显示。');
  try{
   const capture=await navigator.mediaDevices.getDisplayMedia({
    video:{displaySurface:'browser'},audio:true,selfBrowserSurface:'exclude',monitorTypeSurfaces:'exclude'
   });
   const track=capture.getVideoTracks()[0];
   if(token!==revision||track?.getSettings().displaySurface!=='browser'){
    capture.getTracks().forEach(t=>t.stop());
    if(token===revision)note('只支持单个播放标签页。');
    return;
   }
   reset();stream=capture;
   const video=document.createElement('video');
   video.playsInline=true;video.controls=true;video.srcObject=stream;
   screen.append(video);
   track.onended=()=>{if(capture===stream)play();};
   tab.textContent='停止接入';
   note('当前为本机标签页，未共享给房友。');
   video.play().catch(()=>{if(stream===capture)note('点播放键继续观看。');});
  }catch{if(token===revision)note('未接入标签页，可继续使用原线路。');}
 };
 function card(match,details){
  const lines=routes(match);
  if(!lines.length)return details;
  const row=document.createElement('div'),trigger=document.createElement('button');
  row.className='sched-entry';
  if(lines.length>1)details.querySelector('.sched-date').textContent=match.date+' · B站 / 虎牙 免费看';
  trigger.className='sched-play';trigger.type='button';
  trigger.textContent='▶ 小窗看';
  trigger.setAttribute('aria-label',match.left+' 对 '+match.right+' 小窗播放');
  trigger.setAttribute('aria-expanded','false');
  trigger.setAttribute('aria-controls','schedulePlayer');
  trigger.onclick=()=>{
   if(active?.trigger===trigger){close();return;}
   if(active)close(false,true);
   active={match,lines,trigger};
   trigger.textContent='收起';
   trigger.setAttribute('aria-expanded','true');
   select.replaceChildren(...lines.map(line=>new Option(line.name,line.name)));
   select.disabled=lines.length===1;
   home.dataset.mini='';
   find('#miniTitle').textContent=match.left+'  vs  '+match.right;
   pane.hidden=false;
   play();
   pane.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  };
  row.append(details,trigger);
  return row;
 }
 document.addEventListener('keydown',e=>{
  if(active&&e.key==='Escape'&&!document.fullscreenElement&&!document.querySelector('dialog[open],aside:not([hidden])'))close(true);
 });
 window.addEventListener('pagehide',()=>close());
 return {close,card,render(draw){
  // Schedule refresh must not reload an active player.
  if(active)refresh=draw;else draw();
 }};
}
