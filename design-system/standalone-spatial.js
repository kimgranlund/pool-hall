import { el } from './standalone-kit.js';

// A pinned look uses the same styling as the equivalent live interaction.
function preview(control, look) {
  if (look === 'disabled') control.disabled = true;
  else if (look) control.dataset.look = look;
}

function drag(surface, move) {
  surface.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary) return;
    surface.setPointerCapture(e.pointerId);
    move(e, surface.getBoundingClientRect());
  });
  surface.addEventListener('pointermove', e => {
    if (surface.hasPointerCapture(e.pointerId)) move(e, surface.getBoundingClientRect());
  });
}

function dial(value, look) {
  const control = el('div', 'ui-dial ui-spatial');
  control.dataset.variant = 'angle';
  const reading = el('span','ui-dial__reading');
  const disabled = look === 'disabled';
  control.setAttribute('role', 'slider');
  control.setAttribute('aria-label', 'Angle');
  control.setAttribute('aria-valuemin', '0');
  control.setAttribute('aria-valuemax', '90');
  control.append(reading);
  function set(next) {
    value = Math.round(Math.max(0, Math.min(90, next)));
    control.style.setProperty('--sp-sweep', value * 3 + 'deg');
    reading.textContent = value + '°';
    control.setAttribute('aria-valuenow', value);
    control.setAttribute('aria-valuetext', reading.textContent);
  }
  set(value);
  if (disabled) {
    control.setAttribute('aria-disabled', 'true');
    return control;
  }
  preview(control, look);
  control.tabIndex = 0;
  control.addEventListener('keydown', e => {
    const next = {
      ArrowRight:value+1, ArrowUp:value+1, ArrowLeft:value-1, ArrowDown:value-1,
      PageUp:value+10, PageDown:value-10, Home:0, End:90
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    set(next);
  });
  drag(control, (e, bounds) => {
    const x = e.clientX - bounds.left - bounds.width / 2;
    const y = e.clientY - bounds.top - bounds.height / 2;
    // The gap at six o'clock belongs to the nearest end of the scale.
    if (Math.hypot(x, y) > 10) set((Math.atan2(x, -y) * 180 / Math.PI + 135) / 3);
  });
  return control;
}

function marker(selected, look) {
  const control = el('button', 'ui-marker ui-spatial');
  control.dataset.variant = 'target';
  control.type = 'button';
  control.setAttribute('aria-label', 'Target');
  control.setAttribute('aria-pressed', selected);
  control.onclick = () => control.setAttribute('aria-pressed', control.getAttribute('aria-pressed') !== 'true');
  preview(control, look);
  return control;
}

function range(label, value, look) {
  const input = el('input');
  input.type = 'range';
  input.value = value;
  input.setAttribute('aria-label', label);
  preview(input, look);
  return input;
}

function area(x, y, look) {
  const sample = el('div', 'sp-position');
  const pad = el('div', 'ui-play-area ui-spatial');
  pad.dataset.variant = 'position';
  const field = el('div', 'ui-play-area__field');
  const point = el('span','ui-play-area__point');
  const reading = el('span', 'sp-reading');
  const horizontal = el('span'), vertical = el('span');
  const axes = [range('Horizontal position', x), range('Vertical position', y)];
  pad.setAttribute('role', 'group');
  pad.setAttribute('aria-label', 'Position');
  field.append(point);
  pad.append(field, ...axes);
  reading.setAttribute('aria-hidden', 'true');
  reading.append(horizontal,vertical);
  sample.append(pad, reading);
  function update() {
    const [a,b] = axes.map(axis => axis.valueAsNumber);
    field.style.setProperty('--sp-x', a + '%');
    field.style.setProperty('--sp-y', (100 - b) + '%');
    horizontal.textContent = 'X ' + a;
    vertical.textContent = 'Y ' + b;
  }
  update();
  if (look === 'disabled') {
    pad.setAttribute('aria-disabled', 'true');
    for (const axis of axes) axis.disabled = true;
    return sample;
  }
  preview(pad, look);
  for (const axis of axes) axis.addEventListener('input', update);
  drag(pad, e => {
    const bounds = field.getBoundingClientRect();
    axes[0].value = 100 * (e.clientX - bounds.left) / bounds.width;
    axes[1].value = 100 * (bounds.bottom - e.clientY) / bounds.height;
    update();
  });
  return sample;
}

function slider(vertical, value, look) {
  const sample = el('div', 'sp-level');
  const input = range('Level', value, look);
  input.className = 'ui-slider ui-spatial';
  input.dataset.variant = vertical ? 'vertical' : 'horizontal';
  if (vertical) input.setAttribute('aria-orientation', 'vertical');
  const reading = el('span', 'sp-reading');
  reading.setAttribute('aria-hidden', 'true');
  function update() {
    input.style.setProperty('--sp-level', input.value + '%');
    reading.textContent = input.value + '%';
  }
  input.addEventListener('input', update);
  update();
  sample.append(input, reading);
  return sample;
}

export function spatial(add) {
  add('Dial', 'Angle', [
    ['Default', dial(30)], ['Hover', dial(30, 'hover')], ['Focus', dial(30, 'focus')],
    ['Dragging', dial(60, 'active')], ['Minimum', dial(0)], ['Maximum', dial(90)],
    ['Disabled', dial(30, 'disabled')]
  ], 136);
  add('Marker', 'Target', [
    ['Default', marker(false)], ['Hover', marker(false, 'hover')], ['Focus', marker(false, 'focus')],
    ['Pressed', marker(false, 'active')], ['Selected', marker(true)],
    ['Disabled', marker(false, 'disabled')], ['Disabled · on', marker(true, 'disabled')]
  ], 110);
  add('Play area', 'Position', [
    ['Centred', area(50, 50)], ['Hover', area(50, 50, 'hover')], ['Focus', area(50, 50, 'focus')],
    ['Dragging', area(72, 65, 'active')], ['Boundary', area(0, 25)], ['Disabled', area(50, 50, 'disabled')]
  ], 216);
  for (const vertical of [false, true]) {
    add('Slider', vertical ? 'Vertical' : 'Horizontal', [
      ['Default', slider(vertical, 50)], ['Hover', slider(vertical, 50, 'hover')],
      ['Focus', slider(vertical, 50, 'focus')], ['Dragging', slider(vertical, 72, 'active')],
      ['Minimum', slider(vertical, 0)], ['Maximum', slider(vertical, 100)],
      ['Disabled', slider(vertical, 50, 'disabled')]
    ], vertical ? 96 : 180);
  }
}
