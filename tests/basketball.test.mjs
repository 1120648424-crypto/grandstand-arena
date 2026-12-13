import test from 'node:test';
import assert from 'node:assert/strict';
import {hoop, basketballPath} from '../dist/basketball.mjs';
import {applyMiniGame,createMiniGame,sports,ballDuration} from '../dist/minigame-rules.mjs';

test('every release clears the board, rim and net, with rim contact only on misses',()=>{
 const flight=sports.basketball.flight;
 const radius=hoop.ball+hoop.seam;
 const path={};
 for(const aim of [-100,0,100])for(let power=0;power<=100;power++){
  const game=createMiniGame();
  applyMiniGame(game,{id:'p',name:'test'},'basketball','shoot',{aim,power},0);
  const shot=game.balls.basketball;
  let minimum=Infinity,through=false;
  for(let ms=0;ms<=ballDuration;ms++){
   const {forward,side,y}=basketballPath(path,shot,ms,flight,ballDuration);
   const radial=Math.hypot(forward,side), height=y-hoop.height;
   const distance=Math.hypot(radial-hoop.radius,height)-hoop.tube-radius;
   minimum=Math.min(minimum,distance);
   assert.ok(forward+hoop.depth>.08+radius,'board penetration');
   assert.ok(y>=radius,'floor penetration');
   // The rising ball also crosses rim height, well outside the net.
   // Bound every strand by an annulus, including the sag of the diamond mesh.
   const gap=Math.max(0,hoop.netBottom*.98-radial,radial-hoop.netTop);
   const vertical=Math.max(0,height+.015,-height-.015-hoop.netDepth);
   assert.ok(Math.hypot(gap,vertical)>radius,'net penetration');
   if(ms>=flight&&height<=0&&height>=-hoop.netDepth){
    if(shot.scored){
     assert.ok(radial+radius<hoop.netBottom*.98);
     through=true;
    }else assert.ok(radial>hoop.netTop+radius);
   }
  }
  assert.equal(through,shot.scored);
  assert.ok(minimum>=0,'rim intersection at power '+power+' by '+(-minimum));
  assert.ok(shot.scored?minimum>.01:minimum<.003);
  assert.equal(path.forward,hoop.launch);
  assert.ok(Math.abs(path.side)<1e-9);
 }
});
