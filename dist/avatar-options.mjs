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
  style: avatarStyles.includes(data?.style)?data.style:'fan',
  outfit: outfits.includes(data?.outfit) ? data.outfit : 'jersey',
  ...Object.fromEntries(Object.keys(faceFields).map(key => [key, faceValue(data?.[key])]))
 };
}
