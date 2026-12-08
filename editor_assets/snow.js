/* Winter mode: snow caps that settle on buttons and cards, light falling snow
   and New Year stand-ins for the 3D objects.
   Tap a capped button and the snow shakes off, then slowly piles up again.
   Off outside winter unless turned on in the profile; static caps only with reduced motion. */
(() => {
  const root = document.documentElement;
  const KEY = 'lyceum-snow';
  const TARGETS = '.tile, .feature-card, .action, .bottom-nav';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const month = new Date().getMonth();
  const winter = month === 11 || month <= 1;

  let pref = null;
  try { pref = localStorage.getItem(KEY); } catch {}
  let enabled = pref ? pref === 'on' : winter;

  /* ---------- Snow cap shape ---------- */
  // Drawn in real pixels of the element (no stretching), regenerated on resize from a fixed seed,
  // so every button keeps its own drift. Layout of a cap (y grows down):
  //   0 … rim  — the drift above the element's top edge, thickest in the middle;
  //   rim … h  — the front lip of snow hanging over the edge, in its own shade, plus icicles.
  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Catmull-Rom through the points, as cubic Béziers.
  function smooth(pts, move) {
    let d = (move ? 'M' : 'L') + f(pts[0][0]) + ' ' + f(pts[0][1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += 'C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
        f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + f(p2[0]) + ' ' + f(p2[1]);
    }
    return d;
  }
  const f = n => n.toFixed(1);

  let uid = 0;
  function build(cap) {
    const w = Math.round(cap.clientWidth), h = Math.round(cap.clientHeight);
    if (w < 24 || h < 8 || (cap._w === w && cap._h === h)) return;
    cap._w = w; cap._h = h;
    const rnd = rng(cap._seed);
    const style = getComputedStyle(cap);
    const rim = parseFloat(style.getPropertyValue('--cap-lift')) || 8;
    const inset = parseFloat(style.left) || 0;
    const host = cap.parentElement;
    const full = host.clientWidth || w + inset * 2;
    const radius = Math.min(parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0, full / 2, 40);
    // How far the element's top edge drops at x because of its rounded corners.
    const corner = x => {
      const ex = x + inset;
      const d = ex < radius ? radius - ex : ex > full - radius ? ex - (full - radius) : 0;
      return d ? radius - Math.sqrt(Math.max(0, radius * radius - d * d)) : 0;
    };
    const lip = (h - rim) * 0.75;
    const id = 's' + (++uid);

    // Thickness: a soft hump tapering to nothing at the ends, with a few lumps and a little grit.
    const lumps = Array.from({ length: 3 + Math.floor(w / 45) }, () =>
      ({ c: 0.08 + rnd() * 0.84, s: 0.025 + rnd() * 0.09, a: (rnd() - 0.42) * 0.5 }));
    const phase = rnd() * 6, freq = 9 + rnd() * 8, phase2 = rnd() * 6, freq2 = 23 + rnd() * 14;
    const n = Math.max(10, Math.round(w / 5));
    const top = [], bottom = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = u * w;
      const hump = Math.pow(Math.sin(Math.PI * u), 0.45);
      let lump = 1;
      for (const b of lumps) lump += b.a * Math.exp(-(((u - b.c) / b.s) ** 2));
      const base = rim + corner(x);
      // Snow slides off the curve of a corner, so it thins out there.
      const slope = 1 - Math.min(1, corner(x) / Math.max(1, radius * 0.6)) * 0.6;
      const t = (rim - 0.8) * hump * slope * Math.min(1.18, Math.max(0.55, lump)) * (0.95 + rnd() * 0.06);
      const wave = 0.5 + 0.32 * Math.sin(u * freq + phase) + 0.18 * Math.sin(u * freq2 + phase2);
      const sag = lip * Math.pow(Math.sin(Math.PI * u), 1.2) * slope * Math.max(0.2, wave);
      top.push([x, base - t]);
      bottom.push([x, base + sag]);
    }
    const back = bottom.slice().reverse();
    const shape = smooth(top, true) + smooth(back, false) + 'Z';
    // Crease where the flat top turns into the hanging lip.
    const crease = top.map(([x, y], i) => { const b = rim + corner(x); return [x, b - (b - y) * 0.18 + (bottom[i][1] - b) * 0.12]; });
    const face = smooth(crease, true) + smooth(back, false) + 'Z';
    const ridge = smooth(top.map(([x, y]) => [x, y + 0.7]), true);

    // Icicles hanging from the lip.
    let ice = '';
    const icicles = Math.floor(rnd() * 2.2) + (w > 220 ? 1 : 0);
    for (let k = 0; k < icicles; k++) {
      const i = Math.round(n * (0.15 + rnd() * 0.7));
      const [x, y0] = bottom[i];
      const half = 1.2 + rnd() * 1.4, len = 4 + rnd() * 7, y = y0 - 1;
      ice += '<path class="snow-ice" fill="url(#' + id + 'i)" d="M' + f(x - half) + ' ' + f(y) +
        'Q' + f(x - half * 0.5) + ' ' + f(y + len * 0.55) + ' ' + f(x) + ' ' + f(y + len) +
        'Q' + f(x + half * 0.35) + ' ' + f(y + len * 0.5) + ' ' + f(x + half) + ' ' + f(y) + 'Z"/>' +
        '<path fill="none" stroke="rgba(255,255,255,.85)" stroke-width=".6" d="M' + f(x - half * 0.35) + ' ' + f(y + 1) +
        'L' + f(x - half * 0.1) + ' ' + f(y + len * 0.6) + '"/>';
    }

    // Glints on the top surface.
    let sparks = '';
    for (let k = 0; k < 2 + Math.floor(w / 90); k++) {
      const i = Math.round(n * (0.12 + rnd() * 0.76));
      sparks += '<circle class="snow-spark" cx="' + f(top[i][0]) + '" cy="' + f(top[i][1] + 1.6) + '" r=".9" style="animation-delay:' +
        (rnd() * 3.6).toFixed(2) + 's"/>';
    }

    const grain = root.hasAttribute('data-lite') ? '' :
      '<rect width="' + w + '" height="' + h + '" filter="url(#' + id + 'n)" clip-path="url(#' + id + 'c)" opacity=".55"/>';

    cap.firstChild.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    cap.firstChild.innerHTML =
      '<defs>' +
      '<linearGradient id="' + id + 'g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="' + h + '">' +
      '<stop offset="0" stop-color="#ffffff"/><stop offset="' + f(rim / h * 0.8) + '" stop-color="#f8fafe"/>' +
      '<stop offset="' + f(rim / h) + '" stop-color="#edf2fa"/><stop offset="1" stop-color="#dfe7f3"/></linearGradient>' +
      '<linearGradient id="' + id + 'f" gradientUnits="userSpaceOnUse" x1="0" y1="' + f(rim - 1) + '" x2="0" y2="' + h + '">' +
      '<stop offset="0" stop-color="#c9d6ea" stop-opacity="0"/><stop offset=".35" stop-color="#c3d1e8" stop-opacity=".75"/>' +
      '<stop offset="1" stop-color="#a9bbd8" stop-opacity=".95"/></linearGradient>' +
      '<linearGradient id="' + id + 'i" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/>' +
      '<stop offset="1" stop-color="#cfe2ff" stop-opacity=".35"/></linearGradient>' +
      '<clipPath id="' + id + 'c"><path d="' + shape + '"/></clipPath>' +
      '<filter id="' + id + 'n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="1" seed="' +
      Math.floor(rnd() * 99) + '"/><feColorMatrix values="0 0 0 0 .62 0 0 0 0 .7 0 0 0 0 .84 0 0 0 -1.6 .78"/></filter>' +
      '</defs>' +
      '<path fill="url(#' + id + 'g)" d="' + shape + '"/>' +
      '<path fill="url(#' + id + 'f)" d="' + face + '"/>' +
      grain +
      '<path fill="none" stroke="#ffffff" stroke-width="1.1" stroke-opacity=".95" d="' + ridge + '"/>' +
      ice + sparks;
  }

  const sizes = new ResizeObserver(entries => entries.forEach(e => build(e.target)));

  function makeCap() {
    const cap = document.createElement('span');
    cap.className = 'snowcap';
    cap.setAttribute('aria-hidden', 'true');
    cap._seed = Math.floor(Math.random() * 1e9);
    cap.innerHTML = '<svg></svg>';
    return cap;
  }

  function dress(el) {
    if (el.querySelector(':scope > .snowcap')) return;
    const cap = makeCap();
    el.prepend(cap);
    build(cap);
    sizes.observe(cap);
    if (!reduced.matches) cap.classList.add('is-settling');
  }

  function dressAll() {
    if (!enabled) return;
    document.querySelectorAll(TARGETS).forEach(dress);
    swapObjects(true);
  }

  /* ---------- New Year 3D objects ---------- */
  // Usual object → its festive stand-in (builders live in scene3d.js, images in objects/).
  const FESTIVE = { house: 'winter-house', dice: 'gift', bell: 'jingle-bell', calendar: 'tree', hat: 'santa-hat', community: 'snowman' };
  const USUAL = Object.fromEntries(Object.entries(FESTIVE).map(([a, b]) => [b, a]));

  function swapObjects(on) {
    const map = on ? FESTIVE : USUAL;
    document.querySelectorAll('[data-object]').forEach(el => {
      const next = map[el.dataset.object];
      if (!next) return;
      el.dataset.object = next;
      const img = el.querySelector(':scope > img');
      if (img) img.src = '/app/assets/objects/' + next + '.webp';
    });
  }

  function undressAll() {
    sizes.disconnect();
    document.querySelectorAll('.snowcap').forEach(cap => cap.remove());
  }

  // Tiles are re-rendered on every page change, so keep watching for new buttons.
  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; dressAll(); });
  });

  /* ---------- Falling snow + shaken-off flakes on one canvas ---------- */
  const canvas = document.createElement('canvas');
  canvas.className = 'snowfall';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  let flakes = [];
  let bursts = [];
  let raf = 0;
  let w = 0, h = 0, dpr = 1;
  let last = 0;

  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth;
    h = innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  function newFlake(anywhere) {
    const r = 0.8 + Math.random() * 2.2;
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -6,
      r,
      vy: 18 + r * 14 + Math.random() * 10,
      sway: 6 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
      a: 0.35 + Math.random() * 0.5
    };
  }

  function seed() {
    const lite = root.hasAttribute('data-lite');
    const count = Math.round(Math.min(lite ? 18 : 42, (w * h) / (lite ? 22000 : 11000)));
    flakes = Array.from({ length: count }, () => newFlake(true));
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = root.dataset.scheme === 'light' ? '#b9c6dc' : '#ffffff';
    const t = now / 1000;
    for (const f of flakes) {
      f.y += f.vy * dt;
      if (f.y > h + 6) Object.assign(f, newFlake(false));
      const x = f.x + Math.sin(t * 0.8 + f.phase) * f.sway;
      ctx.globalAlpha = f.a;
      ctx.beginPath();
      ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    bursts = bursts.filter(p => (p.life -= dt) > 0);
    for (const p of bursts) {
      p.vy += 520 * dt;
      p.vx *= 0.985;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.min(1, p.life * 1.6);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    schedule();
  }

  function schedule() {
    if (!raf && enabled && !reduced.matches && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
  }

  /* ---------- Shake the snow off on tap ---------- */
  function shake(el) {
    const cap = el.querySelector(':scope > .snowcap');
    if (!cap || cap.classList.contains('is-shaken')) return;
    const box = cap.getBoundingClientRect();
    const n = Math.min(26, Math.max(10, Math.round(box.width / 9)));
    for (let i = 0; i < n; i++) {
      bursts.push({
        x: box.left + Math.random() * box.width,
        y: box.top + box.height * (0.3 + Math.random() * 0.4),
        vx: (Math.random() - 0.5) * 140,
        vy: -60 - Math.random() * 120,
        r: 1 + Math.random() * 2,
        life: 0.7 + Math.random() * 0.5
      });
    }
    cap.classList.remove('is-settling');
    cap.classList.add('is-shaken');
    // Let the drift pile up again a moment later.
    setTimeout(() => {
      cap.classList.remove('is-shaken');
      void cap.offsetWidth;
      cap.classList.add('is-regrow');
    }, 900);
    schedule();
  }

  document.addEventListener('pointerdown', event => {
    if (!enabled || reduced.matches) return;
    const el = event.target.closest?.(TARGETS);
    if (el && !el.matches('.bottom-nav')) shake(el);
  }, { passive: true });

  /* ---------- On / off ---------- */
  function apply(on) {
    enabled = on;
    root.toggleAttribute('data-snow', on);
    const sw = document.querySelector('#snow-switch');
    if (sw) sw.setAttribute('aria-checked', String(on));
    if (on) {
      if (!canvas.isConnected && !reduced.matches) document.body.append(canvas);
      resize();
      seed();
      dressAll();
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-object'] });
      schedule();
    } else {
      observer.disconnect();
      stopLoop();
      canvas.remove();
      bursts = [];
      undressAll();
      swapObjects(false);
    }
  }

  addEventListener('resize', () => { if (enabled) { resize(); seed(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopLoop(); else schedule(); });
  reduced.addEventListener?.('change', () => apply(enabled));

  addEventListener('DOMContentLoaded', () => {
    apply(enabled);
    const sw = document.querySelector('#snow-switch');
    if (!sw) return;
    sw.onclick = () => {
      apply(!enabled);
      try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch {}
      try { window.Telegram?.WebApp?.HapticFeedback?.selectionChanged(); } catch {}
    };
  });
})();
