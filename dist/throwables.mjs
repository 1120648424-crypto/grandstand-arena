// Shared by the room validator, the interaction tray and both views.
export const items = [
 {value:'扔鸡蛋',id:'egg',flight:690,arc:.8},
 {value:'扔菜叶',id:'leaf',flight:920,arc:1.02},
 {value:'扔番茄',id:'tomato',flight:620,arc:.55},
 {value:'扔水瓶',id:'bottle',flight:760,arc:.94},
];
export const releaseMs=230;
export const throwable=value=>items.find(item=>item.value===value);
