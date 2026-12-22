// Inspect the authored sheets. CSSOM serialization drops overridden declarations
// and source positions. Follow grouping at-rules and nested glass variants.
function boundary(text, start, delimiters) {
  let depth = 0, quote = '';
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') { i++; continue; }
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (!depth && delimiters.includes(c)) return i;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
  }
  return text.length;
}

function* parts(text, delimiters) {
  let start = 0;
  while (start < text.length) {
    const end = boundary(text, start, delimiters);
    const raw = text.slice(start, end);
    yield { value: raw.trim(), offset: start + raw.length - raw.trimStart().length, end: text[end] };
    start = end + 1;
  }
}

// Selectors Level 4 compares the three columns lexicographically. A functional
// selector contributes its strongest alternative, even if another one matched.
function strongest(list) {
  let best = [0, 0, 0];
  for (const { value } of parts(list, ',')) {
    const score = specificity(value);
    const i = score.findIndex((n, j) => n !== best[j]);
    if (i >= 0 && score[i] > best[i]) best = score;
  }
  return best;
}

function specificity(selector) {
  const score = [0, 0, 0];
  const names = /(\[)|([.#]|::?)?((?:[\w-]|\\.|[^\x00-\x7f])+)/g;
  let match;
  while ((match = names.exec(selector))) {
    if (match[1]) {
      score[1]++;
      names.lastIndex = boundary(selector, names.lastIndex, ']') + 1;
      continue;
    }
    const prefix = match[2], name = match[3].toLowerCase();
    if (!prefix || prefix === '::' || (prefix === ':' && /^(before|after|first-letter|first-line)$/.test(name))) score[2]++;
    else if (prefix === '#') score[0]++;
    else if (prefix === '.' || !/^(is|has|not|where)$/.test(name)) score[1]++;
    if (selector[names.lastIndex] !== '(') continue;
    const start = names.lastIndex + 1, end = boundary(selector, start, ')');
    names.lastIndex = end + 1;
    let args = selector.slice(start, end);
    if (/^nth-(last-)?child$/.test(name)) args = args.match(/\s+of\s+([\s\S]+)/i)?.[1];
    else if (!/^(is|has|not|host|host-context|slotted)$/.test(name)) continue;
    if (args) strongest(args).forEach((n, i) => score[i] += n);
  }
  return score;
}

function declaration(text) {
  const colon = text.indexOf(':');
  if (colon <= 0) return null;
  const key = text.slice(0, colon).trim();
  const property = key.startsWith('--') ? key : key.toLowerCase();
  const raw = text.slice(colon + 1);
  const flag = /!\s*important\s*$/i;
  return { property, value: raw.replace(flag, '').trim(), important: flag.test(raw) };
}

// Each & takes the strongest specificity from the entire parent list. Include
// that list in search results so nested variants can be found by component.
function resolve(parent, child) {
  if (!parent) return child;
  const scope = ':is(' + parent + ')';
  let explicit = false;
  const expanded = child.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\\.|&/g, token => {
    if (token !== '&') return token;
    explicit = true;
    return scope;
  });
  return explicit ? expanded : scope + ' ' + child;
}

export function auditSheet(cssText, file) {
  // Mask comments without disturbing line offsets or strings in generated content.
  const css = cssText.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\//g,
    token => token.startsWith('/*') ? token.replace(/[^\n]/g, ' ') : token);
  let line = 1, cursor = 0, rule = 0;
  function lineAt(offset) {
    while (cursor < offset) if (css[cursor++] === '\n') line++;
    return line;
  }

  const rows = [], stack = [{}];
  function record(selectors, offset) {
    const groups = stack.map(frame => frame.group).filter(Boolean);
    const context = groups.join(' › ');
    const layer = groups.filter(g => /^@layer\b/i.test(g)).map(g => g.slice(6).trim() || '(anonymous)').join('.');
    const declarations = [];
    rule++;
    for (const { selector, delta } of selectors) {
      rows.push({ file, line: lineAt(offset + delta), selector, specificity: specificity(selector),
        context, layer, declarations, rule });
    }
    return declarations;
  }

  for (const { value, offset, end } of parts(css, '{};')) {
    const current = stack.at(-1);
    if (end === '{') {
      // Skip descriptors (@font-face, @property) and keyframe stops.
      if (current.skip || value.startsWith('@')) {
        const skip = current.skip || !/^@(media|supports|container|layer|scope|starting-style)\b/i.test(value);
        stack.push({ skip, group: value, parent: current.parent });
      } else {
        const selectors = [...parts(value, ',')].map(part => ({
          selector: resolve(current.parent, part.value), delta: part.offset
        }));
        stack.push({ parent: selectors.map(s => s.selector).join(', '), declarations: record(selectors, offset) });
      }
      continue;
    }
    if (current.parent && !current.skip && value) {
      const entry = declaration(value);
      if (entry) {
        current.declarations ??= record([{ selector: resolve(current.parent, '&'), delta: 0 }], offset);
        current.declarations.push(entry);
      }
    }
    if (end === '}' && stack.length > 1) stack.pop();
  }
  return rows;
}
