// The game generates both the individual contacts and the complete shot.
import { createController } from '../src/app/controller.js';
import { createAudio, KNOCK, MAX_VOICES } from '../src/audio/index.js';
import { RECIPES, pulseLength, contact, contactSeed, voiceOf } from '../src/audio/voices.js';
import { BED_HEIGHT, FALL, silence } from '../src/app/sound.js';
import { icons, drawIcon } from '../src/view/icons.js';
import { names } from './shot.js';

const $ = id => document.getElementById('sound-' + id);
const extra = { slide: 'Sliding', roll: 'Rolling', empty: 'Empty pocket', occupied: 'Occupied pocket' };

// A fixed stop-shot drill keeps the hit reproducible without loading the player's profile.
function pot() {
  const game = createController({game: 'nine', seed: 5});
  game.newGame('drill', 0, {drill: 'stop'});
  const [cue, ball] = game.model().balls;
  game.setAim(Math.atan2(ball.y - cue.y, ball.x - cue.x));
  game.setPower(.6);
  game.fire();
  return game;
}

// Draw dry peak ranges per pixel. Thin transients disappear if we skip samples.
function trace(canvas, key, speed, rate, narrow, seed = 0) {
  const samples = contact(key, speed, rate, seed);
  const length = Math.round(rate * .22);
  const peak = samples.reduce((n, v) => Math.max(n, Math.abs(v)), 0);
  canvas.width = narrow ? 240 : 640;
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = getComputedStyle(canvas).color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  const y = v => canvas.height * (.5 - .48 * v / peak);
  let i = 0;
  for (let x = 0; x < canvas.width; x++) {
    let low = 0, high = 0;
    while (i < (x + 1) * length / canvas.width && i < samples.length) {
      low = Math.min(low, samples[i]); high = Math.max(high, samples[i]); i++;
    }
    ctx.moveTo(x, y(high)-1);
    ctx.lineTo(x, y(low)+1);
  }
  ctx.stroke();
}

export function soundDesign() {
  const volume = $('volume'), speed = $('speed'), pan = $('pan');
  // A free fall from rest has an impact speed twice its mean speed.
  const velocity = key => key === 'off' ? 2 * BED_HEIGHT / FALL : speed.valueAsNumber;
  const audio = createAudio({volume: volume.valueAsNumber / 100});
  $('knock').textContent = KNOCK * 1000 + ' ms';
  $('limit').textContent = MAX_VOICES;

  for (const [key, name] of Object.entries(names)) {
    const button = document.createElement('button');
    button.dataset.listen = key;
    button.setAttribute('aria-label', 'Play ' + name);
    const title = document.createElement('b');
    title.textContent = name;
    title.append(drawIcon(icons.replay));
    const canvas = document.createElement('canvas');
    canvas.height = 144;
    canvas.setAttribute('aria-hidden', 'true');
    const info = document.createElement('span');
    info.id = 'sound-info-' + key;
    button.setAttribute('aria-describedby', info.id);
    button.append(title, canvas, info);
    $('contacts').append(button);
  }

  const compact = matchMedia('(max-width: 540px)');
  speed.oninput = () => {
    $('speed-value').value = speed.valueAsNumber.toFixed(1) + ' m/s';
    for (const button of $('contacts').children) {
      const key = button.dataset.listen;
      const v = velocity(key);
      trace(button.querySelector('canvas'), key, v, audio.state().rate || 44100, compact.matches);
      const ms = pulseLength(RECIPES[key], v) * 1000;
      button.querySelector('span').textContent = ms.toFixed(2) + ' ms pulse · ' + Math.round(voiceOf(key, v).bursts[0].f) + ' Hz band';
    }
  };
  volume.oninput = () => {
    $('volume-value').value = volume.value + '%';
    audio.setVolume(volume.valueAsNumber / 100);
  };
  compact.addEventListener('change', speed.oninput);
  speed.oninput();
  volume.oninput();

  const room = $('room'), playRoom = room.textContent, shot = $('pot'), playShot = shot.textContent;
  let pending, timer, active, trial = 0;
  function stop() {
    cancelAnimationFrame(pending);
    clearTimeout(timer);
    active?.classList.remove('sounding');
    if (active === room) {
      audio.setRoom(false);
      room.textContent = playRoom;
      $('status').textContent = 'Pool hall ambience stopped.';
    }
    if (active === shot) shot.textContent = playShot;
    active = null;
    audio.hush();
  }
  function finish() {
    stop();
    // Allow the room or roll to fade before suspending the mixer.
    timer = setTimeout(() => audio.setHidden(true), 200);
  }
  function preview(button) {
    if ((button === room || button === shot) && active === button) return finish();
    stop();
    active = button;
    const key = button.dataset.listen;
    const motion = key === 'roll' || key === 'slide';
    const kind = key === 'occupied' || key === 'empty' ? 'pocket' : key;
    const v = velocity(kind);
    const frame = silence();
    // Vary the pair between auditions, as on the table. Keep the empty and
    // occupied pocket examples identical up to the extra knock.
    const ball = button.parentElement === $('contacts') ? trial++ % 15 : 0;
    if (button === shot) {
      shot.textContent = 'Stop shot';
    } else if (button === room) {
      room.textContent = 'Stop room';
    } else if (motion) {
      frame.rolling.push({x: Number(pan.value), y: .5, speed: v});
      frame.sliding = key === 'slide';
    } else {
      frame.events.push({kind, speed: v, t: 0, x: Number(pan.value), y: .5, ids: [ball], depth: key === 'occupied' ? 1 : 0});
    }
    // The first gesture can return before the browser starts the audio clock.
    if (audio.state().hidden) audio.setHidden(false);
    const first = !audio.state().unlocked;
    audio.unlock();
    if (first && audio.state().rate !== 44100) speed.oninput();
    if (button.parentElement === $('contacts')) {
      trace(button.querySelector('canvas'), key, v, audio.state().rate || 44100, compact.matches, contactSeed(frame.events[0]));
    }
    const start = performance.now();
    function play() {
      const { running, unlocked, volume } = audio.state();
      if (!running) {
        if (unlocked && performance.now() - start < 1500) pending = requestAnimationFrame(play);
        else { stop(); $('status').textContent = 'Audio unavailable. Check browser permissions and try again.'; }
        return;
      }
      button.classList.add('sounding');
      if (button === room) {
        audio.setRoom(true);
        $('status').textContent = 'Pool hall ambience · 15 seconds' + (volume ? '' : ' · Muted');
        timer = setTimeout(finish, 15000);
        return;
      }
      if (button === shot) {
        const game = pot(), heard = [];
        let clock = performance.now();
        function tick() {
          const now = performance.now();
          game.tick((now - clock) / 1000);
          clock = now;
          const { sounds, mode } = game.model();
          audio.play(sounds);
          for (const event of sounds.events) heard.push(names[event.kind]);
          if (sounds.events.length) $('status').textContent = heard.join(' → ') + (volume ? '' : ' · Muted');
          if (mode === 'run') pending = requestAnimationFrame(tick);
          else timer = setTimeout(finish, 500);
        }
        pending = requestAnimationFrame(tick);
        return;
      }
      audio.play(frame);
      $('status').textContent = (names[key] || extra[key]) + ' · ' + v.toFixed(1) + ' m/s · ' +
        (motion ? '1 second' : pan.selectedOptions[0].text) + (volume ? '' : ' · Muted');
      timer = setTimeout(finish, motion ? 1000 : 700);
    }
    play();
  }
  for (const button of document.querySelectorAll('#sound [data-listen]')) button.onclick = () => preview(button);
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && active) finish();
  }).observe(document.getElementById('sound'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stop(); audio.setHidden(true); }
  });
}
