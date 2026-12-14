import {highlights} from './venue-highlights.js';

const clips = [
  {sport:'篮球', title:'扣篮瞬间', line:'这一球，值得一起欢呼。',
    video:'https://assets.mixkit.co/videos/44454/44454-720.mp4',
    poster:'https://assets.mixkit.co/videos/44454/44454-thumb-720-0.jpg'},
  {sport:'足球', title:'进球时刻', line:'哨响之前，把气势拉满。',
    video:'https://assets.mixkit.co/videos/43499/43499-720.mp4',
    poster:'https://assets.mixkit.co/videos/43499/43499-thumb-720-0.jpg'},
];

export function initHomePromo(home, root) {
  const video=root.querySelector('video');
  const toggle=root.querySelector('#promoToggle');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const tabs=[...root.querySelectorAll('[data-promo]')];
  let index=0, loaded=-1, inView=false, paused=reducedMotion.matches, failed=false;
  let revision=0;
  video.muted=true;

  const byId=id=>root.querySelector('#'+id);
  const picker=byId('highlightPicker');
  const player=byId('highlightPlayer'), source=byId('highlightSource');
  const list=byId('highlightList');
  let current=-1,timer,filter='全部',manual=false,requested=-1;
  const categories=['全部',...new Set(highlights.map(item=>item.category))];
  for(const category of categories){
    const button=document.createElement('button');
    button.type='button';
    button.textContent=category;
    button.onclick=()=>{filter=category;renderList()};
    byId('highlightFilters').append(button);
  }
  function renderList(){
    for(const button of byId('highlightFilters').children)
      button.setAttribute('aria-pressed',String(button.textContent===filter));
    list.replaceChildren();
    for(const [i,item] of highlights.entries()){
      if(filter!=='全部'&&item.category!==filter)continue;
      const button=document.createElement('button');
      button.type='button';
      button.dataset.bvid=item.bvid;
      button.setAttribute('aria-current',String(i===current));
      const img=document.createElement('img');
      img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';
      img.onerror=()=>{img.onerror=()=>img.hidden=true;img.src=item.cover};
      img.src=item.cover+'@480w_270h_1c.webp';
      const picture=document.createElement('span');
      const time=document.createElement('small');
      time.textContent='0:05';
      picture.append(img,time);
      const name=document.createElement('strong'), detail=document.createElement('span'), credit=document.createElement('small');
      name.textContent=item.title;
      detail.textContent=item.detail;
      credit.textContent=item.category===item.author?'NBA 官方':item.category+' · '+item.author;
      button.append(picture,name,detail,credit);
      button.onclick=()=>{
        requested=i;manual=false;paused=false;
        picker.close();
      };
      list.append(button);
    }
    list.scrollTop=0;
  }
  const browse=root.querySelectorAll('.show-highlights');
  browse[0].textContent+=' · '+highlights.length;
  for(const button of browse)button.onclick=()=>{
    renderList();
    picker.showModal();
    sync();
  };
  picker.querySelector('button').onclick=()=>picker.close();
  picker.onclose=sync;
  const interval=4800;
  function nextIndex(i){
    do i=(i+1)%highlights.length;
    while(filter!=='全部'&&highlights[i].category!==filter);
    return i;
  }
  // Stage a muted excerpt behind the current image. Never wait for a slow
  // third-party frame at the cut, and keep only one upcoming frame.
  function schedule(i,immediate=false){
    const warmup=3200;
    if(immediate)queue(i,warmup);
    else timer=setTimeout(()=>queue(i,warmup),interval-warmup);
  }
  function queue(i,delay){
    const item=highlights[i];
    const frame=document.createElement('iframe');
    frame.title=item.title;frame.tabIndex=-1;frame.allow='autoplay';
    frame.dataset.bvid=item.bvid;
    const t=Math.max(0,Math.min(item.seconds-11,[38,29,33,17,75,61,27,42][i%8]));
    frame.src='https://player.bilibili.com/player.html?'+new URLSearchParams({
      bvid:item.bvid,page:1,t,autoplay:1,muted:1,danmaku:0,isOutside:'true'
    });
    let ready=false;
    frame.onload=()=>{ready=true;};
    frame.onerror=()=>{ready=false;};
    player.append(frame);
    timer=setTimeout(()=>{
      const old=player.querySelector('.showing');
      if(ready){
        current=i;
        source.hidden=false;
        source.href='https://www.bilibili.com/video/'+item.bvid+'/';
        source.textContent=item.category+' · '+item.title+' ↗';
        source.title=item.detail+' / '+item.author+' · 哔哩哔哩';
        frame.classList.add('showing');
        if(old){
          old.classList.replace('showing','leaving');
          setTimeout(()=>old.remove(),350);
        }
        video.pause();
        tabs.forEach(tab=>tab.setAttribute('aria-pressed','false'));
      }else{
        frame.remove();old?.remove();source.hidden=true;
        playBase();
      }
      schedule(nextIndex(i));
    },delay);
  }
  function playBase(){
    const attempt=revision;
    video.play().catch(error=>{
      if(attempt!==revision||error.name==='AbortError')return;
      failed=true;
      if(manual)sync();
    });
  }
  function sync(){
    clearTimeout(timer);
    revision++;
    player.replaceChildren();source.hidden=true;
    const visible=!home.hasAttribute('data-mini')&&!home.hidden&&!picker.open&&!document.hidden&&inView&&
      !document.querySelector('aside.over-home:not([hidden]),#fixturePreview[open]');
    const clip=clips[index];
    if(visible&&loaded!==index){
      loaded=index;failed=false;
      video.poster=clip.poster;video.src=clip.video;
    }
    const retry=manual&&failed;
    toggle.textContent=retry?'重试播放':paused?'播放短片':'暂停短片';
    toggle.setAttribute('aria-label',toggle.textContent);
    toggle.setAttribute('aria-pressed',String(!paused&&!retry));
    tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(i===index)));
    if(!visible||paused||retry){video.pause();return;}
    if(!failed)playBase();
    if(!manual){
      schedule(requested>=0?requested:nextIndex(current),requested>=0);
      requested=-1;
    }else if(!reducedMotion.matches){
      timer=setTimeout(()=>select((index+1)%clips.length),interval);
    }
  }
  function select(next) {
    index=next;
    const clip=clips[index];
    root.querySelector('#promoSport').textContent=clip.sport+' / '+clip.title;
    root.querySelector('#promoLine').textContent=clip.line;
    tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(i===index)));
    sync();
  }

  for(const [i,tab] of tabs.entries())tab.onclick=()=>{manual=true;select(i)};
  toggle.onclick=()=>{
    if(failed&&manual){failed=false;loaded=-1;paused=false;}
    else paused=!paused;
    sync();
  };
  video.loop=true;
  video.onerror=()=>{failed=true;if(manual)sync();};
  document.addEventListener('visibilitychange',sync);
  reducedMotion.addEventListener('change',event=>{paused=event.matches;sync()});
  const visibilityObserver=new MutationObserver(sync);
  visibilityObserver.observe(document.getElementById('fixturePreview'),{attributes:true,attributeFilter:['open']});
  visibilityObserver.observe(home,{attributes:true,attributeFilter:['hidden','data-mini']});
  for(const id of ['teamPanel','statsPanel'])visibilityObserver.observe(document.getElementById(id),{attributes:true,attributeFilter:['hidden','class']});
  new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;sync()},{threshold:.05}).observe(root);
  select(0);
}
