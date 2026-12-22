import { auditSheet } from './css-audit.js';

// Static hosts provide no folder listing. The repository check compares this
// list to disk, including comparison-only styles and imports shared by pages.
export const guideFiles = [
  'architecture.css', 'colour-balls.css', 'colours.css', 'components.css',
  'game-glass.css', 'glass.css', 'guide.css', 'icons.css', 'interaction.css',
  'materials.css', 'reference.css', 'sound-design.css', 'standalone-controls.css',
  'standalone-geometry.css', 'standalone-glass.css', 'standalone-spatial.css',
  'standalone-surfaces.css', 'standalone.css', 'type-faces.css', 'typography.css'
];

// A shared rule has one source, even when both the game and guide use it.
export function scope(file) {
  if (file === 'index.html') return 'game';
  return file.startsWith('styles/') ? 'shared' : 'guide';
}

export function gameSheet(html) {
  const start = html.indexOf('<style>');
  const end = html.indexOf('</style>', start);
  if (start < 0 || end < 0) throw Error('Missing game stylesheet');
  return '\n'.repeat(html.slice(0, start).split('\n').length - 1) + html.slice(start + 7, end);
}

export function band([ids, classes]) {
  if (ids) return 3;
  if (classes > 2) return 2;
  return classes === 2 ? 1 : 0;
}

export function conventions(row) {
  const violations = [];
  if (!row.layer) violations.push('missing layer');
  if (/#[-\w]/.test(row.selector)) violations.push('ID');
  if (row.specificity[1] > 2) violations.push('more than two class weights');
  if (row.declarations.some(d => d.important)) violations.push('!important');
  return violations;
}

// Match one authored block once, independent of how many selectors it groups.
// An override candidate must redeclare a property for the same selector within
// one file. Different media contexts are evidence to inspect, not a verdict.
export function inventory(sources) {
  const rows = [], blocks = [], signatures = new Map();
  const properties = new Map();
  for (const [file, css] of sources) {
    let block;
    for (const row of auditSheet(css, file)) {
      if (block?.rule !== row.rule) {
        block = { rule:row.rule, file, line:row.line, rows:[], copies:[] };
        blocks.push(block);
        if (row.declarations.length >= 2) {
          const key = JSON.stringify(row.declarations);
          if (!signatures.has(key)) signatures.set(key, []);
          block.copies = signatures.get(key);
          block.copies.push(block);
        }
      }
      block.rows.push(row);
      row.block = block;
      row.overlaps = [];
      row.repeated = [];
      const seen = new Set();
      for (const d of row.declarations) {
        if (seen.has(d.property)) row.repeated.push(d.property);
        seen.add(d.property);
        const key = [file,row.selector,d.property].join('\n');
        if (!properties.has(key)) properties.set(key, []);
        const prior = properties.get(key);
        for (const other of prior) {
          if (other.row.rule === row.rule || (other.d.value === d.value && other.d.important === d.important)) continue;
          row.overlaps.push({ property:d.property, other:other.row });
          other.row.overlaps.push({ property:d.property, other:row });
        }
        prior.push({row,d});
      }
      rows.push(row);
    }
  }
  return { rows, blocks };
}
