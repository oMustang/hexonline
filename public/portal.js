// Vanilla Java Edition portal frames; see assets/nether-portal-source.txt.
const page = document.querySelector('body.hex-page');
if (page) installPortal(page);

function installPortal(page) {
  const canvas = document.createElement('canvas');
  canvas.className = 'portal-background';
  canvas.setAttribute('aria-hidden', 'true');
  page.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) { canvas.remove(); return; }
  const mask = document.createElement('canvas'), glow = document.createElement('canvas');
  const m = mask.getContext('2d'), g = glow.getContext('2d');
  if (!m || !g) { canvas.remove(); return; }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  try { paused = localStorage.getItem('hex-portal-paused') === 'true'; } catch {}
  let patterns = [], request = 0, last = 0, previous = null, points = [];
  // Half-size buffers keep full-screen compositing inexpensive.
  const scale = .5, tileSize = 128, radius = 190;
  const button = document.createElement('button');
  button.className = 'icon-button portal-toggle';
  button.type = 'button';
  button.textContent = '◇';
  page.querySelector('nav')?.prepend(button);
  const stopped = () => paused || motion.matches;
  function label() {
    button.setAttribute('aria-pressed', String(!stopped()));
    button.setAttribute('aria-label', stopped() ? 'Animate portal background' : 'Pause portal background');
    button.title = motion.matches ? 'Animation disabled by reduced motion preference' : button.getAttribute('aria-label');
    button.disabled = motion.matches;
  }
  function resize() {
    for (const c of [canvas, mask, glow]) {
      c.width = Math.ceil(innerWidth * scale);
      c.height = Math.ceil(innerHeight * scale);
    }
    previous = null; points = [];
    draw(0);
  }
  function stamp(x, y) {
    const brush = m.createRadialGradient(x, y, 0, x, y, radius);
    brush.addColorStop(0, 'rgba(255,255,255,.36)');
    brush.addColorStop(.35, 'rgba(255,255,255,.215)');
    brush.addColorStop(1, 'rgba(255,255,255,0)');
    m.fillStyle = brush;
    m.fillRect(x-radius, y-radius, radius*2, radius*2);
  }
  function draw(frame) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!patterns.length) return;
    const pattern = patterns[frame % patterns.length];
    // Keep the unlit background still; movement appears only in the soft trail.
    ctx.globalAlpha = .0375;
    ctx.fillStyle = patterns[0];
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
    g.clearRect(0, 0, glow.width, glow.height);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = pattern;
    g.fillRect(0, 0, glow.width, glow.height);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(mask, 0, 0);
    ctx.globalAlpha = .24;
    ctx.drawImage(glow, 0, 0);
    ctx.globalAlpha = 1;
  }
  function tick(now) {
    request = 0;
    if (document.hidden || stopped()) return;
    const elapsed = now - last;
    if (elapsed >= 50) {
      // A faint, broad trail fades slowly for ~9 seconds.
      m.globalCompositeOperation = 'destination-out';
      m.fillStyle = `rgba(0,0,0,${1-Math.exp(-Math.min(elapsed, 250)/2800)})`;
      m.fillRect(0, 0, mask.width, mask.height);
      m.globalCompositeOperation = 'source-over';
      for (const point of points) {
        if (previous) {
          const steps = Math.max(1, Math.ceil(Math.hypot(point.x-previous.x, point.y-previous.y)/35));
          for (let i=1;i<=steps;i++) stamp(previous.x+(point.x-previous.x)*i/steps, previous.y+(point.y-previous.y)*i/steps);
        } else stamp(point.x, point.y);
        previous = point;
      }
      points = [];
      draw(Math.floor(now/150));
      last = now;
    }
    request = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(request); request = 0;
    points = []; previous = null;
    m.clearRect(0, 0, mask.width, mask.height);
    label(); draw(0); last = performance.now();
    if (patterns.length && !document.hidden && !stopped()) request = requestAnimationFrame(tick);
  }
  button.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('hex-portal-paused', String(paused)); } catch {}
    sync();
  });
  window.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || stopped() || document.hidden) return;
    points.push({x:e.clientX*scale, y:e.clientY*scale});
    if (points.length > 32) points.shift();
  }, {passive:true});
  document.documentElement.addEventListener('pointerleave', () => { previous = null; points = []; });
  window.addEventListener('resize', resize, {passive:true});
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
  window.addEventListener('pagehide', () => { cancelAnimationFrame(request); request = 0; });
  window.addEventListener('pageshow', sync);
  resize(); label();
  const texture = new Image();
  texture.onload = () => {
    patterns = Array.from({length:texture.height/texture.width}, (_, frame) => {
      const tile = document.createElement('canvas');
      tile.width = tile.height = tileSize;
      const t = tile.getContext('2d');
      t.imageSmoothingEnabled = false;
      t.drawImage(texture, 0, frame*texture.width, texture.width, texture.width, 0, 0, tileSize, tileSize);
      return ctx.createPattern(tile, 'repeat');
    });
    sync();
  };
  texture.onerror = () => { button.remove(); canvas.remove(); };
  texture.src = '/assets/nether-portal.png';
}
