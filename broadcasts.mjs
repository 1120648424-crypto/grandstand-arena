// Only public programme metadata. Playback stays with the official player.
const huya=[
  ['660000','英雄联盟','lol'],['660679','无畏契约','val'],['825801','CS2','cs2']
];
const channels={cctv5:'CCTV-5',cctv5plus:'CCTV-5+'};
const beijing=now=>new Date(now+8*3600000).toISOString().slice(0,10);
export function tvGames(data,channel,now){
  const guide=data?.data?.[channel];
  if(!Object.hasOwn(channels,channel)||Number(guide?.vip_flag)!==0||!Array.isArray(guide.list))return [];
  const games=[];
  for(const entry of guide.list){
    const ts=entry.startTime*1000,end=entry.endTime*1000;
    if(!(ts>0&&end>ts&&end>now&&ts<now+86400000))continue;
    const title=String(entry.title||'').replace(/[(（]4K[)）]/gi,'').trim();
    if(/录像|重播|集锦|录播|回放|付费|会员/.test(title))continue;
    const cat=/篮球|NBA|CBA/.test(title)?'篮球':/足球|世界杯|英超|意甲|西甲|法甲|德甲|欧冠|中超/.test(title)?'足球':'';
    if(!cat)continue;
    const pair=title.match(/^(.*?)[(（\s:：]([\p{L}\d·.]{1,24})\s*(?:VS|—|－|-|对阵)\s*([\p{L}\d·.]{1,24})[)）]?$/iu);
    if(!pair)continue;
    const [,event,left,right]=pair;
    games.push({ts,end,cat,cls:'sports',event:event.trim(),left,right,platform:channels[channel],
      source:'央视节目单',broadcast:{channel}});
  }
  return games;
}

export function huyaGame(html,[roomId,cat,cls],now){
  if(!/"isPayRoom"\s*:\s*0\b/.test(html)||!/"isSecret"\s*:\s*0\b/.test(html))return;
  const title=html.match(/id="J_roomTitle"[^>]*\btitle="([^"]+)"/)?.[1];
  if(!title||/录像|重播|回放|付费|会员/.test(title))return;
  // Undated room titles can be left up for days after a final.
  const m=title.match(/(?:(\d{1,2})月)?(\d{1,2})[日号]\s*(\d{1,2})(?:[:：点时](\d{2})?|时)\s*([A-Za-z0-9._-]+)\s+vs\s+([A-Za-z0-9._-]+)\s*(.*)$/i);
  if(!m)return;
  const [,month,day,hour,min,left,right,event]=m;
  const [year,current]=beijing(now).split('-').map(Number);
  const ts=Date.UTC(year,Number(month||current)-1,Number(day),Number(hour)-8,Number(min||0));
  const end=ts+4*3600000;
  if(end<=now||ts>now+7*86400000)return;
  return {ts,end,cat,cls,event:event||cat+'赛事',left,right,source:'虎牙赛事预告',platform:'虎牙',
    broadcast:{roomId}};
}

let cached,pending;
export async function broadcasts(){
  const now=Date.now();
  if(cached&&now-cached.at<300000)return cached.games.filter(g=>g.end>now);
  if(pending)return pending;
  async function read(url){
    const r=await fetch(url,{signal:AbortSignal.timeout(4200),redirect:'error'});
    if(!r.ok)throw Error('schedule unavailable');
    return r;
  }
  pending=Promise.allSettled([
    ...huya.map(async config=>huyaGame(await (await read('https://www.huya.com/'+config[0])).text(),config,now)),
    ...Object.keys(channels).map(async channel=>{
      const r=await read('https://api.cntv.cn/epg/getEpgInfoByChannelNew?c='+channel+'&serviceId=tvcctv&d='+beijing(now).replaceAll('-',''));
      return tvGames(await r.json(),channel,now);
    })
  ]).then(results=>{
    const games=results.flatMap(r=>r.value||[]).sort((a,b)=>a.ts-b.ts);
    cached={at:now,games};
    return games;
  }).finally(()=>{pending=null;});
  return pending;
}
