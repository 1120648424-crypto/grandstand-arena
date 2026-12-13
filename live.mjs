const feeds={
  football:['soccer/eng.1','英超'],
  basketball:['basketball/nba','NBA']
};
const cache=new Map();
export function unpack(event,sport){
  const contest=event.competitions[0], [a,b]=contest.competitors;
  const {clock,period,type,displayClock}=event.status;
  const basketball=sport==='basketball';
  const seconds=basketball?(period||1)*720-Number(clock):Number(clock);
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
async function read(sport){
  let rec=cache.get(sport);
  if(rec?.pending)return rec.pending;
  if(rec&&Date.now()-rec.checked<20000)return rec;
  rec??={items:[]};
  cache.set(sport,rec);
  rec.pending=(async()=>{
    try{
      const res=await fetch('https://site.api.espn.com/apis/site/v2/sports/'+feeds[sport][0]+'/scoreboard',{signal:AbortSignal.timeout(6500)});
      if(!res.ok)throw Error();
      const json=await res.json();
      rec.items=json.events.slice(0,24).map(e=>unpack(e,sport));
      rec.updated=Date.now();
      rec.stale=false;
    }catch{rec.stale=true;}
    rec.checked=Date.now();
    delete rec.pending;
    return rec;
  })();
  return rec.pending;
}
export async function liveBoard(){
  const records=await Promise.all(Object.keys(feeds).map(read));
  return {games:records.flatMap(r=>r.items.map(m=>({...m,updated:r.updated,stale:r.stale}))),
    unavailable:Object.values(feeds).filter((_,i)=>records[i].stale).map(t=>t[1])};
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
