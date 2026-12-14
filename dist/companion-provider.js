import {providers,knownProvider} from './model-providers.mjs';
const el=id=>document.getElementById(id);
const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);

export function initProvider(onSwitch){
 const form=el('acConnect'),input=el('acKey'),note=el('acConfigNote');
 const disconnect=el('acDisconnect'),status=el('acStatus'),remove=el('acDelete');
 const select=el('acProvider'),link=el('acConsole');
 let active=null,saved=[],available=false,revision=0;
 for(const [id,{name,model}] of Object.entries(providers))select.add(new Option(name+' · '+model,id));
 function update(message=''){
  const id=select.value,model=providers[id],connected=active===id;
  status.textContent=active?providers[active].name+' · 云端':available?'本机 AI · 仅自己可见':'本机记分和预测';
  note.textContent=message||(active?'当前使用 '+providers[active].name+'，切换服务后会清空对话上下文。':'当前使用本机模式。');
  for(const option of select.options){
   const item=providers[option.value];
   option.textContent=item.name+' · '+item.model+(active===option.value?' ✓':saved.includes(option.value)?' · 已保存':'');
  }
  disconnect.hidden=remove.hidden=!saved.includes(id);
  disconnect.textContent=connected?'切回本机，保留密钥':'启用已保存的 '+model.name+' 密钥';
  remove.textContent='删除 '+model.name+' 密钥';
  form.querySelector('button').textContent=saved.includes(id)?'验证并更换密钥':'验证并启用 '+model.name;
  input.placeholder=id==='gemini'?'Gemini API Key':id==='qwen'?'北京地域 · sk-…':'sk-…';
  link.href=model.console;link.textContent='获取 '+model.name+' 密钥 ↗';
 }
 function clearSecret(){input.value='';}
 function sync(info,id,keepSelection=false){
  const selected=knownProvider(info.provider)?info.provider:id;
  saved=Array.isArray(info.savedProviders)?info.savedProviders.filter(knownProvider):info.saved?[selected]:[];
  active=info.cloud?selected:null;
  if('available' in info)available=!!info.available;
  if(!keepSelection)select.value=selected;
  update();
 }
 async function refresh(){
  const current=++revision,initialSelection=select.value;
  active=null;saved=[];available=false;clearSecret();update();
  if(!local){
   form.hidden=link.hidden=true;
   update('请在运行看台服务的设备上通过 localhost 打开模型设置。');return;
  }
  try{
   const res=await fetch('/arena-companion');
   if(!res.ok)throw Error();
   const info=await res.json();
   // A key typed while Keychain is loading belongs to the service the user saw.
   if(current===revision)sync(info,'deepseek',select.value!==initialSelection||!!input.value);
  }catch{if(current===revision)update('请使用看台本地服务打开此页面。');}
 }
 async function configure(action){
  const key=input.value.trim(),provider=select.value;
  clearSecret();
  const current=++revision;
  input.disabled=select.disabled=form.querySelector('button').disabled=disconnect.disabled=remove.disabled=true;
  note.textContent=action==='connect'?'正在验证…':'正在更新设置…';
  try{
   const res=await fetch('/arena-companion',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(action==='connect'?{action,key,provider}:{action,provider})});
   if(current!==revision)return;
   if(!res.ok){
    const errors={400:'密钥格式不正确',401:'密钥无效',402:'账户余额不足',403:'当前连接受限',429:'请求过多，请稍后再试',503:'无法访问本机钥匙串'};
    note.textContent=(errors[res.status]||'无法连接 '+providers[provider].name)+'。原设置保持不变。';return;
   }
   const info=await res.json();
   if(current!==revision)return;
   const previous=active;
   sync(info,provider);
   if(previous!==active||action==='connect')onSwitch();
   update(action==='delete'?'已删除 '+providers[provider].name+' 密钥。':active?'已启用 '+providers[active].name+'，密钥保存在本机钥匙串。':'已切回本机，密钥仍保留。');
  }catch{if(current===revision)note.textContent='无法连接本机服务。';}
  finally{input.disabled=select.disabled=form.querySelector('button').disabled=disconnect.disabled=remove.disabled=false;}
 }
 select.onchange=()=>{clearSecret();update();};
 form.onsubmit=event=>{event.preventDefault();void configure('connect');};
 disconnect.onclick=()=>void configure(active===select.value?'disconnect':'resume');
 remove.onclick=()=>{
  if(confirm('从本机钥匙串删除 '+providers[select.value].name+' 密钥？'))void configure('delete');
 };
 return {
  refresh,clearSecret,settings:()=>({useCloud:!!active,provider:active}),useCloud:()=>!!active,
  showResult(result){
   if(result.provider==='local')available=true;
   if(result.fallback){
    status.textContent=(result.provider==='schedule'?'首页推荐':'本机 AI')+' · '+result.fallback;
    note.textContent=result.fallback+'，本次使用本机备用。';
   }else update();
  }
 };
}
