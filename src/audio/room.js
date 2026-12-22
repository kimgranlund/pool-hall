// Optional pool hall ambience. Two overlapping groups of voices and a succession
// of shots on neighbouring tables. Nothing here enters the match or replay.
import { contact as generateContact } from './voices.js';

/** @typedef {Pick<AudioContext, 'currentTime'|'createBuffer'|'createBufferSource'|'createGain'|'createStereoPanner'>} RoomContext */
/** @typedef {(min: number, max: number) => number} Range */

// Excite a short vowel resonance with breath noise and an irregular pulse
// train. Vary the pitch, emphasis and pauses for each person in the crowd.
/** @param {RoomContext} ctx @param {Range} range @param {number} seconds */
function murmur(ctx, range, seconds) {
  const rate = 8000, buffer = ctx.createBuffer(1, Math.round(rate * seconds), rate);
  const d = buffer.getChannelData(0);
  let room = 0;
  for (let i = 0; i < d.length; i++) {
    room = .93 * room + range(-.011, .011);
    d[i] = room * Math.min(1, i / 40, (d.length - 1 - i) / 40);
  }
  for (let person = 0; person < 9; person++) {
    const pitch = range(95, 205);
    let phase = range(0, 1);
    const offset = Math.floor(range(0, d.length));
    for (let start = 0; start < d.length;) {
      const length = Math.floor(range(.12, .34) * rate), level = range(.005, .021);
      const frequency = range(300, 1050), step = pitch * range(.85, 1.2) / rate;
      const a = 2 * .96 * Math.cos(2 * Math.PI * frequency / rate);
      let y = 0, prev = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        phase += step * (1.08 - .16 * t);
        const pulse = phase >= 1 ? 1 : 0;
        phase -= pulse;
        const next = pulse + range(-.1, .1) + a * y - .96 ** 2 * prev;
        prev = y; y = next;
        d[(offset + start + i) % d.length] += y * level * 4 * t * (1 - t);
      }
      start += length + (range(0, 1) < .25 ? Math.floor(range(.1, .8) * rate) : 0);
    }
  }
  return buffer;
}

// Bake one distant shot at a time. The cue, click and rail share the same
// position and early wall reflections. Each later contact is quieter.
/** @param {RoomContext} ctx @param {Range} range */
function shot(ctx, range) {
  const rate = 24000, buffer = ctx.createBuffer(1, rate * 1.5, rate);
  const d = buffer.getChannelData(0), speed = range(2.4, 5);
  /** @param {'strike'|'ball'|'cushion'|'pocket'} kind @param {number} at @param {number} v */
  function hit(kind, at, v) {
    const start = Math.round(at * rate);
    const click = kind === 'ball';
    const samples = generateContact(kind, v, rate, Math.floor(range(1, 1e6)));
    for (let i = 0; i < samples.length; i++) d[start + i] += samples[i]*.85;
    // Air and wall reflections soften the attack from the neighbouring table.
    let air = 0, tail = .023;
    const roomDecay = Math.exp(-1 / (rate * .083));
    for (let i = 0; i < rate * .32; i++) {
      air += (range(-1, 1) - air) * (click ? .59 : .21);
      d[start + i] += air * v * tail;
      tail *= roomDecay;
    }
  }
  const contact = range(.09, .36);
  // Across the room sometimes only the click carries.
  if (range(0, 1) < .8) hit('strike', 0, speed);
  hit('ball', contact, speed * .72);
  if (range(0, 1) < .55) hit('ball', contact + range(.06, .22), speed * .42);
  const end = range(0, 1);
  if (end < .8) hit(end < .56 ? 'cushion' : 'pocket', contact + range(.25, .55), speed * .4);
  const wall = Math.round(range(.024, .047) * rate);
  for (let i = 1; i < d.length; i++) {
    if (i >= wall) d[i] += .32 * d[i - wall];
    d[i] = .65 * d[i] + .35 * d[i - 1];
  }
  return buffer;
}

/** @param {RoomContext} ctx @param {AudioNode} destination */
export function createRoom(ctx, destination) {
  // A private noise seed keeps the player's rack and break repeatable.
  let seed = Date.now() | 1;
  /** @type {Range} */
  const range = (min, max) => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return min + (max - min) * ((seed >>> 0) / 4294967296);
  };
  const output = ctx.createGain();
  output.gain.value = 0;
  output.connect(destination);
  let stopped = false;
  /** @type {Set<AudioBufferSourceNode>} */
  const sources = new Set();
  /** @param {AudioBuffer} buffer @param {number} pan @param {number} delay @param {boolean} repeat */
  function play(buffer, pan, delay, repeat) {
    const source = ctx.createBufferSource(), panner = ctx.createStereoPanner();
    source.buffer = buffer; source.loop = repeat;
    source.connect(panner); panner.pan.value = pan; panner.connect(output);
    sources.add(source);
    source.onended = () => {
      source.disconnect(); panner.disconnect(); sources.delete(source);
      if (!repeat && !stopped) play(shot(ctx, range), range(-.8, .8), range(.3, 3.5), false);
      if (!sources.size) output.disconnect();
    };
    source.start(ctx.currentTime + delay);
  }
  play(murmur(ctx, range, 4.7), -.58, 0, true);
  play(murmur(ctx, range, 6.1), .58, 0, true);
  play(shot(ctx, range), range(-.8, .8), .45, false);
  output.gain.setTargetAtTime(.16, ctx.currentTime, .12);
  return () => {
    if (stopped) return;
    stopped = true;
    output.gain.setTargetAtTime(0, ctx.currentTime, .006);
    for (const source of sources) source.stop(ctx.currentTime + .045);
  };
}
