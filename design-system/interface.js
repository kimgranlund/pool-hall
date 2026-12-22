import { scale } from './scale.js';
import { componentGallery } from './components.js';
import { wireMoments } from './moments.js';

const $ = id => document.getElementById(id);
const node = (tag, text) => {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
};

export function buildInterface(value, game) {
  for (const key of ['--bar-gap', '--bar-pad', '--control-inset', '--row-pad', '--control-pad', '--panel-pad', '--icon', '--control-h']) {
    const row = node('div', ''), line = node('i', '');
    line.style.width = value(key);
    row.append(node('code', key), line, node('b', value(key)));
    $('ruler').append(row);
  }
  scale(value);
  wireMoments(componentGallery(game));
}
