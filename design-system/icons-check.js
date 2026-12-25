// Exercise the links to the actual game. No test or guide code installs artwork
// in these frames. Check the active state of paired buttons as well as the ink.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../tests/browser/serve.js';
import { library } from './icon-library.js';

const server = await serve();
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH });
const placements = library.filter(item=>item.state);
try {
  assert.equal(placements.length,29);
  const page = await browser.newPage({viewport:{width:1340,height:960}});
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  for (const {id,state} of placements) {
    await page.goto(server.url+'design-system/iconography.html#iconography');
    await page.click('[data-glyph="'+id+'"]');
    const name = await page.locator('#icon-name').innerText();
    const proof = await page.locator('[data-glyph="'+id+'"] svg').evaluate(svg => ({
      ink:svg.innerHTML, box:svg.getAttribute('viewBox'), stroke:svg.getAttribute('stroke-width'),
      weight:getComputedStyle(svg).strokeWidth, width:svg.width.baseVal.value, height:svg.height.baseVal.value
    }));
    assert.equal(await page.locator('#icon-live').getAttribute('href'),'patterns.html#state-'+state);
    await page.click('#icon-live');
    await page.waitForFunction(state=>document.querySelectorAll('#moment-host [data-ready="'+state+'"]').length===2,state);
    if (id === 'restart') {
      assert.equal(name, 'Restart match at 0–0');
      for (const frame of await page.locator('#moment-host iframe').all())
        assert.equal(await frame.contentFrame().locator('#restart').getAttribute('aria-label'), name);
    }
    const report = await page.evaluate(({id,proof})=>{
      const parts = {enter:['enter','in'],leave:['enter','out'],replay:['replay','play'],stop:['replay','stop']};
      return [...document.querySelectorAll('#moment-host iframe')].map(frame=>{
        const doc = frame.contentDocument, win = frame.contentWindow;
        const device = frame.closest('article').dataset.device;
        const css = (el,pseudo) => win.getComputedStyle(el,pseudo);
        if (id==='caret' || id==='pass') {
          const [target,pseudo] = id==='caret' ? ['#previewlen','::after'] : ['#obcall .obname','::before'];
          const element = doc.querySelector(target);
          const rule = css(id==='caret' ? element.parentElement : element,pseudo);
          const mask = css(doc.documentElement).getPropertyValue('--'+id+'-mask');
          const raw = decodeURIComponent(mask.split(',')[1].split('"')[0]);
          return {device,correct:rule.maskImage.includes('svg') && raw.includes(proof.ink),visible:element.checkVisibility()};
        }
        const [key,part] = parts[id] || [id];
        const tile = doc.querySelector('[data-game="'+id+'"] .rack');
        // Both choice and result cards have the same Hide card control.
        const slot = id==='close' ? doc.querySelector('#choicehide') :
          tile || doc.querySelector('button[data-icon="'+key+'"]');
        const svg = slot ? slot.querySelector('svg') : doc.querySelector('label[for=pockets] svg');
        const ink = part ? svg.querySelector('g.'+part) : svg;
        const correct = !!ink && ink.innerHTML===proof.ink &&
          svg.getAttribute('viewBox')===proof.box &&
          svg.getAttribute('stroke-width')===proof.stroke &&
          css(svg).strokeWidth===proof.weight &&
          svg.getAttribute('aria-hidden')==='true';
        const visible = svg.checkVisibility({visibilityProperty:true}) && css(ink).display!=='none';
        // Measure the layout slot independently of the card's entrance transform.
        const sized = css(svg).width===proof.width+'px' &&
          css(svg).height===proof.height+'px';
        return {device,correct:correct && (!visible || sized),visible};
      });
    },{id,proof});
    assert.equal(report.length,2);
    assert.ok(report.every(r=>r.correct),id+' '+JSON.stringify(report));
    assert.ok(report.some(r=>r.visible),id+' hidden on both layouts');
    await page.click('#close-moment');
  }
  assert.deepEqual(errors,[]);
  console.log(placements.length+' game icons match the guide in desktop and phone frames');
} finally {
  await browser.close();
  await server.close();
}
