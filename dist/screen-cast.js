// One outbound peer per viewer. Only tracks from the browser's explicit
// display picker are published here. Voice chat uses separate connections.
export function screenCast(media,send,notify){
 let local,session,self,seq=0;
 const peers=new Map();
 // Share the host's video bandwidth among viewers. Keep audio independent.
 function balance(){
  const viewers=peers.size;
  for(const peer of peers.values()){
   if(!peer.video||peer.limit===viewers||peer.pc.signalingState!=='stable'||!peer.pc.remoteDescription)continue;
   const params=peer.video.getParameters();
   if(!params.encodings?.length)continue;
   const encoding=params.encodings[0];
   if(viewers<3){
    if(!peer.limit)continue;
    Object.assign(encoding,peer.original);
    for(const key of ['maxBitrate','maxFramerate','scaleResolutionDownBy'])if(!(key in peer.original))delete encoding[key];
   }else{
    peer.original??={...encoding};
    const width=peer.video.track?.getSettings().width||1280;
    const target=viewers<5?1280:960;
    encoding.scaleResolutionDownBy=Math.max(1,width/target);
    encoding.maxFramerate=viewers<5?30:24;
    encoding.maxBitrate=Math.max(500000,Math.floor(7500000/viewers));
   }
   peer.limit=viewers;
   peer.video.setParameters(params).catch(()=>{peer.limit=0;});
  }
 }
 function drop(id){
  const p=peers.get(id);
  if(!p)return;
  peers.delete(id);
  clearTimeout(p.timer);
  p.pc.close();
 }
 function clear(){
  for(const id of peers.keys())drop(id);
  if(session&&session.owner!==self)media.endRemote();
  session=null;
 }
 media.onCapture(stream=>{
  local=stream;
  if(!stream)clear();
  void send({kind:'cast',on:!!stream,seq:++seq}).then(ok=>{
   if(!ok&&stream&&local===stream)notify('投屏未发到好友房，请重新投屏。');
  });
 });
 async function connect(id,offer){
  const key=session.key;
  let peer;
  const valid=()=>session?.key===key&&peers.get(id)===peer;
  const failed=()=>{
   if(!valid())return;
   drop(id);
   if(offer)media.remote(null,'无法连接房主投屏，请检查网络或重新加入。');
   notify('投屏连接中断，请检查双方网络。');
  };
  try{
   const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
   peer={pc};peers.set(id,peer);
   pc.onconnectionstatechange=()=>{
    if(pc.connectionState==='failed')failed();
    if(pc.connectionState==='connected'){clearTimeout(peer.timer);balance();}
   };
   peer.timer=setTimeout(failed,18000);
   if(offer){
    const remote=new MediaStream();
    pc.ontrack=({track})=>{
     if(!valid())return;
     remote.addTrack(track);
     if(track.kind==='video')media.remote(remote);
    };
    await pc.setRemoteDescription(offer);
   }else{
    for(const track of local.getTracks()){
     const sender=pc.addTrack(track,local);
     if(track.kind==='video')peer.video=sender;
    }
   }
   await pc.setLocalDescription(offer?await pc.createAnswer():await pc.createOffer());
   if(pc.iceGatheringState!=='complete')await new Promise(done=>{
    const timer=setTimeout(done,2200);
    pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timer);done();}};
   });
   if(valid()&&!await send({kind:'screenSignal',key,target:id,sdp:pc.localDescription.toJSON()}))failed();
  }catch{failed();}
 }
 function sync(next,id,people){
  if(session?.key!==next?.key){
   clear();
   self=id;session=next;
   if(next&&next.owner!==id)media.remote(null,'正在连接房主投屏…');
  }
  if(!session||session.owner!==id||!local)return;
  for(const viewer of peers.keys())if(!people.some(p=>p.id===viewer))drop(viewer);
  for(const p of people)if(p.id!==id&&!peers.has(p.id))void connect(p.id);
  balance();
 }
 function signal({key,from,sdp}){
  if(!session||key!==session.key)return;
  const id=from.id;
  if(sdp.type==='offer'&&id===session.owner){
   drop(id);void connect(id,sdp);
  }else if(sdp.type==='answer'&&self===session.owner){
   const peer=peers.get(id);
   peer?.pc.setRemoteDescription(sdp).then(balance).catch(()=>{if(peers.get(id)===peer)drop(id);});
  }
 }
 return {sync,signal,clear(){local=null;clear();}};
}
