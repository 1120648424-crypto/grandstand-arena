import test from 'node:test';
import assert from 'node:assert/strict';
import {huyaGame,tvGames} from '../broadcasts.mjs';

const now=Date.parse('2026-12-14T10:00:00+08:00');
test('only dated, public, free room announcements are linked',()=>{
 const parse=(title,pay=0)=>huyaGame('<h2 id="J_roomTitle" title="'+title+'"></h2>{"isSecret":0,"isPayRoom":'+pay+'}', ['660000','英雄联盟','lol'],now);
 const title='【预告】14日16点WEG vs OIG 解说主持杯';
 const g=parse(title);
 assert.deepEqual([g.left,g.right,g.ts,g.broadcast.roomId],['WEG','OIG',now+6*3600000,'660000']);
 for(const other of ['重播'+title,'决赛AG vs LEV',title.replace('14日','10日')])assert.equal(parse(other),undefined);
 assert.equal(parse(title,1),undefined);
});
test('public channel listings omit ended, replay and paid events',()=>{
 const game={title:'2026/2027赛季中国男子篮球职业联赛-常规赛第13轮 (北京首钢 - 福建晋江文旅)',startTime:now/1000,endTime:now/1000+7200};
 const guide={vip_flag:0,list:[game,{...game,title:'实况录像-'+game.title},{...game,title:'英超第15轮 利物浦—利兹联（4K）'}]};
 const data={data:{cctv5:guide}};
 const result=tvGames(data,'cctv5',now);
 assert.deepEqual(result.map(g=>[g.left,g.right]),[['北京首钢','福建晋江文旅'],['利物浦','利兹联']]);
 assert.deepEqual(tvGames(data,'cctv5',now+7300000),[]);
 guide.vip_flag=1;
 assert.deepEqual(tvGames(data,'cctv5',now),[]);
});
