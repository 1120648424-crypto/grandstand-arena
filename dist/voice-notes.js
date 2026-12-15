const el=id=>document.getElementById(id);
const slots=[{name:'我 Chovy',start:7,end:9},{name:'Niceee！',start:0,end:3}];
const storageKey=name=>'arena.clip.'+name;

// Decode locally and keep only a short mono PCM excerpt. The video never leaves this device.
async function excerpt(file,{start=0,end}={},rate=24000){
  if(file.size>80*1024*1024)throw Error('文件过大，请选 80 MB 以内的短片。');

  const context=new OfflineAudioContext(1,1,rate);
  const source=await context.decodeAudioData(await file.arrayBuffer());
  end??=Math.min(15,source.duration);
  const length=end-start;
  if(source.duration<end-.05){
    if(Math.abs(source.duration-length)<.1)start=0;
    else throw Error('时长不足，请选原视频或已剪好的 '+length+' 秒音频。');
  }
  const frames=Math.round(rate*length);
  const bytes=new ArrayBuffer(44+frames*2),view=new DataView(bytes);
  const tag=(i,t)=>[...t].forEach((s,n)=>view.setUint8(i+n,s.charCodeAt(0)));
  const u32=(i,n)=>view.setUint32(i,n,true);
  const u16=(i,n)=>view.setUint16(i,n,true);
  tag(0,'RIFF');u32(4,bytes.byteLength-8);tag(8,'WAVEfmt ');u32(16,16);
  u16(20,1);u16(22,1);u32(24,rate);u32(28,rate*2);u16(32,2);u16(34,16);
  tag(36,'data');u32(40,frames*2);
  const channels=Array.from({length:source.numberOfChannels},(_,i)=>source.getChannelData(i));
  for(let i=0;i<frames;i++){
    const j=i+start*rate;
    let sample=0;
    for(const channel of channels)sample+=channel[j]||0;
    const fade=Math.min(1,i/120,(frames-1-i)/120);
    view.setInt16(44+i*2,Math.round(32767*fade*Math.max(-1,Math.min(1,sample/channels.length))),true);
  }
  return new Blob([bytes],{type:'audio/wav'});
}

function dataURL(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function voiceNotes(send,player,onClips){
  const panel=el('voicePanel'),preview=el('notePreview'),status=el('noteStatus');
  const stop=el('stopNote'),submit=el('submitNote'),redo=el('redoNote'),alert=el('noteAlert');
  const select=el('clipSlot'),file=el('clipFile'),clips=new Map();
  for(const {name} of slots){
    try{
      const url=localStorage.getItem(storageKey(name));
      if(url?.startsWith('data:audio/wav;base64,')){
        const bytes=Uint8Array.from(atob(url.split(',')[1]),ch=>ch.charCodeAt(0));
        clips.set(name,new Blob([bytes],{type:'audio/wav'}));
      }
    }catch{}
  }
  let generation=0,recorder,timer,blob,noticeTimer,activeButton;
  function release(){
    clearInterval(timer);
    if(recorder?.state==='recording')recorder.stop();
    recorder?.stream.getTracks().forEach(t=>t.stop());
    recorder=null;
  }
  function reset(){
    generation++;
    release();
    preview.pause();
    if(preview.src)URL.revokeObjectURL(preview.src);
    preview.removeAttribute('src');
    preview.load();
    blob=null;
    stop.hidden=preview.hidden=submit.hidden=redo.hidden=true;
    submit.disabled=false;
    file.value='';
  }
  function close(){
    if(!panel.open)return;
    reset();
    panel.close();
  }
  function review(audio){
    if(!audio.size||audio.size>256*1024){
      status.textContent='录音为空或过大，请缩短后重试。';
      return;
    }
    blob=audio;
    preview.src=URL.createObjectURL(audio);
    submit.hidden=preview.hidden=false;
  }
  function finish(){
    if(!recorder)return;
    stop.hidden=true;
    status.textContent='正在生成试听…';
    release();
  }
  async function record(){
    stopPlayback();
    reset();
    const token=generation;
    el('clipImport').hidden=true;
    el('voiceTitle').textContent='发语音';
    submit.textContent='发送语音';
    status.textContent='正在请求麦克风权限…';
    if(!panel.open)panel.showModal();
    let stream;
    try{
      if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error();
      const mimeType=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
      if(!mimeType)throw Error();
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      if(token!==generation)return stream.getTracks().forEach(t=>t.stop());
      const capture=new MediaRecorder(stream,{mimeType,audioBitsPerSecond:32000});
      recorder=capture;
      const chunks=[];
      capture.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
      capture.onerror=()=>{if(token===generation){reset();redo.hidden=false;status.textContent='录音中断，请重试。'}};
      capture.onstop=async()=>{
        if(token!==generation)return;
        release();
        let audio=new Blob(chunks,{type:mimeType.split(';')[0]});
        // One playable format for phones and desktops, including browsers
        // that can record WebM but cannot play the sender's MP4 (or vice versa).
        try{audio=await excerpt(audio,{},8000)}catch{/* keep the native recording */}
        if(token!==generation)return;
        redo.hidden=false;
        status.textContent='可以先试听，确认后发给同房观众。';
        review(audio);
      };
      capture.start(250);
      const start=performance.now();
      function tick(){
        const elapsed=performance.now()-start;
        if(elapsed>=15000)return finish();
        status.textContent='录音中  '+Math.floor(elapsed/1000)+' / 15 秒';
      }
      timer=setInterval(tick,100);
      tick();
      stop.hidden=false;
    }catch(error){
      stream?.getTracks().forEach(t=>t.stop());
      if(token!==generation)return;
      release();
      redo.hidden=false;
      status.textContent=error.name==='NotAllowedError'?'请允许麦克风访问后重试。':'录音不可用，请检查麦克风并使用 HTTPS 或本机浏览器。';
    }
  }
  function notify(text,action){
    clearTimeout(noticeTimer);
    alert.textContent=text;
    alert.onclick=()=>{alert.hidden=true;action?.()};
    alert.hidden=false;
    noticeTimer=setTimeout(()=>alert.hidden=true,6500);
  }
  function failure(code){
    return code===429?'发送过快，请稍后重试。':'发送失败，请检查房间连接后重试。';
  }
  function clearPlayback(){
    activeButton?.setAttribute('aria-pressed','false');
    activeButton=null;
  }
  const queue=[];
  function stopPlayback(){
    queue.length=0;
    clearPlayback();
    player.pause();
  }
  function playVoice(button,audio,automatic=false){
    if(player.muted||!player.volume){
      if(automatic)return;
      el('chatSound').click();
    }
    if(!automatic){
      const pause=button===activeButton&&!player.paused;
      stopPlayback();
      if(pause)return;
    }else if(activeButton){
      if(queue.length<6)queue.push([button,audio]);
      return;
    }
    activeButton=button;
    player.src=audio;
    player.play().then(()=>{
      if(button===activeButton)button.setAttribute('aria-pressed','true');
    }).catch(e=>{
      if(button!==activeButton||e.name==='AbortError')return;
      clearPlayback();
      if(e.name==='NotAllowedError'){
        queue.length=0;
        notify('▶ 点击收听语音',()=>button.click());
      }else{
        notify('这条语音无法播放，请让对方重发。');
        next();
      }
    });
  }
  function next(){
    clearPlayback();
    if(queue.length)playVoice(...queue.shift(),true);
  }
  player.addEventListener('ended',next);
  function slotChanged(){
    reset();
    const {start,end}=slots[select.selectedIndex];
    status.textContent='自动截取 '+start+'–'+end+' 秒。仅保存选中片段到本机。';
  }
  el('customClips').onclick=()=>{
    el('phrasePicker').hidePopover();
    el('voiceTitle').textContent='导入快捷语音';
    el('clipImport').hidden=false;
    submit.textContent='保存到快捷栏';
    slotChanged();
    panel.showModal();
  };
  select.onchange=slotChanged;
  file.onchange=async()=>{
    const input=file.files[0],slot=slots[select.selectedIndex];
    if(!input)return;
    reset();
    const token=generation;
    status.textContent='正在截取原声…';
    try{
      const audio=await excerpt(input,slot);
      if(token!==generation)return;
      status.textContent=slot.name+' · '+(slot.end-slot.start)+' 秒，试听后保存。';
      review(audio);
    }catch(e){
      if(token===generation)status.textContent=e.name==='Error'?e.message:'未能读取音轨，请尝试 MP4 或音频文件。';
    }
  };
  submit.onclick=async()=>{
    if(!blob||submit.disabled)return;
    const token=generation;
    preview.pause();
    submit.disabled=true;
    if(!el('clipImport').hidden){
      const {name}=slots[select.selectedIndex];
      try{
        const url=await dataURL(blob);
        if(token!==generation)return;
        localStorage.setItem(storageKey(name),url);
        clips.set(name,blob);
        onClips();
      }catch{
        if(token===generation){submit.disabled=false;status.textContent='保存失败，请检查本机存储空间。'}
        return;
      }
    }else{
      status.textContent='正在发送…';
      const code=await send(blob);
      if(token!==generation)return;
      if(code!==204){submit.disabled=false;status.textContent=failure(code);return}
      notify('语音已发送',()=>{if(el('chatPanel').hidden)el('chatToggle').click()});
    }
    close();
  };
  el('recordVoice').onclick=redo.onclick=record;
  stop.onclick=finish;
  el('discardNote').onclick=close;
  panel.oncancel=()=>reset();
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&panel.open)close()});
  window.addEventListener('pagehide',close);
  return {
    clips,stopPlayback,dismissRecorder:close,
    async sendClip(name){
      const token=generation;
      const code=await send(clips.get(name),name);
      if(token===generation&&code!==204)notify(failure(code));
    },
    append(li,data,self,show){
      if(!data.audio.startsWith('./assets/voices/')&&!/^data:audio\/(ogg|webm|mp4|wav);base64,/.test(data.audio))return;
      const button=document.createElement('button');
      button.className='note-play';
      button.textContent=data.message;
      button.onclick=()=>playVoice(button,data.audio);
      li.append(button);
      const note=data.message==='语音消息';
      if(!show||self&&note)return;
      if(note&&el('chatPanel').hidden){
        notify('▶ '+data.name+' 发来语音 · 点此重播',()=>{
          if(player.muted||!player.volume)el('chatSound').click();
          stopPlayback();
          button.click();
        });
      }
      if(!panel.open)playVoice(button,data.audio,true);
    },
    reset(){
      close();
      alert.hidden=true;
      alert.onclick=null;
      stopPlayback();
      player.removeAttribute('src');
      player.load();
    }
  };
}
