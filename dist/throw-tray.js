import {items,releaseMs} from './throwables.mjs';

const el=id=>document.getElementById(id);
function propButton(item,quick,select){
 const b=document.createElement('button');
 b.type='button';
 b.dataset.prop=item.id;
 const art=document.createElement('i');
 art.className='prop-icon '+item.id;
 art.setAttribute('aria-hidden','true');
 const name=document.createElement('span');
 name.textContent=quick?item.value.slice(1):item.value;
 b.append(art,name);
 b.onclick=()=>select(item);
 return b;
}

export function throwTray({choose,act,others,notify}){
 const ready=el('tossReady'),feed=el('throwFeed'),hits=el('throwHits');
 let armed,timeout;
 const incoming=new Set();
 function disarm(){
  clearTimeout(timeout);
  armed=null;ready.hidden=true;
  el('stage').classList.remove('aiming');
 }
 function arm(item){
  disarm();
  if(!others().length){choose();return;}
  armed=item;
  el('stage').classList.add('aiming');
  ready.hidden=false;
  el('tossHint').textContent=item.value+' · 点场内人物';
  timeout=setTimeout(()=>{
   disarm();
   if(el('spectatorPanel').matches(':popover-open'))choose();
  },15000);
  if(document.body.classList.contains('seat-cinema'))choose();
 }
 el('pickFromRoom').onclick=()=>choose();
 el('cancelToss').onclick=disarm;
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&armed)disarm();});
 for(const item of items)el('throwTray').append(propButton(item,true,arm));
 function target(who){
  if(!armed)return false;
  const item=armed;
  disarm();
  if(who)act(who,item.value);
  else notify('这位房友已离开');
  return true;
 }
 function row(who){
  const tray=document.createElement('div');
  tray.className='prop-tray';
  for(const item of items)tray.append(propButton(item,false,()=>act(who,item.value)));
  return tray;
 }
 function observe(item,from,target){
  if(document.hidden||document.body.matches('.watch-focus,.playing'))return;
  const note=document.createElement('div');
  note.textContent=from.name+'  →  '+target.name+' · '+item.value.slice(1);
  feed.prepend(note);
  if(feed.children.length>2)feed.lastChild.remove();
  note.onanimationend=()=>note.remove();
 }
 function incomingHit(item,from,firstPerson){
  const entry={id:from.id};
  incoming.add(entry);
  entry.timer=setTimeout(()=>{
   incoming.delete(entry);
   if(!firstPerson()||document.hidden||document.body.matches('.watch-focus,.playing')||
      matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   const mark=document.createElement('div');
   mark.className='throw-hit '+item.id;
   mark.dataset.hit=item.id;
   const core=document.createElement('i');
   core.className='prop-icon '+item.id;
   mark.append(core);
   for(let i=0;i<12;i++){
    const bit=document.createElement('b');
    const theta=i*2.4,r=63+(i%4)*14;
    bit.style.setProperty('--dx',Math.round(Math.cos(theta)*r)+'px');
    bit.style.setProperty('--dy',Math.round(Math.sin(theta)*r)+'px');
    bit.style.setProperty('--spin',Math.round(theta*100)+'deg');
    mark.append(bit);
   }
   if(hits.children.length>=3)hits.firstChild.remove();
   hits.append(mark);
   mark.onanimationcancel=mark.onanimationend=ev=>{if(ev.target===mark)mark.remove();};
  },releaseMs+item.flight);
 }
 function sync(roster){
  for(const entry of incoming){
   if(!roster.some(p=>p.id===entry.id)){clearTimeout(entry.timer);incoming.delete(entry);}
  }
  if(!roster.length)disarm();
 }
 return {row,target,observe,incomingHit,disarm,sync,selected:()=>armed,
  clear(){sync([]);feed.replaceChildren();hits.replaceChildren();}};
}
