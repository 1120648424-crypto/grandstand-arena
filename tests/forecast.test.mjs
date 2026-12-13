import test from 'node:test';
import assert from 'node:assert/strict';
import {forecast,formats,percentages,parseUpdate,validScore,groundedReply,watchPoint} from '../dist/forecast.mjs';

const match={left:'阿森纳',right:'切尔西',format:'football',a:0,b:0,minute:0};
test('forecasts are normalized and symmetric for every legal series and sampled match scores',()=>{
  for(const [format,{duration,max}] of Object.entries(formats)){
    for(let a=0;a<=Math.min(max,5);a++) for(let b=0;b<=Math.min(max,5);b++){
      for(const minute of [0,24,duration??0]){
        const state={format,a,b,minute};
        if(!validScore(state))continue;
        const probs=forecast(state);
        const reversed=forecast({...state,a:b,b:a}).reverse();
        assert.ok(probs.every((p,i)=>p>=0&&Math.abs(p-reversed[i])<1e-10));
        assert.ok(Math.abs(probs.reduce((a,b)=>a+b)-1)<1e-10);
        assert.equal(percentages(state).reduce((a,b)=>a+b),100);
      }
    }
  }
});

test('a lead becomes more valuable as regulation runs out and ties respect the sport',()=>{
  for(const format of ['football','basketball']){
    const state={...match,format,a:1};
    const minute=formats[format].duration;
    assert.ok(forecast({...state,minute:minute-1})[0]>forecast(state)[0]);
    assert.deepEqual(percentages({...state,minute}),[100,0,0]);
    assert.deepEqual(percentages({...state,a:0,minute}),format==='football'?[0,100,0]:[50,0,50]);
  }
});
test('series handle match point and invalid double wins',()=>{
  assert.deepEqual(percentages({...match,format:'bo3',a:1}),[75,0,25]);
  assert.deepEqual(percentages({...match,format:'bo5',a:3,b:2}),[100,0,0]);
  assert.throws(()=>forecast({...match,format:'bo3',a:2,b:2}));
});
test('reports, questions and hypothetical scores are distinguished',()=>{
  assert.deepEqual(parseUpdate('第70分钟，2比1',match),{a:2,b:1,minute:70});
  assert.deepEqual(parseUpdate('我支持切尔西',match),{fav:'right'});
  assert.equal(parseUpdate('我支持谁？',match),null);
  assert.equal(parseUpdate('如果3:2呢',match),null);
  assert.equal(parseUpdate('今晚20:00开赛',match),null);
  assert.equal(parseUpdate('还剩10分钟',match),null);
  assert.deepEqual(parseUpdate('第70分钟，2:1，你觉得谁能赢？',match),{minute:70,a:2,b:1});
  assert.ok(parseUpdate('第92分钟 2:2',match).error);
});

test('commentary grounded in the panel replaces unsupported venue and score claims',()=>{
  const state={...match,a:2,b:1,minute:70};
  assert.match(watchPoint(state),/20 分钟，切尔西需要追 1 球/);
  for(const text of ['切尔西在主场','切尔西领先','他们要打破僵局']){
    assert.equal(groundedReply(state,'接下来看什么？',text),watchPoint(state));
  }
  assert.equal(groundedReply(state,'你好','一起加油！'),'一起加油！');
});
