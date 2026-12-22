import { deviceView } from './moments.js';
import { createController } from '../src/app/controller.js';
import { CUE_BUILDS } from '../src/app/cues.js';
import { makeBall, rotate } from '../src/physics/index.js';

const $ = id => document.getElementById(id);
const rack = createController({ game:'eight', seed:9 }).snapshot();

// The close-up and the playable tables start from the same geometry. A lift
// or a lamp isolation belongs solely to the inspection above the game.
export function configure(controller, position) {
  const start = structuredClone(rack);
  start.cloth = $('fabric').value;
  start.pockets = $('mouth').value;
  const breaking = position === 'rack';
  if (!breaking) {
    start.match.brk = false;
    start.match.msg = 'Open table.';
    const x = position === 'edge' ? 1.118 : 1.27;
    const y = position === 'edge' ? 1.212 : .635;
    const cue = makeBall(0, x, y);
    cue.wx = 1;
    rotate(cue, Number($('turn').value) * Math.PI / 180);
    cue.wx = 0;
    const group = [cue, makeBall(4,x + .096,y + .015), makeBall(10,x + .058,y - .058)];
    start.balls = start.balls.map(b => group.find(item => item.id === b.id) || b);
  }
  const build = CUE_BUILDS[$('study-cue').value];
  controller.restore(start);
  controller.setCueSlot(0, build.slots[0], build.id);
  controller.setTip(0,0);
  controller.setAim(0);
  controller.setElevation(Number($('elevation').value));
  controller.setPower(breaking ? .85 : Number($('pull').value) / 100);
}

export function materialPlay() {
  const host = $('material-games'), menu = $('material-shot'), shoot = $('material-fire');
  const replay = $('material-replay'), status = $('material-status');
  let screen = innerWidth <= 720 ? 'phone' : 'both', active = false, timer;
  let dispose = [], players = [];
  function update() {
    const ready = players.length === (screen === 'both' ? 2 : 1);
    const playing = players.some(p => p.replay.state().active);
    const moving = players.some(p => p.model().mode === 'run');
    shoot.disabled = !ready || moving || playing;
    replay.disabled = shoot.disabled || !players.every(p => p.replay.count());
    const note = !ready ? 'Preparing the table…' : playing ? 'Replaying at half speed.' : moving ? 'Shot in progress.' :
      [players[0].model().cloth.name, $('ball-set').selectedOptions[0].text, players[0].model().cueBuild.name].join(' · ');
    if (status.textContent !== note) status.textContent = note;
  }
  function render() {
    clearInterval(timer);
    dispose.forEach(stop => stop());
    dispose = [];
    players = [];
    host.dataset.layout = screen;
    for (const b of $('material-devices').children) b.ariaPressed = String(b.dataset.screen === screen);
    for (const phone of [false,true]) {
      if (screen !== 'both' && phone !== (screen === 'phone')) continue;
      const recipe = {
        id:menu.value, label:menu.selectedOptions[0].text, specimen:true, placeholder:!active,
        unlocked:true, target:'#table',
        run({p,change}) {
          for (const [game,study] of [['set','ball-set'],['cloth','fabric'],['pockets','mouth'],['metal','castings'],['railfin','rails']]) {
            change('#' + game, $(study).value);
          }
          configure(p.controller,menu.value);
        }
      };
      dispose.push(deviceView(recipe, phone, host, (_,doc,table) => {
        players.push(doc.defaultView.__pool);
        update();
        const focus = menu.value === 'rack' ? 8 : 0;
        return table.querySelector('.ball[data-id="' + focus + '"]');
      }));
    }
    update();
    if (active) timer = setInterval(update, 250);
  }
  for (const b of $('material-devices').children) b.onclick = () => {
    if (b.dataset.screen !== screen) { screen = b.dataset.screen; render(); }
  };
  menu.onchange = $('material-reset').onclick = render;
  shoot.onclick = () => {
    for (const p of players) {
      p.ai.setLevel(null);
      configure(p.controller,menu.value);
      p.controller.fire();
    }
    update();
  };
  replay.onclick = () => {
    for (const p of players) p.replay.play(undefined,.5);
    update();
  };
  render();
  new IntersectionObserver(([entry]) => {
    if (active === entry.isIntersecting) return;
    active = entry.isIntersecting;
    render();
  }, {rootMargin:'240px'}).observe($('material-play'));
  return render;
}
