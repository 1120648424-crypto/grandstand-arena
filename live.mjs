const feeds={
  football:['soccer/eng.1','英超'],
  basketball:['basketball/nba','NBA']
};
const cache=new Map();
export function unpack(event,sport){
  const contest=event.competitions[0], [a,b]=contest.competitors;
  const {clock,period,type,displayClock}=event.status;
  const basketball=sport==='basketball';
  // Elapsed seconds. ESPN football clock already reports seconds (90' = 5400).
  // NBA counts down each 12-minute quarter, then 5 minutes per overtime.
  const periods=Math.max(1,Number(period)||1);
  const length=periods<=4?720:300;
  const endSeconds=Math.min(periods,4)*720+Math.max(periods-4,0)*300;
  const remaining=type.completed?0:Math.max(0,Math.min(length,Number(clock)||0));
  const seconds=basketball?endSeconds-remaining:Number(clock);
  const phase=type.completed?'end':type.state==='in'?'live':'pre';
  const stat=(c,name)=>c.statistics?.find(s=>s.name===name)?.displayValue;
  const stats=[];
  for(const [name,title] of basketball?[['rebounds','篮板'],['assists','助攻'],['threePointFieldGoalsMade','三分命中']]:[['possessionPct','控球率'],['totalShots','射门'],['shotsOnTarget','射正']]){
    if(stat(a,name)!=null&&stat(b,name)!=null)stats.push(title+' '+stat(a,name)+' / '+stat(b,name));
  }
  const teams=[a,b].map(c=>c.team.shortDisplayName||c.team.displayName);
  return {id:sport+'-'+event.id,sport,league:feeds[sport][1],start:event.date,left:teams[0],right:teams[1],
    a:Number(a.score)||0,b:Number(b.score)||0,phase,period,stats,seconds:phase==='pre'?0:Math.max(0,seconds||0),
    threes:[a,b].map(t=>stat(t,'threePointFieldGoalsMade')??null),
    clock:phase==='pre'?'未开始':phase==='end'?'已结束':(basketball?'第'+period+'节 ':'')+displayClock,
    halftime:type.name==='STATUS_HALFTIME',source:'ESPN'};
}
async function read(sport,date='',ttl=20000){
  const key=sport+date;
  let rec=cache.get(key);
  if(rec?.pending)return rec.pending;
  if(rec&&Date.now()-rec.checked<ttl)return rec;
  rec??={items:[]};
  cache.set(key,rec);
  rec.pending=(async()=>{
    try{
      const range=date?'?dates='+date:'';
      const res=await fetch('https://site.api.espn.com/apis/site/v2/sports/'+feeds[sport][0]+'/scoreboard'+range,{signal:AbortSignal.timeout(6500)});
      if(!res.ok)throw Error();
      const json=await res.json();
      rec.items=json.events.filter(e=>e.competitions?.[0]?.competitors?.length===2&&
        !/CANCEL|POSTPON|SUSPEND|DELAY|ABANDON/.test(e.status?.type?.name||''))
        .slice(0,40).map(e=>unpack(e,sport));
      rec.updated=Date.now();
      rec.stale=false;
    }catch{rec.stale=true;}
    rec.checked=Date.now();
    delete rec.pending;
    return rec;
  })();
  return rec.pending;
}
export async function liveBoard(week=false){
  const today=Date.now();
  const day=n=>new Date(today+n*86400000).toISOString().slice(0,10).replaceAll('-','');
  const dates=week?[-1,0,1,2,3,4,5,6]:[];
  if(week)for(const [key,record] of cache){
    if(!record.pending&&today-record.checked>86400000)cache.delete(key);
  }
  const unavailable=[],partial=[];
  const boards=await Promise.all(Object.keys(feeds).map(async sport=>{
    // Fetch in parallel so a slow date feed cannot block the room's live
    // scoreboard. Prefer the live board when both cover the same phase.
    const records=await Promise.all([
      ...dates.map(n=>read(sport,day(n),n<=1?18000:900000)),
      read(sport)
    ]);
    if(records.every(r=>r.stale))unavailable.push(feeds[sport][1]);
    else if(records.some(r=>r.stale))partial.push(feeds[sport][1]);
    const phase={pre:0,live:1,end:2};
    const unique=new Map();
    for(const r of records)for(const m of r.items){
      const old=unique.get(m.id);
      if(old&&(old.stale!==r.stale?r.stale:phase[old.phase]>phase[m.phase]))continue;
      unique.set(m.id,{...m,updated:r.updated,stale:r.stale});
    }
    return [...unique.values()];
  }));
  return {games:boards.flat(),unavailable,partial};
}
export async function liveGame(id,previous){
  if(/^dota-\d+$/.test(id)){
    const feed=await esportsBoard(),current=feed.games.find(g=>g.id===id);
    if(current&&!current.stale)return current;
    if(previous&&!feed.unavailable)return finishedDota(id,previous);
    return;
  }
  const sport=id.split('-')[0];
  if(!Object.hasOwn(feeds,sport))return;
  const r=await read(sport);
  const game=r.items.find(m=>m.id===id);
  if(game)return {...game,updated:r.updated,stale:r.stale};
}

export function dotaGame(g){
  return {source:'OpenDota',id:'dota-'+g.match_id,sport:'esports',metric:'kills',league:'Dota 2 · 击杀',
    start:new Date(g.activate_time*1000).toISOString(),left:g.team_name_radiant,right:g.team_name_dire,
    a:Number(g.radiant_score),b:Number(g.dire_score),seconds:g.game_time,phase:'live',
    clock:Math.floor(g.game_time/60)+'′',updated:g.last_update_time*1000,
    stats:['击杀数不代表胜负','天辉经济差 '+(g.radiant_lead||0)]};
}
let dotaPending,dotaCache;
export async function esportsBoard(){
  if(dotaPending)return dotaPending;
  if(dotaCache&&Date.now()-dotaCache.checked<23000)return dotaCache;
  dotaPending=(async()=>{
    try{
      const r=await fetch('https://api.opendota.com/api/live',{signal:AbortSignal.timeout(12000)});
      if(!r.ok)throw Error();
      const games=(await r.json()).filter(g=>g.team_name_radiant&&g.team_name_dire&&g.game_time>0&&/^\d+$/.test(g.match_id)).slice(0,10).map(dotaGame);
      for(const m of games)m.stale=!m.updated||Date.now()-m.updated>300000;
      dotaCache={games,checked:Date.now(),unavailable:false};
    }catch{dotaCache={games:[],checked:Date.now(),unavailable:true};}
    finally{dotaPending=null;}
    return dotaCache;
  })();
  return dotaPending;
}
async function finishedDota(id,previous){
  try{
    const r=await fetch('https://api.opendota.com/api/matches/'+id.slice(5),{signal:AbortSignal.timeout(7000)});
    if(!r.ok)return;
    const m=await r.json();
    if(typeof m.radiant_win!=='boolean'||m.radiant_score==null||m.dire_score==null)return;
    return {...previous,phase:'end',a:m.radiant_score,b:m.dire_score,clock:'已结束',seconds:m.duration,
      result:m.radiant_win?'red':'blue',updated:Date.now(),stale:false,stats:['胜者 '+(m.radiant_win?previous.left:previous.right)]};
  }catch{}
}
