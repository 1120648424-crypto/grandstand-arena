// Analog input is independent of the pointer used to turn the camera.
export function mountWalkStick(root, canMove, onStart, onStop) {
  const pad = document.createElement('span');
  pad.id = 'walkStick';
  pad.setAttribute('role', 'group');
  pad.setAttribute('aria-label', '移动摇杆，拖动行走，松手停止');
  pad.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="34"/><path d="M45 12l5-5 5 5 M88 45l5 5-5 5 M45 88l5 5 5-5 M12 45l-5 5 5 5"/></svg><span></span>';
  const thumb = pad.lastElementChild;
  root.prepend(pad);
  let pointer = null, cx, cy, radius;
  const input = {forward:0, side:0, get active(){return pointer!==null}, reset, dispose};
  const controller = new AbortController();
  const options = {signal:controller.signal};

  function move(event) {
    if (event.pointerId !== pointer) return;
    if (!canMove()) return reset();
    const x = event.clientX-cx, y = event.clientY-cy;
    const distance = Math.hypot(x,y);
    const travel = Math.min(radius,distance);
    // Ignore finger jitter near the center and cap diagonal travel at walking speed.
    const speed = Math.max(0,(travel/radius-.14)/.86);
    const dx = x/(distance||1), dy = y/(distance||1);
    input.side = dx*speed;
    input.forward = -dy*speed;
    thumb.style.transform = 'translate3d('+dx*travel+'px,'+dy*travel+'px,0)';
  }

  function reset() {
    if (pointer === null) return;
    const id = pointer;
    pointer = null;
    input.side = input.forward = 0;
    pad.removeAttribute('data-held');
    thumb.style.transform = '';
    if (pad.hasPointerCapture(id)) pad.releasePointerCapture(id);
    onStop?.();
  }

  pad.addEventListener('pointerdown',event=>{
    if (pointer!==null || event.button!==0 || !canMove()) return;
    event.preventDefault();
    const rect = pad.getBoundingClientRect();
    cx = rect.left + rect.width/2;
    cy = rect.top + rect.height/2;
    radius = rect.width*.32;
    pad.setPointerCapture(event.pointerId);
    onStart?.();
    pointer = event.pointerId;
    pad.setAttribute('data-held','');
    move(event);
  },options);
  pad.addEventListener('pointermove',move,options);
  for (const name of ['pointerup','pointercancel','lostpointercapture']) {
    pad.addEventListener(name,event=>{if(event.pointerId===pointer)reset()},options);
  }
  pad.addEventListener('contextmenu',event=>event.preventDefault(),options);
  window.addEventListener('blur',reset,options);
  window.addEventListener('pagehide',reset,options);
  document.addEventListener('visibilitychange',reset,options);
  matchMedia('(orientation: portrait)').addEventListener('change',reset,options);
  const observer = new ResizeObserver(()=>{if(!pad.offsetWidth)reset()});
  observer.observe(pad);
  function dispose() {
    reset();
    controller.abort();
    observer.disconnect();
    pad.remove();
  }
  return input;
}
