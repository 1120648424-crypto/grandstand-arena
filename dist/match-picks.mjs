const angles={
  CS2:'看开局的经济分配，输掉手枪局后是强起还是攒钱？',
  无畏契约:'留意进点前的技能交换，谁能给回防留一手？',
  英雄联盟:'想看团战，就盯住争夺小龙前的视野和绕后。',
  足球:'留意边后卫前插后，谁来保护身后的空当。',
  篮球:'从防守篮板看起，抢下之后能不能打出快攻？',
  棒球:'看投手怎么用球速和落点变化打乱挥棒节奏。',
  网球:'留意二发时的接发站位，看看谁敢主动抢攻。',
  冰球:'看看换人时能不能维持压迫，别给对手快攻的空间。',
  美式橄榄球:'留意第三档进攻，能不能把球权留在自己手里？'
};
export const angle=m=>angles[m.cat]||'先看双方开场的节奏，再聊哪边掌握了主动。';
export const formatOf=m=>m.cls!=='sports'?'bo3':m.cat==='足球'?'football':m.cat==='篮球'?'basketball':null;
export const describe=m=>[m.example?'示例':'首页',m.cat,m.event,m.date,m.time,m.left+' vs '+m.right,m.platform].join(' · ');
const sameSport=(m,format)=>formatOf(m)===(format.startsWith('bo')?'bo3':format);
export function picks(items,state,query=''){
  const q=query.toLowerCase();
  const category=Object.keys(angles).filter(c=>q.includes(c.toLowerCase())).sort((a,b)=>b.length-a.length)[0];
  const team=items.flatMap(m=>[m.left,m.right]).find(t=>t.length>1&&q.includes(t.toLowerCase()));
  const rank=m=>Number(!m.example)*4+Number(sameSport(m,state.format))+2*Number(state.fav&&[m.left,m.right].includes(state[state.fav])||false);
  return items.filter(m=>{
    if(team&&m.left!==team&&m.right!==team)return false;
    if(category&&m.cat!==category)return false;
    if(/电竞/.test(q)&&m.cls==='sports')return false;
    if(/明天/.test(q)&&m.date!=='明天')return false;
    if(/今天|今晚/.test(q)&&!['今天','今晚'].includes(m.date))return false;
    return true;
  }).sort((a,b)=>rank(b)-rank(a));
}
export function scheduleQuery(text,items){
  return /推荐|看哪场|看哪一场|最值得看|想看比赛|有球赛吗|有比赛吗|赛程|有啥比赛|有什么(好看|比赛|赛事)|今晚看什么|今天看什么|首页.*(比赛|赛事)|哪场.*值得|最近.*比赛|有哪些.*比赛/.test(text)||
    (/(有|什么时候|几点|在哪|推荐|哪天)/.test(text)&&items.some(m=>[m.left,m.right,m.cat].some(t=>text.toLowerCase().includes(t.toLowerCase()))));
}

export function renderPicks(container,matches,select){
  const node=(tag,text)=>{
    const n=document.createElement(tag);
    n.textContent=text;
    return n;
  };
  container.replaceChildren();
  for(const m of matches){
    const card=node('button','');
    card.type='button';
    card.className='ac-pick';
    const top=node('div','');
    top.append(node('strong',m.cat),node('small',m.example?'示例':m.platform),node('time',m.date+' '+m.time));
    const teams=node('b','');
    teams.append(node('span',m.left),node('i','VS'),node('span',m.right));
    const footer=node('div','');
    footer.append(node('small',m.event+(m.example?' · '+m.platform:'')),node('em',formatOf(m)?'一起看 ›':'聊这场 ›'));
    card.append(top,teams,node('div',angle(m)),footer);
    card.onclick=()=>select(m);
    container.append(card);
  }
  if(!matches.length)container.append(node('p','首页暂时没有匹配的对阵。'));
}
