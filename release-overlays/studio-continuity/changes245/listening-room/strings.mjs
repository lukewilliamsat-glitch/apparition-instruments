// Single pluck, mono. Voltage gain is sampled at each vibrating mode.
// All phases and losses are deterministic so the same string can be compared.
const duration = 2.5;
const fade = 0.012;
const tau = 2 * Math.PI;
const unity = () => 1;

function checkString(hz, pick, response) {
  if (!Number.isFinite(hz) || hz < 20 || hz > 3000) throw new RangeError('Invalid string frequency');
  if (!Number.isFinite(pick) || pick <= 0 || pick >= 1) throw new RangeError('Pick position must be inside the string');
  if (typeof response !== 'function') throw new TypeError('Expected a voltage response function');
}

// An analytic triangular displacement differentiated for a magnetic pickup.
// Sample the vibrating string about 22% of the way up from the bridge.
function modes(hz, pick, ceiling) {
  const rows = [];
  const stiffness = 0.000045 * (110 / hz) ** 0.35;
  for (let n = 1; n <= 96; n++) {
    const f = hz * n * Math.sqrt(1 + stiffness * (n * n - 1));
    if (f > ceiling) break;
    const excitation = Math.sin(Math.PI * n * pick);
    const pickup = Math.sin(Math.PI * n * 0.223);
    const weight = excitation * pickup / (n ** 1.12 * Math.hypot(1, f / 5200));
    const loss = 1.4 + 0.28 * Math.sqrt(hz / 330) + 0.036 * n + 3.2e-7 * f * f;
    // A weak, slightly sharper second polarisation produces slow beating.
    const split = n < 7 && f * 1.001 < ceiling ? 0.14 : 0;
    rows.push([f, weight * (1 - split), loss]);
    if (split) rows.push([f * 1.00094, weight * split, loss * 1.18]);
  }
  return rows;
}

function addMode(samples, sampleRate, frequency, dry, gain, loss) {
  // Extra tension just after release relaxes by about seven cents.
  // Update the angular step in short blocks, keeping phase continuous.
  const omega = tau * frequency / sampleRate;
  const decay = Math.exp(-loss / sampleRate);
  // Stop extremely faint overtones early. Use the dry amplitude so this
  // optimisation cannot change the A/B transfer between gain settings.
  const tail = Math.max(2, Math.log(Math.abs(dry) / 1e-6));
  const end = Math.min(samples.length, Math.ceil(tail * sampleRate / loss));
  const settle = 0.45 * sampleRate;
  const r2 = decay * decay;
  const span = 0.055 * sampleRate;
  const position = i => i + 0.004 * span * (1 - Math.exp(-i / span));
  let phase = 0;
  for (let i = 0; i < end;) {
    const stop = i < settle ? Math.min(i + 128, end) : end;
    const next = omega * position(stop);
    const step = (next - phase) / (stop - i);
    const scale = dry * gain * Math.exp(-loss * i / sampleRate);
    // Two-sample recurrence for a damped sinusoid, reseeded at each block.
    const recurrence = 2 * decay * Math.cos(step);
    let a = scale * Math.sin(phase), b = decay * scale * Math.sin(phase + step);
    for (; i < stop; i++) {
      samples[i] += a;
      const value = recurrence * b - r2 * a;
      a = b;
      b = value;
    }
    phase = next;
  }
}

export function renderString({hz, sampleRate, response = unity, pick = 0.18}) {
  checkString(hz, pick, response);
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 384000) {
    throw new RangeError('Invalid sample rate');
  }
  const samples = new Float32Array(Math.round(sampleRate * duration));
  const rows = modes(hz, pick, Math.min(14500, sampleRate * 0.45));
  // Bound the dry source before consulting the circuit. A 4x peak still has
  // headroom and a quieter circuit stays proportionally quieter.
  const dryBound = rows.reduce((sum, row) => sum + Math.abs(row[1]), 0);
  const drive = 0.22 / Math.max(1e-12, dryBound);
  for (const [frequency, weight, loss] of rows) {
    const gain = response(frequency);
    if (!Number.isFinite(gain) || gain < 0 || gain > 4) throw new RangeError('Expected linear voltage gain from 0 to 4');
    if (gain && weight) addMode(samples, sampleRate, frequency, drive * weight, gain, loss);
  }
  // Short contact attack, then a longer release at the end of the decay.
  // Remove only the frame's DC component, weighted to keep both ends silent.
  const attack = Math.round(0.0012 * sampleRate), release = Math.round(0.09 * sampleRate);
  const last = samples.length - 1;
  const envelope = i => i < attack ? 0.5 - 0.5 * Math.cos(Math.PI * i / attack)
    : last - i < release ? 0.5 - 0.5 * Math.cos(Math.PI * (last - i) / release) : 1;
  let total = 0, mass = 0;
  for (let i = 0; i <= last; i++) {
    const env = envelope(i);
    total += samples[i] * env;
    mass += env;
  }
  const bias = total / mass;
  for (let i = 0; i <= last; i++) samples[i] = (samples[i] - bias) * envelope(i);
  samples[0] = samples[last] = 0;
  return samples;
}

// Call play directly from the instrument's click or keyboard handler.
// stop() is reusable. dispose() permanently releases this player.
export function createPlayer(onInterrupted = () => {}) {
  let context, current, closing, cancelResume;
  let generation = 0, disposed = false;

  // An interrupted phone audio route can freeze the audio clock. Disconnect
  // immediately so a stale voice cannot sound when the route comes back.
  function retire(ctx){
    if(!ctx||context!==ctx)return;
    context=undefined;
    if(current){
      const voice=current;
      current=undefined;
      voice.source.onended=null;
      try{voice.source.stop()}catch{}
      voice.source.disconnect();voice.level.disconnect();
    }
    if(ctx.state!=='closed')ctx.close().catch(()=>{});
  }
  function connect(Audio){
    const ctx=new Audio({latencyHint:'interactive'});
    ctx.addEventListener?.('statechange',()=>{
      if(context!==ctx||ctx.state==='running')return;
      if(current){
        generation++;
        cancelResume?.();
        cancelResume=undefined;
        retire(ctx);
        onInterrupted();
      }else if(ctx.state==='closed')context=undefined;
    });
    return ctx;
  }
  function release(now) {
    const voice = current;
    if (!voice) return;
    current = undefined;
    const gain = voice.level.gain;
    const level = Math.max(0, Math.min(1, (now - voice.start) / voice.attack));
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(level, now);
    gain.linearRampToValueAtTime(0, now + fade);
    voice.source.stop(now + fade);
  }

  async function play({hz, response = unity, pick = 0.18}) {
    if (disposed) return false;
    checkString(hz, pick, response);
    if (globalThis.navigator?.userActivation?.isActive === false) {
      throw new Error('Tap the string to start audio.');
    }
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) throw new Error('Web Audio is unavailable in this browser.');
    const ticket = ++generation;
    cancelResume?.();
    if(context?.state==='closed'||context?.state==='interrupted'||(current&&context?.state!=='running'))retire(context);
    const ctx = context ??= connect(Audio);
    // Resume on the same activation stack, before synthesis or any await.
    if (ctx.state !== 'running') {
      // An interrupted session can leave resume() pending indefinitely.
      // A new pluck or Stop must settle this call without waiting for it.
      const cancelled = new Promise(resolve => { cancelResume = resolve; });
      let timer;
      const stalled=new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new Error('Audio startup timed out.')),3200);
      });
      try { await Promise.race([ctx.resume(), cancelled, stalled]); }
      catch (error) {
        if (ticket !== generation) return false;
        retire(ctx);
        throw error;
      } finally {
        clearTimeout(timer);
        if (ticket === generation) cancelResume = undefined;
      }
    }
    if (ticket !== generation) return false;
    if (ctx.state !== 'running') {
      retire(ctx);
      throw new Error('Audio output is unavailable.');
    }
    const pcm = renderString({hz, sampleRate:ctx.sampleRate, response, pick});
    if (ticket !== generation) return false;
    const buffer = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
    buffer.getChannelData(0).set(pcm);
    const source = ctx.createBufferSource(), level = ctx.createGain();
    source.buffer = buffer;
    source.connect(level);
    level.connect(ctx.destination);
    const now = ctx.currentTime;
    const voice = {source, level, start:now, attack:current ? fade : 0.0012};
    source.onended = () => {
      source.disconnect();
      level.disconnect();
      if (current === voice) current = undefined;
    };
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(1, now + voice.attack);
    source.start(now);
    release(now);
    current = voice;
    return true;
  }

  function stop() {
    generation++;
    cancelResume?.();
    cancelResume = undefined;
    if (context && context.state!=='running') retire(context);
    else if (current) release(context.currentTime);
  }

  function dispose() {
    if (disposed) return closing;
    disposed = true;
    stop();
    const ctx = context;
    context = undefined;
    closing = (async () => {
      if (!ctx || ctx.state === 'closed') return;
      if (ctx.state === 'running') await new Promise(resolve => setTimeout(resolve, 30));
      if (ctx.state !== 'closed') await ctx.close();
    })();
    return closing;
  }

  return {play, stop, dispose};
}
