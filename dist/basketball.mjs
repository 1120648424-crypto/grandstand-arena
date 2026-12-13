// World units, shared by the hoop mesh and ball animation. Include the raised seams.
export const hoop = {
  radius: .35, tube: .024, netTop: .34, netBottom: .254, netDepth: .43,
  ball: .21, seam: .009, depth: .68, yaw: -.37 * Math.PI,
  wallInset: 1.56, height: 2.32, boardZ: 1.72, launch: 4.6,
};

// Relative to the hoop, positive distance points towards the shooter.
// Misses meet the top of the tube before deflecting clear of its side.
export function basketballPath(out, shot, elapsed, flight, duration) {
  const made = shot.scored;
  const lateral=shot.result==='left'?-1:shot.result==='right'?1:0;
  const contact = made||lateral ? 0 : shot.result === 'early' ? hoop.radius : -hoop.radius;
  const clearance = made ? 0 : hoop.tube + hoop.ball + hoop.seam + .001;
  const floor = hoop.ball + hoop.seam + .014;
  if (elapsed < flight) {
    const t = Math.max(0, elapsed / flight);
    const release = floor + shot.power * .0105;
    out.forward = contact + (hoop.launch - contact) * (1 - t) ** 1.35;
    out.side = lateral*hoop.radius*t*t;
    out.y = release + (hoop.height + clearance - release) * t
      + 4 * t * (1 - t) * (1.24 + shot.power * .002);
  } else {
    const progress = Math.min(1, (elapsed - flight) / (duration - flight));
    const landing = made ? .36 : .5;
    const fall = Math.min(1, progress / landing);
    const roll = Math.max(0, (progress - landing) / (1 - landing));
    // Continue vertically through the entire net, or rebound off the near/far lip.
    const forward = made ? 0 : contact + (.65 - contact) * fall;
    out.forward = forward + (hoop.launch - forward) * roll;
    out.side = lateral ? lateral*(hoop.radius+.7*fall)*(1-roll) : made ? 0 : Math.sign(contact) * fall * (2 - fall) * (1 - roll);
    const drop = made ? fall * (.62 + .38 * fall) : fall * fall;
    out.y = floor + (hoop.height + clearance - floor) * (1 - drop)
      + (made ? 0 : 2.8 * fall * (1 - fall))
      + Math.abs(Math.sin(roll * Math.PI * 2)) * (1 - roll) * .82;
  }
  return out;
}
