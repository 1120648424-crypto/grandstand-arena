import {items} from './dist/throwables.mjs';
import {presence,plazaMove,toss} from './room-play.mjs';
import {sharedSource} from './dist/shared-source.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {liveGame} from './live.mjs';

const sideOf=n=>n>0?'red':n<0?'blue':'draw';
const sides=['red','blue'];
const clean=(s,len=24)=>String(s||'').trim().slice(0,len);
const members=room=>Array.from(room.members.values()).filter(m=>m.fan);
const deliver=(m,data)=>m.response.write('event: fan\ndata: '+JSON.stringify(data)+'\n\n');
const ranking=(room)=>members(room).map(m=>({...m.fan,id:m.player.id}));
function send(room,extra={}){
  const data={type:'board',hostId:room.hostId,cast:room.cast||null,share:room.share||null,people:ranking(room),match:room.match,noise:room.noise,round:room.round,...extra};
  for(const m of members(room))deliver(m,data);
}
function fresh(){
  return {points:0,hits:0,total:0,cheers:0,guesses:{},taps:0};
}
function settle(f,key,answer){
  const value=f.guesses[key];
  delete f.guesses[key];
  if(!value||!answer)return;
  f.total++;
  if(value===answer){f.points+=10;f.hits++;}
}
export function applyScore(room,next,manualEvent){
  const old=room.match;
  const da=next.a-old.a, db=next.b-old.b;
  const side=da>0&&db===0?'red':db>0&&da===0?'blue':'';
  const i=side==='red'?0:1;
  const three=side&&next.sport==='basketball'&&(next.source==='ESPN'
    ? next.threes[i]!=null&&old.threes[i]!=null&&Number(next.threes[i])>Number(old.threes[i])
    : Math.max(da,db)===3);
  const winner=next.result||sideOf(next.a-next.b);
  const overturn=side&&side===winner&&sideOf(old.a-old.b)!=='draw'&&sideOf(old.a-old.b)!==winner;
  const last=next.sport==='basketball'?47*60:89*60;
  const clutch=side&&side===winner&&next.sport!=='esports'&&next.seconds>=last&&sideOf(old.a-old.b)!==winner;
  const event=manualEvent||(three?'three':side?'score':next.halftime&&!old.halftime?'half':'');
  room.match={...old,...next,clutch:clutch||old.clutch};
  for(const m of members(room)){
    if(da||db)settle(m.fan,'next',side);
    if(next.phase==='end'){
      settle(m.fan,'winner',winner);
      settle(m.fan,'mvp',next.mvp);
      delete m.fan.guesses.next;
    }
  }
  send(room,{event,side,overturn,clutch,ended:next.phase==='end'});
}
function follow(room){
  clearTimeout(room.liveTimer);
  const {id,session,phase,source}=room.match;
  if(phase==='end'||!['ESPN','OpenDota'].includes(source)||!room.members.size)return;
  room.liveTimer=setTimeout(async()=>{
    const latest=await liveGame(id,room.match);
    if(room.match?.session!==session||room.match.phase==='end')return;
    if(latest&&!latest.stale)applyScore(room,latest);
    else {room.match.stale=true;send(room);}
    follow(room);
  },25000);
  room.liveTimer.unref();
}
function begin(room,game,owner){
  clearTimeout(room.roundTimer);
  room.round=null;
  room.match={...game,owner,session:randomUUID(),started:Date.now()};
  room.noise={red:0,blue:0};
  for(const m of members(room))Object.assign(m.fan,fresh());
  send(room,{event:'start'});
  follow(room);
}

export function fanReaction(room,m){
  if(!m.fan||room.match?.phase==='end')return;
  m.fan.cheers++;
  if(m.fan.side)room.noise[m.fan.side]++;
  send(room);
}

export function createFanHub(){
  const online=new Set();
  function contacts(){
    for(const m of online){
      const ids=new Set([...online].filter(n=>n!==m&&n.pals.has(m.fan.uid)&&m.pals.has(n.fan.uid)).map(n=>n.fan.uid));
      const signature=[...ids].sort().join();
      if(signature!==m.contacts){m.contacts=signature;deliver(m,{type:'online',ids:[...ids]});}
    }
  }
  function leave(room,m){
    online.delete(m);
    if(room.share?.owner===m.player.id)room.share=null;
    for(const n of members(room))if(n.cage?.from===m.player.id)n.cage=null;
    if(room.match?.owner===m.player.id)room.match.owner=members(room)[0]?.player.id;
    if(!room.members.size){
      clearTimeout(room.liveTimer);clearTimeout(room.roundTimer);
      room.match=null;room.round=null;room.noise=null;
    }else if(m.fan)send(room);
    contacts();
  }
  async function action(room,m,b){
    if(!b||typeof b!=='object')return 400;
    const id=m.player.id;
    const current=()=>members(room).includes(m);
    const sendAll=data=>members(room).forEach(n=>deliver(n,data));
    if(b.kind==='profile'){
      if(!/^[a-f0-9]{32}$/.test(b.token)||!Array.isArray(b.pals))return 400;
      const uid=createHash('sha256').update(b.token).digest('hex').slice(0,20);
      if(m.fan&&uid!==m.fan.uid)return 409;
      room.noise??={red:0,blue:0};
      m.fan??={...fresh(),uid,side:'',mic:false};
      m.fan.name=clean(b.name,12)||('观众 '+m.number);
      m.player.name=m.fan.name;
      m.pals=new Set(b.pals.slice(0,150));
      // Cosmetics and unlocks follow the existing browser-local fan profile.
      m.props=new Set(items.filter(i=>i.cost&&Array.isArray(b.props)&&b.props.includes(i.id)).map(i=>i.id));
      if(!online.has(m))for(const n of members(room))if(n.plaza)deliver(m,presence(n));
      online.add(m);
      if(room.match&&!room.match.owner)room.match.owner=id;
      contacts();send(room);
      return 204;
    }
    if(!m.fan)return 409;
    const match=room.match;
    const target=members(room).find(n=>n!==m&&n.player.id===b.target);
    const from={id,uid:m.fan.uid,name:m.fan.name};
    switch(b.kind){
      case 'plaza':return plazaMove(m,b,sendAll);
      case 'toss':return toss(room,m,b,sendAll);
      case 'cast':{
        if(room.hostId!==id)return 403;
        if(!Number.isSafeInteger(b.seq)||b.seq<=(m.castSeq||0))return 409;
        m.castSeq=b.seq;
        room.cast=b.on===true?{key:randomUUID(),owner:id}:null;
        break;
      }
      case 'screenSignal':{
        if(!target||!room.cast||room.cast.key!==b.key)return 409;
        const offer=id===room.hostId;
        if(!offer&&target.player.id!==room.hostId)return 403;
        if(b.sdp?.type!==(offer?'offer':'answer')||typeof b.sdp.sdp!=='string'||b.sdp.sdp.length>20000)return 400;
        deliver(target,{type:'screenSignal',from,key:b.key,sdp:{type:b.sdp.type,sdp:b.sdp.sdp}});
        return 204;
      }
      case 'share':{
        if((room.hostId!==undefined||room.scope?.startsWith('private:'))&&room.hostId!==id)return 403;
        if(room.share&&room.share.owner!==id)return 409;
        if(b.stop){
          if(!room.share||room.share.key!==b.key)return 409;
          room.share=null;
        }else{
          const source=sharedSource(b.href);
          if(!source)return 400;
          room.share={key:randomUUID(),owner:id,href:source.href};
        }
        break;
      }
      case 'playback':{
        const s=room.share;
        if(!s||s.owner!==id||b.key!==s.key||sharedSource(s.href)?.kind!=='video')return 409;
        if(typeof b.paused!=='boolean'||!Number.isFinite(b.time)||b.time<0||b.time>604800)return 400;
        if(!Number.isSafeInteger(b.seq)||b.seq<=(s.playback?.seq||0))return 409;
        s.playback={paused:b.paused,time:b.time,seq:b.seq,at:Date.now()};
        sendAll({type:'playback',key:s.key,playback:s.playback});
        return 204;
      }
      case 'cage':
        if(!target||target.cage?.until>Date.now()||Date.now()-(m.cageAt||0)<3500)return 409;
        m.cageAt=Date.now();
        target.cage={from:id,key:randomUUID(),until:Date.now()+20000};
        deliver(target,{type:'cage',from,key:target.cage.key});return 204;
      case 'cageAnswer':
        if(!target||!m.cage||m.cage.from!==target.player.id||b.key!==m.cage.key||m.cage.until<Date.now())return 409;
        m.cage=null;
        for(const n of [m,target])deliver(n,{type:'cageResult',from,target:target.player.id,accepted:b.accepted===true});
        return 204;
      case 'side':
        if(![...sides,''].includes(b.side)||room.round?.until>Date.now())return 400;
        m.fan.side=b.side;break;
      case 'mic':m.fan.mic=!!b.on;break;
      case 'signal':
        if(!target?.fan.mic||!m.fan.mic||!['offer','answer'].includes(b.sdp?.type)||typeof b.sdp.sdp!=='string')return 409;
        deliver(target,{type:'signal',from,sdp:b.sdp});return 204;
      case 'friend':
      case 'accept':
      case 'sit':
      case 'gesture':
        if(!target||(['friend','accept'].includes(b.kind)&&target.fan.uid===m.fan.uid))return 409;
        if(b.kind==='accept'&&!m.requests?.delete(b.target))return 409;
        if(b.kind==='friend')(target.requests??=new Set()).add(id);
        if(b.kind==='gesture'){
          if(!['击掌','拥抱','碰杯'].includes(b.value))return 400;
          if(Date.now()-(m.lastGesture||0)<900)return 409;
          m.lastGesture=Date.now();
          sendAll({type:'gesture',from,target:{id:target.player.id,name:target.fan.name},value:b.value});
          return 204;
        }
        deliver(target,{type:b.kind,from,value:clean(b.value,4)});return 204;
      case 'appointment':
      case 'invite':{
        const recipient=[...online].find(n=>n.fan.uid===b.uid&&n.pals.has(m.fan.uid)&&m.pals.has(n.fan.uid));
        if(!recipient)return 404;
        if(b.kind==='appointment'){
          const game=await liveGame(clean(b.live,42));
          if(!game||game.phase!=='pre'||!current())return 409;
          deliver(recipient,{type:'appointment',from,game});return 204;
        }
        const [kind,a,c]=room.scope.split(':');
        const entry=kind==='private'?{mode:'guest',room:a}:{mode:'public',platform:a,roomId:c};
        deliver(recipient,{type:'invite',from,entry:{...entry,theme:room.theme,capacity:room.capacity}});return 204;
      }
      case 'chant':
        if(!['wave','flag','sing'].includes(b.value)||Date.now()-(m.chantAt||0)<1000)return 400;
        m.chantAt=Date.now();fanReaction(room,m);
        sendAll({type:'chant',from,value:b.value,side:m.fan.side});return 204;
      case 'round':
        if(room.round?.until>Date.now()||match?.phase==='end')return 409;
        for(const n of members(room))n.fan.taps=0;
        room.round={until:Date.now()+10000,red:0,blue:0};
        room.roundTimer=setTimeout(()=>send(room,{event:'roundEnd'}),10010);
        room.roundTimer.unref();break;
      case 'tap':
        if(!m.fan.side||!(room.round?.until>Date.now())||Date.now()-(m.tapAt||0)<100)return 409;
        m.tapAt=Date.now();m.fan.taps++;room.round[m.fan.side]++;room.noise[m.fan.side]++;break;
      case 'start':{
        if(match&&match.phase!=='end'&&match.owner!==id)return 403;
        let game;
        if(b.live){
          game=await liveGame(clean(b.live,42));
          if(!game||game.stale||game.phase==='end')return 409;
          if(!current()||room.match!==match)return 409;
        }else{
          const sport=['football','basketball','esports'].includes(b.sport)?b.sport:room.theme;
          const left=clean(b.left),right=clean(b.right);
          if(!left||!right||left===right)return 400;
          game={sport,left,right,source:b.demo?'演示':'手动',phase:'pre',a:0,b:0,seconds:0,clock:'赛前'};
        }
        begin(room,game,id);return 204;
      }
      case 'pick':{
        if(!match||b.session!==match.session||match.phase==='end'||!['next','winner','mvp'].includes(b.key)||m.fan.guesses[b.key])return 409;
        if(b.key==='winner'&&match.phase!=='pre')return 409;
        if(b.key==='mvp'){
          if(['ESPN','OpenDota'].includes(match.source)||!clean(b.value))return 400;
        }else if(!sides.includes(b.value)&&!(b.key==='winner'&&match.sport==='football'&&b.value==='draw'))return 400;
        m.fan.guesses[b.key]=clean(b.value);break;
      }
      case 'score':{
        if(!match||b.session!==match.session||match.phase==='end'||match.owner!==id)return 409;
        if(b.event==='stop'){
          room.match=null;clearTimeout(room.liveTimer);break;
        }
        if(['ESPN','OpenDota'].includes(match.source))return 403;
        const {a,b:away,minute,event}=b;
        const max=match.sport==='basketball'?299:match.sport==='football'?99:3;
        const duration=match.sport==='basketball'?48:match.sport==='football'?90:0;
        if(![a,away,minute].every(Number.isInteger)||Math.min(a,away,minute)<0||Math.max(a,away)>max||minute>duration||
          a<match.a||away<match.b||minute*60<match.seconds||(max===3&&Math.min(a,away)===3))return 400;
        if(!['','wipe','half','end'].includes(event))return 400;
        applyScore(room,{...match,a,b:away,phase:event==='end'?'end':'live',clock:duration?minute+'′':'BO5',
          seconds:minute*60,mvp:event==='end'?clean(b.mvp):''},event);return 204;
      }
      default:return 400;
    }
    send(room);return 204;
  }
  async function post(request,response,room,m){
    try{
      const chunks=[];let length=0;
      for await(const chunk of request){
        if((length+=chunk.length)>24576){response.writeHead(413).end();return;}
        chunks.push(chunk);
      }
      if(![...room.members.values()].includes(m)){response.writeHead(409).end();return;}
      const body=JSON.parse(Buffer.concat(chunks).toString());
      response.writeHead(await action(room,m,body)).end();
    }catch{response.writeHead(400).end();}
  }
  return {post,leave};
}
