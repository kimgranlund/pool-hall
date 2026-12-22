// Observe the game's own frame, sound events, settled log and replay. No second simulation.
import { createController } from '../src/app/controller.js';
import { RECIPES, pulseLength } from '../src/audio/voices.js';

const $ = id => document.getElementById(id);
export const names = { strike: 'Cue strike', miscue: 'Miscue', ball: 'Ball contact', cushion: 'Cushion',
  jaw: 'Pocket jaw', pocket: 'Pocket', off: 'Off the table', land: 'Landing' };
const ball = id => id === 0 ? 'cue ball' : String(id);
const eventName = e => names[e.kind] + ' · ' + e.ids.map(ball).join(' + ');
const seconds = t => t.toFixed(3) + ' s';
const write = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
const setup = createController({ game: 'nine', seed: 9 }).snapshot();

export function watchShot(frame) {
  const win = frame.contentWindow, doc = win.document, pool = win.__pool;
  const c = pool.controller, replay = pool.replay;
  function showTable() {
    const box = frame.getBoundingClientRect();
    if (box.top < 80 || box.bottom > innerHeight) frame.scrollIntoView({ block: 'start' });
  }
  let events = [], result, elapsed = 0, running = false, loading = null, logNumber = 0;
  let lastSound, wasReplaying = false;
  function clear() {
    result = null;
    events = [];
    elapsed = 0;
    $('contacts').replaceChildren();
    $('levels').replaceChildren();
    $('clock').textContent = seconds(0);
    $('cursor').style.left = '0%';
    $('recording').hidden = true;
    write('verdict', 'The referee waits for the balls to stop.');
    write('contact', 'No contact yet');
    $('stop').disabled = true;
    write('listen', 'The event list works with sound off.');
  }
  clear();
  const busy = state => {
    if ($('play').disabled === state) return;
    $('play').disabled = state;
    $('preset').disabled = state;
  };
  function showAudio() {
    const a = pool.audio.state();
    if ($('audio').getAttribute('aria-pressed') !== String(a.enabled)) $('audio').setAttribute('aria-pressed', String(a.enabled));
    write('audio', a.enabled ? 'Sound on' : 'Sound off');
  }
  $('audio').disabled = false;
  $('audio').onclick = () => {
    // The same key path opens the audio context and updates the Settings switch.
    win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'm', code: 'KeyM' }));
    win.dispatchEvent(new win.KeyboardEvent('keyup', { key: 'm', code: 'KeyM' }));
    showAudio();
  };
  function cueUp() {
    const scratch = $('preset').value === 'scratch';
    if (c.model().mode === 'run') return;
    doc.querySelector('#settings').close();
    pool.onboarding.view.show(null);
    replay.stop();
    pool.ai.setLevel(null);
    c.restore(setup);
    c.setTip(0, 0);
    c.setElevation(0);
    c.setAim(scratch ? .004 : .015);
    c.setPower(0);
    const speed = doc.querySelector('#speed');
    speed.value = '1';
    speed.dispatchEvent(new win.Event('change'));
    clear();
    busy(true);
    loading = { start: win.performance.now(), power: scratch ? .80 : .68 };
    frame.inert = true;
    showTable();
  }
  $('play').onclick = cueUp;
  $('again').onclick = () => {
    const r = replay.state();
    if (!r.active) replay.play(undefined, Number($('rate').value));
    else if (r.paused) replay.resume();
    else replay.pause();
    if (!r.active || r.paused) showTable();
  };
  $('stop').onclick = () => replay.stop();
  $('rate').onchange = () => replay.setRate(Number($('rate').value));
  function seek(t, reveal = true) {
    if (!replay.state().active) replay.play(undefined, Number($('rate').value));
    replay.pause();
    replay.seek(t / replay.state().duration);
    if (reveal) showTable();
  }
  $('position').oninput = e => seek(Number(e.target.value), false);
  function finish(entry) {
    result = entry;
    write('aim-readout', entry.aimDeg.toFixed(2) + '°');
    elapsed = Math.max(elapsed, .001);
    write('verdict', entry.msg);
    write('summary', `First ball ${entry.first ?? '—'} · Potted ${entry.pots.join(', ') || 'none'} · ${seconds(elapsed)}`);
    $('position').max = elapsed;
    $('position').value = elapsed;
    $('recording').hidden = false;
    $('contacts').replaceChildren();
    $('levels').replaceChildren();
    events.sort((a, b) => a.t - b.t);
    for (const event of events) {
      const mark = document.createElement('i');
      mark.style.left = Math.min(100, event.t / elapsed * 100) + '%';
      mark.style.height = Math.min(100, 8 + event.speed * 12) + '%';
      mark.title = seconds(event.t) + ' · ' + eventName(event);
      $('levels').append(mark);
      const button = document.createElement('button');
      const pulse = (pulseLength(RECIPES[event.kind], event.speed) * 1000).toFixed(2);
      for (const label of [seconds(event.t), eventName(event), event.speed.toFixed(2) + ' m/s', pulse + ' ms']) {
        const span = document.createElement('span');
        span.textContent = label;
        button.append(span);
      }
      button.onclick = () => seek(event.t);
      button.dataset.kind = event.kind;
      $('contacts').append(button);
    }
    write('event-count', events.length + ' sound events');
    const first = events.find(e => e.kind === 'ball');
    $('impact').disabled = !first;
    $('impact').onclick = () => seek(first.t);
    $('ride').onclick = () => {
      replay.play(undefined, .25);
      replay.seek(Math.max(0, first.t - .10) / replay.state().duration);
      showTable();
    };
    $('ride').disabled = !first;
  }

  function tick(time) {
    if (win.document !== doc) return;
    const m = pool.model(), r = replay.state(), entry = pool.log.shots().at(-1);
    if (loading) {
      const fraction = Math.max(0, Math.min(1, (time - loading.start - 500) / 750));
      c.setPower(loading.power * fraction);
      if (fraction === 1) {
        loading = null;
        frame.inert = false;
        c.fire();
      }
    }
    if (m.mode === 'run' && !running) {
      clear();
      running = true;
      write('speed-readout', m.lastStrike.V.toFixed(2) + ' m/s');
    }
    if (running && m.sounds !== lastSound) {
      lastSound = m.sounds;
      elapsed = m.sounds.playhead;
      events.push(...m.sounds.events);
      const hit = events.find(e => e.kind === 'ball');
      if (hit) write('contact', eventName(hit) + ' · ' + seconds(hit.t));
    }
    if (entry && entry.n !== logNumber && m.mode !== 'run') {
      logNumber = entry.n;
      finish(entry);
      wasReplaying = true;
      running = false;
    }
    if (m.mode === 'run' || loading || r.active || wasReplaying || !result) {
      const t = r.active ? r.t : elapsed;
      const current = events.findLast(e => e.t <= t);
      let phase = 'Aim';
      if (loading && c.pull() > 0) phase = 'Load power';
      if (running) phase = current ? names[current.kind] : 'Strike';
      if (result) phase = 'Referee';
      if (r.active) phase = r.paused ? 'Paused' : 'Replay';
      write('phase', phase);
      write('clock', seconds(t));
      if (current && !r.active) write('listen', eventName(current) + ' · ' + current.speed.toFixed(2) + ' m/s');
      if (r.active && current) write('listen', seconds(current.t) + ' · ' + eventName(current));
      if (result) {
        $('cursor').style.left = Math.min(100, 100 * t / elapsed) + '%';
        $('position').value = t;
        if (r.active) $('rate').value = r.rate;
        write('again', !r.active ? 'Replay' : r.paused ? 'Resume' : 'Pause');
        $('stop').disabled = !r.active;
      }
      wasReplaying = r.active;
    }
    if (!running && !r.active && !result) {
      const power = c.power();
      write('aim-readout', (m.stroke.phi * 180 / Math.PI).toFixed(2) + '°');
      write('speed-readout', Math.round(power.fraction * 100) + '% · ' + power.V.toFixed(2) + ' m/s');
    }
    busy(!!loading || running || m.mode !== 'aim');
    showAudio();
    win.requestAnimationFrame(tick);
  }
  win.requestAnimationFrame(tick);
}
