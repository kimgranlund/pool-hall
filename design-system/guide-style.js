import { icons, iconMask } from '../src/view/icons.js';

export function guideStyle(game) {
  document.head.prepend(game.querySelector('link[rel=stylesheet][href*="fonts.googleapis.com"]'));
  const mark = game.querySelector('#obwelcome .lockup');
  mark.querySelector('.wordmark').removeAttribute('aria-hidden');
  document.getElementById('identity').replaceChildren(mark);
  for (const select of document.querySelectorAll('select')) wrapSelect(select);
  document.documentElement.style.setProperty('--caret-mask', iconMask(icons.caret));
}

export function wrapSelect(select) {
  const field = document.createElement('span');
  field.className = 'ui-select';
  select.classList.add('ui-select__input');
  select.replaceWith(field);
  field.append(select);
  return field;
}
