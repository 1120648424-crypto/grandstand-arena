import {items} from './throwables.mjs';

const el=id=>document.getElementById(id);
function propButton(item,quick,select){
 const b=document.createElement('button');
 b.type='button';
 b.dataset.prop=item.id;
 const art=document.createElement('i');
 art.className='prop-icon '+item.id;
 if(item.cost)art.textContent=item.icon;
 art.setAttribute('aria-hidden','true');
 const name=document.createElement('span');
 name.textContent=quick?item.value.slice(1):item.value;
 b.append(art,name);
 b.onclick=()=>select(item);
 return b;
}

export function throwTray({arena,area,send,notify,owned,shop}){
 const ready=el('tossReady'),feed=el('throwFeed'),hits=el('throwHits');
 let armed,view;
 const stage=el('stage'),map=el('fMap');
 function disarm(){
  view=armed=null;ready.hidden=true;
  stage.classList.remove('aiming');
  map.classList.remove('aiming');
 }
 function arm(item){
  disarm();
  el('spectatorPanel').hidePopover();
  el('reactionMenu').hidePopover();
  el('plazaTray').hidden=true;
  if(item.cost&&!owned(item.id)){shop();return;}
  const place=area();
  const inPlaza=place.zone!==-2;
  if(!inPlaza){
   el('fanPanel').hidden=true;
   if(document.body.classList.contains('seat-cinema'))el('viewToggle').click();
  }
  view=inPlaza?place.throws:arena?.throws;
  if(!view){notify('请先进入三维场馆');return;}
  if(inPlaza){
   map.scrollIntoView({block:'nearest'});
   map.querySelector('canvas').focus({preventScroll:true});
  }
  armed=item;
  (inPlaza?map:stage).classList.add('aiming');
  ready.hidden=false;
  el('tossHint').textContent=item.name+' · 点人物或空地投掷';
 }
 // Keep movement keydown and keyup on the same canvas while choosing a prop.
 for(const id of ['plazaThrow','plazaTray']){
  el(id).addEventListener('pointerdown',e=>{
   if(e.button===0&&e.target.closest('button')&&map.contains(document.activeElement))e.preventDefault();
  });
 }
 for(const host of [stage,map]){
  // Pointerdown snapshots the position even when a different pointer is
  // holding the movement stick. Don't capture that pointer or blur the game.
  host.addEventListener('pointerdown',e=>{
   if(!armed||!host.classList.contains('aiming')||e.button!==0)return;
   if(e.target!==stage&&!e.target.matches('canvas'))return;
   e.preventDefault();e.stopImmediatePropagation();
   const aim=view.aim(e.clientX,e.clientY);
   if(!aim)return;
   const item=armed.id,zone=area().zone;
   disarm();
   void send({kind:'toss',item,zone,aim});
  },true);
 }
 el('cancelToss').onclick=disarm;
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&armed)disarm();});
 window.addEventListener('blur',disarm);
 function fill(tray,quick){
  tray.replaceChildren();
  for(const item of items){
   const b=propButton(item,quick,arm);
   if(item.cost&&!owned(item.id)){
    b.classList.add('locked');b.lastChild.textContent=item.cost+' 积分';
    b.title=item.name+' · 去商店解锁';
    b.lastChild.title=b.title;
   }
   tray.append(b);
  }
 }
 function refresh(){
  for(const id of ['throwTray','plazaTray'])fill(el(id),true);
 }
 refresh();
 function row(){
  const tray=document.createElement('div');
  tray.className='prop-tray';fill(tray,true);return tray;
 }
 function observe(text){
  const note=document.createElement('div');
  note.textContent=text;
  feed.prepend(note);
  if(feed.children.length>3)feed.lastChild.remove();
  note.onanimationend=()=>note.remove();
 }
 function incomingHit(item){
   if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   const mark=document.createElement('div');
   mark.className='throw-hit '+item.id;
   mark.dataset.hit=item.id;
   const core=document.createElement('i');
   core.className='prop-icon '+item.id;
   if(item.cost)core.textContent=item.icon;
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
 }
 return {arm,row,refresh,observe,incomingHit,disarm,
  clear(){disarm();feed.replaceChildren();hits.replaceChildren();}};
}
