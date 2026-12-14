export const skinTones={peach:'#e6ae8d',ivory:'#ffdbc6',wheat:'#bb7951',cocoa:'#764632'};
export const animalColors={
 sheep:['#f4eee2','#f4c9c5','#b66e78'],
 wolf:['#768494','#c0c6ce','#283244'],
 bear:['#a56842','#e0ad78','#422b2a'],
 sleepy:['#fff0d4','#efbfac','#ab6269']
};
export const mascotHands={'faker-squirrel':'#8c7667','theshy-goat':'#b6313e','milk-dragon':'#f3a919'};
export function handColor(look){
 const {style,tone}=look||{};
 if(Object.hasOwn(mascotHands,style))return mascotHands[style];
 if(Object.hasOwn(animalColors,style))return animalColors[style][0];
 return Object.hasOwn(skinTones,tone)?skinTones[tone]:skinTones.peach;
}
export const gasCue=.16;
export const smokeCue=1.32;
export const smokeDuration=2600;

const fixedStyles=['faker-squirrel','theshy-goat','milk-dragon'];
const avatarStyles=['fan','sheep','wolf','bear','sleepy',...fixedStyles];
export const hasFixedAppearance=style=>fixedStyles.includes(style);

export const outfits = ['jersey', 'warmup', 'hoodie'];
export const faceFields = {
 faceWidth: '脸型宽度',
 jawWidth: '下颌宽度',
 eyeSize: '眼睛大小',
 eyeSpacing: '眼距',
 noseSize: '鼻子大小',
 smile: '嘴角弧度'
};

export function faceValue(value) {
 const number = Number(value);
 return Number.isFinite(number) ? Math.round(Math.max(-100, Math.min(100, number))) : 0;
}

export function avatarOptions(data) {
 return {
  ...(['round','team','sun'].includes(data?.glasses)?{glasses:data.glasses}:{}),
  ...(['bars','star'].includes(data?.paint)?{paint:data.paint}:{}),
  ...(Object.hasOwn(skinTones,data?.tone)?{tone:data.tone}:{}),
  ...(/^\d{1,2}$/.test(data?.kitNumber)?{kitNumber:String(data.kitNumber)}:{}),
  style: avatarStyles.includes(data?.style)?data.style:'fan',
  outfit: outfits.includes(data?.outfit) ? data.outfit : 'jersey',
  ...Object.fromEntries(Object.keys(faceFields).map(key => [key, faceValue(data?.[key])]))
 };
}
