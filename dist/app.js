import {voiceNotes} from './voice-notes.js';
import {schedulePlayer} from './schedule-player.js';
import {initWatch} from './watch.js';
import {preview as previewFixture} from './fixture-preview.js';
import {initShell} from './arena-shell.js';
import {initFanHub} from './fan-hub.js';
import {initCompanion} from './companion.js';
import {initHomePromo} from './home-promo.js';
import {livePlatform, normalizeLiveRoom, parseRoomEntry} from './room-entry.mjs';
import {teams, teamGroups, teamKit} from './team-kits.mjs';
import {normalizeLook,wardrobe} from './wardrobe.js';
import {faceFields, faceValue, gasCue, hasFixedAppearance} from './avatar-options.mjs';
import * as venue from './scene.js';
import {smokeView} from './smoke-view.js';
import {initCrowd} from './crowd.js';
import {initMedia,sourceHint} from './media.js';
import {initVenueControls} from './venue-controls.js';
const el=id=>document.getElementById(id);
const screen=el('screen'),stage=el('stage');
// Keep number-key shortcuts in source order as controls move between menus.
const buttons=[...document.querySelectorAll('[data-type]')];
const shortcuts=[buttons.find(b=>b.dataset.type==='upset'),...buttons.filter(b=>b.dataset.type!=='upset')];
initShell();
initHomePromo(el('home'),el('homePromo'));
const mini=schedulePlayer(el('home'));
const companion=initCompanion();
const crowd=initCrowd(el('effects'));
const smoke=smokeView(el('effects'),el('smokeAction'),crowd.exhale);
const media=initMedia(screen,el('sources'));
el('castNow').onclick=()=>media.cast();
el('roomShare').onclick=()=>{if(el('panel').hidden)el('settings').click();el('shareBox').open=true;el('sharedUrl').focus();};
let arena;
try{arena=await venue.initScene(stage,screen)}catch(error){console.error(error);stage.append(screen);screen.style.cssText='position:absolute;inset:5%;width:90%;height:90%';el('presence').textContent='平面观赛'}
function syncSceneVisibility(){
 const visible=el('home').hidden&&el('teamPanel').hidden&&!document.hidden&&!document.body.classList.contains('watch-focus');
 if(!visible)smoke.stop();
 arena?.setVisible(visible);
 if(document.querySelector('aside:not([hidden]),dialog[open]'))arena?.cancelInput();
}
const sceneVisibilityObserver=new MutationObserver(syncSceneVisibility);
for(const id of ['home','teamPanel','statsPanel','chatPanel','panel','gamesPanel','companionPanel','fanPanel'])sceneVisibilityObserver.observe(el(id),{attributes:true,attributeFilter:['hidden']});
sceneVisibilityObserver.observe(el('voicePanel'),{attributes:true,attributeFilter:['open']});
document.addEventListener('visibilitychange',syncSceneVisibility);
syncSceneVisibility();
let muted=false,last=0,lastSmoke=-Infinity,venueControls;
function receive(kind,data,self){if(kind==='reaction'){
 if(data.type==='drink'){
  if(!watch.active()&&!document.hidden)arena?.react('drink',data.id,self);
  return;
 }
 if(watch.active()||document.hidden||document.body.classList.contains('playing'))return;
 if(self){
  if(data.type==='upset')hub.bar.gesture();
  else hub.bar.endGesture();
  if(data.type==='smoke'&&!arena?.thirdPerson())smoke.start();
  else smoke.stop();
 }
 arena?.react(data.type,data.id,self,data.type==='smoke'?crowd.exhale:undefined);
 if(data.type==='gas')crowd.puff(gasCue);
 crowd.react(data.type);
}else if(kind==='chat'){
 const show=!watch.active()&&!document.hidden;
 if(data.voice==='1'&&show)playQuickVoice(data.message);
 if(danmuEnabled&&show&&(!data.audio||data.message!=='语音消息')){
  const line=document.createElement('span');
  line.className='danmu';
  line.style.setProperty('--track',String(Math.random()));
  line.textContent=data.message;
  el('danmuLayer').append(line);
  line.addEventListener('animationend',()=>line.remove());
 }
 const li=document.createElement('li'),list=el('messages');
 li.textContent=(self?'你':data.name||'观众')+' · ';
 if(data.audio)notes.append(li,data,self,show);
 else li.append(data.message);
 list.append(li);
 if(list.children.length>60)list.firstChild.remove();
 if(!el('chatPanel').hidden)li.scrollIntoView({block:'nearest'});
}
}
const send=(kind,data)=>venueControls?.send(kind,data);
function react(type){
 if((type==='smoke'&&(smoke.active()||(arena?.thirdPerson()&&performance.now()-lastSmoke<2600)))||Date.now()-last<350)return;
 last=Date.now();
 companion.react(type);
 if(type==='smoke')crowd.prepare();
 if(send('reaction',{type})&&type==='smoke'){
  lastSmoke=performance.now();
  hub.bar.smoke();
 }
}
for(const b of buttons)b.onclick=()=>{
 if(b.dataset.type==='drink'){hub.bar.single();return;}
 if(b.dataset.type==='throw'){hub.choose();return;}
 react(b.dataset.type);
};
let third=false;
function perspective(value){
 third=value;
 hub.bar.stop();
 smoke.stop();
 arena?.setThirdPerson(value);
 for(const id of ['viewPerson','quickView','viewToggle']){
  const b=el(id);
  b.lastChild.textContent=value?'第一人称':'第三人称';
  b.setAttribute('aria-pressed',String(value));
 }
 if(arena?.state().seatedSeat){
  el('viewToggle').disabled=true;
  return arena.setCinemaMode(!value);
 }
}
el('viewToggle').hidden=!arena;
el('viewToggle').onclick=el('viewPerson').onclick=el('quickView').onclick=()=>{
 const view=arena?.state();
 if(!view||view.transitioning||view.destination||document.body.classList.contains('playing'))return;
 perspective(!third);
};
el('chatForm').onsubmit = event => {
  event.preventDefault();
  const input = el('msg');
  const message = input.value.trim();
  if (message && send('chat', {message})) input.value = '';
};
el('mute').onclick=()=>{muted=!muted;crowd.mute(muted);el('crowdMuteState').textContent=muted?'关':'开';el('mute').setAttribute('aria-pressed',String(muted))};

const keys=new Map();
function bindKey(button,key){
 keys.set(key,button);
 button.setAttribute('aria-keyshortcuts',key);
 if(!button.title.includes(' · '+key))button.title=(button.title||button.textContent.trim())+' · '+key;
}
for(const [key,id] of Object.entries({T:'chatToggle',M:'recordVoice',G:'browsePhrases',H:'extraReactions',J:'autoSeat',K:'openSeatMap',U:'danmuToggle',I:'danmuSettings',O:'mute'})){
 bindKey(el(id),key);
}
shortcuts.slice(0,10).forEach((button,index)=>bindKey(button,String(index)));
window.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||watch.active()||!el('home').hidden||document.body.classList.contains('playing'))return;
 if(e.target.isContentEditable||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)||document.querySelector('aside:not([hidden]),dialog[open],:popover-open'))return;
 if(e.code==='Space'&&e.target.tagName==='BUTTON')return;
 const button=e.code==='Space'?buttons.find(b=>b.dataset.type==='cheer'):keys.get(e.key.toUpperCase());
 if(button&&!button.disabled){e.preventDefault();button.click()}
});

const phrases=[
 'kskbl','zdjd','我能打上海major！','👆🤓👇👆🤓👇👆🤓👇','？？？？？？','哈哈哈哈哈','哦哦哦哦哦哦','感觉不如.....','j哥又在指挥洋人进点了',
 '这不是外挂！','你再弹个广告试试呢？','啊啊啊啊啊','都给我cf校长跪下','还真是还真是','扎啤吧你','我们瓦有世界冠军你们cs有什么？','体育生别偷我外卖',
 '嚼嚼嚼嚼嚼','你嘴唇有点发紫，心脏可能不好','坏坏坏坏坏','帅完了','我是冠军他是什么','有的老将在兜底 有的老将在圈米','来点广告想练定位了','lets go！ lets go！',
 '颗秒！','以下范上！','神中神','黑子说话！',
 '现在倡导世界和平，你这个逼在这看枪战是什么意思','弗雷尔卓德瓦学弟','我都想起来了，我是瓦学弟！',
 '虽败犹荣','荣荣荣荣荣荣','天胡开局','maybe not today maybe not tomorrow but one day i will be a champion','we are falcons','空悲切','在杭州找一个吃槟郎又矮又丑的男朋友',
 '你头能别一直晃吗，我网贷验证一直不通过',
 '都是铜陵人我原本没想酱味大鸡',
 '直播人呢？为什么摄像头前是条狗',
 '考六级把money写成monesy怎么办',
 '擎天柱的孩子出生是上身份证还是车牌',
 '一直烦 串不串',
 '白骨精头疼是挂骨科还是脑科',
 '喵喵喵喵喵喵',
 '如何分辨狼和狗，看毛发 捋不平是狼 捋正好是狗',
 '遇上我们，你们才是挑战者',
 '我从山中来','妈妈',
 '错哥 我们虾了','翻了翻了','开了你🐲吗',
 '请在烟雾中找出大表哥☁️☁️☁️🐷☁️☁️☁️',
 '╰🦐╯ ╭🦐╮ ╰🦐╯',
 '你什么冠军？',
 '谁把槟榔吐我鞋上了？',
 '谁tm在抽烟啊',
 '来点动画片看看',
 '🚬🗿嘬嘬嘬……🚬🗿嘬嘬嘬……🚬🗿',
 '怎么每次点进你直播间都在玩游戏，不会看会书吗',
 '别急，有钳！','这都能接？','半场开香槟','这把我奶的','把把起大狙，把把没经济','保枪也是战术','一滴血也是满状态','教练正在热身','这烟里有人！','牛逼','漂！漂！漂！','下一张图：飞机场','发送他们的房子','真他妈菜','傻逼'];
const voiceClips = new Map([
 ['👆🤓👇👆🤓👇👆🤓👇', {file:'chaotianmen.mp3'}],
 ['哈哈哈哈哈', {file:'robot-6.mp3'}],
 ['哦哦哦哦哦哦', {file:'robot-7.mp3'}],
 ['这不是外挂！', {file:'no-cheat.mp3'}],
 ['啊啊啊啊啊', {file:'robot-12.mp3'}],
 ['扎啤吧你', {file:'robot-15.mp3'}],
 ['我是冠军他是什么', {file:'winner.mp3'}],
 ['颗秒！', {file:'robot-26.mp3'}],
 ['黑子说话！', {file:'robot-29.mp3'}],
 ['荣荣荣荣荣荣', {file:'robot-34.mp3'}],
 ['maybe not today maybe not tomorrow but one day i will be a champion', {file:'niko-champion.mp3'}],
 ['we are falcons', {file:'we-are-falcons.mp3'}],
 ['空悲切', {file:'robot-38.mp3'}],
 ['都是铜陵人我原本没想酱味大鸡', {file:'peers.mp3'}],
 ['喵喵喵喵喵喵', {file:'robot-47.mp3'}],
 ['遇上我们，你们才是挑战者', {file:'challenger.mp3'}],
 ['我从山中来', {file:'mountains.mp3'}],
 ['妈妈', {file:'robot-51.mp3'}],
 ['lets go！ lets go！', {label:'lets go！ lets go！', file:'kangkang-lets-go.mp3'}],
 ['kskbl', {label:'康神开播啦', file:'kskbl.mp3'}],
 ['zdjd', {label:'真的假的', file:'zdjd.mp3'}],
 ['我能打上海major！', {label:'我能打上海 Major！', file:'shanghai-major.mp3'}]
]);
const voicePlayer = new Audio();
function playQuickVoice(message) {
 const clip = voiceClips.get(message);
 if (!clip || clip.file==='local' || voicePlayer.muted || voicePlayer.volume === 0) return;
 notes.clearPlayback();
 voicePlayer.src = './assets/voices/' + clip.file;
 voicePlayer.play().catch(error => {
  if (error.name !== 'AbortError') console.warn('弹幕语音播放失败', error);
 });
}
for(const [i,b] of [...el('look').children].entries()){const delta=[[.22,0],[0,.15],[0,-.15],[-.22,0]][i];b.onclick=()=>arena?.look(...delta)}

const readPreference=(key,fallback)=>{try{return localStorage.getItem(key)??fallback}catch{return fallback}};
function savePreference(key,value){try{localStorage.setItem(key,value)}catch{}}
const mouseLookToggle = el('mouseLookToggle');
let mouseLookEnabled = readPreference('arena.dragLook', 'on') === 'on';
function syncMouseLook() {
  arena?.setMouseLook(mouseLookEnabled);
  mouseLookToggle.querySelector('span').textContent = mouseLookEnabled?'拖动视角':'移动跟随';
  mouseLookToggle.title=mouseLookEnabled?'按住拖动转头，松开操作界面':'镜头随行进方向平滑转动，鼠标可自由点击界面';
  mouseLookToggle.setAttribute('aria-pressed', String(mouseLookEnabled));
}
mouseLookToggle.hidden = !arena;
mouseLookToggle.onclick = () => {
  mouseLookEnabled = !mouseLookEnabled;
  syncMouseLook();
  savePreference('arena.dragLook', mouseLookEnabled ? 'on' : 'off');
};
syncMouseLook();

const picker = el('phrasePicker');
const query = el('phraseQuery');
const aliases = new Map([
 ['请在烟雾中找出大表哥☁️☁️☁️🐷☁️☁️☁️', '找猪 karrigan 烟里'],
 ['╰🦐╯ ╭🦐╮ ╰🦐╯', '虾 跳绳 虾跳舞'],
 ['你什么冠军？', '什么冠军 uzi'],
 ['谁把槟榔吐我鞋上了？', '槟郎 鞋子'],
 ['谁tm在抽烟啊', '吸烟 禁烟'],
 ['来点动画片看看', '动漫 卡通'],
 ['🚬🗿嘬嘬嘬……🚬🗿嘬嘬嘬……🚬🗿', '石头人 抽烟 吸烟'],
 ['怎么每次点进你直播间都在玩游戏，不会看会书吗', '看书 读书 学习'],
 ['👆🤓👇👆🤓👇👆🤓👇', '康康 朝天门 说唱'],
 ['kskbl', '康康 康神开播了 cxy'],
 ['zdjd', 'cxy 表哥'],
 ['我能打上海major！', 'danking 蛋总 我要打上海'],
 ['we are falcons', '猎鹰 法尔孔 danking 蛋总'],
 ['maybe not today maybe not tomorrow but one day i will be a champion', 'niko 尼公子 冠军'],
 ['都是铜陵人我原本没想酱味大鸡', '康康 同龄人 降维打击'],
 ['我是冠军他是什么', '康康 老子是冠军'],
 ['遇上我们，你们才是挑战者', '康康 遇到我们'],
 ['lets go！ lets go！', '康康'],
 ['我从山中来', '康康 兰花草'],
 ['这不是外挂！', 'cxy 表哥']
]);
const normalizePhrase = text => text.normalize('NFKC').toLowerCase().replace(/[\s’']/g, '');
let recent = [];
try {
 const saved = JSON.parse(readPreference('arena.recentPhrases', '[]'));
 if (Array.isArray(saved)) recent = saved.filter(item => phrases.includes(item)).slice(0,12);
} catch { /* Ignore invalid saved history. */ }
let phraseOffset = 0;
let filter = 'all';

function phraseButton(phrase) {
 const clip = voiceClips.get(phrase);
 const button = document.createElement('button');
 button.dataset.phrase = phrase;
 button.textContent = clip ? '🔊 ' + (clip.label ?? phrase) : phrase;
 button.title = phrase;
 button.onclick = () => {
  if(notes.clips.has(phrase))void notes.sendClip(phrase);
  else send('chat', clip ? {message:phrase, voice:'1'} : {message:phrase});
  recent = [phrase, ...recent.filter(item => item !== phrase)].slice(0,12);
  savePreference('arena.recentPhrases', JSON.stringify(recent));
  if (picker.matches(':popover-open')) picker.hidePopover();
 };
 return button;
}

const notes=voiceNotes((blob,label)=>venueControls.sendVoice(blob,label),voicePlayer,refreshVoices);
function refreshVoices(){
 const saved=['我 Chovy','Niceee！'].filter(name=>notes.clips.has(name));
 for(const name of saved){
  if(!phrases.includes(name))phrases.unshift(name);
  voiceClips.set(name,{file:'local'});
 }
 const voices=[...saved,'kskbl','zdjd','黑子说话！','我是冠军他是什么'].slice(0,4);
 el('voiceShortcuts').replaceChildren(...voices.map((phrase,index)=>{
  const button=phraseButton(phrase),key='ZXCN'[index];
  const label=voiceClips.get(phrase).label||phrase;
  button.title=label;
  button.setAttribute('aria-label','语音弹幕 '+label);
  const kbd=document.createElement('kbd'),name=document.createElement('span');
  kbd.textContent=key;
  name.textContent=phrase==='我是冠军他是什么'?'我是冠军':label;
  button.replaceChildren(kbd,name);
  bindKey(button,key);
  return button;
 }));
 showPhrases();
}

function showPhrases() {
 const group = Array.from({length:6}, (_,i) => phrases[(phraseOffset+i) % phrases.length]);
 el('quickStrip').replaceChildren(...group.map(phraseButton));
 el('quickStrip').scrollLeft = 0;
}
el('morePhrases').onclick = () => {
 phraseOffset = (phraseOffset + 6) % phrases.length;
 showPhrases();
};
refreshVoices();

function renderPicker() {
 const term = normalizePhrase(query.value);
 const matches = (filter === 'recent' ? recent : phrases).filter(phrase => {
  const clip = voiceClips.get(phrase);
  const kind = !clip ? 'text' : clip.file.startsWith('robot-') ? 'robot' : 'voice';
  if (filter !== 'all' && filter !== 'recent' && filter !== kind) return false;
  return [phrase, clip?.label, aliases.get(phrase)].some(text => text && normalizePhrase(text).includes(term));
 });
 el('phraseCount').textContent = matches.length + ' 条';
 const results = el('phraseResults');
 results.replaceChildren(...matches.map(phraseButton));
 results.scrollTop = 0;
 if (!matches.length) {
  const empty = document.createElement('p');
  empty.textContent = filter === 'recent' && !recent.length ? '发过的快捷弹幕会在这里显示' : '没有找到，试试其他关键词或切换到全部';
  results.append(empty);
 }
}
function selectFilter(value) {
 filter = value;
 for (const button of el('phraseFilters').querySelectorAll('button')) {
  button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
 }
 renderPicker();
}
el('phraseFilters').onclick = event => {
 if (event.target.dataset.filter) selectFilter(event.target.dataset.filter);
};
picker.addEventListener('beforetoggle', event => {
 if (event.newState === 'open') {
  query.value = '';
  selectFilter('all');
 }
});
query.oninput = renderPicker;
query.onkeydown = event => {
 if (event.key === 'Enter' && !event.isComposing && !event.repeat && query.value.trim()) {
  event.preventDefault();
  el('phraseResults').querySelector('button')?.click();
 }
};

const volumeSlider = el('voiceVolume');
volumeSlider.value = readPreference('arena.voiceVolume','60');
voicePlayer.muted = readPreference('arena.voiceMuted','off') === 'on';
function syncVoiceControls() {
 voicePlayer.volume = volumeSlider.valueAsNumber / 100;
 el('voiceLevel').value = volumeSlider.value + '%';
 el('voiceMute').textContent = voicePlayer.muted ? '取消语音静音' : '语音静音';
 el('voiceMute').setAttribute('aria-pressed',String(voicePlayer.muted));
}
syncVoiceControls();
volumeSlider.oninput = () => {
 syncVoiceControls();
 savePreference('arena.voiceVolume',volumeSlider.value);
};
el('voiceMute').onclick = () => {
 voicePlayer.muted = !voicePlayer.muted;
 if (voicePlayer.muted) voicePlayer.pause();
 syncVoiceControls();
 savePreference('arena.voiceMuted',voicePlayer.muted ? 'on' : 'off');
};
for (const [id, property] of [['danmuRange', '--danmu-range'], ['danmuSize', '--danmu-size']]) {
 const select = el(id);
 const key = 'arena.' + id;
 const saved = readPreference(key, select.value);
 if (Array.from(select.options).some(option => option.value === saved)) select.value = saved;
 const apply = () => el('danmuLayer').style.setProperty(property, select.value);
 apply();
 select.addEventListener('change', () => { apply(); savePreference(key, select.value); });
}
const fadeSlider=el('danmuFade');
const storedFade=Number(readPreference('arena.danmuTransparency','30'));
if(Number.isFinite(storedFade)&&storedFade>=0&&storedFade<=100)fadeSlider.value=storedFade;
function applyDanmuFade(){
 const percent=fadeSlider.valueAsNumber;
 el('effects').style.setProperty('--danmu-opacity',String(1-percent/100));
 el('danmuFadeValue').value=percent+'%';
 fadeSlider.setAttribute('aria-valuetext',percent+'% 透明');
}
applyDanmuFade();
fadeSlider.addEventListener('input',applyDanmuFade);
fadeSlider.addEventListener('change',()=>savePreference('arena.danmuTransparency',fadeSlider.value));
let danmuEnabled=readPreference('arena.danmu','on')==='on';
function syncDanmu(){el('danmuToggle').title='弹幕 · '+(danmuEnabled?'开':'关');el('danmuToggle').setAttribute('aria-pressed',String(danmuEnabled));if(!danmuEnabled)el('effects').querySelectorAll('.danmu').forEach(n=>n.remove())}
syncDanmu();el('danmuToggle').onclick=()=>{danmuEnabled=!danmuEnabled;syncDanmu();savePreference('arena.danmu',danmuEnabled?'on':'off')};
el('team').add(new Option('自由配色','自由配色'));
for(const [region,entries] of Object.entries(teamGroups)){
 const group=document.createElement('optgroup');group.label=region;
 for(const name of Object.keys(entries))group.append(new Option(name,name));
 el('team').append(group)
}
// ===== 角色外观（6号 · 角色编辑；数据格式供 2号 人物模型读取） =====
// window.ARENA_APPEARANCE = {
//   gender:'male'|'female', style:角色模板, team:'自由配色'|队伍名, jerseyColor:'#rrggbb',
//   hair:'none'|'buzz'|'short'|'long'|'spiky', hairColor:'#rrggbb',
//   hat:'none'|'cap'|'beanie'|'bucket', backName:'≤8字符'
// }
const APPEARANCE_KEY='arena.appearance';
let preview,statsStarted=false;
const appearance={team:readPreference('arena.team','自由配色'),jerseyColor:readPreference('arena.jersey',teams['自由配色'])};
try{
 const saved=JSON.parse(localStorage.getItem(APPEARANCE_KEY));
 if(saved&&typeof saved==='object')Object.assign(appearance,saved);
}catch{}
Object.assign(appearance,normalizeLook(appearance));
let appearanceSaveFrame=0;
function persistAppearance(){try{localStorage.setItem(APPEARANCE_KEY,JSON.stringify(appearance))}catch{}}
function saveAppearance(){
 window.ARENA_APPEARANCE={...appearance};
 if(!appearanceSaveFrame)appearanceSaveFrame=requestAnimationFrame(()=>{appearanceSaveFrame=0;persistAppearance()});
}
window.addEventListener('pagehide',persistAppearance);
function applyAppearance(){
 const kit=teamKit(appearance.team);
 el('outfit').options[0].textContent=kit.sport==='basketball'?'无袖比赛球衣':kit.team==='T1'?'战队比赛夹克':'短袖比赛球衣';
 el('teamPanel').dataset.style=appearance.style;
 document.querySelectorAll('.fan-style-card').forEach(card=>card.classList.toggle('active',card.dataset.style===appearance.style));
 const fixed=hasFixedAppearance(appearance.style);
 document.querySelector('.avatar-tabs').hidden=fixed;
 if(fixed&&el('avatar-style').hidden)selectEditorView('style');
 venueControls?.appearanceChanged();
 preview?.setAppearance?.(appearance);
 saveAppearance();
}
function showLook(){
 for(const id of ['gender','team','jerseyColor','hair','hairColor','hat','backName','outfit','glasses','paint','tone','kitNumber'])el(id).value=appearance[id];
}
showLook();
for(const id of ['glasses','paint','tone'])el(id).onchange=()=>{appearance[id]=el(id).value;applyAppearance()};
el('kitNumber').oninput=()=>{
 appearance.kitNumber=el('kitNumber').value=el('kitNumber').value.replace(/\D/g,'').slice(0,2);
 applyAppearance();
};
el('gender').onchange=()=>{appearance.gender=el('gender').value;applyAppearance()};
el('team').onchange=()=>{appearance.team=el('team').value;appearance.jerseyColor=teams[el('team').value];el('jerseyColor').value=appearance.jerseyColor;applyAppearance()};
el('jerseyColor').oninput=()=>{appearance.jerseyColor=el('jerseyColor').value;applyAppearance()};
el('hair').onchange=()=>{appearance.hair=el('hair').value;applyAppearance()};
el('hairColor').oninput=()=>{appearance.hairColor=el('hairColor').value;applyAppearance()};
el('hat').onchange=()=>{appearance.hat=el('hat').value;applyAppearance()};
el('backName').oninput=()=>{appearance.backName=el('backName').value.slice(0,8);applyAppearance()};
for(const card of document.querySelectorAll('.fan-style-card'))card.onclick=()=>{appearance.style=card.dataset.style;applyAppearance()};
el('previewTurn').onclick=()=>preview?.turn();
el('outfit').onchange=()=>{
 appearance.outfit=el('outfit').value;
 applyAppearance();
};
const faceInputs=new Map();
for(const [key,title] of Object.entries(faceFields)){
 const label=document.createElement('label');
 const name=document.createElement('span');
 const input=document.createElement('input');
 const output=document.createElement('output');
 name.textContent=title;
 input.type='range';
 input.min=-100;
 input.max=100;
 input.value=appearance[key];
 output.value=input.value;
 input.oninput=()=>{
  appearance[key]=faceValue(input.value);
  output.value=input.value;
  applyAppearance();
 };
 label.append(name,input,output);
 el('faceControls').append(label);
 faceInputs.set(key,{input,output});
}
el('resetFace').onclick=()=>{
 for(const [key,{input,output}] of faceInputs){
  appearance[key]=0;
  input.value=output.value='0';
 }
 applyAppearance();
};
const editorTabs=[...document.querySelectorAll('[data-editor-view]')];
function selectEditorView(view){
 for(const item of editorTabs){
  const selected=item.dataset.editorView===view;
  item.setAttribute('aria-pressed',String(selected));
  el('avatar-'+item.dataset.editorView).hidden=!selected;
 }
 preview?.view(view==='face'||view==='accessories');
}
wardrobe(appearance,look=>{
 Object.assign(appearance,look);
 showLook();
 for(const [key,{input,output}] of faceInputs)input.value=output.value=appearance[key];
 selectEditorView('style');
 applyAppearance();
});
for(const tab of editorTabs)tab.onclick=()=>selectEditorView(tab.dataset.editorView);
for(const button of document.querySelectorAll('[data-preview-action]')){
 button.onclick=()=>{
  if(!preview)return;
  const action=button.dataset.previewAction;
  if(action==='smoke')crowd.prepare();
  preview.play(action,action==='smoke'?crowd.exhale:undefined);
  if(action==='gas')crowd.puff(gasCue);
 };
}
let activeSourceKey;
function connectRoomSource(source) {
 if(!source.platform || !source.roomId)return;
 const key=source.platform+':'+source.roomId;
 if(key===activeSourceKey)return;
 activeSourceKey=key;
 media.openRoom(source.platform,source.roomId);
}
function rememberRoomSelection(selection) {
 if(!window.ARENA_ENTRY)return;
 window.ARENA_ENTRY={...window.ARENA_ENTRY,...selection};
 companion.enter(window.ARENA_ENTRY);
 try{history.replaceState(null,'','#'+new URLSearchParams(window.ARENA_ENTRY))}catch{}
}
const hub=initFanHub({arena,companion,crowd,media,stopSmoke:smoke.stop,controls:()=>venueControls,
 join(entry){if(!parseRoomEntry(entry))return;el('exitArena').click();enterArena(entry);},
 equip(key,value){appearance[key]=value;applyAppearance();}
});
venueControls=initVenueControls({arena,hub,onSeated:()=>perspective(false),getAppearance:()=>({...appearance,jersey:appearance.jerseyColor}),receive,onSource:connectRoomSource,onSelection:rememberRoomSelection,clearRoomActivity(){
 el('messages').replaceChildren();el('danmuLayer').replaceChildren();el('effects').querySelectorAll('.reaction-effect').forEach(node=>node.remove());smoke.stop();lastSmoke=-Infinity;crowd.clear();notes.reset();
}});
applyAppearance();
const panels={fanToggle:"fanPanel",companionToggle:'companionPanel',settings:'panel',chatToggle:'chatPanel',teamToggle:'teamPanel',statsToggle:'statsPanel',gamesToggle:'gamesPanel'};
for(const [button,panel] of Object.entries(panels))el(button).onclick=()=>{
 const open=el(panel).hidden;
 for(const name of Object.values(panels))el(name).hidden=true;
 el(panel).hidden=!open;
 if(open&&panel==='chatPanel')el('msg').focus();
 if(open&&panel==='teamPanel'&&!preview){preview=venue.initJerseyPreview?.(el('jerseyPreview'));preview?.setAppearance?.(appearance)}
 if(open&&panel==='statsPanel'&&!statsStarted){statsStarted=true;import('./stats.js').then(m=>m.initStats(el('stats'),game=>companion.predict(game))).catch(()=>{statsStarted=false;el('stats').textContent='数据面板暂时无法加载，请关闭后重试。'})}
};
const watch=initWatch({
 media,arena,
 onFocus(enabled){
   syncSceneVisibility();
   crowd.mute(enabled||muted);
   if(enabled){
     hub.pauseInteractions();
     notes.reset();el('danmuLayer').replaceChildren();
     window.speechSynthesis?.cancel();
   }
 }
});
function closePanel(panel){
 if(panel.contains(document.activeElement))document.activeElement.blur();
 panel.hidden=true;
 panel.classList.remove('over-home');
}
for(const close of document.querySelectorAll('.dismiss,#close,#chatClose'))close.onclick=()=>closePanel(close.closest('aside'));
document.addEventListener('pointerdown',event=>{
 if(!event.target.closest('#stage'))return;
 for(const name of Object.values(panels))closePanel(el(name));
});

// ===== 首页入口（登录前） =====
// 进房参数约定（5号 · 联机同学按此接口实现）：
// window.ARENA_ENTRY = {
//   mode:'host'|'guest'|'public',     // 创建好友房 / 凭邀请码加入 / 公共观赛厅
//   room:'ABC123',                     // 好友房邀请码（host/guest 时有效；host 由 5号 生成）
//   platform:'huya'|'bili'|'douyin'|'douyu', // 直播平台
//   roomId:'660000',                   // 直播间号
// }
const PLATFORM_NAMES={cctv:'央视体育',huya:'虎牙',bili:'哔哩哔哩',douyin:'抖音',douyu:'斗鱼'};
function enterArena(value){
 const entry=parseRoomEntry(value);
 if(!entry)return;
 mini.close();
 window.ARENA_ENTRY=entry;
 activeSourceKey=undefined;
 venueControls.enter(entry);
 el('home').hidden=true;
 el('teamPanel').hidden=true;el('teamPanel').classList.remove('over-home');
 el('statsPanel').hidden=true;el('statsPanel').classList.remove('over-home');
 const tag=entry.mode==='host'?'好友房 · 房主':entry.mode==='guest'?('好友房 · '+entry.room):'公共厅';
 el('presence').textContent=tag+(entry.platform?(' · '+(PLATFORM_NAMES[entry.platform]||entry.platform)+' '+entry.roomId):'');
 connectRoomSource(entry);
 if(entry.mode==='host')showRoomCode(entry.room);
 arena?.enter();
}
el('exitArena').onclick=()=>{
 watch.close();
 delete window.ARENA_ENTRY;
 companion.clear();
 venueControls.leave();
 media.stop();activeSourceKey=undefined;
 for(const id of Object.values(panels))closePanel(el(id));
 for(const popover of document.querySelectorAll(':popover-open'))popover.hidePopover();
 el('roomCodeBar')?.remove();el('castFeedback')?.remove();
 el('home').hidden=false;
 try{history.replaceState(null,'',location.pathname+location.search)}catch{}
 el('home').scrollTop=0;
 document.querySelector('.home-panel:not([hidden]) input')?.focus({preventScroll:true});
};
// 首页导航：直接打开面板（显示在首页之上）
function openPanelFromHome(panelId){
 for(const id of Object.values(panels)){el(id).hidden=true;el(id).classList.remove('over-home')}
 const panel=el(panelId);
 panel.classList.add('over-home');panel.hidden=false;
 if(panelId==='teamPanel'){
  if(!preview){preview=venue.initJerseyPreview?.(el('jerseyPreview'));preview?.setAppearance?.(appearance)}
  applyAppearance();
 }else if(panelId==='statsPanel'){
  if(!statsStarted){statsStarted=true;import('./stats.js').then(m=>m.initStats(el('stats'),game=>companion.predict(game))).catch(()=>{statsStarted=false;el('stats').textContent='数据面板暂时无法加载。'})}
 }
}
el('homeRoleBtn').onclick=()=>openPanelFromHome('teamPanel');
el('homeStatsBtn').onclick=()=>openPanelFromHome('statsPanel');
// 首页 tab 切换进房方式
const homeTabs=[...document.querySelectorAll('.home-tab')];
for(const tab of homeTabs){
 tab.onclick=()=>{
  homeTabs.forEach(t=>t.classList.toggle('active',t===tab));
  document.querySelectorAll('.home-panel').forEach(p=>p.hidden=p.dataset.panel!==tab.dataset.tab);
 };
}
function entryError(input,message){
 const error=el(input.id+'Error');
 if(!error)return;
 input.setAttribute('aria-invalid',String(!!message));
 error.hidden=!message;
 error.textContent=message;
 if(message)input.focus();
}
for(const input of document.querySelectorAll('.home-panel input')){
 const error=document.createElement('small');
 error.id=input.id+'Error';error.className='entry-error';error.hidden=true;
 error.setAttribute('role','alert');input.setAttribute('aria-describedby',error.id);
 input.after(error);
 input.addEventListener('input',()=>entryError(input,''));
}
for(const mode of ['public','host']){
 const select=el(mode+'Platform'),input=el(mode+'RoomId');
 const hint=document.createElement('small');
 hint.className='panel-hint';
 hint.textContent='进房后打开官方直播间，选择该标签页投屏。';
 select.closest('label').after(hint);
 const update=()=>{
  hint.hidden=!['douyin','douyu','cctv'].includes(select.value);
  input.placeholder=sourceHint(select.value);
  entryError(input,'');
 };
 input.addEventListener('input',()=>{
  const kind=livePlatform(input.value);
  if(kind&&kind!==select.value){select.value=kind;update();}
 });
 select.addEventListener('change',update);update();
}
// Esc 关闭面板
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.key!=='Escape'||document.querySelector(':popover-open,dialog[open]'))return;
 const open=[...document.querySelectorAll('aside:not([hidden])')].pop();
 if(open)closePanel(open);
 else if(document.body.classList.contains('seat-cinema'))el('walkToggle').click();
});
function showRoomCode(room){
 let bar=document.getElementById('roomCodeBar');
 if(!bar){
  bar=document.createElement('div');bar.id='roomCodeBar';
  document.body.append(bar);
 }
 bar.replaceChildren();
 bar.append(document.createTextNode('好友房邀请码：'));
 const code=document.createElement('b');code.textContent=room;code.style.cssText='letter-spacing:2px;color:#ffb26b;font-size:16px';bar.append(code);
 const btn=document.createElement('button');btn.textContent='复制';
 btn.onclick=async()=>{try{await navigator.clipboard.writeText(room);btn.textContent='已复制'}catch{btn.textContent='复制失败'}};bar.append(btn);
 const close=document.createElement('button');close.textContent='关闭';close.onclick=()=>bar.remove();bar.append(close);
}
function createCode(){
 return Array.from(crypto.getRandomValues(new Uint8Array(3)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
}
function joinLive(mode,focused=false){
 const platform=el(mode+'Platform').value,input=el(mode+'RoomId');
 const roomId=normalizeLiveRoom(platform,input.value);
 if(!roomId){
  entryError(input,input.value.trim()?'请检查房间号或所选平台的官方直播间链接。':'先输入房间号，或粘贴官方直播间链接。');
  return;
 }
 const entry={mode,platform,roomId};
 if(mode==='host')entry.room=createCode();
 enterArena(entry);
 if(focused)watch.open();
}
el('hostCreate').onclick=()=>joinLive('host');
el('publicEnter').onclick=()=>joinLive('public');
el('directWatch').onclick=()=>joinLive('public',true);
el('guestJoin').onclick=()=>{
 const input=el('inviteCode'),room=input.value.trim().toUpperCase();
 if(!/^[A-Z0-9]{4,16}$/.test(room)){entryError(input,'邀请码应为 4–16 位字母或数字。');return;}
 enterArena({mode:'guest',room});
};
// Enter 键提交
el('hostRoomId').addEventListener('keydown',e=>{if(!e.isComposing&&e.key==='Enter')el('hostCreate').click()});
el('inviteCode').addEventListener('keydown',e=>{if(!e.isComposing&&e.key==='Enter')el('guestJoin').click()});
el('publicRoomId').addEventListener('keydown',e=>{if(!e.isComposing&&e.key==='Enter')el('publicEnter').click()});

function restoreRoomLink(){
 if(el('home').hidden)return;
 const restored=parseRoomEntry(Object.fromEntries(new URLSearchParams(location.hash.slice(1))));
 if(restored)enterArena(restored);
}
restoreRoomLink();
window.addEventListener('hashchange',restoreRoomLink);

// ===== 首页 · 近期赛事预告 =====
// 电竞（CS2/无畏契约/英雄联盟）暂无免费实时 API，手动维护；体育赛事从 TheSportsDB 实时拉取。
// 条目格式：{ cat, cls, time, date, event, left, right, platform }
const ESPORTS=[
 {cat:'CS2',cls:'cs2',time:'20:00',date:'今晚',event:'PGL 新加坡 Major',left:'G2',right:'Ninjas in Pyjamas',platform:'虎牙'},
 {cat:'无畏契约',cls:'val',time:'21:30',date:'今晚',event:'VCT 大师赛',left:'EDG',right:'Paper Rex',platform:'哔哩哔哩'},
 {cat:'英雄联盟',cls:'lol',time:'19:00',date:'今晚',event:'LPL 春季赛',left:'BLG',right:'TES',platform:'哔哩哔哩'}
].map(item=>({...item,example:true}));
const SPORTS_FALLBACK=[{example:true,cat:'足球',cls:'sports',time:'22:00',date:'今晚',event:'英超第 20 轮',left:'阿森纳',right:'切尔西',platform:'斗鱼'}];
const SPORT_CN={Baseball:'棒球',Soccer:'足球',Basketball:'篮球','American Football':'美式橄榄球','Ice Hockey':'冰球',Motorsport:'赛车',Tennis:'网球',Rugby:'橄榄球',Cricket:'板球','Australian Football':'澳式橄榄球'};
// TheSportsDB 免费测试 key='123'；正式接入请替换为自己的 key：https://www.thesportsdb.com/pricing
const THESPORTSDB_KEY='123';
function makeSchedCard(m){
 const card=document.createElement('button');card.type='button';card.className='sched-card';
 card.setAttribute('aria-haspopup','dialog');card.onclick=()=>previewFixture(m,mode=>{
  const {roomId,channel}=m.broadcast;
  const theme=m.cat==='篮球'?'basketball':m.cat==='足球'?'football':'esports';
  enterArena({mode,platform:channel?'cctv':'huya',roomId:channel||roomId,theme,room:mode==='host'?createCode():undefined});
  if(mode==='public')watch.open();
 });
 const top=document.createElement('div');top.className='sched-top';
 const cat=document.createElement('span');cat.className='sched-cat '+m.cls;cat.textContent=m.cat;
 const time=document.createElement('span');time.className='sched-time';time.textContent=m.time;
 top.append(cat,time);
 const ev=document.createElement('div');ev.className='sched-event';ev.textContent=m.event;
 const match=document.createElement('div');match.className='sched-match';
 const l=document.createElement('b');l.textContent=m.left;
 const vs=document.createElement('span');vs.textContent='vs';
 const r=document.createElement('b');r.textContent=m.right;
 match.append(l,vs,r);
 const date=document.createElement('div');date.className='sched-date';date.textContent=[m.date,m.platform,m.example?'示例':''].filter(Boolean).join(' · ');
 if(m.broadcast){
  date.classList.add('sched-free');
  date.textContent=m.date+' · '+m.platform+(m.broadcast.roomId?' 免费看':' 免费频道');
 }
 card.append(top,ev,match,date);
 return mini.card(m,card);
}
function renderScheduleItems(items,tag){
 mini.render(()=>{
  if(tag){
   const count=items.filter(m=>m.broadcast).length;
   tag.textContent=count?count+' 场有免费频道':items.some(m=>!m.example)?'直播预告 · 首页赛程':'直播预告 · 示例数据';
  }
  companion.setFixtures(items);
  el('homeSchedule').replaceChildren(...items.map(makeSchedCard));
 });
}
async function fetchTodaySports(){
 const d=new Date().toISOString().slice(0,10);
 try{
  const r=await fetch(`https://www.thesportsdb.com/api/v1/json/${THESPORTSDB_KEY}/eventsday.php?d=${d}`,{mode:'cors',signal:AbortSignal.timeout(4500)});
  if(!r.ok)return null;
  const data=await r.json();
  if(!data?.events?.length)return null;
  return data.events.filter(ev=>ev.strHomeTeam&&ev.strAwayTeam).slice(0,8).map(ev=>{
   const ts=Date.parse((ev.dateEvent||'')+'T'+(ev.strTime||'').slice(0,8)+'Z');
   const score=[ev.intHomeScore,ev.intAwayScore];
   return {
   id:ev.idEvent,day:ev.dateEvent||d,status:ev.strStatus,
   score:!/^NS|not started/i.test(ev.strStatus||'')&&score.every(n=>/^\d+$/.test(String(n)))?score.map(Number):null,
   cat:SPORT_CN[ev.strSport]||ev.strSport||'体育',cls:'sports',
   time:ts?new Date(ts).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):(ev.strTime||'').slice(0,5)||'—',
   date:ts?relDate(ts):'今天',
   event:ev.strLeague||'体育赛事',left:ev.strHomeTeam||'主队',right:ev.strAwayTeam||'客队',platform:'赛程'
   };
  });
 }catch(e){return null}
}
// Liquipedia 各游戏的子域名与分类
const LP={cs2:{host:'counterstrike',cat:'CS2',cls:'cs2'},val:{host:'valorant',cat:'无畏契约',cls:'val'},lol:{host:'leagueoflegends',cat:'英雄联盟',cls:'lol'}};
function relDate(ts){const d=new Date(ts),now=new Date();const day=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime();const diff=Math.round((day(d)-day(now))/86400000);if(diff===0)return '今天';if(diff===1)return '明天';if(diff===-1)return '昨天';return (d.getMonth()+1)+'月'+d.getDate()+'日'}
async function fetchLiquipedia(game){
 const g=LP[game];if(!g)return [];
 try{
  const r=await fetch(`https://liquipedia.net/${g.host}/api.php?action=parse&page=Liquipedia:Matches&format=json&origin=*`,{signal:AbortSignal.timeout(4500)});
  if(!r.ok)return [];
  const data=await r.json();
  const html=data?.parse?.text?.['*'];
  if(!html)return [];
  const doc=new DOMParser().parseFromString(html,'text/html');
  const out=[];
  for(const card of doc.querySelectorAll('.match-ticker-card')){
   const ts=Number(card.dataset.matchTimestamp)*1000;
   const time=ts?new Date(ts).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}):'—';
   const teams=[...new Set([...card.querySelectorAll(`a[href^="/${g.host}/"][title]`)].map(a=>a.title.trim()).filter(t=>t&&!/[\/:#]/.test(t)))];
   if(teams.length<2)continue;
   const tourA=card.querySelector('a[href*="#Results"]');
   const event=tourA?tourA.title.replace(/#Results$/,'').split('/').slice(0,2).join(' '):'实时赛程';
   out.push({cat:g.cat,cls:g.cls,time,date:relDate(ts),event,left:teams[0],right:teams[1],platform:'赛程',ts});
   if(out.length>=2)break;
  }
  return out;
 }catch(e){return []}
}
async function freeBroadcasts(){
 try{
  const response=await fetch('./arena-broadcasts',{signal:AbortSignal.timeout(6000)});
  if(!response.ok)return [];
  const {games}=await response.json();
  return games.filter(g=>g.end>Date.now()&&(/^[0-9]{1,12}$/.test(g.broadcast?.roomId)||
   ['cctv5','cctv5plus'].includes(g.broadcast?.channel))).map(g=>({...g,date:relDate(g.ts),
   time:new Date(g.ts).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})}));
 }catch{return [];}
}
async function renderSchedule(){
 const tag=el('scheduleLiveTag');
 const [sports,cs2,val,lol,programmes]=await Promise.all([fetchTodaySports(),fetchLiquipedia('cs2'),fetchLiquipedia('val'),fetchLiquipedia('lol'),freeBroadcasts()]);
 const esports=[cs2,val,lol].filter(a=>a?.length).map(a=>a[0]);
 const items=[];
 for(const m of [...programmes,...esports,...(sports||[]),...(!esports.length?ESPORTS:[]),...(!sports?.length?SPORTS_FALLBACK:[])]){
  if(m.example&&items.some(g=>g.cls===m.cls))continue;
  if(items.some(g=>g.left===m.left&&g.right===m.right&&g.cat===m.cat))continue;
  items.push(m);
  if(items.length===6)break;
 }
 renderScheduleItems(items,tag);
}
renderScheduleItems([...ESPORTS,...SPORTS_FALLBACK]);
void renderSchedule();
setInterval(()=>{if(!document.hidden&&!el('home').hidden)void renderSchedule();},300000);
