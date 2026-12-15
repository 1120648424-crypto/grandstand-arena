import {livePlatform,normalizeLiveRoom} from './room-entry.mjs';

const services={
 huya:['虎牙直播','https://www.huya.com/','660000'],
 bili:['哔哩哔哩','https://live.bilibili.com/','23058'],
 douyin:['抖音直播','https://live.douyin.com/',''],
 douyu:['斗鱼直播','https://www.douyu.com/','9999'],
 cctv:['央视体育','https://tv.cctv.com/live/','cctv5 或 cctv5plus'],
 twitch:['Twitch','https://www.twitch.tv/','eslcs'],
 youtube:['YouTube','https://www.youtube.com/watch?v=',''],
 video:['HLS / 视频直链','','']
};
const tabOnly=kind=>kind==='cctv'||kind==='douyin'||kind==='douyu';
function parseSource(kind,raw){
 const value=raw.trim();
 if(!Object.hasOwn(services,kind)||!value)return null;
 let id=value;
 if(['huya','bili','douyu','douyin','cctv'].includes(kind))id=normalizeLiveRoom(kind,value);
 else if(kind==='video'||!/^[-\w]+$/.test(value)){
  try{
   const u=new URL(value);
   if(u.protocol!=='https:'||u.username||u.password)return null;
   if(kind==='youtube'){
    if(u.hostname==='youtu.be')id=u.pathname.slice(1);
    else if(['www.youtube.com','youtube.com','m.youtube.com'].includes(u.hostname))
     id=u.searchParams.get('v')||u.pathname.match(/^\/(?:live|embed)\/([-\w]+)/)?.[1];
    else return null;
   }else if(kind==='twitch'){
    if(!['www.twitch.tv','twitch.tv'].includes(u.hostname))return null;
    id=u.pathname.split('/').filter(Boolean)[0];
   }
  }catch{return null;}
 }
 if(!id||kind==='youtube'&&!/^[-\w]{11}$/.test(id)||kind==='twitch'&&!/^\w{1,32}$/.test(id))return null;
 const [name,base]=services[kind];
 const title=kind==='video'?new URL(id).hostname:name+' · '+id;
 return {kind,id,title,url:base?base+encodeURIComponent(id)+(kind==='cctv'?'/':''):null};
}
function embedURL({kind,id}){
 switch(kind){
  case 'bvideo':return 'https://player.bilibili.com/player.html?bvid='+encodeURIComponent(id)+'&autoplay=1';
  case 'bili':return 'https://www.bilibili.com/blackboard/live/live-activity-player.html?cid='+encodeURIComponent(id);
  case 'huya':return 'https://liveshare.huya.com/iframe/'+id;
  case 'youtube':return 'https://www.youtube.com/embed/'+id+'?autoplay=1';
  case 'twitch':return 'https://player.twitch.tv/?channel='+id+'&parent='+encodeURIComponent(location.hostname)+'&muted=true';
 }
}
let library;
function loadHls(){
 if(window.Hls)return Promise.resolve(window.Hls);
 if(!library)library=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=new URL('./vendor/hls.min.js',import.meta.url);
  script.onload=()=>resolve(window.Hls);
  script.onerror=()=>{library=null;script.remove();reject(Error('HLS unavailable'));};
  document.head.append(script);
 });
 return library;
}
export function sourceHint(kind){
 return kind==='video'?'https://…/live.m3u8':services[kind]?.[2]?'如 '+services[kind][2]:'粘贴链接或输入编号';
}
export function initMedia(screen,controls){
 controls.innerHTML=`
  <section class="stream-current">
    <div><b id="activeStream"></b><small id="streamState" role="status"></small></div>
    <select id="sourceQuality" aria-label="视频清晰度" title="视频清晰度" hidden></select>
    <button type="button" id="reloadSource">重载</button>
    <button type="button" id="endMirror" hidden>结束投屏</button>
  </section>
  <button type="button" id="restoreRoom" hidden>恢复房间直播源</button>
  <form class="arena-media">
   <label>直播平台<select id="streamPlatform"></select></label>
   <label><span id="sourceLabel"></span><input id="streamId" autocomplete="off" required></label>
   <button id="connectSource" class="primary">连接大屏</button>
   <small role="status" id="sourceNotice"></small>
   <div class="cast-guide">
    <strong>本机投屏</strong>
    <small id="castHint"></small>
    <a id="official" target="_blank" rel="noopener noreferrer">打开官方直播间 ↗</a>
    <button type="button" id="mirror">选择直播标签页</button>
    <button type="button" id="copyArena" hidden>复制竞技场地址</button>
   </div>
  </form>
  <details id="shareBox">
   <summary>房间共享 · 发链接一起看</summary>
   <p id="shareNote">全房限一人共享。只发送链接，不录屏。</p>
   <form id="linkForm">
    <input id="sharedUrl" type="url" required autocomplete="off" maxlength="2048" aria-label="共享链接" placeholder="粘贴直播、电影或视频的 HTTPS 链接">
    <button class="primary">共享到房间</button>
   </form>
   <div class="social-row">
    <button id="followLink" hidden>加入观看</button>
    <button id="stopLink" hidden>停止共享</button>
    <a id="openShared" hidden target="_blank" rel="noopener noreferrer">打开原站 ↗</a>
   </div>
  </details>`;
 const el=id=>document.getElementById(id);
 const form=controls.querySelector('form'),select=el('streamPlatform'),input=el('streamId');
 const notice=el('sourceNotice'),official=el('official'),mirror=el('mirror'),stop=el('endMirror');
 const jump=el('jumpLive'),retryButton=el('reloadSource');
 const qualityMenus=[el('watchQuality'),el('sourceQuality')];
 const supported=!!navigator.mediaDevices?.getDisplayMedia&&document.permissionsPolicy?.allowsFeature('display-capture')!==false;
 const unsupported='此浏览器不支持投屏，可前往官方直播间观看，或复制看台地址到桌面浏览器。';
 for(const [key,[name]] of Object.entries(services))select.add(new Option(name,key));
 let onVideo,onSourceChange,onCapture,publishSource;
 let role='local';
 function readOnly(locked){
  screen.inert=locked;
  document.body.classList.toggle('guest-screen',locked);
  if(locked&&screen.contains(document.activeElement))document.activeElement.blur();
  for(const button of [el('watchSource'),el('sourceSwitch'),retryButton,...qualityMenus,jump])button.disabled=locked;
  if(current?.node?.tagName==='VIDEO')current.node.controls=!locked;
 }
 function policy(next,publish){
  publishSource=publish;
  if(next===role)return;
  role=next;
  const guest=role==='guest',host=role==='host';
  readOnly(guest);
  form.hidden=guest;
  const castButton=el('castNow');
  castButton.hidden=guest;
  castButton.title=host?'选择标签页，将画面和所选音频发送给房内所有好友':'本机投屏 · 仅自己可见';
  castButton.querySelector('span').textContent=host?'投屏给好友':'投屏';
  castButton.setAttribute('aria-label',host?'投屏给好友':'投屏');
  if(host&&current?.source&&tabOnly(current.source.kind))slate(current.source);
  if(guest){
   el('restoreRoom').hidden=true;
   el('roomCodeBar')?.remove();
   if(current?.source&&tabOnly(current.source.kind))slate(current.source,'等待房主投屏。');
  }
  fields(select.value,input.value);
 }
 let current=null,pending=null,roomSource=null,captureAttempt=0,noticeTimer;
 const draft=()=>parseSource(select.value,input.value);
 function fields(kind,id=''){
  select.value=kind;
  input.value=id;
  input.placeholder=sourceHint(kind);
  el('sourceLabel').textContent=kind==='video'?'HTTPS 视频地址':kind==='youtube'?'视频 ID 或链接':kind==='twitch'?'频道名或链接':'房间号或官方链接';
  el('connectSource').hidden=tabOnly(kind);
  el('castHint').textContent=supported?(role==='host'?'所选标签页或窗口会发给全房好友。勾选共享音频可同步声音。':'打开已登录的直播间，选中该标签页并勾选共享音频。仅自己可见。'):unsupported;
  mirror.hidden=!supported;el('copyArena').hidden=supported;
  notice.textContent=tabOnly(kind)?'该平台需要在官方直播间播放后投屏。':role==='host'?'切台会将播放链接发给全房好友，请勿填写私人或带密钥的地址。':'切换仅影响你的画面。';
  links();
 }
 function links(){
  const source=draft();
  official.hidden=select.value==='video';
  if(source?.url)official.href=source.url;
  else official.removeAttribute('href');
 }
 select.onchange=()=>fields(select.value);
 input.oninput=()=>{
  const value=input.value.trim();
  let platform=livePlatform(value);
  if(!platform&&/^https:\/\//i.test(value)){
   if(parseSource('youtube',value))platform='youtube';
   else if(parseSource('twitch',value))platform='twitch';
   else if(/\.(m3u8|mp4|webm)(?:[?#]|$)/i.test(value)&&parseSource('video',value))platform='video';
  }
  if(platform&&platform!==select.value)fields(platform,input.value);
  else links();
 };
 official.onclick=e=>{
  if(!draft()){e.preventDefault();invalid();return;}
  notice.textContent='保留官方直播间，回到看台后选择该标签页。';
 };
 el('copyArena').onclick=async()=>{
  try{await navigator.clipboard.writeText(location.href);notice.textContent='已复制看台地址。';}
  catch{notice.textContent='请复制浏览器地址栏中的看台网址。';}
 };
 function invalid(){
  notice.textContent=select.value==='video'?'请填写完整的 HTTPS 播放地址。':'请检查平台、房间号或完整链接。';
  input.focus();
 }
 function feedback(message,source){
  clearTimeout(noticeTimer);
  let bar=el('castFeedback');
  if(!bar){bar=document.createElement('div');bar.id='castFeedback';bar.setAttribute('role','status');document.body.append(bar);}
  const dismiss=document.createElement('button');dismiss.textContent='知道了';dismiss.onclick=()=>bar.remove();
  bar.replaceChildren(document.createTextNode(message),dismiss);
  if(source?.url){
   const link=document.createElement('a');
   link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='打开原站 ↗';
   bar.insertBefore(link,dismiss);
  }
  noticeTimer=setTimeout(()=>bar.remove(),6500);
 }
 function state(label,detail=label){
  const source=current?.source;
  const title=current?.remote?'房主投屏':source?.title||'选择直播源';
  const link=el('watchOfficial');
  link.hidden=!source?.url;
  if(source?.url)link.href=source.url;else link.removeAttribute('href');
  el('watchName').textContent=el('activeStream').textContent=title;
  el('watchStatus').textContent=label;
  el('streamState').textContent=detail;
  el('watchBar').dataset.state=label;
  el('sourceSwitch').title=title+' · '+label;
  const cast=!!current?.stream;
  stop.hidden=!cast;
  retryButton.hidden=el('watchRetry').hidden=!cast&&(!current?.source||tabOnly(current.source.kind));
  retryButton.textContent=cast?'重新投屏':'重载';
  el('restoreRoom').hidden=role!=='local'||!roomSource||(!cast&&current?.source?.kind===roomSource.kind&&current?.source.id===roomSource.id);
 }
 function dispose(item){
  if(!item)return;
  item.events.abort();
  clearTimeout(item.timeout);clearTimeout(item.retryTimer);clearTimeout(item.stallTimer);
  item.hls?.destroy();
  if(item.stream){
   for(const t of item.stream.getTracks())t.stop();
   if(item.published&&!current?.stream&&role==='host')onCapture?.(null);
  }
  if(item.node.tagName==='VIDEO'){
   item.node.pause();item.node.srcObject=null;
   item.node.removeAttribute('src');item.node.load();
  }
  item.node.remove();
 }
 function cancelPending(){
  captureAttempt++;
  if(current?.retryTimer){
   clearTimeout(current.retryTimer);current.retryTimer=null;
  }
  const old=pending;pending=null;dispose(old);
  if(old)onSourceChange?.();
 }
 function clear(){
  cancelPending();
  const old=current;current=null;dispose(old);
  screen.replaceChildren();
  jump.hidden=true;
  el('castFeedback')?.remove();
 }
 function session(source,node){
  return {source,node,events:new AbortController()};
 }
 function listen(item,host,name,handler){
  host.addEventListener(name,handler,{signal:item.events.signal});
 }
 // Keep level indexes from the current manifest. Never reuse them across sources.
 function updateQuality(item){
  if(current!==item)return;
  const levels=item.hls?.levels||[];
  for(const menu of qualityMenus){
   menu.hidden=levels.length<2;
   menu.replaceChildren();
   if(menu.hidden)continue;
   menu.add(new Option('自动','-1'));
   for(let i=levels.length-1;i>=0;i--){
    const {height,bitrate}=levels[i];
    const duplicate=levels.some((level,index)=>index!==i&&level.height===height);
    const size=height?height+'p':'';
    const rate=(!height||duplicate)&&bitrate?(bitrate/1e6).toFixed(1)+' Mbps':'';
    menu.add(new Option([size,rate].filter(Boolean).join(' · ')||'档位 '+(i+1),String(i)));
   }
   menu.value=String(item.hls.manualLevel??-1);
  }
  refreshAutoLabel(item);
 }
 function refreshAutoLabel(item){
  if(current!==item||!item.hls)return;
  const height=item.hls.levels?.[item.hls.currentLevel]?.height;
  for(const menu of qualityMenus)if(!menu.hidden){
   menu.options[0].text=height?'自动 · '+height+'p':'自动';
  }
 }
 for(const menu of qualityMenus)menu.onchange=()=>{
  const hls=current?.hls,level=Number(menu.value);
  if(!hls||level!==-1&&!hls.levels[level])return;
  // Apply at the next segment boundary to keep the current frame and audio.
  hls.nextLevel=level;
  for(const other of qualityMenus)other.value=String(level);
  if(menu.id==='watchQuality')menu.blur();
 };
 function show(item){
  const old=current;
  current=item;pending=null;
  dispose(old);
  screen.replaceChildren(item.node);
  updateQuality(item);
  jump.hidden=true;
  onSourceChange?.();
 }
 const button=(name,run)=>{
  const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=run;return b;
 };
 function slate(source=null,message='',loading=false){
  clear();
  const card=document.createElement('div');card.className='media-slate';
  const tag=document.createElement('small'),title=document.createElement('strong'),info=document.createElement('p'),actions=document.createElement('div');
  tag.textContent='GRANDSTAND   /   LIVE';
  const tab=source&&tabOnly(source.kind);
  title.textContent=source?.title||(role==='guest'?'跟随房主':'选择直播源');
  if(tab&&role==='guest')message='等待房主投屏。';
  if(tab&&role==='host'&&supported)message='打开官方直播间播放，再点「投屏给好友」选择该标签页。';
  info.textContent=message||(tab?(supported?'先打开直播间播放，再选择该标签页投屏。':unsupported):'连接官方播放器，或投屏正在播放的直播标签页。');
  if(tab){
   const link=document.createElement('a');link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';
   link.textContent='打开官方直播间 ↗';actions.append(link);
  }else if(source)actions.append(button('重新连接',retry));
  else actions.append(button('选择直播源',()=>el('settings').click()));
  if(supported&&role!=='guest')actions.append(button(role==='host'?'投屏给好友':'投屏到看台',cast));
  if(source&&!tab&&role!=='guest')actions.append(button('切换直播源',()=>el('settings').click()));
  card.append(tag,title,info);
  if(role!=='guest')card.append(actions);
  show(session(source,card));state(loading?'正在连接':tab?'等待投屏':source?'连接失败':'未连接',info.textContent);
 }
 function framePlayer(source){
  const frame=document.createElement('iframe'),item=session(source,frame);
  frame.className='media-live';frame.title='赛事直播播放器';
  frame.allow='autoplay; fullscreen; encrypted-media; picture-in-picture';frame.allowFullscreen=true;
  frame.src=embedURL(source);
  if(source.kind==='bili')listen(item,window,'message',event=>{
   if(current!==item||event.source!==frame.contentWindow||event.origin!=='https://www.bilibili.com')return;
   const prefix='playerOperation-';
   if(typeof event.data!=='string'||event.data.length>4096||!event.data.startsWith(prefix))return;
   let data;
   try{data=JSON.parse(event.data.slice(prefix.length));}catch{return;}
   const labels=new Map([['playing','正在播放'],['MutePlay','静音播放'],['NotAutoPlay','点击播放'],['paused','已暂停']]);
   const label=data?.type==='liveStateChange'
    ?new Map([[0,'未开播'],[1,'直播中'],[2,'轮播中']]).get(Number(data.value?.status))
    :labels.get(data?.type);
   if(!label)return;
   item.reported=true;
   clearTimeout(item.timeout);
   state(label);
  });
  listen(item,frame,'load',()=>{
   if(current!==item||item.reported)return;
   clearTimeout(item.timeout);
   // Cross-origin load confirms the document, never the stream inside it.
   state('官方播放器','如遇黑屏或试看限制，可重载或投屏已登录的直播间。');
  });
  show(item);
  state('正在连接');
  item.timeout=setTimeout(()=>{
   if(item!==current)return;
   state('等待响应','播放器响应较慢，可重载或切换到官方直播间投屏。');
   feedback(role==='guest'?'播放器响应较慢，可以请房主投屏。':'播放器响应较慢，可打开原站后投屏。',source);
  },12000);
 }
 function start(source){
  cancelPending();el('castFeedback')?.remove();
  if(tabOnly(source.kind)){slate(source);return;}
  if(source.kind==='video')direct(source);
  else framePlayer(source);
 }
 function retry(){
  if(screen.inert||current?.remote)return;
  if(current?.stream){void cast();return;}
  if(current?.source)start(current.source);
 }
 retryButton.onclick=retry;
 el('restoreRoom').onclick=()=>{
  if(!roomSource)return;
  fields(roomSource.kind,roomSource.id);start(roomSource);
  el('panel').hidden=true;
 };
 form.onsubmit=e=>{
  e.preventDefault();
  const source=draft();
  if(!source){invalid();return;}
  if(tabOnly(source.kind)){official.click();return;}
  if(role==='guest')return;
  if(role==='host'){
   void publishSource(source.url||source.id);
   return;
  }
  notice.textContent='切换仅影响你的画面。';
  start(source);
  if(source.kind!=='video')el('panel').hidden=true;
 };
 function newVideo(){
  const video=document.createElement('video');
  video.className='media-live';video.controls=role!=='guest';video.playsInline=true;
  video.preload='auto';
  return video;
 }
 function watchVideo(item,reconnect){
  const video=item.node;
  const on=(name,fn)=>listen(item,video,name,()=>{if(current===item)fn();});
  on('playing',()=>{
   clearTimeout(item.timeout);clearTimeout(item.stallTimer);
   if(item.retryTimer){
    clearTimeout(item.retryTimer);item.retryTimer=null;
    if(pending?.retries)cancelPending();
   }
   item.playingSince=performance.now();
   state(item.stream?'正在投屏':'正在播放',item.detail);
  });
  on('pause',()=>{clearTimeout(item.stallTimer);if(!item.retryTimer&&!video.ended)state('已暂停');});
  on('ended',()=>{clearTimeout(item.stallTimer);jump.hidden=true;state('已结束');});
  on('waiting',()=>{
   if(video.paused||item.retryTimer)return;
   state('缓冲中');
   if(!reconnect)return;
   clearTimeout(item.stallTimer);
   const at=video.currentTime;
   item.stallTimer=setTimeout(()=>{
    if(!video.paused&&!video.ended&&!video.seeking&&video.currentTime===at)reconnect();
   },10000);
  });
  function edge(){
   if(!item.hls?.latestLevelDetails?.live&&video.duration!==Infinity)return null;
   const ranges=video.seekable;
   if(!ranges.length)return null;
   const end=ranges.end(ranges.length-1);
   const sync=item.hls?.liveSyncPosition;
   return Math.max(ranges.start(ranges.length-1),Math.min(end,Number.isFinite(sync)?sync:end-1.5));
  }
  function updateEdge(){
   const live=edge();
   jump.hidden=live===null||live-video.currentTime<4;
  }
  if(reconnect){
   for(const event of ['timeupdate','progress','durationchange','seeked'])on(event,updateEdge);
   listen(item,jump,'click',()=>{
    const live=edge();if(live===null)return;
    video.currentTime=live;updateEdge();void play(item);
   });
  }
 }
 async function play(item){
  const video=item.node;
  try{await video.play();}
  catch(error){
   if(current!==item||error.name!=='NotAllowedError')return;
   if(!video.muted){
    video.muted=true;
    try{
     await video.play();
     if(current===item){
      if(screen.inert){
       const audio=document.createElement('button');
       audio.id='guestAudio';audio.textContent='开启本机声音';
       audio.onclick=()=>{video.muted=false;audio.remove();};
       document.body.append(audio);
       item.events.signal.addEventListener('abort',()=>audio.remove(),{once:true});
      }else feedback('浏览器已静音起播，点播放器音量按钮可打开声音。');
     }
     return;
    }catch{}
   }
   if(current===item)state('点击播放','请点击银幕上的播放键。');
  }
 }
 async function direct(source,retries=0){
  const video=newVideo(),item=session(source,video);
  item.retries=retries;
  const isHls=/\.m3u8(?:[?#]|$)/i.test(source.id);
  const playing=current?.node.matches('.media-live');
  const switching=playing&&!retries;
  if(!playing)slate(source,retries?'正在重新连接，尝试 '+retries+' / 2…':'正在连接，等待首帧…',true);
  pending=item;
  if(switching)notice.textContent='正在检测新信号，原画面继续播放…';
  else {
   state(retries?'正在重连':'正在连接');
   notice.textContent=retries?'正在重连…':'正在连接…';
  }
  function failed(){
   if(item!==current&&item!==pending||item.retryTimer||item===current&&pending)return;
   if(performance.now()-item.playingSince>30000)item.retries=0;
   clearTimeout(item.stallTimer);
   clearTimeout(item.timeout);
   const message='信号不可用，请检查播放地址、网络或跨域设置。';
   if(pending===item&&switching){
    pending=null;dispose(item);onSourceChange?.();
    notice.textContent='新信号不可用，已保留原画面。';
    if(el('panel').hidden)feedback(notice.textContent);
    return;
   }
   if(isHls&&item.retries<2){
    const count=item.retries+1;
    state('正在重连','直播信号中断，正在重试 '+count+' / 2');
    item.retryTimer=setTimeout(()=>{
     if(item!==current&&item!==pending)return;
     if(item===pending){pending=null;dispose(item);}
     direct(source,count);
    },count*1500);
   }else {slate(source,message);notice.textContent=message;}
  }
  listen(item,video,'error',failed);
  listen(item,video,'canplay',()=>{
   if(pending!==item||item.retryTimer)return;
   clearTimeout(item.timeout);
   if(current?.node.tagName==='VIDEO'){
    video.volume=current.node.volume;video.muted=current.node.muted;
   }
   show(item);watchVideo(item,isHls?failed:null);
   if(!retries&&select.value==='video'&&input.value.trim()===source.id)el('panel').hidden=true;
   if(role==='guest')return;
  if(role==='host'){
   void publishSource(source.url||source.id);
   return;
  }
  notice.textContent='切换仅影响你的画面。';
   state('正在起播');
   void play(item);
   if(source.shareKey)onVideo?.(source.shareKey,video,item.events.signal);
  });
  item.timeout=setTimeout(failed,15000);
  try{
   if(isHls){
    const native=video.canPlayType('application/vnd.apple.mpegurl');
    // Chromium can advertise "maybe" even when its native HLS pipeline stalls.
    const Hls=native==='probably'?null:await loadHls().catch(()=>null);
    if(pending!==item||item.retryTimer)return;
    if(!Hls?.isSupported()){
     if(native)video.src=source.id;else failed();
     return;
    }
    const hls=item.hls=new Hls({lowLatencyMode:true,backBufferLength:30});
    hls.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal)failed();});
    if(Hls.Events.LEVELS_UPDATED)hls.on(Hls.Events.LEVELS_UPDATED,()=>updateQuality(item));
    if(Hls.Events.LEVEL_SWITCHED)hls.on(Hls.Events.LEVEL_SWITCHED,()=>refreshAutoLabel(item));
    hls.loadSource(source.id);hls.attachMedia(video);
   }else video.src=source.id;
  }catch{failed();}
 }
 function endCast(){
  if(!current?.stream)return;
  const previous=current.previous;
  clear();
  notice.textContent='投屏已结束。';
  if(previous)start(previous);else slate();
 }
 stop.onclick=endCast;
 async function cast(){
  if(role==='guest'){feedback('好友房由房主投屏。');return;}
  const publish=role==='host';
  el('castFeedback')?.remove();
  if(!supported){feedback(unsupported);return;}
  if(pending&&current?.node.matches('.media-slate'))slate(current.source,'连接已取消，可重新连接。');
  else cancelPending();
  const token=captureAttempt;
  try{
   const stream=await navigator.mediaDevices.getDisplayMedia({
    video:{displaySurface:'browser'},audio:true,selfBrowserSurface:'exclude',monitorTypeSurfaces:'exclude'
   });
   const track=stream.getVideoTracks()[0];
   if(token!==captureAttempt||publish!==(role==='host')||role==='guest'||!['browser','window'].includes(track?.getSettings().displaySurface)){
    stream.getTracks().forEach(t=>t.stop());
    if(token===captureAttempt)feedback('请选择直播标签页或单独的直播窗口。');
    return;
   }
   const video=newVideo(),item=session({kind:'cast',title:publish?'房主投屏 · 全房可见':'本机投屏'},video);
   item.previous=current?.stream?current.previous:current?.source;
   item.stream=stream;
   item.detail=stream.getAudioTracks().length?'已共享标签页音频。':'未共享音频，请保留原直播间声音或重新投屏。';
   listen(item,track,'ended',()=>{if(current===item)endCast();});
   video.srcObject=stream;
   show(item);watchVideo(item);
   if(publish){item.published=true;onCapture?.(stream);}
   el('panel').hidden=true;
   state('正在投屏',item.detail);
   if(!stream.getAudioTracks().length)feedback(item.detail);
   void play(item);
  }catch(error){
   if(token!==captureAttempt)return;
   el('copyArena').hidden=false;
   feedback(error.name==='NotAllowedError'?'未共享画面，可点「投屏」重新选择直播标签页。':unsupported);
  }
 }
 mirror.onclick=cast;
 function remote(stream,message){
  const previous=current?.remote?current.previous:current?.source;
  cancelPending();
  const node=stream?newVideo():document.createElement('div');
  const item=session(null,node);
  item.remote=true;item.previous=previous;
  if(stream){
   node.srcObject=stream;
   node.setAttribute('aria-label','房主投屏');
   show(item);watchVideo(item);void play(item);
  }else{
   node.className='media-slate';node.textContent=message;show(item);
  }
  state(stream?'房主投屏':message);
 }
 function endRemote(){
  if(!current?.remote)return;
  const previous=current.previous;
  clear();
  if(previous)start(previous);else slate();
 }
 function reset(){
  roomSource=null;fields('huya');slate();
 }
 reset();
 return {cast,retry,feedback,stop:reset,readOnly,policy,remote,endRemote,endCast,
  onCapture(fn){onCapture=fn;},
  waiting(){clear();slate(null,'房主已离开，等待房主重新连接。');},
  resumeRoom(){if(roomSource)start(roomSource);},
  onSharedVideo(fn){onVideo=fn;},
  onSourceChange(fn){onSourceChange=fn;},
  following(key){
   // A local cast temporarily covers the previous player. Keep track of it
   // until the cast ends or the room owner stops sharing.
   return pending?.source?.shareKey===key||current?.source?.shareKey===key||current?.previous?.shareKey===key;
  },
  watchShared(source,key){
   const active=current?.stream?current.previous:current?.source;
   const returnSource=active?.shareKey?active.returnSource:active;
   if(role!=='local'&&source.kind==='video')clear();
   start({...source,shareKey:key,returnSource,title:source.host+' · 房间共享',url:source.href});
  },
  endShared(key){
   if(pending?.source?.shareKey===key)cancelPending();
   if(current?.previous?.shareKey===key)current.previous=current.previous.returnSource||roomSource;
   if(current?.source?.shareKey!==key)return;
   const back=current.source.returnSource||roomSource;
   clear();
   if(back)start(back);else slate();
  },
  syncPlayback(key,playback){
   if(current?.source?.shareKey!==key)return;
   const video=current.node;
   if(video.tagName!=='VIDEO'||!Number.isFinite(video.duration))return;
   const target=playback.time+(playback.paused?0:Math.max(0,(Date.now()-playback.at)/1000));
   if(Math.abs(video.currentTime-target)>.4)video.currentTime=Math.min(video.duration,target);
   if(playback.paused)video.pause();else if(video.paused)void play(current);
  },
  openRoom(kind,id){
  const source=parseSource(kind,String(id));
  if(!source)return;
  roomSource=source;fields(kind,id);start(source);
 }};
}
