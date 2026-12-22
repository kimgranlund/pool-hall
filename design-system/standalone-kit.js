import { icons, drawIcon } from '../src/view/icons.js';

export function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export const icon = name => drawIcon(icons[name]);

// Size the slot with the same font as the visible label, even after fonts load.
export function stableLabel(text, longest) {
  const slot = el('span','ui-label');
  slot.dataset.reserve = longest;
  slot.append(el('span','',text));
  return slot;
}

export function button(label, kind = 'secondary') {
  const node = el('button','ui-button ' + kind,label);
  node.type = 'button';
  node.dataset.variant = kind === 'icon-only' ? 'icon' : kind === 'with-icon' ? 'secondary' : kind;
  return node;
}
