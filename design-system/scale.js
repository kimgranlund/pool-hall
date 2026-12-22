// Fit the ladder preset to the existing Thumb values. The table reports what ships,
// including the extra border at the edge of the segmented control.
export function scale(value) {
  const px = key => parseFloat(value('--' + key));
  const n = px('text-body'), q = .75 * n - 6.75, i = px('control-inset');
  const h = px('control-h'), slot = h - 2 * i, depth = px('seg-pad') + 1;
  const rows = [
    ['F', 'Body · n', n],
    ['q', 'Unit · ¾n − 6.75', q],
    ['I', 'Inset · 1½q', i],
    ['T', 'Text edge · 2I', px('control-pad')],
    ['S', 'Icon slot · 5q', slot],
    ['a', 'Toolbar icon · S − 2', px('icon')],
    ['h', 'Control · S + 2I', h],
    ['r', 'Pill · h ÷ 2', h / 2],
    ['D', 'Segment inset · padding + border', depth],
    ['s', 'Segment · h − 2D', h - 2 * depth],
    ['P', 'Panel padding · 4q', px('panel-pad')],
    ['R', 'Panel corner · P + 2q', px('radius-l')],
    ['Rᵢ', 'Inset corner · R − P', px('radius-s')],
    ['C', 'Caret centre · I + S ÷ 2', i + slot / 2],
    ['E', 'End padding · I + S + I − border', 2 * i + slot - 1]
  ];
  for (const [symbol, expression, width] of rows) {
    const row = document.getElementById('lengths').insertRow();
    for (const v of [symbol, expression, +(width / q).toFixed(2), width]) row.insertCell().textContent = v;
  }
  const input = document.getElementById('field-sample'), field = input.closest('.ui-select');
  function paint() {
    const inset = document.getElementById('wide-inset').checked ? 2 * i : i;
    field.dir = document.getElementById('rtl').checked ? 'rtl' : 'ltr';
    field.style.setProperty('--caret-inset', inset + 'px');
    input.disabled = document.getElementById('unavailable').checked;
    const css = getComputedStyle(input);
    document.getElementById('field-size').textContent = 'Height ' + css.height + ' · Text edge ' +
      (parseFloat(css.paddingInlineStart) + 1) + 'px · End padding ' + css.paddingInlineEnd +
      (css.appearance === 'none' ? ' · Caret centre ' + (inset + slot / 2) + 'px from end' : ' · Native indicator');
  }
  document.getElementById('picker-proof').onchange = paint;
  paint();
}
