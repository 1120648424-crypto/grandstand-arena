const el=id=>document.getElementById(id);
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);

export function initProvider(onSwitch){
  const form=el('acConnect'),input=el('acKey'),note=el('acConfigNote');
  const disconnect=el('acDisconnect'),status=el('acStatus');
  let cloud=false,saved=false,available=false,revision=0;
  const remove=el('acDelete');

  function update(message=''){
    status.textContent=cloud?'DeepSeek · 云端':available?'本机 AI · 仅自己可见':'本机记分和预测';
    note.textContent=message||(cloud?'已启用 DeepSeek，随时可切回本机。':'当前使用本机模式。');
    disconnect.hidden=remove.hidden=!saved;
    disconnect.textContent=cloud?'切回本机，保留密钥':'启用已保存的密钥';
    form.querySelector('button').textContent=saved?'验证并更换密钥':'验证并启用';
  }
  function clearSecret(){input.value='';}
  async function refresh(){
    const current=++revision;
    cloud=available=saved=false;
    update();
    if(!local){
      form.hidden=true;
      update('请在运行看台服务的设备上通过 localhost 打开模型设置。');
      return;
    }
    try{
      const res=await fetch('/arena-companion');
      if(!res.ok)throw Error();
      const info=await res.json();
      if(current!==revision)return;
      saved=!!info.saved;
      cloud=!!info.cloud;
      available=!!info.available;
      update();
    }catch{
      if(current===revision)update('请使用看台本地服务打开此页面。');
    }
  }
  async function configure(action){
    const key=input.value.trim();
    clearSecret();
    const current=++revision;
    form.querySelector('button').disabled=disconnect.disabled=remove.disabled=true;
    note.textContent=action==='connect'?'正在验证…':'正在更新设置…';
    try{
      const res=await fetch('/arena-companion',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(action==='connect'?{action,key}:{action})});
      if(current!==revision)return;
      if(!res.ok){
        const errors={400:'密钥格式不正确',401:'密钥无效',402:'账户余额不足',403:'当前连接受限',429:'请求过多，请稍后再试',503:'无法访问本机钥匙串'};
        note.textContent=(errors[res.status]||'无法连接 DeepSeek，请检查网络')+'。原设置保持不变。';
        return;
      }
      const info=await res.json();
      if(current!==revision)return;
      saved=!!info.saved;
      cloud=!!info.cloud;
      onSwitch();
      update(cloud?'已启用 DeepSeek，密钥保存在本机钥匙串。':saved?'已切回本机，密钥仍保留。':'已删除本机保存的密钥。');
    }catch{if(current===revision)note.textContent='无法连接本机服务。';}
    finally{form.querySelector('button').disabled=disconnect.disabled=remove.disabled=false;}
  }
  form.onsubmit=event=>{event.preventDefault();void configure('connect');};
  disconnect.onclick=()=>void configure(cloud?'disconnect':'resume');
  remove.onclick=()=>{
    if(confirm('从本机钥匙串删除 DeepSeek 密钥？之后需要重新输入才能使用云端模型。'))void configure('delete');
  };
  return {
    refresh,clearSecret,
    useCloud:()=>cloud,
    showResult(result){
      if(result.provider==='local')available=true;
      if(result.fallback){
        status.textContent='本机 AI · '+result.fallback;
        note.textContent='DeepSeek '+result.fallback+'，已使用本机模型。';
      }else update();
    }
  };
}
