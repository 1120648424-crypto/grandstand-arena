// Keep the original player in its CSS3D parent. Reparenting reloads remote frames.
export function initWatch({media,arena,onFocus}){
 const el=id=>document.getElementById(id),body=document.body;
 const bar=el('watchBar'),reveal=el('watchReveal');
 let timer,ownedFullscreen=false;
 el("watchChat").onclick=()=>el("chatToggle").click();
 const active=()=>body.classList.contains('watch-focus');
 function wake(){
  if(!active())return;
  clearTimeout(timer);
  bar.removeAttribute('data-away');
  timer=setTimeout(()=>{
   if(!el('panel').hidden||bar.querySelector(':focus-visible'))return;
   bar.setAttribute('data-away','');
  },2600);
 }
 function source(){
  el('settings').click();
  if(!el('panel').hidden)el('close').focus({preventScroll:true});
 }
 el('sourceSwitch').onclick=el('watchSource').onclick=source;
 new MutationObserver(()=>{
  if(!el('panel').hidden)el('panel').scrollTop=0;
  wake();
 }).observe(el('panel'),{attributes:true,attributeFilter:['hidden']});
 function open(){
  const state=arena?.state();
  if(!el('home').hidden||body.classList.contains('playing')||state?.transitioning||
    state?.destination||el('watchNow').disabled||document.querySelector('dialog[open]'))return;
  for(const panel of document.querySelectorAll('aside:not([hidden])'))panel.hidden=true;
  for(const pop of document.querySelectorAll(':popover-open'))pop.hidePopover();
  body.classList.add('watch-focus');
  bar.hidden=reveal.hidden=false;
  onFocus(true);
  el('watchNow').blur();
  wake();
 }
 function close(){
  if(!active())return;
  clearTimeout(timer);
  el('panel').hidden=true;
  el('chatPanel').hidden=true;
  bar.hidden=reveal.hidden=true;
  body.classList.remove('watch-focus');
  if(ownedFullscreen&&document.fullscreenElement===document.documentElement)
   document.exitFullscreen().catch(()=>{});
  ownedFullscreen=false;
  onFocus(false);
  el('watchNow').focus({preventScroll:true});
 }
 async function fullscreen(){
  try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else if(document.documentElement.requestFullscreen){
    const fromWatch=active();
    await document.documentElement.requestFullscreen();
    ownedFullscreen=fromWatch;
    if(fromWatch&&!active()&&document.fullscreenElement)await document.exitFullscreen();
   }else if(!active())open();
   else media.feedback('已铺满窗口。此浏览器不支持网页全屏，可用播放器内的全屏按钮。');
  }catch{media.feedback('全屏请求未成功，可使用播放器内的全屏按钮。');}
 }
 document.addEventListener('fullscreenchange',()=>{
  if(!document.fullscreenElement)ownedFullscreen=false;
  for(const id of ['watchFull','full']){
   const b=el(id),label=document.fullscreenElement?'退出全屏':'全屏';
   b.title=label;b.setAttribute('aria-label',label);
   (b.querySelector('span')||b.lastChild).textContent=label;
  }
  wake();
 });
 el('watchFull').onclick=el('full').onclick=fullscreen;
 el('watchNow').onclick=open;
 el('watchBack').onclick=close;
 el('watchRetry').onclick=media.retry;
 reveal.onclick=wake;
 // An embedded player consumes mouse movement inside its own document.
 // Wake from the top edge without covering the native controls at the bottom.
 el('playerEdge').addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse')wake();
 });
 // On touch screens pointerenter precedes click. Keep the handle under the
 // finger until activation so the event can't fall through to the iframe.
 for(const type of ['pointermove','pointerdown','focusin'])document.addEventListener(type,event=>{
  if(!reveal.contains(event.target))wake();
 },{capture:true,passive:true});
 document.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.metaKey||e.ctrlKey||!el('home').hidden||e.defaultPrevented||
    document.querySelector('dialog[open],:popover-open,aside:not([hidden])')||
    e.target.closest('input,textarea,select,[contenteditable]'))return;
  if(active())wake();
  if(e.key.toLowerCase()==='v'||(active()&&e.key==='Escape')){
   e.preventDefault();
   if(active())close();else open();
  }
 });
 return {active,open,close};
}
