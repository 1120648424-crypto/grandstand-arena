export const angleBetween=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));

// A critically damped spring with a bounded cruise speed. Integrate in short
// slices so a delayed frame cannot spend the whole turn in one update.
export function turnTowards(angle, speed, target, dt) {
  const remaining=angleBetween(angle,target);
  // Keep turning in the same direction at the ambiguous ±π seam.
  let delta=Math.abs(remaining)>Math.PI-.025 && speed*remaining<0
    ? remaining-Math.sign(remaining)*Math.PI*2 : remaining;
  for(let time=Math.min(dt,.04);time>0;time-=1/120){
    const step=Math.min(time,1/120);
    const acceleration=Math.max(-30,Math.min(30,144*delta-24*speed));
    speed=Math.max(-4.7,Math.min(4.7,speed+step*acceleration));
    const travel=speed*step;
    angle+=travel;
    delta-=travel;
  }
  const settled=Math.abs(delta)<.0015&&Math.abs(speed)<.016;
  return {angle:settled?angle+delta:angle,speed:settled?0:speed,settled};
}

export function easeVelocity(value, goal, dt) {
  const v=goal+(value-goal)*Math.exp(-dt*(goal===0?27:16));
  return Math.abs(v-goal)<.001?goal:v;
}
