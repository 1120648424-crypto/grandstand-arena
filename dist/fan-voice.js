import {seatsForRoom} from './venue-layout.mjs';

// Audio is sent only to other opt-in listeners in the current room.
export function spatialVoice(send,notice){
  let stream,ctx,self,people=[],roster,attempt=0,pending=false;
  const peers=new Map();
  function drop(id){
    const peer=peers.get(id);
    if(!peer)return;
    peers.delete(id);
    peer.pc.close();
    peer.audio?.pause();
    if(peer.audio)peer.audio.srcObject=null;
    peer.node?.disconnect();peer.panner?.disconnect();
  }
  function stop(){
    attempt++;pending=false;
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;
    for(const id of peers.keys())drop(id);
    ctx?.close().catch(()=>{});ctx=null;
  }
  async function toggle(){
    if(stream){stop();await send({kind:'mic',on:false});return;}
    if(pending)return;
    pending=true;
    const token=++attempt;
    try{
      if(!navigator.mediaDevices||!window.RTCPeerConnection)throw Error();
      ctx=new AudioContext();
      await ctx.resume();
      const audio=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      if(token!==attempt){audio.getTracks().forEach(t=>t.stop());return;}
      stream=audio;
      stream.getAudioTracks()[0].onended=()=>{if(stream===audio)void toggle();};
      if(!await send({kind:'mic',on:true})&&token===attempt)stop();
    }catch{
      if(token===attempt){stop();notice('请在 localhost 或 HTTPS 下允许麦克风访问。');}
    }finally{if(token===attempt)pending=false;}
  }
  function position(id){
    const p=roster.players.find(p=>p.id===id);
    return (p?.seated&&seatsForRoom(roster.capacity).find(s=>s.label===p.seatId))||p?.position||{x:0,z:0};
  }
  function locate(){
    if(!roster||!ctx)return;
    const a=position(self);
    for(const [id,{panner}] of peers){
      if(!panner)continue;
      const b=position(id),angle=a.yaw||0,x=b.x-a.x,z=b.z-a.z;
      panner.positionX.setTargetAtTime(x*Math.cos(angle)-z*Math.sin(angle),ctx.currentTime,.05);
      panner.positionZ.setTargetAtTime(x*Math.sin(angle)+z*Math.cos(angle),ctx.currentTime,.05);
    }
  }
  function create(id){
    const pc=new RTCPeerConnection({iceServers:[]});
    const peer={pc};
    peers.set(id,peer);
    stream.getTracks().forEach(t=>pc.addTrack(t,stream));
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState==='failed'&&peers.get(id)===peer){
        drop(id);notice('语音直连失败，请确认双方在同一局域网后重新开启。');
      }
    };
    pc.ontrack=e=>{
      if(!ctx||peers.get(id)!==peer)return;
      const remote=new MediaStream([e.track]);
      peer.audio=new Audio();peer.audio.muted=true;peer.audio.srcObject=remote;
      peer.audio.play().catch(()=>{});
      peer.node=ctx.createMediaStreamSource(remote);
      peer.panner=ctx.createPanner();
      Object.assign(peer.panner,{distanceModel:'linear',refDistance:2,rolloffFactor:.65,maxDistance:20});
      peer.node.connect(peer.panner).connect(ctx.destination);
      locate();
    };
    return peer;
  }
  async function negotiate(id,offer){
    try{
      const peer=create(id),{pc}=peer;
      if(offer)await pc.setRemoteDescription(offer);
      await pc.setLocalDescription(offer?await pc.createAnswer():await pc.createOffer());
      if(pc.iceGatheringState!=='complete')await new Promise(done=>{
        const timer=setTimeout(done,2500);
        pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timer);done();}};
      });
      if(peers.get(id)===peer)await send({kind:'signal',target:id,sdp:pc.localDescription.toJSON()});
    }catch{if(stream)notice('语音连接中断，请重新开启。');}
  }
  function sync(room,list){
    roster=room;people=list;self=room.selfId;
    if(!stream)return;
    const others=people.filter(p=>p.mic&&p.id!==self).map(p=>p.id);
    for(const id of peers.keys())if(!others.includes(id))drop(id);
    if(people.some(p=>p.mic&&p.id===self)){
      for(const id of others)if(self<id&&!peers.has(id))void negotiate(id);
    }
    locate();
  }
  function signal({from,sdp}){
    if(!stream||!people.some(p=>p.id===from.id&&p.mic))return;
    if(sdp.type==='offer'&&from.id<self){
      drop(from.id);void negotiate(from.id,sdp);
    }else if(sdp.type==='answer')peers.get(from.id)?.pc.setRemoteDescription(sdp).catch(()=>drop(from.id));
  }
  function resume(){
    if(ctx?.state==='suspended'||ctx?.state==='interrupted')void ctx.resume().catch(()=>{});
  }
  document.addEventListener('pointerdown',resume,{passive:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume()});
  return {stop,toggle,sync,signal,locate};
}
