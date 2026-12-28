import { gameStyles } from './style-sources.js';
import { createController } from '../src/app/controller.js';
import { cuesFor, cueParts, CUE_BUILDS } from '../src/app/cues.js';
import { CLOTHS, makeBall, rotate } from '../src/physics/index.js';
import { AMB, B, Mapping, SETS, keyLight, lamps } from '../src/view/scene.js';
import { buildStatic } from '../src/view/table.js';
import { makeBallView, renderBall } from '../src/view/balls.js';
import { createLightPass, plainCue } from '../src/view/light.js';
import { buildOverlay, buildCue, renderOverlay, paintEquipment } from '../src/view/overlay.js';
import { configure, materialPlay } from './material-play.js';

const $ = id => document.getElementById(id);
const num = id => Number($(id).value);

function controls(game, css, lights) {
  for (const [key, selector] of Object.entries({
    'ball-set':'#set', rails:'#railfin', castings:'#metal', mouth:'#pockets', fabric:'#cloth'
  })) {
    for (const option of game.querySelector(selector).options) $(key).add(option.cloneNode(true));
  }
  for (let i = 0; i <= 15; i++) $('ball-id').add(new Option(i ? 'Ball ' + i : 'Cue ball', i));
  for (const [slot,label] of [['game','Playing cues'],['break','Break cues'],['jump','Jump cues']]) {
    const group = document.createElement('optgroup');
    group.label = label;
    for (const cue of cuesFor(slot)) group.append(new Option(cue.name,cue.id));
    $('study-cue').append(group);
  }
  for (const cloth of Object.values(CLOTHS)) {
    const row = $('friction').insertRow();
    for (const v of [cloth.name, cloth.muS.toFixed(2), cloth.muR.toFixed(3)]) row.insertCell().textContent = v;
  }
  const [left, centre, right] = lights;
  $('lamp-settings').textContent = `Three lamps hang ${centre.H} m above the cloth, ${centre.x-left.x} m apart. Relative strengths from head to foot are ${left.I}, ${centre.I} and ${right.I}. Ambient light contributes ${AMB}.`;
  // Keep shorthands intact. CSSOM exposes blank background longhands
  // when a var() makes the shorthand depend on computed values.
  const declarations = new Map();
  for (const rule of css.cssRules) {
    if (!/^\.(table(?![\w-])|cloth\b|rail\b|casting|hole|cushion|sight|lightmap|lgroup|casts|bshadow|lightpass|cue\b|cueshadow|glb|num\b|shd|spc)|^\[data-(metal|rail)/.test(rule.selectorText)) continue;
    const text = rule.style.cssText.replace(/; (?=[\w-]+: )/g, ';\n  ');
    const key = rule.selectorText;
    const source = key + ' {\n  ' + text + '\n}';
    declarations.set(key, declarations.has(key) ? declarations.get(key) + '\n' + source : source);
  }
  for (const [key,source] of declarations) $('layer').add(new Option(key,source,false,key === '.cloth'));
  $('layer').onchange = () => { $('declarations').textContent = $('layer').value; };
  $('layer').onchange();
}

export async function buildMaterials(game) {
  const css = await gameStyles(game);
  const host = $('study'), shadow = host.attachShadow({mode:'open'});
  shadow.adoptedStyleSheets = [css];
  const table = document.createElement('div'), layers = document.createElement('style');
  table.className = 'table';
  shadow.append(table, layers);
  const controller = createController({game:'eight',seed:9});
  const { params:P } = controller.model(), fixture = lamps(P);
  controls(game, css, fixture);
  const refreshGame = materialPlay();
  const pass = createLightPass();
  let view = 'cloth', M, lights, specimens, overlay, bar;

  function position() {
    if (view === 'light') return $('light-position').value;
    if (view === 'cloth') return $('cloth-position').value;
    if (view === 'cue' && CUE_BUILDS[$('study-cue').value].slots.includes('break')) return 'rack';
    return 'centre';
  }
  function assemble() {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width) return;
    const pos = position();
    configure(controller,pos);
    const m = controller.model(), cue = m.balls.find(b => b.id === 0);
    const isolate = view === 'light' && $('light-source').value !== 'all';
    lights = isolate ? [fixture[num('light-source')]] : fixture;
    const showCue = view === 'cue' || (['cloth','light'].includes(view) && ['centre','edge'].includes(pos));
    // Reproject a region in metres at the available pixel density. Keep the
    // actual shadow receivers and cloth coordinates even in the tight crops.
    const detail = $('cue-detail').value;
    const region = view === 'cue' ? [2.12, .38] :
      view === 'ball' ? [.22,.16] : view === 'pocket' ? [.31,.29] :
      pos === 'rack' ? [.45,.35] : pos === 'edge' ? [.34,.225] : [.3,.176];
    const k = view === 'cue' && detail !== 'full' ? Math.min(1900, width / (detail === 'tip' ? .24 : .58)) :
      Math.min(1900, width / region[0], height / region[1]);
    M = new Mapping(P, k);
    table.replaceChildren();
    table.style.cssText = `width:${(P.L+2*B)*k}px;height:${(P.W+2*B)*k}px;--r:${M.r}px;--b:${B*k}px`;
    const { casts } = buildStatic(table, M, m.table, lights);
    let x = cue.x, y = cue.y, balls = [];
    if (view === 'ball') {
      const selected = num('ball-id');
      const others = [0,1,4,8,6].filter(id => id !== selected);
      const ids = width < 540 ? [selected] : width < 880 ? [others[0],selected,others[1]] :
        [others[0],others[1],selected,others[2],others[3]];
      balls = ids.map((id,i) => makeBall(id,x + (i-Math.floor(ids.length/2))*width/(ids.length*k),y));
    } else if (view === 'cue') {
      x = P.L / 2 + .8;
      balls = [makeBall(0,x,y)];
    } else if (view !== 'pocket') {
      if (pos === 'rack') {
        x = P.L * .75 + .098;
        balls = m.balls.filter(b => b.id !== 0);
      } else if (pos === 'spot') {
        x = P.L * .75;
        balls = [makeBall(1,x - .087,y + .022),makeBall(8,x + .08,y - .015)];
      } else {
        x += pos === 'edge' ? .022 : -.021;
        y += pos === 'edge' ? .006 : -.0215;
        balls = m.balls.filter(b => [0,4,10].includes(b.id));
      }
    }
    const side = $('pocket-kind').value === 'side';
    table.style.left = (view === 'pocket' && !side ? 0 : width/2 - M.X(view === 'pocket' ? P.L/2 : x)) + 'px';
    table.style.top = (view === 'pocket' ? 0 : height/2 - M.Y(y)) + 'px';
    table.classList.toggle('nospots', $('ball-set').value === 'traditional');
    overlay = showCue ? buildOverlay(table,M,m) : null;
    specimens = balls.map(ball => {
      const v = makeBallView(ball.id,M,SETS[$('ball-set').value],pass ? null : casts);
      table.append(v.ball);
      return {v,ball};
    });
    table.toggleAttribute('data-plain',!pass);
    if (pass) { table.append(pass.canvas); pass.fit(M,m.table,keyLight(P)); }
    if (overlay) buildCue(overlay,table);
    bar = null;
    if (overlay && !pass) {
      bar = document.createElement('div'); bar.className = 'cueshadow'; casts.append(bar);
    }
    paint();
  }

  function paint() {
    if (!M) return;
    table.dataset.rail = $('rails').value;
    table.dataset.metal = $('castings').value;
    const hide = [];
    if (!$('lit').checked) hide.push('.lightmap');
    if (!$('shadows').checked) hide.push('.lightpass','.bshadow','.cueshadow');
    if (!$('finish').checked) hide.push('.shd','.spc');
    layers.textContent = hide.length ? hide.join(',') + '{display:none!important}' : '';
    for (const [id,output,unit] of [['turn','turn','°'],['lift','lift',' mm'],['elevation','angle','°'],['pull','power','%']])
      $(output+'-value').value = num(id) + unit;
    controller.setElevation(num('elevation'));
    controller.setPower(num('pull') / 100);
    const m = controller.model();
    if (!overlay) paintEquipment(table,m);
    for (const {v,ball} of specimens) {
      if (view === 'ball' && ball.id === num('ball-id')) {
        ball.z = num('lift') / 1000;
        ball.Q = [1,0,0,0,1,0,0,0,1];
        ball.wx = 1;
        rotate(ball,num('turn')*Math.PI/180);
        ball.wx = 0;
      }
      renderBall(v,ball,M,m.table,lights,0,true);
    }
    if (overlay) renderOverlay(overlay,M,{...m,balls:specimens.map(s=>s.ball)},{guide:false});
    const cue = overlay?.cueLine ?? null;
    pass?.draw({ balls:specimens.map(s=>s.ball), cue });
    if (bar) plainCue(bar,M,keyLight(P),cue);
    const note = $('measurement');
    if (view === 'cue') {
      const length = parseFloat(overlay.cueEl.style.width) / M.k;
      const tip = specimens[0].ball.x + m.tip[0] - .006 - m.stroke.pull/2;
      const focus = {full:specimens[0].ball.x - .85,tip:tip - .043,joint:tip - length*.59}[$('cue-detail').value];
      table.style.left = host.clientWidth/2 - M.X(focus) + 'px';
      note.textContent = `${m.cueBuild.name} · ${cueParts(m.cueBuild)} · ${length.toFixed(3)} m projected`;
    } else if (view === 'ball') {
      const { ball } = specimens.find(s => s.ball.id === num('ball-id')), light = keyLight(P), zc = P.R + ball.z;
      const away = Math.hypot(ball.x - light.x, ball.y - light.y) * zc / (light.H - zc);
      note.textContent = `Centre ball · Radius ${(P.R*1000).toFixed(3)} mm · ${M.r.toFixed(1)} px in this view · Shadow ${(away*1000).toFixed(1)} mm from the ball’s centre`;
    } else if (view === 'light') {
      note.textContent = `Ambient ${AMB} · Lamp intensity ${lights.map(l=>l.I).join(' / ')} · One light casts every shadow`;
    } else if (view === 'pocket') {
      const kind = $('pocket-kind').value;
      const p = m.table.pockets.find(p => p.kind === kind);
      note.textContent = `Mouth ${m.table.cfg[kind]}″ · Shelf ${(p.shelf*1000).toFixed(1)} mm · Slate radius ${(p.r*1000).toFixed(1)} mm`;
    } else {
      const cloth = CLOTHS[$('fabric').value];
      note.textContent = `${cloth.name} · Sliding μ ${cloth.muS.toFixed(2)} · Rolling μ ${cloth.muR.toFixed(3)} · ${m.params.cloth === 'worn' ? 'Scuffed break lane and foot spot' : 'Directional weave'}`;
    }
  }

  for (const b of $('views').children) b.onclick = () => {
    view = b.dataset.view;
    for (const btn of $('views').children) {
      btn.ariaPressed = String(btn === b);
      $(btn.dataset.view + '-tools').hidden = btn !== b;
    }
    for (const id of ['shadows','finish']) $(id).parentElement.hidden = view === 'pocket';
    host.setAttribute('aria-label', b.textContent + ' · magnified game renderer');
    assemble();
  };
  for (const el of document.querySelectorAll('#table .adjust :is(input,select), #layers input')) {
    el.oninput = () => {
      if (el.id === 'study-cue') {
        const slot = CUE_BUILDS[el.value].slots[0];
        $('elevation').value = slot === 'jump' ? 35 : 0;
        $('material-shot').value = slot === 'break' ? 'rack' : 'centre';
      }
      if (el.type === 'select-one') assemble();
      else paint();
    };
    if (el.type !== 'checkbox' && el.id !== 'pocket-kind') el.onchange = refreshGame;
  }
  $('study-reset').onclick = () => {
    for (const el of document.querySelectorAll('#table select,#material-shot')) el.selectedIndex = 0;
    for (const el of document.querySelectorAll('#table input')) {
      if (el.type === 'checkbox') el.checked = true;
      else el.value = el.defaultValue;
    }
    assemble();
    refreshGame();
  };
  new ResizeObserver(assemble).observe(host);
}
