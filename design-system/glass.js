// Encode inward displacement in red and green. Blue selects the sharp rim.
// All panes share one embedded image, including after a section reset.
function lensMap(doc) {
  const size = 128;
  const canvas = doc.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const map = ctx.createImageData(size,size);
  for (let i = 0; i < size * size; i++) {
    const x = 2 * (i % size) / (size - 1) - 1;
    const y = 2 * Math.floor(i / size) / (size - 1) - 1;
    const bend = x**4 + y**4;
    const rim = Math.min(1,Math.max(0,(bend - .55) / .35));
    map.data[4*i] = 255 * (.5 - .3 * x * bend);
    map.data[4*i+1] = 255 * (.5 - .3 * y * bend);
    map.data[4*i+2] = 255 * rim * rim * (3 - 2 * rim);
    map.data[4*i+3] = 255;
  }
  ctx.putImageData(map,0,0);
  return canvas.toDataURL();
}

function installLens(doc, surfaces) {
  const svg = doc.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('width','0');
  svg.setAttribute('height','0');
  svg.setAttribute('aria-hidden','true');
  svg.style.position = 'absolute';
  // In Chromium percentage feImage bounds can leave the lower and right
  // edges unsampled. A unit box fits both bar orientations and fluid menus.
  const map = lensMap(doc);
  const filter = (id,width,height,bend) => `
    <filter id="${id}" x="0" y="0" width="1" height="1"
        primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">
      <feImage href="${map}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map"/>
      <feColorMatrix in="map" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="rim"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="${bend}" xChannelSelector="R" yChannelSelector="G" result="base"/>
      <feColorMatrix in="base" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="${bend * 1.05}" xChannelSelector="R" yChannelSelector="G"/>
      <feColorMatrix values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="${bend * 1.1}" xChannelSelector="R" yChannelSelector="G"/>
      <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"/>
      <feBlend in2="green" mode="screen"/>
      <feBlend in2="red" mode="screen"/>
      <feComposite in2="rim" operator="in" result="edge"/>
      <feGaussianBlur in="base" stdDeviation="${3/width} ${3/height}" edgeMode="duplicate"/>
      <feComposite in2="rim" operator="out"/>
      <feComposite in2="edge" operator="arithmetic" k2="1" k3="1"/>
    </filter>`;

  const defs = new Map();
  const observer = new doc.defaultView.ResizeObserver(entries => {
    for (const { target } of entries) {
      const width = target.offsetWidth, height = target.offsetHeight;
      if (!width || !height) continue;
      // Keep the centre blur at 3 px and cap the bend at ~14 px even
      // when a toolbar spans most of a desktop viewport.
      const bend = Math.min(.22, 46 / Math.max(width,height));
      defs.get(target).innerHTML = filter(surfaces.get(target),width,height,bend);
    }
  });
  for (const node of surfaces.keys()) {
    const group = doc.createElementNS(svg.namespaceURI,'defs');
    defs.set(node,group);
    svg.append(group);
    observer.observe(node);
  }
  doc.body.prepend(svg);
}

export function applyGlass(doc, getPanes, onChange) {
  const win = doc.defaultView;
  const root = doc.documentElement;
  const { CSS, navigator } = win;
  const opaque = win.matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)');
  const blur = CSS.supports('backdrop-filter','blur(3px)') || CSS.supports('-webkit-backdrop-filter','blur(3px)');
  const chromium = navigator.userAgentData?.brands.some(b => b.brand === 'Chromium') ||
    /Chrome\//.test(navigator.userAgent);
  let installed = false;
  function update() {
    const clear = blur && !opaque.matches;
    const lens = clear && chromium;
    if (lens && !installed) {
      installed = true;
      installLens(doc, getPanes());
    }
    root.dataset.transmission = clear ? 'clear' : 'opaque';
    root.dataset.lens = lens ? 'on' : 'off';
    onChange(clear, lens);
  }
  opaque.addEventListener('change',update);
  update();
}
