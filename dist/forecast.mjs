export const formats = {
  football:{label:'足球',duration:90,max:99,method:'按两队实力相当、每队每 90 分钟平均进 1.3 球，用泊松分布估算剩余进球，常规时间可打平。'},
  basketball:{label:'篮球',duration:48,max:299,method:'按两队实力相当估算，用分差和剩余时间计算胜率。时间越少，同样的领先越有利。打平按加时各半估算。'},
  bo3:{label:'电竞 BO3',max:2,method:'三局两胜，假设每局双方各有一半机会，累加所有可能的晋级路径。'},
  bo5:{label:'电竞 BO5',max:3,method:'五局三胜，假设每局双方各有一半机会，累加所有可能的晋级路径。'}
};

export function validScore({format,a,b,minute}) {
  const {duration,max}=formats[format];
  return [a,b].every(n=>Number.isInteger(n)&&n>=0&&n<=max) &&
    (duration ? Number.isInteger(minute)&&minute>=0&&minute<=duration : Math.min(a,b)<max);
}

function series(left,right) {
  if (!left) return 1;
  if (!right) return 0;
  return (series(left-1,right)+series(left,right-1))/2;
}

// Return left win, draw and right win in that order. Inputs are user-reported.
export function forecast(state) {
  if(!validScore(state)) throw new RangeError('Invalid score');
  const {format,a,b,minute}=state;
  const {duration,max}=formats[format];
  const remaining=duration-minute;
  if(format==='football') {
    const mean=1.3*remaining/90;
    const goals=[Math.exp(-mean)];
    for(let i=1;i<=18;i++) goals.push(goals[i-1]*mean/i);
    const outcomes=[0,0,0];
    goals.forEach((p,i)=>goals.forEach((q,j)=>{
      outcomes[1+Math.sign(b+j-a-i)]+=p*q;
    }));
    return outcomes;
  }
  const win=!duration ? series(max-a,max-b)
    : remaining ? 1/(1+Math.exp((b-a)/Math.sqrt(remaining)))
    : a===b ? 0.5 : Number(a>b);
  return [win,0,1-win];
}

// Largest remainder rounding keeps the visible percentages at exactly 100.
export function percentages(state) {
  const raw=forecast(state).map(p=>100*p);
  const ints=raw.map(Math.floor);
  const order=[0,1,2].sort((a,b)=>(raw[b]-ints[b])-(raw[a]-ints[a]));
  const missing=100-ints[0]-ints[1]-ints[2];
  for(let i=0;i<missing;i++) ints[order[i]]++;
  return ints;
}

export function parseUpdate(text,state) {
  const match=text.match(/^(.{1,24}?)\s+(?:vs\.?|对阵)\s+(.{1,24})$/i);
  if(match&&match[1].trim().toLowerCase()===match[2].trim().toLowerCase()) return {error:'两边要填不同的队名哦。'};
  if(match) return {left:match[1].trim(),right:match[2].trim(),a:0,b:0,minute:0,fav:''};
  if(/^(?:我支持谁|我支持哪|(?:我)?看好谁)/.test(text)) return null;
  const support=text.match(/^(?:我)?(?:支持|看好)\s*(.{1,24}?)(?:加油)?[！!。]?$/);
  if(support&&!/[?？]/.test(text)) {
    const name=support[1].trim();
    for(const side of ['left','right']) {
      if(state[side].toLowerCase()===name.toLowerCase()||name===(side==='left'?'左队':'右队')) return {fav:side};
    }
    const empty=state.left==='左队'?'left':state.right==='右队'?'right':null;
    return empty ? {[empty]:name,fav:empty} : {error:'这场还没选到这支队。可以输入「队名 vs 队名」换一场。'};
  }
  // Only explicit reports change the board. A time of day or hypothetical stays in chat.
  if(/假如|如果|假设|会不会|能不能|要是|可能|是不是|能否|开赛|开播|开球|几点|还剩|最后|再过/.test(text)) return null;
  const report=text.split(/[，,。！!]\s*(?=你|谁|预测|看好|接下来|分析|帮我)/)[0];
  if(/[?？]|预测|有机会吗/.test(report)) return null;
  const time=report.match(/(?:第|打了|已过)?\s*(\d{1,3})\s*分钟/);
  const score=report.match(/(?:^|[^\d])(\d{1,3})\s*[:：比]\s*(\d{1,3})(?!\d)/);
  if(!time&&!score) return null;
  const {duration,max}=formats[state.format];
  const patch={};
  if(time) {
    if(!duration) return {error:'电竞按大比分预测。报一下两队各赢了几局吧。'};
    patch.minute=Number(time[1]);
  }
  if(score) {patch.a=Number(score[1]);patch.b=Number(score[2]);}
  if(!validScore({...state,...patch})) return {error:duration?'检查一下比分和时间，已赛分钟应在 0 到 '+duration+' 之间。':'这场先拿 '+max+' 局就赢啦，检查一下大比分吧。'};
  return patch;
}

// A factual fallback when generated commentary invents events outside the board.
export function watchPoint(s){
  const {duration,max}=formats[s.format];
  const leader=s.a>s.b?s.left:s.right, chasing=s.a>s.b?s.right:s.left;
  if(duration&&s.minute===duration){
    if(s.a===s.b)return s.format==='football'?'常规时间打平了。你觉得哪一次机会最可惜？':'常规时间打平了，看看加时第一攻谁能先得分。';
    return leader+'领先结束常规时间。哪一球让你觉得胜负定了？';
  }
  if(!duration){
    if(Math.max(s.a,s.b)===max)return leader+'拿下系列赛了！你觉得转折点在哪一局？';
    if(s.a===s.b)return s.a===max-1?'决胜局了！盯一下第一波交锋后，谁能把人数优势变成地图控制。':'先看开局谁能抢到关键位置，再看另一边怎么调人补防。';
    return leader+'还差 '+(max-Math.max(s.a,s.b))+' 局。看看'+chasing+'会不会改变开局站位，抢回主动权。';
  }
  if(s.format==='basketball'){
    if(s.a===s.b)return '比分咬得很紧，留意下一个防守篮板。抢下来就能少给对方一次补篮机会。';
    if(duration-s.minute<=2&&Math.abs(s.a-s.b)<=3)return chasing+'只差一个回合就有机会追平或反超。留意他们会选快攻两分，还是找外线空位。';
    return '留意'+chasing+'的防守篮板。收下篮板后如果能迅速推进，就有机会趁对手没落位追回分差。';
  }
  if(s.a===s.b)return '现在比分持平，看看谁先把边后卫推上去。边路多了接应点，身后也更容易留出空当。';
  return '还剩 '+(90-s.minute)+' 分钟，'+chasing+'需要追 '+Math.abs(s.a-s.b)+' 球。留意他们压上时谁留在后场，这关系到能不能防住'+leader+'的反击。';
}

export function groundedReply(state,question,reply){
  const unsupported=/主场|客场|主队|客队|历史战绩|交锋记录|我看到|刚刚|刚才|[0-9]+%/;
  const matchQuestion=/接下来|关注|战术|局势|形势|追分|翻盘|落后|领先|比分|机会|紧张|比赛/;
  if(unsupported.test(reply)|| (matchQuestion.test(question)&&/反超|落后|领先|僵局|打平|扳平|[0-9]+\s*[:：比]/.test(reply)))return watchPoint(state);
  return reply;
}
