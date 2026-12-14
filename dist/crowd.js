/* Small, locally synthesized audience. No microphone or sound downloads. */
export function initCrowd(overlay) {
  const reactions = {
    cheer: {symbol: '🙌', label: '牛逼！'},
    oooh: {symbol: '😮', label: '哦——！'},
    clap: {symbol: '👏', label: '鼓掌'},
    nooo: {symbol: '😫', label: '不要啊'},
    flare: {symbol: '🎆', label: '烟花'},
    smoke: {symbol: '💨', label: '抽烟'},
    gas: {symbol:'💨', label:'放屁'},
    dance: {symbol:'🕺', label:'尬舞'},
    betel: {symbol: '槟', label: '吐槟榔'},
  };
  let context, master, noise, shout, muted = false, last = -Infinity;
  function audio() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!context) {
      context = new Audio();
      noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (!master) {
      master = context.createGain();
      master.gain.value = muted ? 0 : .48;
      master.connect(context.destination);
    }
    context.resume().catch(() => {});
  }
  function voice(type,start,duration) {
    const src = context.createOscillator(), gain = context.createGain();
    const base = (type === 'oooh' ? 100 : 170) + Math.random() * 100;
    src.type = 'sawtooth';
    src.frequency.setValueAtTime(base,start);
    src.frequency.exponentialRampToValueAtTime(base * (type === 'nooo' ? .86 : 1.3),start + duration * .45);
    src.frequency.exponentialRampToValueAtTime(base * (type === 'nooo' ? .66 : .84),start + duration);
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = type === 'oooh' ? 3 : 1.6;
    filter.frequency.value = (type === 'oooh' ? 450 : 900) + Math.random() * 250;
    src.connect(filter).connect(gain).connect(master);
    gain.gain.setValueAtTime(.001,start);
    gain.gain.exponentialRampToValueAtTime(.09,start + .15);
    gain.gain.exponentialRampToValueAtTime(.001,start + duration);
    src.start(start); src.stop(start + duration);
  }
  function clap(start) {
    const src = context.createBufferSource(), gain = context.createGain(), filter = context.createBiquadFilter();
    src.buffer = noise;
    filter.type = 'bandpass'; filter.frequency.value = 1200 + Math.random() * 1200;
    src.connect(filter).connect(gain).connect(master);
    gain.gain.setValueAtTime(.23,start);
    gain.gain.exponentialRampToValueAtTime(.001,start + .12);
    src.start(start,Math.random()); src.stop(start + .13);
  }
  function puff(delay) {
    if (muted) return;
    audio();
    if (!context) return;
    const start = context.currentTime + delay;
    const buzz = context.createOscillator();
    const air = context.createBufferSource();
    const airGain = context.createGain();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    buzz.type = 'sawtooth';
    buzz.frequency.setValueAtTime(112,start);
    buzz.frequency.exponentialRampToValueAtTime(45,start+.23);
    air.buffer = noise;
    airGain.gain.value = .48;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(730,start);
    filter.frequency.exponentialRampToValueAtTime(180,start+.24);
    envelope.gain.setValueAtTime(.001,start);
    envelope.gain.linearRampToValueAtTime(.35,start+.023);
    envelope.gain.exponentialRampToValueAtTime(.07,start+.11);
    envelope.gain.linearRampToValueAtTime(.13,start+.145);
    envelope.gain.exponentialRampToValueAtTime(.001,start+.27);
    buzz.connect(filter).connect(envelope).connect(master);
    air.connect(airGain).connect(filter);
    buzz.start(start);
    air.start(start,Math.random());
    buzz.stop(start+.28);
    air.stop(start+.28);
  }
  function exhale() {
    if (muted || !context || !master || context.state !== 'running') return;
    const start = context.currentTime + .015;
    const breath = context.createBufferSource();
    const tone = context.createBiquadFilter();
    const envelope = context.createGain();
    breath.buffer = noise;
    tone.type = 'bandpass';
    tone.Q.value = .55;
    tone.frequency.setValueAtTime(1140,start);
    tone.frequency.exponentialRampToValueAtTime(540,start + .62);
    envelope.gain.setValueAtTime(.001,start);
    envelope.gain.linearRampToValueAtTime(.36,start + .047);
    envelope.gain.exponentialRampToValueAtTime(.12,start + .28);
    envelope.gain.exponentialRampToValueAtTime(.001,start + .66);
    breath.connect(tone).connect(envelope).connect(master);
    breath.start(start,Math.random());
    breath.stop(start + .67);
    return breath;
  }
  function react(type) {
    const reaction = reactions[type];
    if (!reaction || performance.now() - last < 250) return;
    last = performance.now();
    if(type==='smoke')overlay.querySelector('[data-reaction-effect="smoke"]')?.remove();
    const effect = document.createElement('div');
    effect.className = `reaction-effect reaction-effect--${type}`;
    effect.dataset.reactionEffect = type;
    effect.setAttribute('aria-hidden', 'true');
    if (type !== 'smoke') effect.style.left = `${30 + Math.random() * 35}%`;
    const symbol = document.createElement('span');
    symbol.className = 'reaction-effect__symbol';
    symbol.textContent = reaction.symbol;
    const label = document.createElement('span');
    label.className = 'reaction-effect__label';
    label.textContent = reaction.label;
    effect.append(symbol, label);
    overlay.append(effect);
    effect.addEventListener('animationend', () => effect.remove(), {once: true});
    if (muted || type==='gas' || type==='dance' || type === 'flare' || type === 'smoke' || type === 'betel') return;
    audio();
    if (!context) return;
    const now = context.currentTime + .02;
    if(type==='cheer' && window.speechSynthesis && window.SpeechSynthesisUtterance){
      const utterance = new SpeechSynthesisUtterance('牛逼！');
      utterance.lang = 'zh-CN';
      utterance.rate = 1.12;
      utterance.volume = .8;
      utterance.onend = utterance.onerror = () => { if (shout === utterance) shout = null; };
      speechSynthesis.cancel();
      shout = utterance;
      speechSynthesis.speak(utterance);
    }else if(type!=='clap') voice(type,now,.95);
    if (type === 'clap') for(let i=0;i<4;i++) clap(now+i*.23);
  }
  return {
    react,puff,exhale,prepare:audio,
    mute(value) {
      muted = Boolean(value);
      if (master) master.gain.setTargetAtTime(muted ? 0 : .48, context.currentTime, .02);
    },
    clear() {
      master?.disconnect();
      master = null;
      if (shout) {
        shout = null;
        speechSynthesis.cancel();
      }
      last = -Infinity;
    },
  };
}
