import { el } from './standalone-kit.js';
import { applyGlass } from './glass.js';

export function setupGlass() {
  const sections = ['menu','toolbar'].map(id => document.getElementById(id));
  const toggles = sections.map(section => {
    const label = el('label','glass-preview');
    const toggle = el('input');
    toggle.type = 'checkbox';
    toggle.setAttribute('aria-label','Show backdrop for ' + section.querySelector('h2').textContent);
    label.append(toggle,'Backdrop');
    const restore = section.querySelector('.restore-one');
    const options = section.querySelector('.sample-options');
    if (options) options.append(label);
    else restore.before(label);
    restore.addEventListener('click',() => { toggle.checked = true; });
    return toggle;
  });
  const status = el('span','glass-status');
  document.querySelector('.introduction').append(status);
  applyGlass(document, () => new Map([
    [document.querySelector('#toolbar-horizontal .ui-toolbar'), 'pool-lens'],
    [document.querySelector('#toolbar-grouped .ui-toolbar'), 'pool-grouped'],
    [document.querySelector('#toolbar-compact .ui-toolbar'), 'pool-compact'],
    [document.querySelector('#toolbar-more .ui-toolbar'), 'pool-more'],
    [document.querySelector('#toolbar-more .ui-toolbar__panel[data-open]'), 'pool-tools'],
    [document.querySelector('.ui-toolbar[aria-orientation=vertical]'), 'pool-vertical'],
    [document.querySelector('.ui-options:not([hidden])'), 'pool-menu']
  ]), (clear, lens) => {
    status.textContent = !clear ? 'Opaque' : lens ? 'Glass · Lens on' : 'Glass · Lens off';
    for (const toggle of toggles) toggle.disabled = !clear;
  });
  function reset() {
    for (const toggle of toggles) toggle.checked = true;
  }
  reset();
  return reset;
}
