import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { auditSheet } from '../design-system/css-audit.js';
import { band, conventions, gameFile, guideFiles, inventory, scope } from '../design-system/css-inventory.js';
import { sharedFiles } from '../design-system/style-sources.js';
import { ownership } from '../design-system/css-ownership.js';
import { componentIndex, components } from '../design-system/component-library.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const html = read('index.html');
const game = read(gameFile);
const shared = sharedFiles(read('styles/shared.css'));
const audit = inventory([...shared.map(file => [file,read(file)]), [gameFile,game],
  ...guideFiles.map(f => [f,read('design-system/'+f)])]);

// A global reset may exclude one or several shared controls in a single :not().
const withoutExclusions = selector => selector.replaceAll(/:not\(\.ui-[\w-]+(?:,\s*\.ui-[\w-]+)*\)/g,'');

test('The game and every guide page load shared foundations before local rules', () => {
  const files = readdirSync(new URL('../styles/', import.meta.url), {recursive:true})
    .filter(f => f.endsWith('.css') && f !== 'shared.css').map(f => 'styles/' + f);
  assert.deepEqual([...shared,gameFile].sort(), files.sort(), 'Cover every game and shared sheet once');
  assert.equal(shared[0], 'styles/layers.css');
  const pages = readdirSync(new URL('../design-system/', import.meta.url)).filter(f => f.endsWith('.html'));
  for (const file of ['index.html', ...pages.map(name => 'design-system/' + name)]) {
    const html = read(file);
    if (file !== 'index.html' && !html.includes('data-page=')) continue;
    const links = Array.from(html.matchAll(/<link\s+[^>]*rel="stylesheet"[^>]*>/g),
      match => match[0].match(/href="([^"]+)"/)[1]).filter(href => !href.startsWith('https:'));
    const path = file === 'index.html' ? 'styles/shared.css' : '../styles/shared.css';
    assert.equal(links[0],path,file);
    assert.equal(links.filter(href => href === path).length,1,file);
    if (file === 'index.html') assert.deepEqual(links,[path,gameFile]);
    else assert.ok(!links.some(link => link.endsWith(gameFile)),file);
  }
});

test('Switch has a single source for the target, track and native states', () => {
  const rules = audit.rows.filter(row => row.file === 'styles/components/switch.css');
  for (const selector of ['.ui-switch','.ui-switch__input',':focus-visible',':disabled',':checked']) {
    assert.ok(rules.some(row => row.layer === 'components' && row.selector.includes(selector)), selector);
  }
  // Legacy focus defaults may exclude the shared input, but cannot paint it.
  const copies = audit.rows.filter(row => row.file !== 'styles/components/switch.css' &&
    /\.ui-switch|\.set input\[type=checkbox\]/.test(withoutExclusions(row.selector)));
  assert.deepEqual(copies.map(row => row.file + ' ' + row.selector),[]);
});

test('Select owns the field, native states and caret across all game examples', () => {
  const rules = audit.rows.filter(row => row.file === 'styles/components/select.css');
  for (const fragment of ['.ui-select__input','::after',':open',':focus-visible',':hover',':active',':disabled']) {
    assert.ok(rules.some(row => row.layer === 'components' && row.selector.includes(fragment)),fragment);
  }
  // Local layouts size the wrapper and the optional glass theme changes paint.
  // The standalone library and the game no longer supply their own picker rules.
  const copies = audit.rows.filter(r => /\.picker(?![\w-])/.test(r.selector) ||
    ([gameFile,'standalone-controls.css'].includes(r.file) &&
      /^(?:select\b|\.ui-select__input\b|\.ui-select:{1,2}|\.ui-field select\b)/.test(r.selector)));
  assert.deepEqual(copies.map(row => row.file + ' ' + row.selector),[]);

  const examples = components.flatMap(([,items]) => items
    .filter(([name]) => componentIndex.Select.includes(name)).map(([,selector]) => selector));
  const fields = [...html.matchAll(/<span\b[^>]*class="[^"]*\bui-select\b[^"]*"[^>]*>\s*(<select\b[^>]*>)/g)];
  assert.equal(fields.length,html.match(/<select\b/g).length,'All game selects use the shared wrapper');
  const targets = fields.map(([,tag]) => {
    assert.match(tag,/class="[^"]*\bui-select__input\b/,tag);
    return '#' + tag.match(/\bid="([^"]+)"/)[1];
  });
  assert.deepEqual(targets.sort(),examples.sort(),'Each game select has a live example');
});

test('Both Tabs layouts and all Settings tab states use shared rules', () => {
  const rules = audit.rows.filter(row => row.file === 'styles/components/tabs.css' && row.layer === 'components');
  for (const fragment of ['.ui-tabs__tab','data-variant=track','data-variant=chips','aria-selected=true',
    ':hover',':active',':focus-visible',':disabled']) {
    assert.ok(rules.some(row => row.selector.replaceAll(/["']/g,'').includes(fragment)),fragment);
  }
  // Settings can position the strip, but the buttons and their states belong to Tabs.
  const copies = audit.rows.filter(row => [gameFile,'standalone-controls.css'].includes(row.file) &&
    /\.settabs\s+(?:>\s*)?button|\.ui-track\[role=["']?tablist|^\.ui-tabs(?:\b|__tab)/.test(row.selector));
  assert.deepEqual(copies.map(row => row.file + ' ' + row.selector),[]);

  const list = html.match(/<div\b[^>]*role="tablist"[^>]*>/)?.[0] || '';
  assert.match(list,/class="[^"]*\bui-tabs\b/);
  assert.match(list,/data-variant="track"/);
  const tabs = html.match(/<button\b[^>]*role="tab"[^>]*>/g) || [];
  assert.equal(tabs.length,4);
  for (const tag of tabs) assert.match(tag,/class="[^"]*\bui-tabs__tab\b/,tag);

  const states = components.flatMap(([,items]) => items
    .filter(([name]) => componentIndex.Tabs.includes(name)).flatMap(([,,ids]) => ids.split(' ')));
  for (const id of ['settings-play','equipment','settings','settings-controls']) {
    assert.ok(states.includes(id),'Missing live tab example for ' + id);
  }
});

test('Opponent radios and replay speed buttons share the Segmented control styles', () => {
  const rules = audit.rows.filter(row => row.file === 'styles/components/segmented-control.css' &&
    row.layer === 'components');
  for (const fragment of ['.ui-segmented__item','.ui-segmented__input','data-variant=standard',
    'data-variant=borderless','data-variant=fit','data-variant=compact','data-variant=icons',':checked','aria-pressed=true',
    ':hover',':active',':focus-visible',':disabled']) {
    assert.ok(rules.some(row => row.selector.replaceAll(/["']/g,'').includes(fragment)),fragment);
  }
  // The replay layout may hide .rates. Neither host should draw the track or its items.
  const copies = audit.rows.filter(row => [gameFile,'standalone.css','standalone-controls.css'].includes(row.file) &&
    /\.ui-track\b|\.obseg\b|#replay \.rates\b|\.ui-segmented(?:\b|__)/.test(withoutExclusions(row.selector)));
  assert.deepEqual(copies.map(row => row.file + ' ' + row.selector),[]);

  const tracks = html.match(/<div\b[^>]*class="[^"]*\bui-segmented\b[^"]*"[^>]*>/g) || [];
  for (const [hook,variant] of [['obseg','borderless'],['rates','standard'],['proplays','fit']]) {
    const track = tracks.find(tag => tag.includes(hook));
    assert.ok(track?.includes('data-variant="' + variant + '"'),hook);
  }
  const labels = html.match(/<label\b[^>]*data-opp=[^>]*>/g) || [];
  const radios = html.match(/<input\b[^>]*name="opponent"[^>]*>/g) || [];
  const speeds = html.match(/<button\b[^>]*data-rate=[^>]*>/g) || [];
  assert.equal(labels.length,4);
  assert.equal(radios.length,labels.length);
  assert.equal(speeds.length,3);
  const plays = html.match(/<button\b[^>]*data-play=[^>]*>/g) || [];
  assert.equal(plays.length,4);
  for (const tag of [...labels,...speeds,...plays]) assert.match(tag,/class="[^"]*\bui-segmented__item\b/,tag);
  for (const tag of radios) {
    assert.match(tag,/class="[^"]*\bui-segmented__input\b/,tag);
    assert.match(tag,/type="radio"/,tag);
  }
  for (const tag of speeds) assert.match(tag,/aria-pressed="(true|false)"/,tag);
  const examples = components.flatMap(([,items]) => items
    .filter(([name]) => componentIndex['Segmented control'].includes(name)));
  for (const [label,id] of [['Opponent','setup'],['Speed segments','replay-seek-500']]) {
    assert.ok(examples.some(([name,,states]) => name === label && states.split(' ').includes(id)),label);
  }
});

test('Button shares sizes, variants and states while other controls keep their own buttons', () => {
  const rules = audit.rows.filter(row => row.file === 'styles/components/button.css' && row.layer === 'components');
  const selectors = rules.map(row => row.selector.replaceAll(/["']/g,''));
  for (const fragment of ['.ui-button','.with-icon','.ui-label','data-size=compact','data-size=short','::before',
    'data-variant=primary','data-variant=quiet','data-variant=icon','data-variant=outline',
    'data-variant=return','data-variant=overlay','data-variant=inverted',
    ':hover',':active',':focus-visible',':disabled','aria-pressed=true','aria-expanded=true']) {
    assert.ok(selectors.some(s => s.includes(fragment)),fragment);
  }

  // A host can position actions and adjust their spacing. Base faces and
  // interaction states must not reappear in either unlayered stylesheet.
  const copies = audit.rows.filter(row =>
    (row.file === 'standalone-controls.css' && /\.ui-button\b/.test(withoutExclusions(row.selector))) ||
    (row.file === gameFile && /^(?:(?:#obsetup|#obwelcome|\.endacts) \.primary|#choiceshow|#endshow)/.test(row.selector) &&
      row.declarations.some(d => /^(?:background|color|border)/.test(d.property))));
  assert.deepEqual(copies.map(row => row.file + ' ' + row.selector),[]);

  const buttons = html.match(/<button\b[^>]*>/g) || [];
  const variants = new Set();
  for (const tag of buttons) {
    const independent = /\b(?:data-game|data-rate|data-play)="|role="tab"/.test(tag);
    const classes = tag.match(/\bclass="([^"]*)"/)?.[1].split(/\s+/) || [];
    assert.equal(classes.includes('ui-button'),!independent,tag);
    if (!independent) {
      const variant = tag.match(/\bdata-variant="([^"]+)"/)?.[1];
      assert.ok(variant,tag);
      variants.add(variant);
    }
  }
  assert.deepEqual(variants,new Set(['primary','secondary','quiet','icon','return','overlay','inverted']));
});

test('All four game steppers share the same layouts and Button states as the library', () => {
  const file = 'styles/components/stepper.css';
  assert.ok(shared.indexOf(file) > shared.indexOf('styles/components/button.css'));
  const rules = audit.rows.filter(row => row.file === file && row.layer === 'components');
  for (const part of ['data-variant=value','data-variant=pair','data-variant=power',':focus-visible','aria-disabled=true']) {
    assert.ok(rules.some(row => row.selector.includes(part)),part);
  }
  const groups = [...html.matchAll(/<div\b[^>]*class="[^"]*\bui-stepper\b[^"]*"[^>]*>/g)];
  assert.deepEqual(groups.map(([tag]) => {
    assert.match(tag,/role="group"/);
    return tag.match(/data-variant="(\w+)"/)?.[1];
  }).sort(),['pair','pair','power','value']);
  const copies = audit.rows.filter(row =>
    (row.file === 'standalone-controls.css' && row.selector.includes('.ui-stepper')) ||
    (row.file === gameFile && /\.(obstepper|angle-steps|replay-steps)\b|#stroke-actions\b/.test(row.selector) &&
      /\b(button|output)\b/.test(row.selector) && row.declarations.some(d => d.property !== 'display')));
  assert.deepEqual(copies.map(row => row.selector),[]);
});

test('Menu owns the open panel and its keyboard ring, including toolbar overflow', () => {
  const file = 'styles/components/menu.css';
  assert.ok(shared.indexOf(file) > shared.indexOf('styles/components/toolbar.css'));
  const rules = audit.rows.filter(row => row.file === file && row.layer === 'components');
  for (const part of ['.ui-menu__trigger','.ui-menu__item','.ui-menu__caret','.ui-menu__check','aria-checked','aria-expanded']) {
    assert.ok(rules.some(row => row.selector.includes(part)),part);
  }
  for (const open of [':popover-open','[data-open]']) {
    assert.ok(rules.some(row => row.selector.startsWith('.ui-menu:') && row.selector.includes(open) &&
      row.selector.includes(':focus-visible') && row.declarations.some(d => d.property === 'outline' && d.value !== 'none')));
  }
  const copies = audit.rows.filter(row =>
    (['standalone-controls.css',gameFile].includes(row.file) &&
      /\.ui-(options|menu)(?:\b|__)/.test(withoutExclusions(row.selector))) ||
    (row.file === gameFile && /#moremenu\b(?!:not\(:popover-open\))/.test(row.selector) &&
      row.declarations.some(d => /^(?:outline|background|color|box-shadow|border-radius)/.test(d.property))) ||
    (row.file === 'styles/components/toolbar.css' && row.selector.startsWith('.ui-toolbar__panel:')));
  assert.deepEqual(copies.map(r => r.selector),[]);
  assert.match(html,/<button\b(?=[^>]*id="morebtn")[^>]*\bui-menu__trigger\b/);
  assert.match(html,/<div\b(?=[^>]*id="moremenu")(?=[^>]*popover)[^>]*\bui-menu\b/);
  for (const id of ['fullbtn','nudgel','nudger','askbtn','keysbtn','speedbtn','sharebtn','restart']) {
    assert.match(html.match(new RegExp('<button[^>]*id="' + id + '"[^>]*>'))?.[0] || '',/\bui-menu__item\b/,id);
  }
});

test('Toolbar groups share one focus ring and compose the game’s icon buttons', () => {
  const file = 'styles/components/toolbar.css';
  assert.ok(shared.indexOf(file) > shared.indexOf('styles/components/button.css'),
    'Load Toolbar after Button so grouped interaction states take precedence');
  const rules = audit.rows.filter(row => row.file === file && row.layer === 'components');
  for (const fragment of ['.ui-toolbar__group','.ui-toolbar__item','.ui-toolbar__panel','.ui-toolbar__overflow',
    'aria-orientation=vertical','data-variant=compact','data-responsive','data-hints',':hover',':active','aria-pressed=true']) {
    assert.ok(rules.some(row => row.selector.replaceAll(/["']/g,'').includes(fragment)),fragment);
  }
  assert.ok(rules.some(row => row.selector.startsWith('.ui-toolbar:') && row.selector.includes(':focus-visible') &&
    row.declarations.some(d => d.property === 'outline' && d.value !== 'none')));
  const copies = audit.rows.filter(row =>
    (row.file === 'standalone-controls.css' && /\.ui-toolbar(?:\b|__)/.test(withoutExclusions(row.selector))) ||
    (row.file === gameFile && /\.toolbar\b/.test(row.selector) &&
      row.declarations.some(d => /^(?:outline|background|color)/.test(d.property))));
  assert.deepEqual(copies.map(row => row.file + ' ' + row.selector),[], 'Keep toolbar paint in the shared component');

  const nav = html.match(/<nav\b[^>]*id="gamebar"[^>]*>[\s\S]*?<\/nav>/)?.[0] || '';
  assert.match(nav,/^<nav\b[^>]*class="[^"]*\bui-toolbar\b/);
  const buttons = nav.match(/<button\b[^>]*>/g) || [];
  assert.ok(buttons.length);
  for (const tag of buttons) {
    assert.match(tag,/class="[^"]*\bui-toolbar__item\b/,tag);
    assert.match(tag,/data-variant="icon"/,tag);
    assert.match(tag,/aria-label="[^"]+"/,tag);
  }
  const groups = nav.match(/<div\b[^>]*class="[^"]*\bgrp\b[^>]*>/g) || [];
  assert.ok(groups.length);
  for (const group of groups) assert.match(group,/\bui-toolbar__group\b/,group);
  assert.match(nav,/<button\b(?=[^>]*id="morebtn")[^>]*\bui-toolbar__overflow\b/);
  assert.match(nav,/<div\b(?=[^>]*id="moremenu")[^>]*\bui-toolbar__panel\b/);
});

test('CSS inventory covers every local guide stylesheet and preserves game lines', () => {
  const files = readdirSync(new URL('../design-system/', import.meta.url)).filter(f => f.endsWith('.css'));
  assert.deepEqual([...guideFiles].sort(), files.sort());
  assert.ok(guideFiles.every(f => audit.rows.some(row => row.file === f)));
  const row = audit.rows.find(r => r.selector === '.set' && r.file === gameFile);
  assert.match(game.split('\n')[row.line-1], /^\.set\s*\{/);
  const select = audit.rows.find(r => r.selector === '.ui-select' && r.file === 'styles/components/select.css');
  assert.match(read(select.file).split('\n')[select.line-1], /^\s*\.ui-select\s*\{/);
  assert.doesNotMatch(html, /<style\b/i, 'Keep game CSS visible to the source readers');
});

test('CSS audit handles groups, nesting, zero-weight context and the strongest argument', () => {
  const rows = auditSheet(`
    /* ignored {} */
    @layer patterns {
      @media (hover:hover) {
        :where(#wrap) .ui-button, button:is(#one, .two.active):has(> [aria-pressed]) {
          content: "a;b}";
          &:hover { color: var(--ink) }
        }
        .list:nth-child(2 of .a, #b):not([hidden])::after { content: ',' }
      }
    }
    @keyframes move { from { opacity:0 } to { opacity:1 } }`, 'sample.css');
  assert.deepEqual(rows.map(r => r.specificity), [[0,1,0],[1,1,1],[1,2,1],[1,3,1]]);
  assert.deepEqual(rows.map(r => r.line),[5,5,7,9]);
  assert.equal(rows[0].declarations[0].value,'"a;b}"');
  assert.ok(rows.every(r => r.context.includes('@media') && r.layer === 'patterns'));
  assert.deepEqual([[0,1,1],[0,2,0],[0,3,0],[1,0,0]].map(band),[0,1,2,3]);
});

test('CSS audit separates duplicate blocks, fallbacks and potential overrides', () => {
  const {blocks,rows} = inventory([
    ['one.css','.a, .b { color:red; width:12px } .c { color:red; color:blue } @media print { .a { color:green } }'],
    ['two.css','.a { color:red; width:12px }']
  ]);
  assert.equal(blocks.length,4);
  assert.equal(blocks[0].copies.length,2);
  assert.deepEqual(rows[2].repeated,['color']);
  assert.equal(rows[0].overlaps[0].other.context,'@media print');
  assert.deepEqual(rows.map(r=>r.overlaps.length),[1,0,0,1,0]);
});

test('Each family has a shared component file and a game host', () => {
  const hosts = new Set([...html.matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(/\s+/)));
  // Two settings use composed native choices. The view builds markers and lesson keys.
  const composed = {Checkbox:'ui-switch__input',Radio:'ui-segmented__input'};
  const generated = {Keycap:'src/view/onboarding.js',Marker:'src/view/overlay.js'};
  for (const { name, shared:terms } of ownership) {
    const slug = name.toLowerCase().replaceAll(' ','-');
    const root = slug === 'segmented-control' ? 'ui-segmented' : 'ui-' + slug, file = 'styles/components/' + slug + '.css';
    assert.ok(shared.includes(file),file);
    assert.ok(terms.includes('.' + root),name);
    assert.ok(audit.rows.some(r => r.file === file && r.layer === 'components' &&
      (r.selector === '.' + root || r.selector.startsWith('.' + root + ':'))),file);
    if (generated[name]) assert.ok(read(generated[name]).includes(root),name);
    else assert.ok(hosts.has(composed[name] || root),name);
  }
});

test('Every component points to real guide and game selectors and examples', () => {
  assert.deepEqual(ownership.map(item => item.name), Object.keys(componentIndex));
  const labels = new Set(components.flatMap(([,members]) => members.map(([label])=>label)));
  for (const item of ownership) {
    for (const key of ['game','guide','shared']) {
      for (const term of item[key]) {
        assert.ok(audit.rows.some(r => scope(r.file) === key && (key !== 'guide' || r.file.startsWith('standalone')) &&
          r.selector.includes(term)), item.name + ' ' + term);
      }
    }
    assert.ok(componentIndex[item.name].every(label => labels.has(label)));
  }
});

test('New CSS uses the shared cascade and low-weight selectors', () => {
  const layers = read('styles/layers.css').match(/@layer\s+([^;]+)/)[1].split(/,\s*/);
  assert.deepEqual(layers,['reset','tokens','base','materials','components','patterns','layout','themes','utilities']);
  const oldSheets = new Set([gameFile,'colour-balls.css','colours.css','components.css','game-glass.css',
    'glass.css','guide.css','icons.css','interaction.css','materials.css','reference.css','sound-design.css',
    'standalone-controls.css','standalone-geometry.css','standalone-glass.css','standalone-spatial.css',
    'standalone-surfaces.css','standalone.css','type-faces.css','typography.css']);
  for (const row of audit.rows) {
    if (!row.layer && oldSheets.has(row.file)) continue;
    const at = row.file + ':' + row.line + ' ' + row.selector;
    assert.ok(layers.includes(row.layer),at);
    assert.deepEqual(conventions(row),[],at);
  }
  const [bad] = auditSheet('#wrong .a.b:hover { color:red!important }','bad.css');
  assert.deepEqual(conventions(bad),['missing layer','ID','more than two class weights','!important']);
});
