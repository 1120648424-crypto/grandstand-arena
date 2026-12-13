export const slots={charm:'头顶伙伴',scarf:'围巾',shoes:'球鞋',celebration:'入场动作'};
export const goods=[
 ['mint','薄荷围巾',10,'scarf','🧣','#52d8cb'],
 ['duck','头顶小黄鸭',8,'charm','🐤'],
 ['sprout','脑袋发芽',5,'charm','🌱'],
 ['ufo','外星人接我',25,'charm','🛸'],
 ['egg','荷包蛋护体',6,'charm','🍳'],
 ['bunny','桃桃兔',15,'charm','🐰'],
 ['crab','横着走',18,'charm','🦀'],
 ['panda','困困熊猫',16,'charm','🐼'],
 ['donut','草莓甜甜圈',12,'charm','🍩'],
 ['planet','自带小宇宙',26,'charm','🪐'],
 ['shroom','红伞伞',12,'charm','🍄'],
 ['cloud','局部有雨',14,'charm','🌧️'],
 ['halo','天使光环',20,'charm','😇'],
 ['frog','呱呱队长',10,'charm','🐸'],
 ['crown','看台之王',45,'charm','👑'],
 ['pig','躺赢小猪',12,'charm','🐷'],
 ['snow','迷你雪人',18,'charm','⛄'],
 ['bee','嗡嗡啦啦队',14,'charm','🐝'],
 ['gold','冠军金围巾',30,'scarf','🏆','#ffbc38'],
 ['berry','莓果奶昔',12,'scarf','🍓','#ff7bb0'],
 ['night','午夜蓝调',16,'scarf','🌌','#345ab7'],
 ['violet','葡萄汽水',12,'scarf','🍇','#ad78fa'],
 ['fire','麻辣火锅',15,'scarf','🌶️','#ef362e'],
 ['neon','荧光球鞋',10,'shoes','👟','#d4ff40'],
 ['frost','冰川蓝',15,'shoes','🧊','#4ce7ff'],
 ['mango','芒果布丁',10,'shoes','🥭','#ff9b21'],
 ['rose','樱花跑鞋',15,'shoes','🌸','#ff7cce'],
 ['silver','月光银',20,'shoes','🌙','#e7f1ff'],
 ['dance','舞步入场',20,'celebration','🕺'],
 ['cheer','欢呼入场',10,'celebration','🙌'],
 ['clap','掌声开道',5,'celebration','👏'],
 ['raise','干杯入场',12,'celebration','🍻'],
 ['throw','自带气氛组',18,'celebration','🎉']
].map(([id,name,cost,slot,icon,color])=>({id,name,cost,slot,icon,color}));
export const catalog=new Map(goods.map(g=>[g.id,g]));
export function wornGear(params){
 const result={};
 for(const slot of ['charm','scarf','shoes']){
  const item=catalog.get(params.get(slot));
  if(item?.slot===slot)result[slot]=item.id;
 }
 return result;
}
