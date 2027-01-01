// Dry audition sources. Neither circuit gets its own rendering or level adjustment.
import {pitch} from './model.mjs?v=72a&cx=88';
import {renderString} from './strings.mjs?v=72a';

export const phrases = Object.freeze([
  {id:'chords', label:'Clean chords', description:'Wide strums and lighter upstrokes · 86 BPM'},
  {id:'arpeggio', label:'Arpeggio', description:'Alternating bass and ringing upper strings · 92 BPM'},
  {id:'muted', label:'Palm-muted riff', description:'Short low notes and open fifths · 108 BPM'}
].map(Object.freeze));

const rate = 44100;
const maxBytes = 12000000, maxSeconds = 12, decodeLimit = 60;
const unreadable = 'Couldn’t read that audio. Try a mono or stereo PCM WAV.';
const tooShort = 'Choose a recording at least a quarter of a second long.';
const tooLong = 'For compressed audio, choose a recording up to a minute long.';
const cancelled = () => Object.assign(new Error('Cancelled'), {name:'AbortError'});
function check(signal) {
  if (signal?.aborted) throw cancelled();
}

// The open shapes are written from the thickest to thinnest string.
// A dropped sixth changes the bass interval, so use a different fingering.
function score(id, drop) {
  const notes = [];
  const beat = 60 / ({chords:86, arpeggio:92, muted:108})[id];
  function note(at, string, fret, length, level, pick, mute = false, offset = 0) {
    notes.push({start:at * beat + offset, string, fret, length:length * beat, level, pick, mute});
  }
  const first = drop ? [0,0,0,2,3,0] : [0,2,4,0,0,0];
  const second = [-1,3,2,0,3,0];
  if (id === 'chords') {
    // Downstrokes rake the wound strings first. The upstroke only brushes the top three.
    for (const [at,hold,up,level] of [[0,1.45,false,1],[1.5,.44,true,.54],[2,1.95,false,.86],
                                    [4,1.94,false,.96],[6,.43,true,.61],[6.5,1.46,false,.8]]) {
      const shape = at < 4 ? first : second;
      for (let i = 0; i < (up ? 3 : 6); i++) {
        const n = up ? 5-i : i;
        if (shape[n] < 0) continue;
        const offset = (i - (!up && shape[0]<0 ? 1 : 0)) * (up ? .009 : .013);
        note(at, 5-n, shape[n], hold - offset/beat, level * (1-.04*i), up ? .144 : .183, false, offset);
      }
    }
  } else if (id === 'arpeggio') {
    // Let each string ring through the next attacks. Choke it just before a re-pluck.
    const fingers = [5,2,3,1,4,0,2,1, 4,3,1,2,0,3,1,2];
    fingers.forEach((string, i) => {
      const shape = i < 8 ? first : second;
      const next = fingers.indexOf(string, i+1);
      const stop = Math.min(next < 0 ? 16 : next, i < 8 ? 8 : 16);
      const weight = [1,.71,.76,.66,.91,.79,.64,.72][i % 8];
      note(i/2, string, shape[5-string], (stop-i)/2-.036, weight, string >= 3 ? .196 : .157,
           false, [0,.006,-.004,.002][i%4]);
    });
  } else {
    // Muted subdivisions alternate with sustained accents for comparing attack and sustain.
    for (const [step,fret,level] of [[0,0,1],[2,0,.81],[3,0,.65],[5,0,.96],[6,0,.72],[8,3,.9],
                                     [10,0,.77],[16,0,1],[17,0,.65],[19,0,.83],[22,0,.94],[24,5,.85],[26,3,.8]]) {
      note(step/4, 5, fret, .228, level, step%2 ? .132 : .112, true, step%2 ? .003 : 0);
    }
    for (const [at,fret] of [[3,3],[5,0],[7,5]]) {
      const hold = at === 5 ? .43 : .92;
      note(at, 5, fret, hold, .92, .147);
      note(at, 4, fret+(drop ? 0 : 2), hold, .65, .159, false, .008);
    }
  }
  return {notes, seconds:8*beat};
}

function voice(samples, dry, event, index, touch) {
  const start = Math.round(event.start*rate);
  const size = Math.min(Math.round(event.length*rate), dry.length, samples.length-start);
  const release = Math.min(Math.round(rate*(event.mute ? .018 : .048)), size>>1);
  const loss = event.mute ? Math.exp(-21/rate) : 1;
  const contact = Math.round(rate*.006);
  // Deterministic, low-level pick contact. The same performance feeds both filters.
  let seed = index+7919, previous = 0, amplitude = event.level;
  for (let i=0; i<size; i++) {
    let sample = dry[i];
    if (i < contact) {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      const noise = seed/4294967296-.5;
      sample += .007 * (noise-previous) * Math.sin(Math.PI*i/contact) * (1-i/contact);
      previous = noise;
    }
    const tail = size-1-i;
    const taper = tail >= release ? 1 : .5-.5*Math.cos(Math.PI*tail/release);
    const attack=touch==='natural'?1:1+(touch==='light'?-.58:.75)*Math.exp(-i/(rate*.027));
    samples[start+i] += sample*amplitude*taper*attack;
    amplitude *= loss;
  }
}

export async function renderPhrase(id, tuning, signal, touch='natural') {
  check(signal);
  if (!phrases.some(p=>p.id===id)) throw new Error('Choose a listed phrase.');
  const strings = Array.from({length:6}, (_,n)=>pitch(tuning,n).hz);
  const {notes,seconds} = score(id, strings[4]/strings[5] > 1.4);
  const samples = new Float32Array(Math.round(seconds*rate));
  const takes = new Map();
  for (const [index,event] of notes.entries()) {
    const {string,fret,pick} = event;
    const key = [string,fret,pick].join('/');
    if (!takes.has(key)) {
      // Yield to input between physical string renders on slower phones.
      await new Promise(resolve=>setTimeout(resolve,0));
      check(signal);
      const cents = [0,1,-1,.7,-.6,0][string];
      const hz = strings[string]*2**((fret+cents/100)/12);
      takes.set(key,renderString({hz,sampleRate:rate,pick}));
    }
    // Change attack and accent contrast before the common gain stage.
    const variant=touch==='light'?{...event,level:event.level**.72}:touch==='hard'?{...event,level:event.level**1.6}:event;
    voice(samples,takes.get(key),variant,index,touch);
  }
  return finish(samples,rate,false,false);
}

// Remove DC, guard both loop boundaries and leave shared headroom for the circuit.
// Never raise the level of an imported take or turn room noise into a loud signal.
function finish(samples,sampleRate,imported,truncated) {
  let sum=0, peak=0, power=0;
  const last = samples.length-1;
  const edge = Math.round(sampleRate*(imported ? .012 : .001));
  for (let i=0; i<=last; i++) {
    // Corrupt float data can overflow the in-place DC subtraction.
    if (!Number.isFinite(samples[i]) || Math.abs(samples[i]) > 32) throw new Error(unreadable);
    sum += samples[i];
  }
  const bias = sum/samples.length;
  for (let i=0; i<=last; i++) {
    const d = Math.min(i,last-i);
    const env = d < edge ? .5-.5*Math.cos(Math.PI*d/edge) : 1;
    const value = (samples[i]-bias)*env;
    peak = Math.max(peak,Math.abs(value));
    power += value*value;
    samples[i] = value;
  }
  if (!Number.isFinite(power)) throw new Error(unreadable);
  if (peak < .001 || power/samples.length < 1e-8) throw new Error('The start of the recording is too quiet. Trim silence or choose a louder take.');
  const gain = Math.min(imported ? 1 : Infinity,.345/peak);
  for (let i=0; i<=last; i++) samples[i] *= gain;
  samples[0] = samples[last] = 0;
  return {samples,sampleRate,duration:samples.length/sampleRate,truncated};
}

function countFor(frames,sampleRate,channels) {
  if (channels!==1 && channels!==2) throw new Error('Choose a mono or stereo recording.');
  if (!Number.isInteger(sampleRate) || sampleRate<8000 || sampleRate>192000) throw new Error('Use a recording from 8 to 192 kHz.');
  if (frames < sampleRate/4) throw new Error(tooShort);
  return Math.min(frames,sampleRate*maxSeconds);
}

function tag(v, n) {
  return String.fromCharCode(v.getUint8(n),v.getUint8(n+1),v.getUint8(n+2),v.getUint8(n+3));
}

// Read uncompressed WAV directly. Only the requested frames are materialised.
function wave(v) {
  const u16 = n=>v.getUint16(n,true), u32 = n=>v.getUint32(n,true);
  const end = u32(4)+8;
  if (end>v.byteLength || tag(v,8)!=='WAVE') throw new Error(unreadable);
  let fmt, start, bytes;
  for (let at=12; at+8<=end; ) {
    const type=tag(v,at), size=u32(at+4), p=at+8;
    if (p+size>end) throw new Error(unreadable);
    if (type==='fmt ') {
      if (size<16 || fmt) throw new Error(unreadable);
      let kind=u16(p);
      if (kind===0xfffe) {
        const guid=[0,0,16,0,128,0,0,170,0,56,155,113];
        if (size<40 || u16(p+16)<22 || guid.some((b,i)=>v.getUint8(p+28+i)!==b)) throw new Error(unreadable);
        kind=u32(p+24);
      }
      fmt={kind,channels:u16(p+2),sampleRate:u32(p+4),block:u16(p+12),bits:u16(p+14)};
    } else if (type==='data' && start===undefined) {
      start=p; bytes=size;
    }
    if (fmt && start!==undefined) break;
    at=p+size+(size&1);
  }
  if (!fmt || !bytes) throw new Error(unreadable);
  const {kind,channels,sampleRate,block,bits}=fmt;
  if (kind===1 ? ![8,16,24,32].includes(bits) : !(kind===3 && bits===32)) throw new Error('Use an uncompressed PCM or 32-bit float WAV.');
  if (!block || block!==channels*bits/8 || bytes%block) throw new Error(unreadable);
  const frames=bytes/block, count=countFor(frames,sampleRate,channels);
  const samples=new Float32Array(count);
  const read=kind===3 ? n=>v.getFloat32(n,true)
    : bits===8 ? n=>(v.getUint8(n)-128)/128
    : bits===16 ? n=>v.getInt16(n,true)/32768
    : bits===24 ? n=>(u16(n)+65536*v.getInt8(n+2))/8388608
    : n=>v.getInt32(n,true)/2147483648;
  for (let i=0,n=start; i<count; i++,n+=block) {
    samples[i]=channels===1 ? read(n) : (read(n)+read(n+bits/8))*.5;
  }
  return finish(samples,sampleRate,true,frames>count);
}

// Recognise file bytes instead of trusting extensions or playing arbitrary URLs.
// This also excludes network playlists. Never pass file names or tags to the UI.
function codec(v) {
  const name=tag(v,0), magic=v.getUint32(0);
  if (name==='OggS') return 'audio/ogg';
  if (name==='fLaC') return 'audio/flac';
  if (tag(v,4)==='ftyp') return 'audio/mp4';
  if (magic===0x1a45dfa3) return 'audio/webm';
  if ((magic>>>8)===0x494433) return 'audio/mpeg';
  if (magic>>>21===2047) return (magic>>>17 & 3)===0 ? 'audio/aac' : 'audio/mpeg';
  throw new Error(unreadable);
}

// Even when a native API cannot abort, cancellation detaches its result.
// Any late rejection is observed, never surfaced.
function pending(signal, task) {
  return new Promise((resolve,reject)=>{
    check(signal);
    let timer, done=false;
    const abort=()=>end(null,cancelled());
    function end(result,error) {
      if (done) return;
      done=true;
      signal?.removeEventListener('abort',abort);
      clearTimeout(timer);
      if (error) reject(error); else resolve(result);
    }
    const fail=()=>end(null,new Error(unreadable));
    signal?.addEventListener('abort',abort,{once:true});
    timer=setTimeout(fail,12000);
    try { task(value=>end(value),fail); } catch { fail(); }
  });
}

// Raw ADTS has no duration field. Some browsers report zero at loadedmetadata
// even when they can decode it. Count bounded frames before calling the decoder.
function adtsDuration(buffer) {
  const view=new DataView(buffer);
  const frequencies=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350];
  let elapsed=0;
  for (let i=0; i<view.byteLength; ) {
    const byte=n=>view.getUint8(i+n);
    if (i+7>view.byteLength || (view.getUint16(i)&0xfff6)!==0xfff0) throw new Error(unreadable);
    const hz=frequencies[(byte(2)>>>2)&15];
    const channels=((byte(2)&1)<<2) | (byte(3)>>>6);
    const bytes=((byte(3)&3)<<11) | (byte(4)<<3) | (byte(5)>>>5);
    const header=byte(1)&1 ? 7 : 9;
    if (!hz || channels<1 || channels>2 || bytes<=header || bytes>view.byteLength-i) throw new Error(unreadable);
    elapsed+=1024*((byte(6)&3)+1)/hz;
    if (elapsed>decodeLimit) throw new Error(tooLong);
    i+=bytes;
  }
  return elapsed;
}

async function probeDuration(buffer,type,signal) {
  if (!globalThis.Audio || !globalThis.URL?.createObjectURL) throw new Error(unreadable);
  const probe=new Audio();
  const url=URL.createObjectURL(new Blob([buffer],{type}));
  try {
    return await pending(signal,(accept,fail)=>{
      probe.onloadedmetadata=()=>accept(probe.duration);
      probe.onerror=fail;
      probe.preload='metadata';
      probe.src=url;
    });
  } finally {
    URL.revokeObjectURL(url);
    probe.onloadedmetadata=probe.onerror=null;
    probe.removeAttribute('src');
    probe.load();
  }
}

async function browserClip(buffer, type, signal) {
  const Context=globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!Context) throw new Error(unreadable);
  const duration=type==='audio/aac' ? adtsDuration(buffer) : await probeDuration(buffer,type,signal);
  if (!Number.isFinite(duration) || !(duration>0)) throw new Error(unreadable);
  if (duration>decodeLimit) throw new Error(tooLong);
  const decoded=await pending(signal,(accept,fail)=>{
    const context=new Context(1,1,rate);
    const job=context.decodeAudioData(buffer,accept,fail);
    job?.then(accept,fail);
  });
  check(signal);
  const {numberOfChannels, length, sampleRate}=decoded;
  if (length/sampleRate>decodeLimit+0.1) throw new Error(tooLong);
  const count=countFor(length,sampleRate,numberOfChannels);
  const left=decoded.getChannelData(0), right=numberOfChannels===2 ? decoded.getChannelData(1) : null;
  const samples=new Float32Array(count);
  for (let i=0; i<count; i++) samples[i]=right ? (left[i]+right[i])*.5 : left[i];
  return finish(samples,sampleRate,true,length>count);
}

export async function importClip(file,signal) {
  check(signal);
  if (!Number.isInteger(file?.size) || file.size<12 || typeof file.arrayBuffer!=='function') throw new Error(unreadable);
  if (file.size>maxBytes) throw new Error('Choose an audio file no larger than 12 MB.');
  const buffer=await pending(signal,(accept,fail)=>{file.arrayBuffer().then(accept,fail)});
  check(signal);
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength!==file.size) throw new Error(unreadable);
  const v=new DataView(buffer);
  if (tag(v,0)==='RIFF') return wave(v);
  return browserClip(buffer,codec(v),signal);
}
