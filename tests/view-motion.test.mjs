import test from 'node:test';
import assert from 'node:assert/strict';
import {angleBetween,easeVelocity,turnTowards} from '../dist/view-motion.mjs';

test('turns accelerate, brake and cross the angle seam without a snap',()=>{
 for(const fps of [30,60,120]){
  let angle=3.12,speed=0;
  for(const target of [-3.11,0,Math.PI,-Math.PI/2]){
   for(let i=0;i<fps*2;i++){
    const next=turnTowards(angle,speed,target,1/fps);
    assert.ok(Math.abs(next.angle-angle)<4.7/fps+.002);
    assert.ok(Math.abs(next.speed-speed)<=30/fps+.016);
    ({angle,speed}=next);
   }
   assert.ok(Math.abs(angleBetween(angle,target))<.002);
   assert.equal(speed,0);
  }
 }
 const afterStall=turnTowards(0,0,Math.PI,1.2);
 assert.ok(afterStall.angle>0&&afterStall.angle<.05);
});

test('reversing direction and braking keep intermediate velocities',()=>{
 let v=1;
 v=easeVelocity(v,-1,1/60);
 assert.ok(v>0&&v<1);
 for(let i=0;i<24;i++)v=easeVelocity(v,-1,1/60);
 assert.ok(v<-.99);
 for(let i=0;i<20;i++)v=easeVelocity(v,0,1/60);
 assert.equal(v,0);
});
