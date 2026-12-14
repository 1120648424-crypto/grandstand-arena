import {teams} from './team-kits.mjs';
import {avatarOptions} from './avatar-options.mjs';

export function normalizeLook(value){
 const team=Object.hasOwn(teams,value.team)?value.team:'自由配色';
 const color=(v,fallback)=>/^#[0-9a-f]{6}$/i.test(v)?v:fallback;
 return {
  glasses:'none',paint:'none',tone:'peach',kitNumber:'',...avatarOptions(value),
  gender:value.gender==='female'?'female':'male',team,
  jerseyColor:color(value.jerseyColor,teams[team]),
  hair:['none','buzz','short','long','spiky'].includes(value.hair)?value.hair:'short',
  hairColor:color(value.hairColor,'#1a1a1a'),
  hat:['none','cap','beanie','bucket'].includes(value.hat)?value.hat:'none',
  backName:String(value.backName||'').slice(0,8)
 };
}

const presets=[
 ['橘子汽水','#ff7038','jersey','cap','round','bars'],
 ['客场夜蓝','#31427b','warmup','none','sun','star'],
 ['薄荷主场','#21b699','hoodie','beanie','team','none']
];
export function wardrobe(appearance,apply){
 const el=id=>document.getElementById(id),storage='arena.looks.v1';
 const status=el('lookStatus'),input=el('lookName'),list=el('savedLooks');
 const button=(text,fn)=>{
  const b=document.createElement('button');
  b.type='button';b.textContent=text;b.onclick=fn;
  return b;
 };
 let looks=[];
 try{
  const data=JSON.parse(localStorage.getItem(storage));
  if(Array.isArray(data))looks=data.filter(x=>typeof x?.name==='string'&&x.look).slice(0,6);
 }catch{}
 function commit(next,message){
  try{localStorage.setItem(storage,JSON.stringify(next));}
  catch{status.textContent='本机存储空间不足或不可用';return false;}
  looks=next;render();status.textContent=message;return true;
 }
 function wear(name,look){
  apply(normalizeLook(look));
  status.textContent='已换上「'+name+'」';
 }
 for(const [name,jerseyColor,outfit,hat,glasses,paint] of presets){
  const b=button(name,()=>wear(name,{...appearance,style:'fan',team:'自由配色',jerseyColor,outfit,hat,glasses,paint}));
  b.style.setProperty('--swatch',jerseyColor);
  el('lookPresets').append(b);
 }
 function render(){
  list.replaceChildren();
  for(const item of looks){
   const row=document.createElement('div'),look=normalizeLook(item.look);
   const use=button(item.name,()=>wear(item.name,look));
   use.style.setProperty('--swatch',look.jerseyColor);
   const remove=button('删除',()=>{
    if(confirm('删除搭配「'+item.name+'」？'))commit(looks.filter(x=>x!==item),'已删除搭配');
   });
   remove.setAttribute('aria-label','删除搭配 '+item.name);
   row.append(use,remove);list.append(row);
  }
 }
 el('saveLook').onsubmit=e=>{
  e.preventDefault();
  const name=input.value.trim()||'搭配 '+(looks.length+1);
  const rest=looks.filter(x=>x.name!==name);
  if(rest.length>=6){status.textContent='最多保存 6 套，输入已有名称可替换';return;}
  if(rest.length<looks.length&&!confirm('替换搭配「'+name+'」？'))return;
  if(commit([...rest,{name,look:normalizeLook(appearance)}],'已保存到本机 · '+(rest.length+1)+'/6'))input.value='';
 };
 render();
}
