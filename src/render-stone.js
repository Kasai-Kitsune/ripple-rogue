// Ripple Rogue — the painting. Every mark is drawn from code.

import {
  TAU,
  C,
  clamp,
  lerp,
  rnd,
  rgba,
  glowSprite,
  fibreTile,
  blobPoints,
  traceSmooth,
  drawBlob,
  brushStroke,
  drawText,
  drawSplat,
  setFont,
  noise1,
  smoothstep,
  mulberry32,
} from './util.js';

export function installStone(Renderer) {
  Renderer.prototype.drawStoneTrail = function (ctx, run) {
    const app = this.app;
    const u = app.S;
    const st = run.stone;
    const trail = st.trail;
    if (trail.length < 3) return;
    const pal = run.brush;
    const rgb = parseInt(pal.trail, 16);
    const cr = (rgb >> 16) & 255;
    const cg = (rgb >> 8) & 255;
    const cb = rgb & 255;
    const n = trail.length;

    ctx.lineCap = 'round';
    for (let i = 1; i < n; i++) {
      const f = i / n;
      const a = f * f * 0.3;
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},${a})`;
      ctx.lineWidth = (0.6 + f * 4.4) * u;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
    // a bright thread down the middle
    ctx.strokeStyle = `rgba(${cr},${cg},${cb},0.55)`;
    ctx.lineWidth = 0.9 * u;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const f = i / n;
      const x = trail[i].x;
      const y = trail[i].y + (1 - f) * 8 * u;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    if (pal.style === 'blossom') {
      for (let i = 0; i < n; i += 6) {
        const p = trail[i];
        ctx.fillStyle = 'rgba(238, 176, 172, 0.4)';
        ctx.beginPath();
        ctx.ellipse(p.x + Math.sin(this.t + i) * 6 * u, p.y + 5 * u, 2.2 * u, 1.2 * u, i, 0, TAU);
        ctx.fill();
      }
    } else if (pal.style === 'bolt') {
      ctx.strokeStyle = 'rgba(235, 214, 156, 0.3)';
      ctx.lineWidth = 1 * u;
      for (let i = 2; i < n - 1; i += 5) {
        ctx.beginPath();
        ctx.moveTo(trail[i].x, trail[i].y);
        ctx.lineTo(trail[i - 2].x + 5 * u, trail[i - 2].y - 6 * u);
        ctx.stroke();
      }
    } else if (pal.style === 'tide') {
      ctx.strokeStyle = 'rgba(160, 214, 214, 0.2)';
      ctx.lineWidth = 1.1 * u;
      ctx.beginPath();
      trail.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y + Math.sin(i * 0.8 + this.t * 4) * 2.4 * u) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
  };

  Renderer.prototype.drawStone = function (ctx, run) {
    const app = this.app;
    const u = app.S;
    const st = run.stone;
    const buoyRatio = clamp(run.buoy / run.maxBuoy, 0, 1);
    const low = buoyRatio < 0.24;
    const pulse = low && !app.calm ? 0.55 + 0.45 * Math.sin(this.t * 7) : 1;
    const glowR = (34 + buoyRatio * 34) * u;
    const rgb = low ? '214, 84, 54' : '246, 208, 142';
    const sprite = glowSprite(rgb, 128);

    // a dark cushion so the stone always reads against the water
    ctx.fillStyle = 'rgba(3, 6, 10, 0.5)';
    ctx.beginPath();
    ctx.arc(st.x, st.y, st.r * 1.9, 0, TAU);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (0.3 + buoyRatio * 0.3) * pulse;
    ctx.drawImage(sprite, st.x - glowR, st.y - glowR, glowR * 2, glowR * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (run.state === 'aim' && !run.aim) {
      ctx.strokeStyle = `rgba(245, 236, 214, ${0.25 * pulse})`;
      ctx.lineWidth = 1 * u;
      ctx.beginPath();
      ctx.ellipse(st.x, app.WL + 2 * u, 14 * u, 3.4 * u, 0, 0, TAU);
      ctx.stroke();
    }

    // a small carved pebble, with a pale rim of starlight
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(st.spin);
    const pts = blobPoints(0, 0, st.r, 3.7, app.calm ? 0 : this.t * 0.4, { wobble: 0.1, points: 12, squash: 0.86 });
    traceSmooth(ctx, pts, true);
    ctx.fillStyle = '#20262F';
    ctx.fill();
    ctx.strokeStyle = 'rgba(8, 11, 17, 0.9)';
    ctx.lineWidth = 1.6 * u;
    ctx.stroke();
    const sheen = ctx.createLinearGradient(-st.r, -st.r, st.r * 0.5, st.r);
    sheen.addColorStop(0, 'rgba(214, 228, 232, 0.5)');
    sheen.addColorStop(0.55, 'rgba(150, 176, 192, 0.08)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.ellipse(-st.r * 0.1, -st.r * 0.2, st.r * 0.68, st.r * 0.5, -0.4, 0, TAU);
    ctx.fill();
    // a carved groove, so it reads as a skipping stone
    ctx.strokeStyle = 'rgba(228, 236, 236, 0.45)';
    ctx.lineWidth = 0.9 * u;
    ctx.beginPath();
    ctx.moveTo(-st.r * 0.45, -st.r * 0.05);
    ctx.quadraticCurveTo(0, st.r * 0.16, st.r * 0.45, -st.r * 0.06);
    ctx.stroke();
    ctx.restore();

    // perfect window ring on the water
    if (run.state === 'flight' && st.vy > 0) {
      const tt = run.timeToWater();
      const win = 0.15 * run.mods.window;
      if (tt >= 0 && tt < 0.7) {
        const ix = st.x + st.vx * tt;
        const p = clamp(tt / 0.7, 0, 1);
        const r = (14 + p * 70) * u;
        ctx.strokeStyle = `rgba(232, 118, 82, ${0.12 + (1 - p) * 0.5})`;
        ctx.lineWidth = (1 + (1 - p) * 1.6) * u;
        ctx.beginPath();
        ctx.ellipse(ix, app.WL + 2 * u, r, r * 0.22, 0, 0, TAU);
        ctx.stroke();
        if (run.windowOpen) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.5;
          const gl = glowSprite('255, 150, 104', 64);
          ctx.drawImage(gl, ix - 40 * u, app.WL - 40 * u, 80 * u, 80 * u);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }
      }
    }

    if (low) {
      const warn = app.calm ? 0.55 : 0.35 + 0.3 * Math.sin(this.t * 7);
      ctx.strokeStyle = `rgba(214, 84, 54, ${warn})`;
      ctx.lineWidth = 1.4 * u;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r + 6 * u + (app.calm ? 0 : Math.sin(this.t * 4) * 2 * u), 0, TAU);
      ctx.stroke();
    }

    if (run.pendingPerfect > 0) {
      ctx.strokeStyle = 'rgba(245, 224, 180, 0.9)';
      ctx.lineWidth = 1.6 * u;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r + 3 * u, 0, TAU);
      ctx.stroke();
    }

    // the lake drinks the stone: ink bleeds over it as it goes down
    if (run.state === 'sinking') {
      const p = clamp(run.sinkT / 1.1, 0, 1);
      ctx.globalAlpha = p * 0.92;
      drawBlob(ctx, st.x, st.y + st.r * 0.5, st.r * (1.1 + p * 2.4), {
        seed: 9.1,
        t: app.calm ? 0 : this.t * 0.6,
        wobble: 0.3,
        points: 14,
        fill: '#05080E',
      });
      ctx.globalAlpha = 1;
    }
  };

  Renderer.prototype.drawAim = function (ctx, run) {
    if (run.state !== 'aim' || !run.aim) return;
    const app = this.app;
    const u = app.S;
    const st = run.stone;
    const pull = run.pullVector(run.aim);
    const p = previewShot(run, pull);
    const last = p.length - 1;

    // one faint curve, then crisp beads of light along it
    if (p.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(238, 228, 206, 0.24)';
      ctx.lineWidth = 0.9 * u;
      ctx.setLineDash([2 * u, 5 * u]);
      traceSmooth(ctx, p, false);
      ctx.stroke();
      ctx.restore();
    }
    for (let i = 0; i < p.length; i++) {
      const f = 1 - i / Math.max(1, p.length);
      ctx.globalAlpha = 0.62 + f * 0.38;
      ctx.fillStyle = i === last ? '#F09A70' : '#F6EFDE';
      ctx.beginPath();
      ctx.arc(p[i].x, p[i].y, (1.3 + f * 2.2) * u, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (p.length) {
      const end = p[last];
      ctx.strokeStyle = 'rgba(240, 154, 112, 0.6)';
      ctx.lineWidth = 1.2 * u;
      ctx.beginPath();
      ctx.ellipse(end.x, app.WL + 2 * u, 16 * u, 4 * u, 0, 0, TAU);
      ctx.stroke();
    }

    const len = Math.hypot(pull.x, pull.y);
    if (len > 2) {
      const power = clamp(len / pull.maxPull, 0, 1);
      const ghostX = st.x - pull.x * 0.5;
      const ghostY = st.y + pull.y * 0.5;
      ctx.strokeStyle = `rgba(232, 224, 205, ${0.22 + power * 0.28})`;
      ctx.lineWidth = 1.6 * u;
      ctx.setLineDash([5 * u, 5 * u]);
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(ghostX, ghostY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(231, 224, 205, 0.2)';
      ctx.beginPath();
      ctx.arc(ghostX, ghostY, st.r * 0.9, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `rgba(229, 119, 80, ${0.55 + power * 0.4})`;
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r + 8 * u + (1 - power) * 10 * u, -Math.PI * 0.6, Math.PI * 0.6);
      ctx.stroke();
    }
  };

  Renderer.prototype.drawProjectiles = function (ctx, run) {
    const u = this.app.S;
    for (const d of run.drops) {
      ctx.fillStyle = '#070A10';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(196, 120, 92, 0.5)';
      ctx.lineWidth = 1 * u;
      ctx.stroke();
    }
    for (const s of run.shards) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(s.vy, s.vx));
      ctx.fillStyle = 'rgba(220, 206, 178, 0.9)';
      ctx.beginPath();
      ctx.moveTo(7 * u, 0);
      ctx.lineTo(-4 * u, 2.4 * u);
      ctx.lineTo(-4 * u, -2.4 * u);
      ctx.fill();
      ctx.restore();
    }
  };

  Renderer.prototype.drawShockwaves = function (ctx, run) {
    const app = this.app;
    const u = app.S;
    const WL = app.WL;
    for (const s of run.shockwaves) {
      const p = clamp(s.t / s.life, 0, 1);
      const r = s.radius * (0.25 + p * 0.95);
      const a = (1 - p) * (s.perfect ? 0.85 : 0.55);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = s.perfect ? `rgba(226, 146, 104, ${a * 0.8})` : `rgba(188, 212, 232, ${a * 0.55})`;
      ctx.lineWidth = (1.8 - p * 1.1) * u;
      ctx.beginPath();
      ctx.ellipse(s.x, WL + 3 * u, r, r * 0.23, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = s.perfect ? `rgba(246, 208, 142, ${a * 0.55})` : `rgba(160, 190, 216, ${a * 0.3})`;
      ctx.lineWidth = 1.2 * u;
      ctx.beginPath();
      ctx.ellipse(s.x, WL + 3 * u, r * 1.22, r * 0.28, 0, 0, TAU);
      ctx.stroke();
      if (s.perfect) {
        ctx.globalAlpha = a * 0.24;
        const gl = glowSprite('240, 150, 100', 64);
        ctx.drawImage(gl, s.x - r, WL - r * 0.35, r * 2, r * 0.7);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
    for (const w of run.waves) {
      const p = w.t / w.life;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.5;
      ctx.strokeStyle = '#CFE4E6';
      ctx.lineWidth = (6 - p * 4) * u;
      ctx.beginPath();
      for (let i = 0; i <= 28; i++) {
        const x = w.x + i * 30 * u + p * 300 * u;
        const y = WL - 30 * u - Math.sin(i * 0.5 + p * 6) * 44 * u;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }
  };

  Renderer.prototype.drawParticles = function (ctx, run) {
    const u = this.app.S;
    for (const p of run.particles) {
      const a = clamp(p.life / p.max, 0, 1);
      if (p.life <= 0) continue;
      if (p.kind === 'ink') {
        ctx.fillStyle = `rgba(${p.color},${a * 0.85})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + a * 0.6), 0, TAU);
        ctx.fill();
      } else if (p.kind === 'spray') {
        ctx.fillStyle = `rgba(${p.color},${a * 0.6})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.8, 0, TAU);
        ctx.fill();
      } else if (p.kind === 'bubble') {
        ctx.strokeStyle = `rgba(168, 196, 216, ${a * 0.5})`;
        ctx.lineWidth = 1 * u;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.stroke();
      } else if (p.kind === 'star' || p.kind === 'spark') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(${p.color},${a * 0.85})`;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        const s = p.size * 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.32, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.32, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === 'ember') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(${p.color},${a * 0.75})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  };

  Renderer.prototype.drawFloaters = function (ctx, run) {
    const u = this.app.S;
    for (const f of run.floaters) {
      const a = clamp(f.life / f.max, 0, 1);
      ctx.globalAlpha = smoothstep(0, 0.2, a) * 0.95;
      drawText(ctx, f.text, f.x, f.y, {
        size: f.size,
        color: f.color,
        align: 'center',
        weight: 700,
        tracking: f.size * 0.08,
        shadow: 'rgba(0,0,0,0.6)',
        shadowBlur: 8 * u,
      });
      ctx.globalAlpha = 1;
    }
  };

  Renderer.prototype.drawBossShadow = function (ctx, run) {
    const b = run.boss;
    if (!b) return;
    const app = this.app;
    const u = app.S;
    const { WL } = app;
    const cx = b.x + b.width * 0.55;
    ctx.globalAlpha = b.active ? 0.55 : 0.35;
    ctx.fillStyle = '#03060B';
    ctx.beginPath();
    ctx.ellipse(cx, WL + 26 * u, b.width * 0.48, 22 * u, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = '#9FC3D2';
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    ctx.ellipse(cx, WL + 30 * u, b.width * 0.42, 20 * u, 0, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  Renderer.prototype.drawBoss = function (ctx, run) {
    const b = run.boss;
    if (!b) return;
    const app = this.app;
    const u = app.S;
    const { WL } = app;
    const dead = b.deadT >= 0;
    const sink = dead ? clamp(b.deadT / 2.2, 0, 1) : 0;
    const alpha = dead ? 1 - sink : 1;
    if (alpha <= 0) return;
    const N = 46;
    const top = [];
    for (let i = 0; i <= N; i++) {
      const x = b.x + (i / N) * b.width;
      let h = run.spineAt(x);
      if (h == null) h = 0;
      if (dead) h *= 1 - sink;
      top.push({ x, y: WL - h + sink * 30 * u });
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(top[0].x, WL + 16 * u);
    for (const p of top) ctx.lineTo(p.x, p.y);
    ctx.lineTo(top[top.length - 1].x, WL + 16 * u);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, WL - 120 * u, 0, WL + 20 * u);
    g.addColorStop(0, '#070D18');
    g.addColorStop(0.5, '#050A12');
    g.addColorStop(1, '#03060C');
    ctx.fillStyle = g;
    ctx.fill();

    // tail fin, sweeping up out of the water at the far end
    ctx.fillStyle = '#0A1322';
    ctx.beginPath();
    ctx.moveTo(b.x + 10 * u, WL + 14 * u);
    ctx.quadraticCurveTo(b.x - 34 * u, WL - 4 * u, b.x - 48 * u, WL - 46 * u);
    ctx.quadraticCurveTo(b.x - 8 * u, WL - 30 * u, b.x + 22 * u, WL - 2 * u);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(150, 184, 202, 0.22)';
    ctx.lineWidth = 1.2 * u;
    ctx.stroke();

    // foam where the back breaks the surface
    ctx.strokeStyle = 'rgba(206, 226, 234, 0.16)';
    ctx.lineWidth = 1.2 * u;
    ctx.beginPath();
    ctx.ellipse(b.x + b.width * 0.5, WL + 3 * u, b.width * 0.46, 9 * u, 0, Math.PI, TAU);
    ctx.stroke();

    // dorsal fins
    for (let i = 3; i < N - 3; i += 6) {
      const p = top[i];
      if (p.y > WL - 12 * u) continue;
      const fh = (11 + 5 * Math.sin(i * 1.7)) * u;
      ctx.fillStyle = 'rgba(9, 15, 25, 0.96)';
      ctx.beginPath();
      ctx.moveTo(p.x - 8 * u, p.y + 2 * u);
      ctx.quadraticCurveTo(p.x - 2 * u, p.y - fh, p.x + 9 * u, p.y - fh * 0.35);
      ctx.quadraticCurveTo(p.x + 2 * u, p.y + 1 * u, p.x + 8 * u, p.y + 2 * u);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(152, 186, 204, 0.2)';
      ctx.lineWidth = 1 * u;
      ctx.stroke();
    }

    // wet ridge highlight
    ctx.strokeStyle = b.flash > 0 ? 'rgba(246, 208, 142, 0.95)' : 'rgba(176, 210, 226, 0.62)';
    ctx.lineWidth = 2.2 * u;
    ctx.beginPath();
    top.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.strokeStyle = b.flash > 0 ? 'rgba(246, 208, 142, 0.3)' : 'rgba(150, 190, 210, 0.16)';
    ctx.lineWidth = 8 * u;
    ctx.stroke();

    // scale arcs
    ctx.strokeStyle = 'rgba(104, 138, 158, 0.14)';
    ctx.lineWidth = 1 * u;
    for (let i = 1; i < N; i += 3) {
      const p = top[i];
      if (p.y > WL - 4 * u) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 26 * u, 18 * u, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    // pale glyphs along the spine
    for (let i = 3; i < N - 2; i += 5) {
      const p = top[i];
      if (p.y > WL - 8 * u) continue;
      const pulse = app.calm ? 0.6 : 0.4 + 0.35 * Math.sin(this.t * 1.6 + i);
      ctx.fillStyle = `rgba(226, 216, 186, ${0.18 + pulse * 0.3})`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 12 * u, 2.4 * u, 1.2 * u, 0, 0, TAU);
      ctx.fill();
    }

    // head, near the right end
    const hx = b.x + b.width * 0.88;
    const hy = WL - 52 * u + sink * 30 * u;
    ctx.fillStyle = '#070C14';
    ctx.beginPath();
    ctx.ellipse(hx, hy, 56 * u, 26 * u, -0.12, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150, 184, 202, 0.22)';
    ctx.lineWidth = 1.2 * u;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 56 * u, 26 * u, -0.12, Math.PI * 0.9, Math.PI * 1.95);
    ctx.stroke();
    // jaw
    ctx.strokeStyle = 'rgba(120, 152, 170, 0.2)';
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    ctx.moveTo(hx - 34 * u, hy + 12 * u);
    ctx.quadraticCurveTo(hx + 6 * u, hy + 24 * u, hx + 40 * u, hy + 8 * u);
    ctx.stroke();
    const eye = b.flash > 0 ? 'rgba(230, 140, 96, 0.95)' : 'rgba(232, 230, 210, 0.85)';
    ctx.fillStyle = eye;
    ctx.beginPath();
    ctx.ellipse(hx + 12 * u, hy - 6 * u, 9 * u, 4.5 * u, -0.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#05080E';
    ctx.beginPath();
    ctx.ellipse(hx + 14 * u, hy - 6 * u, 2.2 * u, 3.4 * u, -0.2, 0, TAU);
    ctx.fill();
    ctx.restore();

    if (b.active) {
      // approach wake
      ctx.strokeStyle = 'rgba(190, 214, 226, 0.22)';
      ctx.lineWidth = 1.4 * u;
      ctx.beginPath();
      ctx.ellipse(b.x + b.width * 0.5, WL + 4 * u, b.width * 0.42, 14 * u, 0, Math.PI, TAU);
      ctx.stroke();
    }
  };
}

function previewShot(run, pull) {
  return run.previewShot(pull);
}
