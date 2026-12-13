export function recap(m,p,people,r){
  const winner=m.result?(m.result==='red'?m.left:m.right)+'获胜':m.a===m.b?'双方战平':(m.a>m.b?m.left:m.right)+'获胜';
  const rank=[...people].sort((a,b)=>b.cheers-a.cheers||b.hits-a.hits);
  const best=rank[0]?.cheers?rank[0].name:'暂无';
  const active=[...people].sort((a,b)=>(b.taps+b.cheers+b.total)-(a.taps+a.cheers+a.total))[0];
  const review=winner+'。'+(p.total&&p.hits===p.total?'你的预测全中了！':p.cheers>=5?'这场声浪里有你的一份！':'谢谢你陪我看到终场。');
  return {session:m.session,started:r.started,source:m.source+(m.metric==='kills'?' · 击杀':''),title:m.left+' '+m.a+' : '+m.b+' '+m.right,
    time:Math.max(1,Math.round((Date.now()-r.started)/60000)),hits:p.hits,total:p.total,bot:r.botHits+'/'+r.botTotal,
    cheers:p.cheers,earned:5+p.points,highlight:r.highlight||'终场 · '+winner,best,active:active?.name||'暂无',review};
}

export function ticketCard(host,t){
  const canvas=document.createElement('canvas');canvas.width=840;canvas.height=806;
  const g=canvas.getContext('2d');
  function paint(){
    const bg=g.createLinearGradient(0,0,840,806);
    bg.addColorStop(0,'#2e394f');bg.addColorStop(.6,'#152333');bg.addColorStop(1,'#312439');
    g.fillStyle=bg;g.fillRect(0,0,840,806);
    g.fillStyle='#ff9859';g.fillRect(0,0,840,14);
    function write(s,x,y,size,color='#f0f4ff',w=744){
      g.font='700 '+size+'px system-ui';g.fillStyle=color;g.fillText(s,x,y,w);
    }
    write('◩   GRANDSTAND     /     观赛纪念',44,83,31,'#ffb484');
    write(t.source+'   ·   '+new Date(t.started).toLocaleString('zh-CN'),44,143,25,'#b7c6e0');
    write(t.title,44,242,55);
    const columns=[['时长',t.time+' 分钟'],['欢呼',t.cheers+' 次'],['猜中率',t.total?Math.round(t.hits/t.total*100)+'%':'未参与']];
    columns.forEach(([name,n],i)=>{write(name,44+i*258,325,26,'#9eb4d0');write(n,44+i*258,381,38,'#81ebd9',225);});
    write(t.highlight,44,457,28);
    write('最佳球迷  '+t.best+'   ·   最活跃  '+t.active,44,516,26,'#b7c6e0');
    write('竞猜  '+t.hits+'/'+t.total+'     阿橙  '+t.bot+'     积分 +'+t.earned,44,571,26,'#ffb484');
    g.setLineDash([10,8]);g.strokeStyle='#61728e';g.beginPath();g.moveTo(44,607);g.lineTo(795,607);g.stroke();
    write('阿橙的赛后手记',44,663,24,'#ffb484');
    const chars=Array.from(t.ai||t.review);
    for(let i=0;i<3;i++)write(chars.slice(i*27,i*27+27).join(''),44,705+i*36,26);
  }
  paint();
  const save=document.createElement('button');
  save.textContent='保存纪念票 PNG';
  save.onclick=()=>{const a=document.createElement('a');a.download='我的观赛纪念票.png';a.href=canvas.toDataURL();a.click();};
  host.append(canvas,save);
}
