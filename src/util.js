// Ripple Rogue — math, palette and procedural drawing helpers.

export const TAU = Math.PI * 2;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a || 1), 0, 1);
export const smoothstep = (a, b, v) => {
  const t = invLerp(a, b, v);
  return t * t * (3 - 2 * t);
};
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeOutQuint = (t) => 1 - Math.pow(1 - t, 5);
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export const rnd = (min, max) => min + Math.random() * (max - min);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const chance = (p) => Math.random() < p;
export const sign = (v) => (v < 0 ? -1 : 1);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fract = (x) => x - Math.floor(x);

export function hash1(i, seed = 0) {
  return fract(Math.sin(i * 127.1 + seed * 311.7 + 13.13) * 43758.5453123);
}

export function noise1(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash1(i, seed), hash1(i + 1, seed), u);
}

export function fbm1(x, seed = 0, octaves = 3) {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += noise1(x * freq, seed + i * 7.3) * amp;
    amp *= 0.5;
    freq *= 2.1;
  }
  return v;
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function formatInt(n) {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export const C = {
  ink: '#0E1017',
  inkSoft: '#191D27',
  inkFaint: '#2A3040',
  paper: '#EDE4D1',
  paperWarm: '#E5D9C0',
  paperDeep: '#D8C9AA',
  paperEdge: '#BFAC89',
  vermilion: '#C74B2C',
  vermilionLight: '#E57750',
  jade: '#5E9078',
  jadeLight: '#8DB8A2',
  gold: '#C9A14A',
  goldLight: '#E6C77C',
  plum: '#6E4A62',
  skyTop: '#05070D',
  skyMid: '#0C1321',
  skyHorizon: '#3A4662',
  mist: '#7F8798',
  waterTop: '#22314A',
  waterMid: '#101B2E',
  waterDeep: '#060B16',
  moon: '#F4EFDF',
  wood: '#2A1F18',
  woodLight: '#453226',
  woodDark: '#17100C',
};

export const FONT = {
  display:
    '"Shippori Mincho", "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif',
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
};

// ---------------------------------------------------------------------------
// Cached procedural textures
// ---------------------------------------------------------------------------

const tileCache = new Map();

// Washi: translucent fibres and flecks that can be laid over any ground colour.
export function fibreTile(kind = 'light', size = 512, seed = 17) {
  const key = kind + size + seed;
  if (tileCache.has(key)) return tileCache.get(key);

  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const rand = mulberry32(seed);

  const strokes = kind === 'light' ? 'rgba(58,48,34,' : 'rgba(228,235,255,';
  const flecks = kind === 'light' ? 'rgba(40,34,24,' : 'rgba(200,215,255,';

  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 1 + rand() * 22;
    const a = rand() * TAU;
    const alpha = 0.02 + rand() * 0.055;
    g.strokeStyle = strokes + alpha + ')';
    g.lineWidth = 0.4 + rand() * 0.9;
    const dx = Math.cos(a) * len;
    const dy = Math.sin(a) * len;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox < -len || x + ox > size + len || y + oy < -len || y + oy > size + len) continue;
        g.beginPath();
        g.moveTo(x + ox, y + oy);
        g.lineTo(x + ox + dx, y + oy + dy);
        g.stroke();
      }
    }
  }

  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.4 + rand() * 1.5;
    g.fillStyle = flecks + (0.02 + rand() * 0.05) + ')';
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }

  tileCache.set(key, c);
  return c;
}

const glowCache = new Map();

export function glowSprite(rgb = '255, 231, 172', size = 128) {
  const key = rgb + size;
  if (glowCache.has(key)) return glowCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, `rgba(${rgb},1)`);
  grd.addColorStop(0.22, `rgba(${rgb},0.55)`);
  grd.addColorStop(0.55, `rgba(${rgb},0.14)`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  glowCache.set(key, c);
  return c;
}

// ---------------------------------------------------------------------------
// Shape helpers
// ---------------------------------------------------------------------------

export function pointsAlongSmooth(pts, closed = true) {
  return pts;
}

// A ragged, breathing ink silhouette.
export function blobPoints(cx, cy, r, seed, t, opts = {}) {
  const wobble = opts.wobble == null ? 0.16 : opts.wobble;
  const squash = opts.squash == null ? 1 : opts.squash;
  const n = opts.points || 20;
  const phase = opts.phase || 0;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const k =
      1 +
      wobble *
        (0.62 * Math.sin(a * 3 + seed * 1.7 + phase + t * 0.7) +
          0.3 * Math.sin(a * 5 - seed * 2.3 + phase * 1.7 - t * 1.05) +
          0.2 * Math.sin(a * 8 + seed * 3.1 + phase * 0.4 + t * 0.45));
    pts.push({ x: cx + Math.cos(a) * r * k, y: cy + Math.sin(a) * r * k * squash });
  }
  return pts;
}

export function traceSmooth(ctx, pts, closed = true) {
  const n = pts.length;
  if (n < 2) return;
  ctx.beginPath();
  if (!closed) {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < n - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    ctx.lineTo(pts[n - 1].x, pts[n - 1].y);
    return;
  }
  const first = pts[0];
  const last = pts[n - 1];
  let mx = (last.x + first.x) / 2;
  let my = (last.y + first.y) / 2;
  ctx.moveTo(mx, my);
  for (let i = 0; i < n; i++) {
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    mx = (cur.x + next.x) / 2;
    my = (cur.y + next.y) / 2;
    ctx.quadraticCurveTo(cur.x, cur.y, mx, my);
  }
  ctx.closePath();
}

export function drawBlob(ctx, cx, cy, r, opts = {}) {
  const pts = blobPoints(cx, cy, r, opts.seed || 0, opts.t || 0, opts);
  traceSmooth(ctx, pts, true);
  if (opts.fill) {
    ctx.fillStyle = opts.fill;
    ctx.fill();
  }
  if (opts.stroke) {
    ctx.strokeStyle = opts.stroke;
    ctx.lineWidth = opts.lineWidth || Math.max(1, r * 0.08);
    ctx.stroke();
  }
  return pts;
}

// A tapered brush stroke through a polyline, drawn as a filled ribbon.
export function brushStroke(ctx, pts, width, opts = {}) {
  if (!pts || pts.length < 2) return;
  const w0 = opts.start == null ? width : opts.start;
  const w1 = opts.end == null ? width * 0.3 : opts.end;
  const left = [];
  const right = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const t = i / (pts.length - 1);
    const w = lerp(w0, w1, t) * 0.5;
    left.push({ x: p.x + nx * w, y: p.y + ny * w });
    right.push({ x: p.x - nx * w, y: p.y - ny * w });
  }
  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath();
  if (opts.fill) {
    ctx.fillStyle = opts.fill;
    ctx.fill();
  }
}

export function wavyLine(ctx, x1, y1, x2, y2, amp, waves, seed = 0) {
  const steps = Math.max(8, Math.floor(Math.abs(x2 - x1) / 12));
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = lerp(x1, x2, t);
    const wob = Math.sin(t * waves + seed) * amp + Math.sin(t * waves * 2.3 + seed * 2) * amp * 0.3;
    pts.push({ x, y: lerp(y1, y2, t) + wob });
  }
  return pts;
}

// A hand-brushed bar: uneven edges, soft ends. Used for primary actions.
export function inkBarPath(ctx, x, y, w, h, seed = 1) {
  const nose = Math.min(w * 0.2, h * 0.62);
  ctx.beginPath();
  ctx.moveTo(x + nose, y + h * 0.1);
  for (let i = 1; i <= 9; i++) {
    const t = i / 9;
    ctx.lineTo(x + nose + t * (w - nose * 1.6), y + h * 0.1 + Math.sin(t * 5.1 + seed) * h * 0.032);
  }
  ctx.quadraticCurveTo(x + w, y + h * 0.1, x + w, y + h * 0.5);
  ctx.quadraticCurveTo(x + w, y + h * 0.9, x + w - nose * 0.8, y + h * 0.9);
  for (let i = 1; i <= 9; i++) {
    const t = 1 - i / 9;
    ctx.lineTo(x + nose + t * (w - nose * 1.6), y + h * 0.9 + Math.sin(t * 4.3 + seed * 2.3) * h * 0.03);
  }
  ctx.quadraticCurveTo(x, y + h * 0.9, x, y + h * 0.5);
  ctx.quadraticCurveTo(x, y + h * 0.1, x + nose, y + h * 0.1);
  ctx.closePath();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function rgba(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}

export function mixHex(a, b, t) {
  const pa = parseInt(a.replace('#', ''), 16);
  const pb = parseInt(b.replace('#', ''), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${bl})`;
}

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------

export function setFont(ctx, sizePx, weight = 500, role = 'display', tracking = 0) {
  const family = role === 'sans' ? FONT.sans : role === 'mono' ? FONT.mono : FONT.display;
  ctx.font = `${weight} ${sizePx}px ${family}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${tracking}px`;
}

export function drawText(ctx, str, x, y, opts = {}) {
  const size = opts.size || 16;
  setFont(
    ctx,
    size,
    opts.weight || 500,
    opts.role || 'display',
    opts.tracking == null ? 0 : opts.tracking
  );
  ctx.fillStyle = opts.color || C.paper;
  ctx.textAlign = opts.align || 'left';
  ctx.textBaseline = opts.baseline || 'alphabetic';
  if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
  if (opts.shadow) {
    ctx.shadowColor = opts.shadow;
    ctx.shadowBlur = opts.shadowBlur || 12;
  }
  if (opts.maxWidth) ctx.fillText(str, x, y, opts.maxWidth);
  else ctx.fillText(str, x, y);
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  if (opts.alpha != null) ctx.globalAlpha = 1;
}

export function wrapLines(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawParagraph(ctx, text, x, y, maxWidth, lineHeight, opts = {}) {
  setFont(ctx, opts.size || 15, opts.weight || 500, opts.role || 'display', opts.tracking || 0);
  const lines = wrapLines(ctx, text, maxWidth);
  lines.forEach((line, i) => {
    drawText(ctx, line, x, y + i * lineHeight, opts);
  });
  return lines.length * lineHeight;
}

// A soft irregular ink splat, used for decals and camera splatter.
export function splatPoints(seed, radius, spikes = 9) {
  const rand = mulberry32(seed);
  const pts = [];
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * TAU;
    const r = radius * (0.35 + rand() * 0.75);
    pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    if (rand() > 0.45) {
      const a2 = a + (rand() - 0.5) * 0.5;
      const r2 = radius * (1.05 + rand() * 0.65);
      pts.push({ x: Math.cos(a2) * r2, y: Math.sin(a2) * r2 });
    }
  }
  return pts;
}

export function drawSplat(ctx, x, y, radius, seed, color, alpha = 1, rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  traceSmooth(ctx, splatPoints(seed, radius), true);
  ctx.fill();
  const rand = mulberry32(seed + 91);
  for (let i = 0; i < 5; i++) {
    const a = rand() * TAU;
    const d = radius * (0.9 + rand() * 0.9);
    const r = radius * (0.04 + rand() * 0.11);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export const isCoarsePointer = () => {
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch (e) {
    return false;
  }
};
