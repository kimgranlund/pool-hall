import { deviceView } from './moments.js';
import { SHOT_KEYS } from '../src/input/bindings.js';
import { DRAG_PX, FINE, QUICK_STEPS, REPLAY_SCRUB, STEP, TAP_MS, TAP_PX, isMac, wrap } from '../src/input/gestures.js';
import { MIN_PULL } from '../src/app/controller.js';

const $ = id => document.getElementById('interaction-' + id);
const degrees = angle => angle * 180 / Math.PI;
const format = (n, unit) => Number(n.toFixed(3)) + unit;
const caps = { arrowleft:'←', arrowright:'→', ' ':'Space' };
const controls = [
  ['Aim', degrees(STEP.aim), '°', m => degrees(wrap(m.stroke.phi)), 'aimLeft', 'aimRight'],
  ['Tip across', STEP.tip, ' R', m => m.stroke.a, 'tipLeft', 'tipRight'],
  ['Tip height', STEP.tip, ' R', m => m.stroke.b, 'tipDown', 'tipUp'],
  ['Cue angle', STEP.elevation, '°', (_, c) => c.elevation(), 'angleDown', 'angleUp'],
  ['Power', STEP.power * 100, '%', (_, c) => c.power().fraction * 100, 'powerDown', 'powerUp']
];

export function interactionDesign() {
  $('drag').textContent = DRAG_PX + ' px with a mouse or ' + TAP_PX + ' px with a finger';
  $('tap').textContent = 'less than ' + TAP_PX + ' px in under ' + TAP_MS + ' ms';
  $('mod').textContent = isMac(navigator) ? 'Cmd' : 'Ctrl';
  $('draw').textContent = QUICK_STEPS.map(n => format(n,' R')).join(' to ');
  $('seek').textContent = REPLAY_SCRUB + ' s';

  let phone = innerWidth < 721, active = false, game, dispose;
  const fine = $('fine'), keys = $('keys'), shoot = $('shoot');
  // Route one press through the game's keyboard handler. Leave code unset so a
  // demo press can't teach the game a different physical keyboard layout.
  function wireKey(button, action) {
    const [key] = [...SHOT_KEYS].find(([,bound]) => action === bound);
    const cap = caps[key] || key.toUpperCase();
    button.textContent = action === 'shoot' ? cap + ' · Shoot' : cap;
    button.dataset.action = action;
    if (action !== 'shoot') button.setAttribute('aria-label', cap + ' · ' + action.replace(/[A-Z]/, c => ' ' + c.toLowerCase()));
    button.onclick = () => {
      const win = game.defaultView;
      for (const type of ['keydown', 'keyup']) {
        win.dispatchEvent(new win.KeyboardEvent(type, {
          key, shiftKey:type === 'keydown' && fine.ariaPressed === 'true', cancelable:true
        }));
      }
      read();
    };
  }
  wireKey(shoot, 'shoot');
  const rows = controls.map(([label, step, unit, value, ...actions]) => {
    const row = document.createElement('div'), title = document.createElement('div');
    const size = document.createElement('span'), output = document.createElement('output');
    output.setAttribute('aria-label', label);
    title.append(label, size);
    row.append(title, output);
    for (const action of actions) {
      const button = document.createElement('button');
      wireKey(button,action);
      row.append(button);
    }
    $('steps').append(row);
    return { step, unit, value, size, output };
  });
  function setFine(on) {
    fine.ariaPressed = String(on);
    for (const row of rows) row.size.textContent = format(row.step * (on ? FINE : 1),row.unit) + ' per key';
  }
  fine.onclick = () => setFine(fine.ariaPressed !== 'true');

  function read() {
    if (!game) return;
    const pool = game.defaultView.__pool, m = pool.model();
    const status = game.querySelector('dialog[open]') ? 'Dialog open' :
      pool.replay.state().active ? 'Replay' : m.match.choice ? 'Choose an option' : null;
    const state = status || { aim:'Aiming', pull:'Loading power', run:'Balls in play',
      adjust:'Adjusting', place:'Placing cue ball' }[m.mode];
    if ($('mode').textContent !== state) {
      $('mode').textContent = state;
      keys.disabled = !!status || m.mode !== 'aim';
    }
    if (shoot.disabled !== (m.stroke.pull <= MIN_PULL)) shoot.disabled = m.stroke.pull <= MIN_PULL;
    for (const { value, unit, output } of rows) {
      const text = format(value(m, pool.controller), unit);
      if (output.value !== text) output.value = text;
    }
  }

  function render() {
    dispose?.();
    game = null;
    keys.disabled = true;
    setFine(false);
    $('mode').textContent = 'Preparing table…';
    for (const row of rows) row.output.value = '—';
    const layout = phone ? 'phone' : 'desktop';
    $('demo').dataset.view = layout;
    for (const button of $('devices').children) button.ariaPressed = String(button.dataset.view === layout);
    const example = {
      id:'interaction', label:'Practise a stroke', target:'#table', specimen:true, placeholder:!active,
      run({ p }) { p.controller.setPower(.5); }
    };
    dispose = deviceView(example, phone, $('game'), (_, doc, table) => {
      game = doc;
      read();
      // The frame owns the timer, including its teardown when it leaves the page.
      doc.defaultView.setInterval(read, 100);
      return table;
    });
  }
  for (const button of $('devices').children) button.onclick = () => {
    if (button.ariaPressed === 'true') return;
    phone = button.dataset.view === 'phone';
    render();
  };
  $('reset').onclick = render;
  render();
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting === active) return;
    active = entry.isIntersecting;
    render();
  }, { rootMargin:'300px' }).observe($('demo'));
}
