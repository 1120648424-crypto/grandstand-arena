import {preview} from './fixture-preview.js';
// 赛事中心：分类浏览 CS2 / 无畏契约 / 英雄联盟 / 体育 / 电影演出
// 「近期赛程」实时抓取：电竞来自 Liquipedia API，体育来自 TheSportsDB（失败自动降级为提示）；
// 「赛果与数据」为带来源与日期的示例/历史数据，接入付费 API 后可替换。

const CATEGORIES = [
  { key: 'cs2',    name: 'CS2',       icon: '🎯', lp: 'counterstrike' },
  { key: 'val',    name: '无畏契约',  icon: '🔫', lp: 'valorant' },
  { key: 'lol',    name: '英雄联盟',  icon: '⚔️', lp: 'leagueoflegends' },
  { key: 'football', name: '足球', icon: '⚽' },
  { key: 'basketball', name: '篮球', icon: '🏀' },
  { key: 'sports', name: '体育', icon: '🏆', lp: null },
  { key: 'movies', name: '电影演出',  icon: '🎬', lp: null },
];

const SAMPLE = {
  cs2: [
    {
      title: 'PGL 新加坡 Major · 四分之一决赛',
      date: '2026-12-09',
      source: 'HLTV',
      sourceUrl: 'https://www.hltv.org/news/46196/pgl-major-singapore-playoff-bracket-set',
      summary: 'CS2 顶级赛事，季后赛对阵已出。',
      sections: [
        { heading: '赛程', table: { header: ['日期', '对阵'], rows: [
          ['12 月 10 日', 'G2 vs Ninjas in Pyjamas'],
          ['12 月 10 日', 'FUT vs Natus Vincere'],
          ['12 月 11 日', 'Vitality vs 1win'],
          ['12 月 11 日', 'FURIA vs Spirit'],
        ] } },
      ],
    },
    {
      title: '奥斯汀 Major 决赛',
      date: '2025-06-22',
      source: 'HLTV',
      sourceUrl: 'https://www.hltv.org/matches/2382619/vitality-vs-the-mongolz-blasttv-austin-major-2025',
      summary: 'Vitality 2:1 The MongolZ，经典决赛。',
      sections: [
        { heading: '赛果', text: 'Vitality　2 : 1　The MongolZ\nMirage 5–13 · Dust2 13–4 · Inferno 13–6' },
        { heading: 'Vitality 选手数据', table: { header: ['选手', '击杀–死亡', '每回合平均伤害'], rows: [
          ['apEX', '43–33', '94.1'],
          ['flameZ', '44–33', '75.5'],
          ['mezii', '47–33', '88.3'],
          ['ZywOo', '37–34', '78.3'],
          ['ropz', '41–38', '81.0'],
        ] } },
        { heading: 'The MongolZ 选手数据', table: { header: ['选手', '击杀–死亡', '每回合平均伤害'], rows: [
          ['Senzu', '45–41', '95.3'],
          ['Techno', '31–37', '61.3'],
          ['bLitz', '35–46', '72.5'],
          ['mzinho', '26–42', '55.1'],
          ['910', '33–47', '72.0'],
        ] } },
        { heading: '队伍排名（HLTV 世界排名 · 2025 年 6 月）', table: { header: ['排名', '队伍'], rows: [
          ['#1', 'Vitality'],
          ['#2', 'The MongolZ'],
          ['#3', 'Spirit'],
          ['#4', 'FaZe'],
          ['#5', 'NAVI'],
        ] } },
      ],
    },
  ],
  val: [
    {
      title: '无畏契约冠军巡回赛 (VCT) 大师赛',
      date: '2026-12-01',
      source: 'VLR.gg',
      sourceUrl: 'https://www.vlr.gg/',
      summary: '示例数据：Valorant 国际赛阶段对阵。',
      sections: [
        { heading: '赛程', table: { header: ['日期', '对阵'], rows: [
          ['12 月 13 日', 'EDG vs Paper Rex'],
          ['12 月 13 日', 'Fnatic vs Sentinels'],
          ['12 月 14 日', 'DRX vs Gen.G'],
        ] } },
        { heading: '赛果', text: '示例：EDG 2:0 Paper Rex（接入真实数据后替换）' },
      ],
    },
  ],
  lol: [
    {
      title: '英雄联盟 S16 全球总决赛',
      date: '2026-11-20',
      source: 'Liquipedia',
      sourceUrl: 'https://liquipedia.net/leagueoflegends/Main_Page',
      summary: '示例数据：全球总决赛小组赛。',
      sections: [
        { heading: '赛程', table: { header: ['日期', '对阵'], rows: [
          ['12 月 15 日', 'T1 vs BLG'],
          ['12 月 15 日', 'Gen.G vs TES'],
        ] } },
        { heading: '赛果', text: '示例：T1 2:1 Gen.G（接入真实数据后替换）' },
        { heading: '战队排名（示例）', table: { header: ['排名', '战队', '胜-负'], rows: [
          ['1', 'T1', '4-0'],
          ['2', 'BLG', '3-1'],
          ['3', 'Gen.G', '2-2'],
        ] } },
      ],
    },
  ],
  sports: [
    {
      title: '英超联赛 · 第 20 轮',
      date: '2026-12-07',
      source: 'TheSportsDB',
      sourceUrl: 'https://www.thesportsdb.com/',
      summary: '示例数据：本轮焦点战。',
      sections: [
        { heading: '赛果', table: { header: ['对阵', '比分'], rows: [
          ['阿森纳 vs 切尔西', '2 : 1'],
          ['曼城 vs 利物浦', '1 : 1'],
        ] } },
        { heading: '积分榜（示例）', table: { header: ['排名', '球队', '积分'], rows: [
          ['1', '曼城', '47'],
          ['2', '阿森纳', '45'],
          ['3', '利物浦', '44'],
        ] } },
      ],
    },
  ],
  movies: [
    {
      title: '本周院线新片',
      date: '2026-12-08',
      source: 'TheMovieDB (TMDB)',
      sourceUrl: 'https://www.themoviedb.org/',
      summary: '示例数据：本周上映电影与排片。',
      sections: [
        { heading: '上映', table: { header: ['片名', '上映日期', '类型'], rows: [
          ['《星际漫游》', '12 月 11 日', '科幻'],
          ['《冬夜》', '12 月 12 日', '剧情'],
        ] } },
        { heading: '简介', text: '示例：接入 TMDB 免费 API 后可展示真实片单、海报与评分。' },
      ],
    },
  ],
};

const SPORT_CN = { Baseball:'棒球', Soccer:'足球', Basketball:'篮球', 'American Football':'美式橄榄球', 'Ice Hockey':'冰球', Motorsport:'赛车', Tennis:'网球', Rugby:'橄榄球', Cricket:'板球', 'Australian Football':'澳式橄榄球' };
const THESPORTSDB_KEY = '123';

// —— 实时赛程抓取 ——
function relDate(ts) {
  const d = new Date(ts), now = new Date();
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(now)) / 86400000);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === -1) return '昨天';
  return (d.getMonth() + 1) + '月' + d.getDate() + '日';
}
async function fetchLpSchedule(host, cat, cls) {
  try {
    const r = await fetch(`https://liquipedia.net/${host}/api.php?action=parse&page=Liquipedia:Matches&format=json&origin=*`);
    if (!r.ok) return [];
    const data = await r.json();
    const html = data?.parse?.text?.['*'];
    if (!html) return [];
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const out = [];
    for (const card of doc.querySelectorAll('.match-ticker-card')) {
      const ts = Number(card.dataset.matchTimestamp) * 1000;
      const time = ts ? new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—';
      const teams = [...new Set([...card.querySelectorAll(`a[href^="/${host}/"][title]`)].map(a => a.title.trim()).filter(t => t && !/[\/:#]/.test(t)))];
      if (teams.length < 2) continue;
      const tourA = card.querySelector('a[href*="#Results"]');
      const event = tourA ? tourA.title.replace(/#Results$/, '').split('/').slice(0, 2).join(' ') : '实时赛程';
      const link = tourA ? new URL(tourA.getAttribute('href'), `https://liquipedia.net`).href : `https://liquipedia.net/${host}/Liquipedia:Matches`;
      out.push({ cat, cls, time, date: relDate(ts), event, left: teams[0], right: teams[1], link });
      if (out.length >= 6) break;
    }
    return out;
  } catch (e) { return []; }
}
async function fetchSportsSchedule() {
  const d = new Date().toISOString().slice(0, 10);
  try {
    const r = await fetch(`https://www.thesportsdb.com/api/v1/json/${THESPORTSDB_KEY}/eventsday.php?d=${d}`);
    if (!r.ok) return [];
    const data = await r.json();
    if (!data?.events?.length) return [];
    return data.events.slice(0, 6).map(ev => {
      const live = /^(1H|2H|HT|FT|OT|ET|P|Q|IN)/.test(ev.strStatus || '');
      const score = (ev.intHomeScore != null || ev.intAwayScore != null) ? `${ev.intHomeScore ?? 0} : ${ev.intAwayScore ?? 0}` : '';
      return {
        cat: SPORT_CN[ev.strSport] || ev.strSport || '体育', cls: 'sports',
        time: (ev.strTime || '').slice(0, 5) || '—', date: live ? '进行中 / 已结束' : '今天',
        event: ev.strLeague || '体育赛事', left: ev.strHomeTeam || '主队', right: ev.strAwayTeam || '客队',
        score, link: `https://www.thesportsdb.com/event/${ev.idEvent}`,
      };
    });
  } catch (e) { return []; }
}

// —— 渲染 ——
const E = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

function renderSchedule(container, items) {
  container.replaceChildren();
  if (!items.length) {
    container.append(E('p', 'event-empty', '实时赛程加载失败，仅展示下方赛果与数据。'));
    return;
  }
  for (const m of items) {
    const card = E('div', 'sched-card');
    const top = E('div', 'sched-top');
    top.append(E('span', 'sched-cat ' + m.cls, m.cat), E('span', 'sched-time', m.time));
    const ev = E('div', 'sched-event', m.event);
    const match = E('div', 'sched-match');
    match.append(E('b', '', m.left), m.score ? E('span', 'sched-score', m.score) : E('span', '', 'vs'), E('b', '', m.right));
    const foot = E('div', 'sched-foot');
    foot.append(E('span', '', m.date));
    const a = document.createElement('a');
    a.href = m.link; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.textContent = '观赛入口 ↗';
    foot.append(a);
    card.append(top, ev, match, foot);
    container.append(card);
  }
}

function renderSample(container, items) {
  for (const ev of items) {
    const card = E('article', 'event-card');
    const head = E('header');
    const h3 = E('h3', '', ev.title);
    const meta = E('p', 'event-meta', `数据日期 ${ev.date} · 来源 ${ev.source}`);
    const link = document.createElement('a');
    link.href = ev.sourceUrl; link.target = '_blank'; link.rel = 'noopener noreferrer';
    link.textContent = '查看数据来源 ↗';
    head.append(h3, meta, link);
    card.append(head);
    if (ev.summary) card.append(E('p', 'event-summary', ev.summary));
    for (const sec of ev.sections) {
      card.append(E('h4', '', sec.heading));
      if (sec.table) {
        const table = document.createElement('table');
        const thead = document.createElement('thead');
        const tr = document.createElement('tr');
        for (const h of sec.table.header) tr.append(E('th', '', h));
        thead.append(tr);
        const tbody = document.createElement('tbody');
        for (const row of sec.table.rows) {
          const r = document.createElement('tr');
          for (const cell of row) r.append(E('td', '', cell));
          tbody.append(r);
        }
        table.append(thead, tbody);
        card.append(table);
      } else if (sec.text) {
        card.append(E('p', 'event-text', sec.text));
      }
    }
    container.append(card);
  }
}

async function renderSport(node,sport,predict){
 const football=sport==='football',league=football?'英超':'NBA';
 const note=E('p','event-empty','正在读取 '+league+' 赛程…');
 node.append(note);
 try{
  const res=await fetch('/arena-schedule',{signal:AbortSignal.timeout(9000)});
  if(!res.ok)throw Error();
  const {games,unavailable,partial=[]}=await res.json();
  const order={live:0,pre:1,end:2};
  const list=games.filter(g=>g.sport===sport).sort((a,b)=>order[a.phase]-order[b.phase]||
    (a.phase==='end'?-1:1)*(Date.parse(a.start)-Date.parse(b.start)));
  if(!list.length&&(unavailable.includes(league)||partial.includes(league)))throw Error();
  if(!list.length){note.textContent=league+' 近一周暂无赛程';return;}
  const first=list[0];
  note.textContent='ESPN · '+league+' · '+(first.stale?'缓存数据 · ':'')+
    new Date(first.updated).toLocaleTimeString('zh-CN')+' 更新 · 比分可能延迟'+(partial.includes(league)?' · 部分日期不可用':'');
  const grid=E('div','home-schedule-grid');
  node.append(grid);
  for(const g of list){
   const start=new Date(g.start);
   const date=start.toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'});
   const time=start.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
   const card=E('article','sched-card sport-card');
   card.append(E('div','sched-event',date+' '+time+' · '+g.clock+(g.stale?' · 缓存':'')),
    E('b','',g.left+(g.phase==='pre'?' vs ':' '+g.a+' ∶ '+g.b+' ')+g.right));
   const open=E('button','',g.phase==='end'?'查看赛果':'预览与预测');
   open.onclick=()=>preview({...g,event:league,cat:football?'足球':'篮球',cls:'sports',date,time,
    status:g.phase==='end'?'final':g.phase,score:g.phase==='pre'?null:[g.a,g.b],platform:'ESPN'});
   card.append(open);
   if(g.phase!=='end'&&!g.stale&&document.getElementById('home').hidden){
    const ask=E('button','','阿橙分析');
    ask.onclick=()=>predict(g);
    card.append(ask);
   }
   grid.append(card);
  }
 }catch{
  note.textContent='赛程连接暂不可用，可查看官方赛程。';
  const link=E('a','',league+' 官方赛程 ↗');
  link.href=football?'https://www.premierleague.com/en/matches':'https://www.nba.com/schedule';
  link.target='_blank';link.rel='noreferrer';node.append(link);
 }
}
export async function initStats(container,predict) {
  container.innerHTML = '';
  const tabs = E('nav', 'event-tabs');
  const content = E('div', 'event-content');
  container.append(tabs, content);

  let active = CATEGORIES[0].key;
  const cache = {};
  let renderSeq = 0;

  function renderTabs() {
    tabs.replaceChildren();
    for (const cat of CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = `${cat.icon} ${cat.name}`;
      btn.setAttribute('aria-pressed', String(cat.key === active));
      btn.className = cat.key === active ? 'active' : '';
      btn.onclick = () => { active = cat.key; renderTabs(); renderContent(); };
      tabs.append(btn);
    }
  }

  async function renderContent() {
    const key = active;               // 固定本次渲染的分类，避免跨 await 用到变化后的 active
    const seq = ++renderSeq;
    const cat = CATEGORIES.find(c => c.key === key);
    content.replaceChildren();
    if(['football','basketball'].includes(key)){
      const area=E('div','sport-schedule');
      content.append(area);
      return renderSport(area,key,predict);
    }

    // 赛果与数据：同步渲染，不等待网络
    const sample = SAMPLE[key] || [];
    if (sample.length) {
      content.append(E('h4', 'event-sec-title', '赛果与数据'));
      const box = E('div', '');
      content.append(box);
      renderSample(box, sample);
    }

    // 近期赛程：异步加载，慢时只影响这一块
    if (cat.lp || cat.key === 'sports') {
      const head = E('h4', 'event-sec-title', '近期赛程');
      const sched = E('div', 'home-schedule-grid');
      sched.append(E('p', 'event-empty', '正在加载实时赛程…'));
      content.prepend(head, sched);

      let items = cache[key];
      if (!items) {
        items = cat.lp ? await fetchLpSchedule(cat.lp, cat.name, cat.key) : await fetchSportsSchedule();
        cache[key] = items;
      }
      if (seq === renderSeq) renderSchedule(sched, items);   // 仍是最新渲染才更新界面
    }
  }

  const visibleSport=()=>['football','basketball'].includes(active)&&
    !document.hidden&&!container.closest('[hidden]')&&!document.querySelector('dialog[open]');
  const refresh=()=>{if(visibleSport())void renderContent();};
  new MutationObserver(refresh).observe(container.closest('aside'),{attributes:true,attributeFilter:['hidden']});
  setInterval(refresh,60000);
  renderTabs();
  await renderContent();
}
