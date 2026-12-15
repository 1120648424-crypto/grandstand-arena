import {knownProvider} from './model-providers.mjs';
import {angle,describe,formatOf,picks,scheduleQuery,renderPicks} from './match-picks.mjs';
import {initProvider} from './companion-provider.js';
import {formats, percentages, validScore, parseUpdate, watchPoint, groundedReply} from './forecast.mjs';

const el=id=>document.getElementById(id);
const fresh=(format,left='左队',right='右队')=>({format,left,right,a:0,b:0,minute:0,fav:''});
const example=format=>formats[format].duration?'第 '+(format==='football'?70:36)+' 分钟，'+(format==='football'?'2 比 1':'88 比 90'):'1 比 0';
function snapshot(s){
  const {duration,label}=formats[s.format];
  return label+(duration?' 第 '+s.minute+' 分钟':'')+'，'+s.left+' '+s.a+' : '+s.b+' '+s.right;
}
function outlook(s){
  const {duration,max}=formats[s.format];
  const [a,draw,b]=percentages(s);
  const odds='估算：'+s.left+'胜 '+a+'%'+(s.format==='football'?'，平局 '+draw+'%':'')+'，'+s.right+'胜 '+b+'%。';
  const leader=s.a>s.b?s.left:s.right;
  let why;
  if(duration&&s.minute===duration) why=s.a!==s.b?leader+'领先结束常规时间。':s.format==='football'?'常规时间打平了！':'打平了，加时赛重新五五开。';
  else if(!duration&&Math.max(s.a,s.b)===max) why=leader+'已经拿下这轮系列赛！';
  else if(s.a===s.b) why='两边同分，按实力相当来算，暂时谁也不占优。';
  else if(!duration) why=leader+'还需要赢 '+(max-Math.max(s.a,s.b))+' 局，对手还需要 '+(max-Math.min(s.a,s.b))+' 局。';
  else why=leader+'领先 '+Math.abs(s.a-s.b)+(s.format==='football'?' 球':' 分')+'，常规时间还剩 '+(duration-s.minute)+' 分钟。';
  return why+'\n'+odds;
}

export function initCompanion(){
  const panel=el('companionPanel'),toggle=el('companionToggle'),log=el('acLog');
  const input=el('acInput'),bubble=el('acBubble'),fixtures=el('acFixtures');
  const controls={left:el('acLeft'),right:el('acRight'),a:el('acA'),b:el('acB'),minute:el('acMinute')};
  const buttons=panel.querySelectorAll('.ac-prompts button:not(#acPlay),#acForm button');
  let state,roomKey,request,pick,bubbleTimer,history=[],items=[],quiet=false;
  const provider=initProvider(()=>{cancel();history=[];});
  let selected=null,hub,linked=null,commentary=null;
  const discussing=()=>selected&&!formatOf(selected);
  function showPage(page){
    panel.dataset.page=page;
    for(const button of panel.querySelectorAll('[data-page]'))button.setAttribute('aria-pressed',String(button.dataset.page===page));
    el('acPicks').hidden=page!=='picks';
    el('acConfig').hidden=page!=='api';
    if(page!=='api')provider.clearSecret();
    if(page==='picks')renderPicks(el('acCards'),picks(items,state),selectMatch);
    if(page==='chat')log.scrollTop=log.scrollHeight;
  }
  for(const button of panel.querySelectorAll('[data-page]'))button.onclick=()=>showPage(button.dataset.page);
  function scoreState(g){
    return {a:g.a,b:g.b,minute:Math.min(formats[g.sport].duration,Math.max(0,Math.floor((g.seconds||0)/60))),synced:true};
  }
  function selectMatch(match,format=formatOf(match)){
    if(!items.includes(match)){showPage('picks');return;}
    showPage('chat');
    if(selected===match){cancel();say(describe(match)+'\n'+angle(match));return;}
    if(!format){
      linked=null;
      cancel();
      endPick();
      history=[];
      selected=match;
      el('acDiscuss').hidden=false;
      el('acDiscuss').querySelector('span').textContent=match.left+' vs '+match.right;
      panel.classList.add('ac-discussing');
      log.replaceChildren();
    }else{
      const next=fresh(format,match.left.slice(0,24),match.right.slice(0,24));
      if(match.source==='ESPN'&&!match.stale)Object.assign(next,scoreState(match));
      reset(next,match);
      if(next.synced)linked={...match,session:'schedule:'+match.id};
    }
    say(describe(match)+'\n'+angle(match));
  }
  function deselect(){
    selected=null;
    el('acDiscuss').hidden=true;
    panel.classList.remove('ac-discussing');
    el('acDiscuss').querySelector('span').textContent='';
  }
  el('acDiscuss').querySelector('button').onclick=()=>reset(state);
  async function recommend(text){
    const matches=picks(items,state,text);
    if(!matches.length){say('首页暂时没有符合条件的比赛。点「比赛推荐」可以看全部对阵。');return;}
    const intro=say('从首页挑了 '+matches.length+' 场，点一场就能和我聊。');
    const list=document.createElement('div');
    list.className='ac-inline-picks';
    log.append(list);
    function show(){
      renderPicks(list,matches,selectMatch);
      log.scrollTop+=intro.getBoundingClientRect().top-log.getBoundingClientRect().top;
    }
    show();
    if(!provider.useCloud()||!/推荐|值得|看哪|看什么/.test(text))return;
    const controller=new AbortController();
    request=controller;
    const schedule=items;
    busy(true);
    intro.textContent='阿橙正在从首页挑比赛…';
    try{
      const favorite=state.fav?state[state.fav]:'未指定';
      const res=await fetch('/arena-companion',{method:'POST',signal:controller.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({
          ...provider.settings(),intent:'pick',context:'支持的队伍：'+favorite,
          schedule:matches.map(m=>describe(m).slice(0,150)),messages:[{content:text}]
        })});
      if(!res.ok)throw Error();
      const result=await res.json();
      if(request!==controller||items!==schedule)return;
      provider.showResult(result);
      if(!Number.isInteger(result.index)||!matches[result.index])return;
      const [choice]=matches.splice(result.index,1);
      matches.unshift(choice);
      intro.textContent='首推'+(choice.example?'这场示例':'这场')+'，'+choice.left+' vs '+choice.right+'。'+result.reason;
      history=[...history,{content:text},{content:intro.textContent}].slice(-6);
      show();
    }catch{
      // Recommendations remain directly selectable even without a cloud response.
    }finally{
      if(intro.textContent.endsWith('…'))intro.textContent='按首页赛程为你挑了 '+matches.length+' 场。';
      if(request===controller){request=null;busy(false);}
    }
  }
  for(const [key,{label}] of Object.entries(formats)) el('acFormat').add(new Option(label,key));

  function reply(text){say(text);hub?.answer(text);}
  function say(text,kind=''){
    const line=document.createElement('p');
    line.textContent=text;
    line.className=kind;
    log.append(line);
    if(log.children.length>60) log.firstChild.remove();
    log.scrollTop=log.scrollHeight;
    return line;
  }
  function showBubble(text){
    if(!panel.hidden||quiet||!state)return;
    clearTimeout(bubbleTimer);
    bubble.textContent=text;
    bubble.hidden=false;
    bubbleTimer=setTimeout(()=>bubble.hidden=true,3400);
  }
  new MutationObserver(()=>{
    toggle.setAttribute('aria-expanded',String(!panel.hidden));
    if(panel.hidden)provider.clearSecret();
    if(!panel.hidden){
      bubble.hidden=true;
      log.scrollTop=log.scrollHeight;
    }
  }).observe(panel,{attributes:true,attributeFilter:['hidden']});
  el('acQuiet').onclick=()=>{
    quiet=!quiet;
    el('acQuiet').setAttribute('aria-pressed',String(quiet));
    el('acQuiet').textContent=quiet?'免打扰开':'免打扰';
    bubble.hidden=true;
  };
  function busy(value){
    panel.querySelector('.ac-header').classList.toggle('thinking',value);
    buttons.forEach(b=>b.disabled=value);
    input.placeholder=value?'阿橙正在想…':'和阿橙聊聊…';
  }
  function cancel(){
    commentary?.abort();commentary=null;
    request?.abort();
    request=null;
    log.querySelector('.pending')?.remove();
    busy(false);
  }
  function listFixtures(){
    fixtures.replaceChildren(new Option('选择对阵',''));
    items.forEach(({left,right,cat,cls},index)=>{
      const match=state.format.startsWith('bo') ? cls!=='sports'
        : cat===formats[state.format].label || (state.format==='football'&&cat==='体育');
      if(match)fixtures.add(new Option(left+' vs '+right,String(index)));
    });
    fixtures.hidden=fixtures.options.length===1;
    if(selected&&items.includes(selected))fixtures.value=String(items.indexOf(selected));
  }
  const guess=el('acGuess');
  const nextEvent=()=>state.format.startsWith('bo')?'下一局':state.format==='basketball'?'下次得分':'下一球';
  function endPick(){
    pick=null;
    guess.hidden=true;
    el('acPlay').setAttribute('aria-expanded','false');
  }
  el('acPlay').onclick=()=>{
    if(!guess.hidden){endPick();return;}
    guess.hidden=false;
    el('acPlay').setAttribute('aria-expanded','true');
    el('acGuessText').textContent=nextEvent()+'你选谁？我选另一边，记分后看结果。';
    el('acPickLeft').textContent=state.left;
    el('acPickRight').textContent=state.right;
    el('acPickLeft').hidden=el('acPickRight').hidden=false;
  };
  function choose(side){
    pick=side;
    el('acGuessText').textContent='你选'+state[side]+'，我选'+state[side==='left'?'right':'left']+'。等你更新比分！';
    el('acPickLeft').hidden=el('acPickRight').hidden=true;
  }
  el('acPickLeft').onclick=()=>choose('left');
  el('acPickRight').onclick=()=>choose('right');
  el('acCancelPick').onclick=endPick;
  function settle(old){
    if(guess.hidden)return '';
    const a=state.a-old.a,b=state.b-old.b;
    if(!a&&!b&&!el('acPlay').disabled)return '';
    const side=a>0&&b===0?'left':b>0&&a===0?'right':null;
    const result=!pick?'':!side?'这次没法判断谁先得分，下次再猜！'
      :state[side]+'拿下了！'+(side===pick?'你猜中了，眼光真准！':'这次我猜对啦！');
    endPick();
    return result;
  }
  function render(){
    const {format,fav}=state;
    const {duration,max}=formats[format];
    el('acFormat').value=format;
    el('acClock').hidden=!duration;
    el('acPlay').textContent='猜'+nextEvent();
    el('acPlay').disabled=duration?state.minute===duration:Math.max(state.a,state.b)===max;
    el('acAddLeft').disabled=!validScore({...state,a:state.a+1})||(!duration&&el('acPlay').disabled);
    el('acAddRight').disabled=!validScore({...state,b:state.b+1})||(!duration&&el('acPlay').disabled);
    controls.minute.max=duration||0;
    controls.a.max=controls.b.max=max;
    for(const [key,field] of Object.entries(controls)) field.value=state[key];
    for(const [id,side] of [['acBackLeft','left'],['acBackRight','right']]){
      const active=fav===side;
      el(id).setAttribute('aria-pressed',String(active));
      el(id).textContent=active?'♥ 已支持':side==='left'?'支持左队':'支持右队';
    }
    const odds=percentages(state);
    panel.querySelectorAll('.ac-bar i').forEach((bar,i)=>bar.style.width=odds[i]+'%');
    const labels=['左胜','平局','右胜'];
    el('acOdds').replaceChildren(...odds.flatMap((n,i)=>{
      if(i===1&&format!=='football')return [];
      const span=document.createElement('span');
      span.textContent=labels[i]+' '+n+'%';
      return [span];
    }));
  }
  function reset(next,match=null){
    linked=null;
    deselect();
    selected=match;
    cancel();
    endPick();
    history=[];
    state=next;
    input.value='';
    log.replaceChildren();
    listFixtures();
    render();
    if(!match&&!next.synced)say('我是阿橙，今天陪你看'+formats[state.format].label+'！可以改队名，点一下支持的队。直播比分要你告诉我，比如「'+example(state.format)+'」。');
  }
  function update(patch){
    if(!('fav' in patch))linked=null;
    if(patch.error){render();say(patch.error);return;}
    cancel();
    const before=percentages(state);
    const old=state;
    state={...state,...patch};
    render();
    if('left' in patch||'right' in patch){
      endPick();
      history=[];
      deselect();
      fixtures.value='';
    }
    if('fav' in patch&& !('a' in patch)){
      say(state.fav?'记住了，你支持'+state[state.fav]+'！这场我和你一起给他们加油。':'好，那我们中立看球。');
    }else{
      const side=state.fav==='right'||(!state.fav&&state.b>old.b)?2:0;
      const diff=percentages(state)[side]-before[side];
      const change=diff&&old.left===state.left&&old.right===state.right?
        state[side?'right':'left']+'胜率'+(diff>0?'上升':'下降')+Math.abs(diff)+' 个百分点。\n':'';
      const result=settle(old);
      say(change+outlook(state));
      if(result)say(result);
    }
  }
  for(const [key,field] of Object.entries(controls)){
    field.onfocus=()=>field.select();
    field.onchange=()=>{
      if(key==='left'||key==='right'){
        const name=field.value.trim();
        if(!name||name===state[key==='left'?'right':'left']){render();say('两边各填一个不同的队名吧。');return;}
        cancel();
        endPick();
        history=[];
        deselect();
        fixtures.value='';
        linked=null;state[key]=name;
        render();
        return;
      }
      const patch={[key]:field.valueAsNumber};
      if(validScore({...state,...patch})) update(patch);
      else {render();say('这个数字和当前赛制不符，检查一下比分或时间吧。');}
    };
    field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)field.blur();};
  }
  el('acAddLeft').onclick=()=>update({a:state.a+1});
  el('acAddRight').onclick=()=>update({b:state.b+1});
  el('acBackLeft').onclick=()=>update({fav:state.fav==='left'?'':'left'});
  el('acBackRight').onclick=()=>update({fav:state.fav==='right'?'':'right'});
  el('acFormat').onchange=e=>{
    const format=e.target.value;
    const sameGame=state.format.startsWith('bo')&&format.startsWith('bo');
    reset(sameGame?{...fresh(format,state.left,state.right),fav:state.fav}:fresh(format),sameGame?selected:null);
  };
  fixtures.onchange=()=>{
    if(!fixtures.value){deselect();return;}
    selectMatch(items[fixtures.value],state.format);
  };
  let turn=0;
  async function ask(text){
    if(!text||request||!state)return;
    const current=++turn;
    hub?.listening(true);
    try{await respond(text);}
    finally{if(turn===current)hub?.listening(false);}
  }
  async function respond(text){
    commentary?.abort();
    if(input.value.trim()===text)input.value='';
    say(text,'mine');
    const memory=hub?.recall(text);
    if(memory){say(memory);hub.answer(memory);return;}
    if(scheduleQuery(text,items)){await recommend(text);return;}
    if(!discussing()){
      if(/^(猜下一球|猜下一局|猜下次得分)$/.test(text)){
        if(el('acPlay').disabled)say('这场已经结束，换一场再猜吧！');
        else if(guess.hidden)el('acPlay').click();
        return;
      }
      const patch=parseUpdate(text,state);
      if(patch){update(patch);return;}
      if(/怎么算|依据|原理|算法|为什么.*(胜率|预测)|胜率.*为什么/.test(text)){reply(formats[state.format].method+' 只作观赛参考。');return;}
      if(/谁.{0,3}赢|预测|胜率|看好谁|哪队能赢/.test(text)){reply(outlook(state));return;}
      if(/我支持谁|我支持哪/.test(text)){reply(state.fav?'你支持'+state[state.fav]+'！':'你还没选队，点一下比分下方的支持按钮吧。');return;}
      if(/现在.{0,4}比分|几比几|比分多少/.test(text)){reply('按你面板上的记录，'+snapshot(state)+'。');return;}
    }
    const controller=new AbortController();
    request=controller;
    busy(true);
    const thinking=say('阿橙正在想…','pending');
    const fixture=selected?'用户所选：'+describe(selected)+'。':'';
    const details=linked?'同房记分板 '+linked.source+' '+linked.clock+' '+(linked.stats||[]).join(' ')+'。':'';
    const context=(hub?.prompt()||'')+'。'+details+(discussing()?fixture+(linked?'只提供击杀和技术统计，不能推断赛果。':'只聊看点，未提供比分。'):fixture+'用户记录：'+snapshot(state)+'。'+(state.fav?'用户支持'+state[state.fav]+'。':'')+outlook(state));
    const guidance=!discussing()&&/接下来|关注|战术|局势|形势|追分|翻盘|机会/.test(text)?' 参考看点：'+watchPoint(state):'';
    const messages=[...history.map(m=>({content:m.content.slice(0,200)})),{content:text}];
    try{
      if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))throw Error();
      const res=await fetch('/arena-companion',{method:'POST',signal:controller.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({context:context+guidance,messages,schedule:items.map(m=>describe(m).slice(0,150)),...provider.settings()})});
      if(request!==controller)return;
      if(res.status===429){thinking.textContent='阿橙正在回答另一条消息，等几秒再问我吧。';return;}
      if(!res.ok)throw Error();
      const result=await res.json();
      const {reply}=result;
      if(request!==controller||!reply)throw Error();
      const answer=discussing()||knownProvider(result.provider)?reply:groundedReply(state,text,reply);
      thinking.textContent=answer;hub?.answer(answer);
      history=[...messages,{content:answer}].slice(-6);
      provider.showResult(result);
      showBubble('回你啦，点我继续聊！');
    }catch{
      if(request!==controller)return;
      thinking.textContent=discussing()?angle(selected):text==='接下来看什么？'?watchPoint(state):'本机模型暂时没连上。你可以继续记分、看预测，或问我「怎么算的？」';
      el('acStatus').textContent='仅记分和预测 · 私密';
    }finally{
      if(request===controller){
        request=null;
        thinking.className='';
        busy(false);
        log.scrollTop=log.scrollHeight;
      }
    }
  }
  el('acForm').onsubmit=e=>{e.preventDefault();void ask(input.value.trim());};
  panel.querySelectorAll('.ac-prompts button:not(#acPlay)').forEach(b=>b.onclick=()=>void ask(b.textContent));
  function clear(){
    turn++;
    cancel();
    endPick();
    for(const field of Object.values(controls))field.value='';
    el('acGuessText').textContent=el('acPickLeft').textContent=el('acPickRight').textContent='';
    deselect();
    showPage('chat');
    linked=null;state=roomKey=null;
    history=[];
    input.value='';
    log.replaceChildren();
    bubble.hidden=panel.hidden=el('acDock').hidden=true;
    bubble.textContent='';
    clearTimeout(bubbleTimer);
  }
  return {
    connect(value){hub=value;},ask,
    predict(game){
      if(!state)return;
      if(panel.hidden)toggle.click();
      showPage('chat');
      if(game){
       const next=fresh(game.sport,game.left,game.right);
       Object.assign(next,scoreState(game));
       reset(next);
       linked={...game,session:'schedule:'+game.id};
      }
      if(discussing()){say(angle(selected));return;}
      say(snapshot(state)+'\n'+outlook(state)+'\n'+watchPoint(state));
    },
    comment(t){if(state)say(t);},
    unlink(){if(linked?.metric==='kills')deselect();linked=null;commentary?.abort();},
    async rivalry(fact){
      if(!linked||request||commentary)return;
      const active=new AbortController();
      commentary=active;
      const timer=setTimeout(()=>active.abort(),13000);
      try{
        const res=await fetch('/arena-companion',{method:'POST',signal:active.signal,headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...provider.settings(),context:linked.source+' 红方 '+linked.left+' 对蓝方 '+linked.right+'。'+fact,
            messages:[{content:'写两句友好的看台斗嘴，红方球迷阿橙先说，蓝方球迷阿蓝再接，格式为阿橙：… 阿蓝：… 每人一句，不复述比分，不编造事件。'}]})});
        if(!res.ok)return;
        const {reply}=await res.json();
        if(commentary!==active||!reply||!reply.includes('阿橙')||!reply.includes('阿蓝')||/主场|客场/.test(reply))return;
        return reply.slice(0,96);
      }catch{}finally{clearTimeout(timer);if(commentary===active)commentary=null;}
    },
    scoreboard(games){
      if(!state||!linked?.session?.startsWith?.('schedule:'))return;
      const game=games.find(g=>g.id===linked.id);
      if(!game||game.stale)return;
      const next={...state,...scoreState(game)};
      linked={...game,session:linked.session};
      if(!validScore(next)||(next.a===state.a&&next.b===state.b&&next.minute===state.minute))return;
      const old=state;
      state=next;
      render();
      const result=settle(old);if(result)say(result);
    },
    sync(m){
      if(!state)return;
      if(m.metric==='kills'){
        if(linked?.session!==m.session){cancel();endPick();history=[];log.replaceChildren();}
        linked=m;
        selected={cat:'Dota 2',cls:'sports',event:'击杀 '+m.a+' 比 '+m.b,left:m.left,right:m.right,date:'对局时间',time:m.clock,platform:m.source};
        el('acDiscuss').hidden=false;
        el('acDiscuss').querySelector('span').textContent='击杀 · '+m.left+' '+m.a+' : '+m.b+' '+m.right;
        panel.classList.add('ac-discussing');
        return;
      }
      const format=m.sport==='esports'?'bo5':m.sport;
      const next={...fresh(format,m.left,m.right),synced:true,a:m.a,b:m.b,minute:Math.max(0,Math.min(Math.floor(m.seconds/60),formats[format].duration||0))};
      if(!validScore(next))return;
      if(linked?.session!==m.session)reset(next);
      else if(next.a!==state.a||next.b!==state.b||next.minute!==state.minute){
        cancel();const old=state;state={...next,fav:state.fav};render();
        const result=settle(old);if(result)say(result);
      }
      linked=m;
    },
    async review(ticket){
      if(!linked||!state)return;
      commentary?.abort();
      const id=linked.session;
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),39000);
      try{
        const res=await fetch('/arena-companion',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...provider.settings(),context:ticket.source+'，本场已经结束。'+ticket.review+' 记录：'+ticket.highlight+'。用户欢呼 '+ticket.cheers+' 次。',
            messages:[{content:'给看完比赛的我写一句暖心的散场留言。只谈观赛感受，不报比分、胜负，不提战术和下一步建议。'}]})});
        if(!res.ok||id!==linked?.session)return;
        const result=await res.json();
        if(id!==linked?.session||!result.reply)return;
        const thought=result.reply.split(/[。！!?？\n]/).map(s=>s.trim()).find(s=>
          s.length>=5&&s.length<=52&&!/主场|客场|战绩|建议|半场|反击|接下来|绝杀|扳平|逆转|击败|获胜|比分|输|赢|\d/.test(s));
        if(!thought)return;
        ticket.ai=ticket.review.split('。')[0]+'。'+thought+'！';
        say('赛后手记 · '+ticket.ai);
        return true;
      }catch{}finally{clearTimeout(timer);}
    },
    setFixtures(value){
      items=value;
      el('acCount').textContent=String(items.length);
      if(!state)return;
      if(selected)selected=items.find(m=>describe(m)===describe(selected))||selected;
      listFixtures();
      if(panel.dataset.page==='picks')showPage('picks');
      for(const list of log.querySelectorAll('.ac-inline-picks'))list.replaceChildren('首页赛程已更新，点「比赛推荐」查看。');
    },
    enter(entry){
      const key=JSON.stringify(entry);
      if(roomKey===key)return;
      clear();
      roomKey=key;
      el('acDock').hidden=false;
      reset(fresh(entry.theme==='esports'?'bo3':entry.theme));
      void provider.refresh();
    },
    clear,
    react(type){
      const team=state?.[state?.fav]||'咱们';
      const line={cheer:team+'加油！我也喊起来了！',clap:'这波值得全场掌声！',nooo:'我也捏了把汗…',oooh:'哇！你也看激动了？',flare:'烟花安排上了！'}[type];
      if(line)showBubble(line);
    }
  };
}
