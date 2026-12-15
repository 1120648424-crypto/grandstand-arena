// The lobby, open previews and the event centre read the same scoreboard.
let pending,last;
const listeners=new Set();
export function observeScores(listener){
  listeners.add(listener);
  if(last)listener(last);
  return ()=>listeners.delete(listener);
}
export function refreshScores(){
  if(pending)return pending;
  pending=(async()=>{
    try{
      const response=await fetch('./arena-schedule',{cache:'no-store',signal:AbortSignal.timeout(9500)});
      if(!response.ok)throw Error();
      const board=await response.json();
      if(!Array.isArray(board.games))throw Error();
      // An upstream outage can return HTTP 200 with an empty league after
      // a server restart. Retain only the missing leagues marked unavailable.
      const missing=new Set(board.unavailable||[]);
      const seen=new Set(board.games.map(g=>g.id));
      const cached=(last?.games||[]).filter(g=>missing.has(g.league)&&!seen.has(g.id));
      last={unavailable:[],partial:[],...board,games:board.games.concat(cached.map(g=>({...g,stale:true})))};
    }catch{
      last={...last,unavailable:['英超','NBA'],offline:true,
        games:(last?.games||[]).map(g=>({...g,stale:true}))};
    }
    for(const listener of listeners){
      try{listener(last);}catch(error){console.error('比分界面更新失败',error);}
    }
    return last;
  })().finally(()=>pending=null);
  return pending;
}
export function asFixture(g){
  const start=new Date(g.start);
  return {...g,event:g.league,cat:g.sport==='football'?'足球':'篮球',cls:'sports',
    date:start.toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'}),
    time:start.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}),
    status:g.phase==='end'?'final':g.phase,score:g.phase==='pre'?null:[g.a,g.b],platform:'ESPN'};
}
function syncVisible(){
  if(document.hidden)return;
  if(!document.getElementById('home').hidden||document.querySelector(
    '#statsPanel:not([hidden]) .sport-schedule,#fixturePreview[open][data-game],#companionPanel:not([hidden])'
  ))void refreshScores();
}
setInterval(syncVisible,20000);
document.addEventListener('visibilitychange',syncVisible);
window.addEventListener('online',syncVisible);
new MutationObserver(syncVisible).observe(document.getElementById('home'),{attributes:true,attributeFilter:['hidden']});

const SPORT_CN={Baseball:'棒球',Soccer:'足球',Basketball:'篮球','American Football':'美式橄榄球','Ice Hockey':'冰球',Motorsport:'赛车',Tennis:'网球',Rugby:'橄榄球',Cricket:'板球','Australian Football':'澳式橄榄球'};
// TheSportsDB 免费测试 key='123'；正式接入请替换为自己的 key：https://www.thesportsdb.com/pricing
const THESPORTSDB_KEY='123';
async function fetchTodaySports(){
 const d=new Date().toISOString().slice(0,10);
 try{
  const r=await fetch(`https://www.thesportsdb.com/api/v1/json/${THESPORTSDB_KEY}/eventsday.php?d=${d}`,{mode:'cors',cache:'no-store',signal:AbortSignal.timeout(6500)});
  if(!r.ok)return null;
  const data=await r.json();
  if(!data?.events?.length)return null;
  return data.events.filter(ev=>ev.strHomeTeam&&ev.strAwayTeam).slice(0,8).map(ev=>{
   const ts=Date.parse((ev.dateEvent||'')+'T'+(ev.strTime||'').slice(0,8)+'Z');
   const score=[ev.intHomeScore,ev.intAwayScore];
   return {
   id:ev.idEvent,link:'https://www.thesportsdb.com/event/'+encodeURIComponent(ev.idEvent||''),day:ev.dateEvent||d,status:ev.strStatus,
   score:!/^NS|not started/i.test(ev.strStatus||'')&&score.every(n=>/^\d+$/.test(String(n)))?score.map(Number):null,
   cat:SPORT_CN[ev.strSport]||ev.strSport||'体育',cls:'sports',
   time:ts?new Date(ts).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):(ev.strTime||'').slice(0,5)||'—',
   date:ts?relDate(ts):'今天',
   event:ev.strLeague||'体育赛事',left:ev.strHomeTeam||'主队',right:ev.strAwayTeam||'客队',platform:'赛程'
   };
  });
 }catch(e){return null}
}
// Liquipedia 各游戏的子域名与分类
const LP={cs2:{host:'counterstrike',cat:'CS2',cls:'cs2'},val:{host:'valorant',cat:'无畏契约',cls:'val'},lol:{host:'leagueoflegends',cat:'英雄联盟',cls:'lol'}};
function relDate(ts){const d=new Date(ts),now=new Date();const day=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime();const diff=Math.round((day(d)-day(now))/86400000);if(diff===0)return '今天';if(diff===1)return '明天';if(diff===-1)return '昨天';return (d.getMonth()+1)+'月'+d.getDate()+'日'}
async function fetchLiquipedia(game){
 const g=LP[game];if(!g)return [];
 try{
  const r=await fetch(`https://liquipedia.net/${g.host}/api.php?action=parse&page=Liquipedia:Matches&format=json&origin=*`,{cache:'no-store',signal:AbortSignal.timeout(6500)});
  if(!r.ok)return [];
  const data=await r.json();
  const html=data?.parse?.text?.['*'];
  if(!html)return [];
  const doc=new DOMParser().parseFromString(html,'text/html');
  const out=[];
  for(const card of doc.querySelectorAll('.match-ticker-card')){
   const ts=Number(card.dataset.matchTimestamp)*1000;
   const time=ts?new Date(ts).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):'—';
   const teams=[...new Set([...card.querySelectorAll(`a[href^="/${g.host}/"][title]`)].map(a=>a.title.trim()).filter(t=>t&&!/[\/:#]/.test(t)))];
   if(teams.length<2)continue;
   const tourA=card.querySelector('a[href*="#Results"]');
   const event=tourA?tourA.title.replace(/#Results$/,'').split('/').slice(0,2).join(' '):'实时赛程';
   const path=tourA?.getAttribute('href');
   const link='https://liquipedia.net'+(path?.startsWith('/'+g.host+'/')?path:'/'+g.host+'/Liquipedia:Matches');
   out.push({link,cat:g.cat,cls:g.cls,time,date:ts?relDate(ts):"待定",event,left:teams[0],right:teams[1],platform:'赛程',ts});
   if(out.length>=6)break;
  }
  return out;
 }catch(e){return []}
}
async function freeBroadcasts(){
 try{
  const response=await fetch('./arena-broadcasts',{cache:'no-store',signal:AbortSignal.timeout(6000)});
  if(!response.ok)return [];
  const {games}=await response.json();
  return games.filter(g=>g.end>Date.now()&&(/^[0-9]{1,12}$/.test(g.broadcast?.roomId)||
   ['cctv5','cctv5plus'].includes(g.broadcast?.channel))).map(g=>({...g,date:relDate(g.ts),
   time:new Date(g.ts).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})}));
 }catch{return [];}
}

// Share in-flight requests and the most recent listings between the lobby
// and the event centre. A failed provider must not clear another category.
const feeds=new Map(),requests=new Map(),subscribers=new Set();
export function onListingsChanged(fn){
  subscribers.add(fn);
  return ()=>subscribers.delete(fn);
}
export function listingsFor(key){
  const list=feeds.get(key)||[];
  return key==='broadcasts'?list.filter(g=>g.end>Date.now()):list;
}
export function refreshListings(key){
  if(requests.has(key))return requests.get(key);
  const request=key==='broadcasts'?freeBroadcasts():key==='sports'?fetchTodaySports():fetchLiquipedia(key);
  const result=request.then(items=>{
    if(!items?.length)return false;
    feeds.set(key,items);
    for(const listener of subscribers)listener();
    return true;
  }).finally(()=>requests.delete(key));
  requests.set(key,result);
  return result;
}
