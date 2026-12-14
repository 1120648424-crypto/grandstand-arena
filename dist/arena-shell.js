// Single set of controls shared by the desktop bar and compact menus.
const paths = {
  mic:'M8 6a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0z M5 11v1a7 7 0 0 0 14 0v-1 M12 19v3 M9 22h6',
  mug:'M4 7v13h12V7M4 8h12M16 10h3q2 0 2 2v3q0 2-2 2h-3M8 11v6m4-6v6M4 7a2 2 0 0 1 0-4h2q2-3 5 0h3q3 0 2 4',
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16.5 7.5l-2.8 6.2-6.2 2.8 2.8-6.2z',
  play:'M3 5h18v14H3z M10 9l5 3-5 3z',
  tune:'M4 7h9m4 0h3M4 17h3m4 0h9 M13 7a2 2 0 1 1 4 0 2 2 0 1 1-4 0M7 17a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
  retry:'M20 6v5h-5 M20 11a8 8 0 1 0-2 7',
  ticket:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4z M15 6v2m0 3v2m0 3v2',
  back:'M20 12H4m7-7-7 7 7 7',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0',
  calendar:'M3 6h18v15H3z M7 3v5m10-5v5M3 11h18M7 15h3m4 0h3',
  fans:'M16 21a7 7 0 0 0-14 0M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a4 4 0 0 1 0 8m2 3q4 1 4 6',
  cast:'M3 10V4h18v16h-7M3 14a6 6 0 0 1 6 6m-6-2a2 2 0 0 1 2 2',
  expand:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',
  more:'M4 12h1m6.5 0h1m6.5 0h1',
  keys:'M2 5h20v14H2zM6 9h.1m4 0h.1m4 0h.1m4 0h.1M6 12h.1m4 0h.1m4 0h.1m4 0h.1M8 15h8',
  settings:'M10 3H4v18h6M8 12h13m-5-5 5 5-5 5',
  game:'M9 7h6c4-3 6 1 7 11 0 3-3 2-6-2H8c-3 4-6 5-6 2C3 8 5 4 9 7zM6 11h4m-2-2v4m7-1h.2m2.5-2H18',
  focus:'M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  seat:'M5 10V6q0-3 3-3h8q3 0 3 3v4M7 14v-2a2.5 2.5 0 0 0-5 0v4q0 3 3 3h14q3 0 3-3v-4a2.5 2.5 0 0 0-5 0v2zM6 19v2m12-2v2',
  chat:'M7 4h10q4 0 4 4v6q0 4-4 4h-7l-6 3v-4q-1-1-1-3V8q0-4 4-4zM7 10h10m-10 4h6',
  fire:'M12 22C1 22 3 11 7 8q0 4 2 4Q14 8 11 2q6 3 6 10l2-3c4 8-1 13-7 13z',
  plus:'M5 12h14M12 5v14',
  sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q6 7 0 14',
  shuffle:'M3 6h3c6 0 6 12 12 12h3l-3-3m0 6 3-3M3 18h3q2 0 4-3m4-6q2-3 4-3h3l-3-3m0 6 3-3'
};
const byId = id => document.getElementById(id);

function responsive(query, update) {
  const media = matchMedia(query);
  media.addEventListener('change', () => update(media.matches));
  update(media.matches);
}

export function initShell() {
  for (const el of document.querySelectorAll('[data-icon]')) {
    el.insertAdjacentHTML('afterbegin', '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[el.dataset.icon]+'"/></svg>');
  }
  const menu = byId('roomTools');
  const reactions = byId('reactionMenu');
  responsive('(min-width: 980px)', wide => {
    const destination = wide ? byId('hallLinks') : menu;
    const anchor = wide ? null : byId('settings');
    for (const id of ['teamToggle', 'statsToggle']) destination.insertBefore(byId(id), anchor);
  });
  responsive('(max-width: 650px)', small => {
    const presence = byId('presence');
    if (small) menu.prepend(presence);
    else byId('roomCapacity').after(presence);
    const target = small ? menu : byId('playerTools');
    target.insertBefore(byId('danmuToggle'), small ? null : byId('mute'));
    target.insertBefore(byId('danmuSettings'), small ? null : byId('mute'));
  });
  const extras = byId('extraReactions');
  const defaults=[...document.querySelectorAll('[data-type]')];
  const shortcuts=new Set(defaults.filter(b=>b.closest('.actions')));
  const storage='arena.reactions.order';
  let order=defaults.slice();
  try{
    const keys=JSON.parse(localStorage.getItem(storage));
    if(Array.isArray(keys)){
      if(!keys.includes('upset'))keys.splice(1,0,'upset');
      order=[...new Set([...keys.map(k=>defaults.find(b=>b.dataset.type===k)).filter(Boolean),...defaults])];
    }
  }catch{}
  const title=b=>b.hasAttribute('data-drink')?'喝酒 · 1 积分':b.title||b.textContent;
  function organizeActions(){
    const count=matchMedia('(max-width:780px)').matches?2:matchMedia('(min-width:900px)').matches?shortcuts.size:6;
    order.forEach((b,i)=>{
      if(!b.dataset.symbol)b.dataset.symbol=b.textContent;
      if(!shortcuts.has(b)){
        if(!b.title)b.title=b.dataset.symbol;
        b.textContent=i<count?b.title.replace(/^✊ /,'').slice(0,2):b.dataset.symbol;
        b.classList.add('text-action');
      }
      (i<count?extras:byId('actionsEnd')).before(b);
    });
  }
  const panel=byId('orderPanel');
  function renderOrder(){
    const list=byId('orderList');
    list.replaceChildren();
    order.forEach((b,i)=>{
      const row=document.createElement('div');
      row.className='social-row';
      const label=document.createElement('span');
      label.textContent=title(b);
      row.append(label);
      for(const d of [-1,1]){
        const move=document.createElement('button');
        move.textContent=d<0?'↑':'↓';
        move.setAttribute('aria-label',(d<0?'上移':'下移')+title(b));
        move.disabled=!order[i+d];
        move.onclick=()=>{
          [order[i],order[i+d]]=[order[i+d],order[i]];
          try{localStorage.setItem(storage,JSON.stringify(order.map(x=>x.dataset.type)));}catch{}
          organizeActions();renderOrder();
        };
        row.append(move);
      }
      list.append(row);
    });
  }
  byId('sortActions').onclick=()=>{renderOrder();panel.showPopover();};
  byId('orderReset').onclick=()=>{
    order=defaults.slice();try{localStorage.removeItem(storage);}catch{}
    organizeActions();renderOrder();
  };
  byId('orderDone').onclick=()=>panel.hidePopover();
  responsive('(max-width: 780px)', organizeActions);
  responsive('(min-width: 900px)', organizeActions);
  for (const pop of [menu, reactions]) {
    pop.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (button && pop.matches(':popover-open')) pop.hidePopover();
    });
  }
  // The embedded stream receives its own pointer events. Leave a separate
  // reveal button reachable even when the cursor is over a cross-origin frame.
  const body = document.body;
  let timer;
  function wake() {
    clearTimeout(timer);
    body.removeAttribute('data-controls-hidden');
    if (body.classList.contains('seat-cinema')) {
      timer = setTimeout(() => body.setAttribute('data-controls-hidden',''), 2400);
    }
  }
  new MutationObserver(wake).observe(body, {attributes:true, attributeFilter:['class']});
  for (const event of ['pointermove','pointerdown','keydown','focusin']) {
    document.addEventListener(event, () => {
      if (body.classList.contains('seat-cinema')) wake();
    }, {passive:true, capture:true});
  }
  byId('showTools').onclick = wake;
}
