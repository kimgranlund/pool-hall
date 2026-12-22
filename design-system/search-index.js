// Imported on first search. Reuse the same catalogues and identifiers as the
// individual pages without opening their game frames or measuring type again.
import { components, componentId, componentIndex } from './component-library.js';
import { findings } from './geometry-review.js';
import { states } from './moments.js';
import { interactions } from './interaction-review.js';
import { library } from './icon-library.js';
import { roles as typeRoles } from './type-measure.js';
import { roles as colourRoles } from './ui-palette.js';
import { colourInventory } from './colour-inventory.js';

const aliases = {
  Checkbox:'check box', Dialog:'modal', Input:'text field', Radio:'radio button',
  'Segmented control':'segments', Select:'dropdown picker', Slider:'range',
  Stepper:'increment decrement', Switch:'toggle', 'Text area':'textarea multiline'
};

export async function searchIndex(game, manifest) {
  const results = [];
  function add(title, group, href, ...terms) {
    results.push({ title, group, href, keywords:terms.join(' ') });
  }

  const types = Object.keys(componentIndex);
  for (const name of types) {
    const id = name.toLowerCase().replaceAll(' ', '-');
    add(name, 'Components', 'components.html#' + id, aliases[name], 'variants states');
  }
  for (const issue of findings) {
    add(issue.title,'Geometry review','components.html#review-' + issue.id,...issue.families,issue.scope,'geometry fixes');
  }
  for (const [family, examples] of components) {
    for (const [label, selector, scenes] of examples) {
      const names = types.filter(name => componentIndex[name].includes(label));
      add(label, 'Patterns · ' + family, 'patterns.html#' + componentId(family,label),
        ...names, selector, scenes);
    }
  }
  for (const { group, label, id, note } of states) {
    add(label, 'Game states · ' + group, 'patterns.html#state-' + id, id, note);
  }
  for (const { group, label, id, desktop, phone } of interactions) {
    add(label, 'Interaction · ' + group, 'interaction.html#try-' + id, id, desktop, phone);
  }
  for (const { family, spec, id, usage } of library) {
    add(spec.name, 'Iconography · ' + family, 'iconography.html#glyph-' + id, id, 'icon svg', usage);
  }
  for (const { name, group, selector, id } of typeRoles) {
    add(name, 'Typography · ' + group, 'typography.html#' + id, 'type text style', selector);
  }
  for (const { name, group, value, role } of manifest.tokens) {
    add(name, 'Tokens · ' + group, 'foundations.html#token-' + name.slice(2), value, role);
  }

  const paints = await colourInventory(game, manifest);
  for (const { id, group, name, usage, value, token } of paints) {
    const role = colourRoles.get(token);
    const title = role?.label || name;
    add(title + ' · ' + value, 'Colours · ' + group, 'colours.html#' + id,
      'color', token, role?.origin, usage);
  }
  return results;
}
