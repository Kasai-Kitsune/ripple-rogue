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

const pad = (app) => app.safe || { top: 0, right: 0, bottom: 0, left: 0 };

export function pauseRect(app) {
  const s = 36 * app.S;
  const safe = pad(app);
  return { x: app.W - 16 * app.S - safe.right - s, y: 12 * app.S + safe.top, w: s, h: s };
}

export class Renderer {
  constructor(app) {
    this.app = app;
    this.t = 0;
    this.stars = [];
    this.specks = [];
    this.fireflies = [];
    this.fog = [];
    this.resize();
  }

  resize() {
    const app = this.app;
    const rand = mulberry32(9182);
    this.stars = [];
    const count = Math.round(clamp(app.W * app.H / 26000, 30, 110));
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: rand() * app.W,
        y: rand() * app.WL * 0.72,
        r: 0.4 + rand() * 1.3,
        ph: rand() * TAU,
        a: 0.2 + rand() * 0.6,
      });
    }
    this.specks = [];
    for (let i = 0; i < 54; i++) {
      this.specks.push({
        x: rand(),
        y: rand(),
        w: 6 + rand() * 26,
        ph: rand() * TAU,
        a: 0.05 + rand() * 0.14,
      });
    }
    this.fog = [];
    for (let i = 0; i < 5; i++) {
      this.fog.push({
        x: rand(),
        y: 0.15 + rand() * 0.5,
        w: 0.4 + rand() * 0.6,
        sp: 0.002 + rand() * 0.004,
        a: 0.02 + rand() * 0.035,
        ph: rand() * TAU,
      });
    }
    this.fireflies = [];
    for (let i = 0; i < 18; i++) this.spawnFirefly(true);
  }

  spawnFirefly(anywhere) {
    const app = this.app;
    const camX = this.lastCamX || 0;
    this.fireflies.push({
      x: camX + (anywhere ? rnd(-0.1, 1) : rnd(1, 1.35)) * app.W,
      y: app.WL - rnd(30, app.WL * 0.72) * app.S,
      vx: rnd(-6, 6),
      vy: rnd(-4, 4),
      ph: rnd(0, TAU),
      wf: rnd(0.4, 1.1),
      size: rnd(0.7, 1.6),
      fear: 0,
      a: rnd(0.4, 0.9),
    });
  }

  update(dt, run) {
    this.t += dt;
    const app = this.app;
    this.lastCamX = run.camX;
    for (const f of this.fireflies) {
      f.fear = Math.max(0, f.fear - dt);
      const drift = f.fear > 0 ? 1 : 0.35;
      f.vx += Math.sin(this.t * 0.6 + f.ph) * 4 * dt;
      f.vy += Math.cos(this.t * 0.45 + f.ph * 1.7) * 3 * dt;
      f.vx *= Math.exp(-2.2 * dt * drift);
      f.vy *= Math.exp(-2.2 * dt * drift);
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.y = clamp(f.y, 24 * app.S, app.WL - 14 * app.S);
      if (f.x < run.camX - 60) {
        f.x = run.camX + app.W + rnd(10, 160);
        f.y = app.WL - rnd(30, app.WL * 0.7) * app.S;
      }
      if (f.x > run.camX + app.W + 220) f.x = run.camX + rnd(-40, app.W * 0.4);
    }
    if (this.t - run.lastImpactT < 0.45 && run.lastImpactX != null) {
      const ix = run.lastImpactX;
      for (const f of this.fireflies) {
        const dx = f.x - ix;
        const dy = f.y - app.WL;
        const d = Math.hypot(dx, dy);
        if (d < 260 * app.S) {
          const p = 1 - d / (260 * app.S);
          f.vx += (dx / (d || 1)) * 300 * app.S * p;
          f.vy += (dy / (d || 1)) * 260 * app.S * p - 90 * app.S * p;
          f.fear = 1.2;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------

  draw(ctx, run, showHud = true) {
    const app = this.app;
    let shx = 0;
    let shy = 0;
    if (!app.reduced && run.shake > 0.15) {
      const amp = Math.min(run.shake, 18 * app.S);
      shx = Math.sin(this.t * 61 + run.shakeSeed) * amp;
      shy = Math.cos(this.t * 47 + run.shakeSeed) * amp * 0.65;
    }
    ctx.save();
    ctx.translate(shx, shy);
    this.drawSky(ctx, run);
    this.drawWater(ctx, run);
    this.drawCurrents(ctx, run);

    ctx.save();
    ctx.translate(-run.camX, 0);
    if (run.boss) this.drawBossShadow(ctx, run);
    this.drawEnemyReflections(ctx, run);
    this.drawPickups(ctx, run);
    this.drawFire(ctx, run);
    this.drawEnemyBodies(ctx, run);
    this.drawBoss(ctx, run);
    this.drawStoneTrail(ctx, run);
    this.drawAim(ctx, run);
    this.drawStone(ctx, run);
    this.drawProjectiles(ctx, run);
    this.drawShockwaves(ctx, run);
    this.drawParticles(ctx, run);
    this.drawFloaters(ctx, run);
    ctx.restore();

    this.drawFog(ctx, run);
    this.drawFireflies(ctx, run);
    this.drawSplats(ctx, run);
    this.drawAtmosphere(ctx, run);
    if (run.state === 'sinking') this.drawSinking(ctx, run);
    ctx.restore();
    if (showHud) this.drawHUD(ctx, run);
  }

  // Sky, moon, mountains -----------------------------------------------------

  drawSky(ctx, run) {
    const app = this.app;
    const { W, WL, S } = app;
    const g = ctx.createLinearGradient(0, 0, 0, WL);
    g.addColorStop(0, '#04060C');
    g.addColorStop(0.4, '#080D17');
    g.addColorStop(0.74, '#162034');
    g.addColorStop(0.93, '#33405A');
    g.addColorStop(1, '#49526A');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, WL + 2);

    for (const s of this.stars) {
      const tw = 0.55 + 0.45 * Math.sin(this.t * 1.1 + s.ph);
      ctx.globalAlpha = s.a * tw * 0.8;
      ctx.fillStyle = 'rgba(224,232,244,0.9)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const mx = W * 0.76 - run.camX * 0.004;
    const my = WL * 0.27;

    // halo
    const halo = glowSprite('226, 220, 190', 256);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.34;
    const hs = 340 * S;
    ctx.drawImage(halo, mx - hs / 2, my - hs / 2, hs, hs);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    ctx.fillStyle = '#EDE6D2';
    ctx.beginPath();
    ctx.arc(mx, my, 26 * S, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(198,192,170,0.35)';
    ctx.beginPath();
    ctx.arc(mx - 7 * S, my - 5 * S, 5 * S, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mx + 8 * S, my + 7 * S, 3.4 * S, 0, TAU);
    ctx.fill();

    this.drawRidge(ctx, run, 0.03, 118, 0.55, '#080D17', 11);
    this.drawRidge(ctx, run, 0.075, 74, 0.68, '#0A111C', 27);
    this.drawRidge(ctx, run, 0.15, 42, 0.8, '#0E1622', 43);
    this.drawTorii(ctx, run, 780, 0.12, 1.25, 0.85);
    this.drawTorii(ctx, run, 5200, 0.12, 0.9, 0.5);
    this.drawLanterns(ctx, run);

    const mist = ctx.createLinearGradient(0, WL - 110 * S, 0, WL + 2);
    mist.addColorStop(0, 'rgba(126,137,158,0)');
    mist.addColorStop(0.6, 'rgba(126,137,158,0.12)');
    mist.addColorStop(0.9, 'rgba(150,162,182,0.26)');
    mist.addColorStop(1, 'rgba(170,182,200,0.34)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, WL - 110 * S, W, 112 * S);
  }

  drawTorii(ctx, run, worldX, parallax, scale, alpha) {
    const app = this.app;
    const { W, WL, S } = app;
    const x = worldX - run.camX * parallax;
    if (x < -160 * S || x > W + 160 * S) return;
    const h = 64 * scale * S;
    const w = 42 * scale * S;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#070B12';
    ctx.fillRect(x - w * 0.33, WL - h, 3.4 * scale * S, h);
    ctx.fillRect(x + w * 0.33 - 3.4 * scale * S, WL - h, 3.4 * scale * S, h);
    ctx.beginPath();
    ctx.moveTo(x - w * 0.56, WL - h * 0.93);
    ctx.quadraticCurveTo(x, WL - h * 1.04, x + w * 0.56, WL - h * 0.93);
    ctx.lineTo(x + w * 0.52, WL - h * 0.86);
    ctx.quadraticCurveTo(x, WL - h * 0.94, x - w * 0.52, WL - h * 0.86);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - w * 0.4, WL - h * 0.71, w * 0.8, 2.4 * scale * S);
    // a small lamp at the gate
    const gl = glowSprite('255, 196, 120', 32);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.6;
    ctx.drawImage(gl, x - 14 * S, WL - h * 0.58, 28 * S, 28 * S);
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = 'rgba(255, 206, 138, 0.85)';
    ctx.beginPath();
    ctx.arc(x, WL - h * 0.52, 1.4 * S, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawLanterns(ctx, run) {
    const app = this.app;
    const { W, WL, S } = app;
    const span = W + 900 * S;
    for (let i = 0; i < 8; i++) {
      const wx = i * 460 + 120;
      let x = wx - run.camX * 0.2;
      x = ((x % span) + span) % span - 220 * S;
      if (x < -80 || x > W + 80) continue;
      const pulse = 0.55 + 0.45 * Math.sin(this.t * 1.3 + i * 2.1);
      const gl = glowSprite('255, 190, 116', 32);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.22 * pulse;
      ctx.drawImage(gl, x - 12 * S, WL - 16 * S, 24 * S, 24 * S);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(255, 202, 138, 0.8)';
      ctx.beginPath();
      ctx.arc(x, WL - 3 * S, 0.9 * S, 0, TAU);
      ctx.fill();
    }
  }

  drawRidge(ctx, run, parallax, height, alpha, color, seed) {
    const app = this.app;
    const { W, WL, S } = app;
    const off = run.camX * parallax;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-10, WL + 6);
    const step = 9;
    for (let x = -10; x <= W + step; x += step) {
      const n = noise1((x + off) * 0.006, seed) * 0.65 + noise1((x + off) * 0.021, seed + 5) * 0.35;
      const peak = Math.pow(noise1((x + off) * 0.0032, seed + 9), 1.4);
      const h = (n * 0.5 + peak * 0.95) * height * S + 4;
      ctx.lineTo(x, WL - h);
    }
    ctx.lineTo(W + 10, WL + 6);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Water --------------------------------------------------------------------

  drawWater(ctx, run) {
    const app = this.app;
    const { W, H, WL, S } = app;
    const wh = H - WL;
    const mx = W * 0.76 - run.camX * 0.004;

    const g = ctx.createLinearGradient(0, WL, 0, H);
    g.addColorStop(0, '#5B6883');
    g.addColorStop(0.018, '#3C4E6B');
    g.addColorStop(0.08, '#263A55');
    g.addColorStop(0.26, '#142238');
    g.addColorStop(0.56, '#0A1322');
    g.addColorStop(1, '#03060C');
    ctx.fillStyle = g;
    ctx.fillRect(0, WL, W, wh);

    // the moon lies on the water in a soft, broken pool
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, WL, W, wh);
    ctx.clip();
    for (let i = 0; i < 3; i++) {
      const py = WL + wh * (0.02 + i * 0.16);
      const rx = (120 + i * 62) * S;
      const ry = (26 + i * 22) * S;
      const pool = ctx.createRadialGradient(mx, py, 0, mx, py, rx);
      pool.addColorStop(0, `rgba(206, 218, 230, ${0.16 - i * 0.035})`);
      pool.addColorStop(0.5, `rgba(170, 192, 214, ${0.05 - i * 0.012})`);
      pool.addColorStop(1, 'rgba(150, 178, 204, 0)');
      ctx.fillStyle = pool;
      ctx.save();
      ctx.translate(mx, py);
      ctx.scale(1, 0.34);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // horizon: a breath of light, not a seam
    const hg = ctx.createLinearGradient(0, 0, W, 0);
    hg.addColorStop(0, 'rgba(214, 224, 236, 0)');
    hg.addColorStop(0.22, 'rgba(214, 224, 236, 0.09)');
    hg.addColorStop(0.68, 'rgba(222, 230, 240, 0.16)');
    hg.addColorStop(1, 'rgba(214, 224, 236, 0)');
    ctx.strokeStyle = hg;
    ctx.lineWidth = 1 * S;
    ctx.beginPath();
    ctx.moveTo(0, WL + 0.5);
    ctx.lineTo(W, WL + 0.5);
    ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const x = ((i * 173 + this.t * 2) % W);
      const a = 0.1 + 0.12 * Math.abs(Math.sin(this.t * 1.6 + i));
      ctx.fillStyle = `rgba(214, 226, 238, ${a})`;
      ctx.fillRect(x, WL - 0.6 * S, (8 + (i % 4) * 5) * S, 0.7 * S);
    }

    // moon dashes
    for (let i = 0; i < 26; i++) {
      const p = i / 26;
      const y = WL + Math.pow(p, 1.75) * wh * 0.78 + 2;
      const w = (18 + p * 92) * S * (0.65 + 0.35 * Math.sin(this.t * 0.9 + i * 1.4));
      const x = mx + Math.sin(this.t * 0.6 + i * 0.8) * (2 + p * 22) * S;
      ctx.fillStyle = `rgba(214, 222, 228, ${(0.16 - p * 0.1) * (0.6 + 0.4 * Math.sin(this.t * 1.3 + i))})`;
      ctx.fillRect(x - w / 2, y, w, (1 + p * 2.4) * S);
    }

    // drifting ink washes give the surface a painted body
    for (let i = 0; i < 5; i++) {
      const x = ((i * 337 + this.t * (3 + i) - run.camX * 0.02) % (W + 500)) - 250;
      const y = WL + wh * (0.2 + i * 0.15);
      const rx = (180 + i * 60) * S;
      const ry = (10 + i * 4) * S;
      const wg = ctx.createRadialGradient(x, y, 0, x, y, rx);
      wg.addColorStop(0, 'rgba(4, 8, 14, 0.24)');
      wg.addColorStop(1, 'rgba(4, 8, 14, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
      ctx.fill();
    }

    // rolling crests, two families, broken into strokes
    for (let i = 0; i < 15; i++) {
      const p = i / 15;
      const base = WL + 4 * S + Math.pow(p, 1.62) * wh * 0.9;
      const amp = (0.8 + p * 4.2) * S;
      const alpha = 0.04 + p * 0.1;
      const stride = 16 * S;
      const scroll = run.camX * (0.02 + p * 0.07);
      const segments = 3;
      for (let sIdx = 0; sIdx < segments; sIdx++) {
        const a = alpha * (0.5 + sIdx * 0.3);
        ctx.strokeStyle = `rgba(172, 198, 219, ${a})`;
        ctx.lineWidth = (0.5 + p * 1.7) * S;
        ctx.beginPath();
        const x0 = (sIdx / segments) * W - 20;
        const x1 = ((sIdx + 1) / segments) * W + 20;
        for (let x = x0; x <= x1; x += stride) {
          const wx = (x + scroll) * 0.011 + i * 1.7;
          const edge = Math.sin((x / W) * Math.PI);
          const y = base + Math.sin(wx + this.t * (0.4 + p * 0.7)) * amp * edge + Math.sin(wx * 2.6 - this.t * 0.6) * amp * 0.4 * edge;
          if (x === x0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    // a near haze gives the water depth and hides the repetition of strokes
    const near = ctx.createLinearGradient(0, WL + wh * 0.45, 0, H);
    near.addColorStop(0, 'rgba(4, 8, 14, 0)');
    near.addColorStop(0.6, 'rgba(4, 8, 14, 0.26)');
    near.addColorStop(1, 'rgba(3, 5, 10, 0.5)');
    ctx.fillStyle = near;
    ctx.fillRect(0, WL, W, wh);

    // two soft, long swells for body
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const y = WL + wh * (0.26 + i * 0.2);
      const offs = (this.t * (4 + i * 3) - run.camX * 0.02) % (W + 480);
      const x0 = offs - 240;
      ctx.strokeStyle = `rgba(152, 182, 206, ${0.05 - i * 0.01})`;
      ctx.lineWidth = (5 + i * 4) * S;
      ctx.beginPath();
      ctx.moveTo(x0 - 220 * S, y);
      ctx.quadraticCurveTo(x0, y - 7 * S, x0 + 220 * S, y);
      ctx.stroke();
    }

    // caustic flecks
    const drift = run.camX * 0.06;
    for (const s of this.specks) {
      const y = WL + 12 * S + s.y * wh * 0.72;
      const x = ((s.x * W * 2 - drift) % (W + 100)) - 50;
      const a = s.a * (0.4 + 0.6 * Math.abs(Math.sin(this.t * 1.2 + s.ph)));
      ctx.fillStyle = `rgba(200,220,236,${a * 0.75})`;
      ctx.fillRect(x, y, s.w * S * (0.6 + 0.4 * Math.sin(s.ph + this.t)), 0.9 * S);
    }

    this.drawRipples(ctx, run);
  }

  drawRipples(ctx, run) {
    const app = this.app;
    const { W, WL, H, S } = app;
    ctx.save();
    ctx.translate(-run.camX, 0);
    for (const r of run.ripples) {
      const sx = r.x;
      if (sx < run.camX - 260 || sx > run.camX + W + 260) continue;
      const p = clamp(r.life / r.max, 0, 1);
      const depth = r.depth;
      const y = WL + 5 * S + depth * (H - WL) * 0.62;
      const ry = (1.6 + depth * 5.4) * S;
      const alpha = Math.sin((1 - p) * Math.PI * 0.9) * 0.5 * r.strength;
      if (alpha <= 0.01) continue;
      for (let k = 0; k < 2; k++) {
        ctx.strokeStyle =
          r.kind === 'boss'
            ? `rgba(176,204,214,${alpha * 0.65})`
            : `rgba(190,214,232,${alpha * (k ? 0.55 : 1)})`;
        ctx.lineWidth = (1.4 - k * 0.5) * S;
        ctx.beginPath();
        ctx.ellipse(sx, y + k * 2.2 * S, r.r * (1 + k * 0.32), ry * (1 + k * 0.3), 0, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawCurrents(ctx, run) {
    const b = run.boss;
    if (!b || !b.active) return;
    const app = this.app;
    const { W, H, WL, S } = app;
    const dir = Math.sign(b.current) || 1;
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = '#AFC8D6';
    for (let i = 0; i < 7; i++) {
      const y = WL + (0.14 + i * 0.1) * (H - WL);
      const phase = this.t * (0.7 + i * 0.1) * dir;
      ctx.lineWidth = (0.7 + i * 0.12) * S;
      ctx.beginPath();
      for (let x = -20; x <= W + 20; x += 16 * S) {
        const yy = y + Math.sin(x * 0.012 + phase + i) * (2 + i * 1.1) * S;
        if (x < 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const y = WL + (0.2 + i * 0.1) * (H - WL);
      const x = ((this.t * 60 * dir + i * 210) % (W + 200)) - 100;
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 22 * dir * S, y - 1.6 * S);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Entities -----------------------------------------------------------------

  drawEnemyReflections(ctx, run) {
    const app = this.app;
    const { WL, S } = app;
    for (const e of run.enemies) {
      if (e.dead) continue;
      if (e.type === 'drifter' || e.type === 'kraken' || e.type === 'splatter') {
        const r = e.type === 'kraken' ? e.r * 1.5 : e.r * 1.35;
        ctx.globalAlpha = e.type === 'kraken' ? 0.34 : 0.26;
        ctx.fillStyle = '#04080E';
        ctx.beginPath();
        ctx.ellipse(e.x, WL + 6 * S, r, r * 0.26, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 0.12;
        ctx.strokeStyle = '#B6D2DE';
        ctx.lineWidth = 1 * S;
        ctx.beginPath();
        ctx.ellipse(e.x, WL + 8 * S, r * 1.15, r * 0.25, 0, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  drawEnemyBodies(ctx, run) {
    const app = this.app;
    const t = this.t;
    for (const e of run.enemies) {
      if (e.x < run.camX - 160 || e.x > run.camX + app.W + 220) continue;
      const alpha = e.dead ? 1 - clamp(e.deathT / 0.85, 0, 1) : 1;
      if (alpha <= 0) continue;
      ctx.globalAlpha = alpha;
      if (e.type === 'drifter') this.drawDrifter(ctx, e, t);
      else if (e.type === 'weed') this.drawWeed(ctx, e, t);
      else if (e.type === 'kraken') this.drawKraken(ctx, e, t);
      else if (e.type === 'leaper') this.drawLeaper(ctx, e, t);
      else if (e.type === 'splatter') this.drawSplatter(ctx, e, t);
      ctx.globalAlpha = 1;
    }
  }

  drawDrifter(ctx, e, t) {
    const app = this.app;
    const u = app.S;
    const r = e.r * (1 + (e.dead ? e.deathT * 1.4 : 0));
    // two short tendrils, like ink lifted from the page
    ctx.strokeStyle = 'rgba(8, 12, 19, 0.8)';
    ctx.lineWidth = 1.7 * u;
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const a = -Math.PI * 0.68 + i * 0.32 + Math.sin(t * 1.1 + e.seed + i) * 0.06;
      ctx.beginPath();
      ctx.moveTo(e.x + Math.cos(a) * r * 0.8, e.y + Math.sin(a) * r * 0.8);
      ctx.quadraticCurveTo(
        e.x + Math.cos(a) * (r + 3 * u),
        e.y + Math.sin(a) * (r + 5 * u),
        e.x + Math.cos(a + 0.14) * (r + 2 * u),
        e.y + Math.sin(a + 0.14) * (r + 9 * u)
      );
      ctx.stroke();
    }
    drawBlob(ctx, e.x, e.y, r, {
      seed: e.seed,
      t,
      wobble: 0.2,
      points: 16,
      fill: e.hit > 0 ? '#3A2020' : '#0A0E16',
      stroke: 'rgba(160, 196, 212, 0.38)',
      lineWidth: 1.3 * u,
    });
    // wet sheen
    ctx.globalAlpha *= 0.62;
    drawBlob(ctx, e.x - r * 0.2, e.y - r * 0.26, r * 0.42, {
      seed: e.seed + 2,
      t: t * 0.7,
      wobble: 0.3,
      fill: 'rgba(110, 146, 168, 0.28)',
    });
    ctx.globalAlpha /= 0.62;
    ctx.fillStyle = 'rgba(232, 238, 230, 0.75)';
    ctx.beginPath();
    ctx.arc(e.x + r * 0.16, e.y - r * 0.18, 1.5 * u, 0, TAU);
    ctx.fill();
    // where it touches the water
    ctx.strokeStyle = 'rgba(186, 214, 226, 0.34)';
    ctx.lineWidth = 1 * u;
    ctx.beginPath();
    ctx.ellipse(e.x, app.WL + 1.5 * u, r * 1.2, r * 0.3, 0, 0, TAU);
    ctx.stroke();
  }

  drawWeed(ctx, e, t) {
    const app = this.app;
    const u = app.S;
    const WL = app.WL;
    const up = e.up || 0;
    const h = e.height * up;
    if (h < 2) {
      ctx.fillStyle = '#080C13';
      ctx.beginPath();
      ctx.ellipse(e.x, WL + 1 * u, 10 * u, 3 * u, 0, 0, TAU);
      ctx.fill();
      return;
    }
    const sway = Math.sin(t * 1.25 + e.sway) * (7 + up * 9) * u;
    const pts = [
      { x: e.x, y: WL + 2 * u },
      { x: e.x + sway * 0.25, y: WL - h * 0.36 },
      { x: e.x + sway * 0.7, y: WL - h * 0.72 },
      { x: e.x + sway, y: WL - h },
    ];
    brushStroke(ctx, pts, 0, { start: 15 * u, end: 2.2 * u, fill: '#0A0F18' });
    brushStroke(ctx, pts, 0, { start: 15 * u, end: 2.2 * u, fill: 'rgba(6,9,15,0.7)' });
    // red tip
    ctx.fillStyle = 'rgba(199,75,44,0.85)';
    ctx.beginPath();
    ctx.ellipse(e.x + sway, WL - h - 1 * u, 2.6 * u, 5 * u, sway * 0.02, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,190,206,0.18)';
    ctx.lineWidth = 1.1 * u;
    ctx.beginPath();
    ctx.moveTo(e.x - 6 * u, WL - h * 0.5);
    ctx.quadraticCurveTo(e.x + sway * 0.4 - 4 * u, WL - h * 0.72, e.x + sway - 2 * u, WL - h * 0.95);
    ctx.stroke();
    if (e.hit > 0) {
      ctx.strokeStyle = 'rgba(210,110,80,0.75)';
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.moveTo(e.x - 10 * u, WL - h * 0.4);
      ctx.lineTo(e.x + 10 * u, WL - h * 0.6);
      ctx.stroke();
    }
  }

  drawKraken(ctx, e, t) {
    const app = this.app;
    const u = app.S;
    const WL = app.WL;
    const r = e.r;
    const dmg = 1 - e.hp / e.maxHp;
    const wob = 0.16 + dmg * 0.16;

    // arms
    for (let i = 0; i < e.arms; i++) {
      const a = -Math.PI * 0.92 + (i / (e.arms - 1)) * Math.PI * 0.84;
      const sway = Math.sin(t * 0.9 + e.seed + i * 1.3) * 0.16;
      const len = r * (1.5 + 0.35 * Math.sin(e.seed + i * 2.1));
      const ox = Math.cos(a) * r * 0.6;
      const oy = Math.sin(a) * r * 0.3;
      const mx = e.x + ox + Math.cos(a) * len * 0.5;
      const my = WL + oy * 0.4 + len * 0.1;
      const ex = e.x + ox + Math.cos(a + sway) * len;
      const ey = WL + oy * 0.3 + Math.sin(a + sway) * len * 0.1 + 6 * u;
      const pts = [
        { x: e.x + ox * 0.4, y: e.y + oy * 0.2 },
        { x: lerp(e.x, mx, 0.7), y: lerp(e.y, my, 0.7) },
        { x: mx, y: my },
        { x: ex, y: ey },
      ];
      brushStroke(ctx, pts, 0, { start: r * 0.22, end: 1.6 * u, fill: 'rgba(8,12,19,0.94)' });
      brushStroke(ctx, pts, 0, { start: r * 0.16, end: 1.2 * u, fill: 'rgba(18,27,40,0.7)' });
    }

    drawBlob(ctx, e.x, e.y, r, {
      seed: e.seed,
      t,
      wobble: wob,
      points: 22,
      fill: e.hit > 0 ? '#241A24' : '#080C14',
      stroke: 'rgba(140,174,192,0.24)',
      lineWidth: 1.4 * u,
    });
    drawBlob(ctx, e.x - r * 0.16, e.y - r * 0.22, r * 0.55, {
      seed: e.seed + 4,
      t: t * 0.6,
      wobble: 0.3,
      fill: 'rgba(64,92,116,0.12)',
    });
    // eye
    const ex = e.x + r * 0.1;
    const ey = e.y - r * 0.16;
    ctx.fillStyle = 'rgba(232,236,226,0.8)';
    ctx.beginPath();
    ctx.ellipse(ex, ey, r * 0.13, r * 0.06, -0.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#070A10';
    ctx.beginPath();
    ctx.arc(ex + r * 0.01, ey, r * 0.035, 0, TAU);
    ctx.fill();
    // damage cracks
    if (dmg > 0.15) {
      ctx.strokeStyle = `rgba(199,75,44,${0.3 + dmg * 0.4})`;
      ctx.lineWidth = 1.2 * u;
      for (let i = 0; i < 3; i++) {
        const a = e.seed + i * 2.2;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(a) * r * 0.2, e.y + Math.sin(a) * r * 0.2);
        ctx.lineTo(e.x + Math.cos(a) * r * 0.8, e.y + Math.sin(a) * r * 0.75);
        ctx.stroke();
      }
    }
  }

  drawLeaper(ctx, e, t) {
    const app = this.app;
    const u = app.S;
    const WL = app.WL;
    if (e.breachT < 0) {
      // shadow under the surface
      const pulse = e.breachT > -0.45 ? 1 : 0.55;
      ctx.globalAlpha *= 0.5 * pulse;
      ctx.fillStyle = '#03060C';
      ctx.beginPath();
      ctx.ellipse(e.x, WL + 7 * u, e.r * 1.9, e.r * 0.42, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha /= 0.5 * pulse;
      ctx.strokeStyle = 'rgba(154,186,204,0.18)';
      ctx.lineWidth = 1 * u;
      ctx.beginPath();
      ctx.ellipse(e.x, WL + 8 * u, e.r * 1.55, e.r * 0.3, 0, 0, TAU);
      ctx.stroke();
      return;
    }
    const phase = clamp(e.breachT / 0.8, 0, 1);
    const topY = e.y;
    const bend = Math.sin(t * 3 + e.seed) * 5 * u;
    ctx.strokeStyle = '#070B13';
    ctx.lineCap = 'round';
    ctx.lineWidth = e.r * 0.9;
    ctx.beginPath();
    ctx.moveTo(e.x, WL + 4 * u);
    ctx.quadraticCurveTo(e.x + bend, (WL + topY) / 2, e.x, topY + e.r * 0.5);
    ctx.stroke();
    drawBlob(ctx, e.x, topY, e.r * 0.85, {
      seed: e.seed,
      t,
      wobble: 0.18,
      fill: '#0A0E17',
      stroke: 'rgba(155,190,208,0.3)',
      lineWidth: 1.2 * u,
    });
    // jaw
    ctx.strokeStyle = 'rgba(224,230,222,0.75)';
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    ctx.moveTo(e.x - e.r * 0.4, topY - e.r * 0.2);
    ctx.lineTo(e.x + e.r * 0.4, topY - e.r * 0.2);
    ctx.stroke();
    ctx.fillStyle = '#E6E3D6';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(e.x + i * e.r * 0.24 - 2 * u, topY - e.r * 0.2);
      ctx.lineTo(e.x + i * e.r * 0.24, topY + e.r * 0.08);
      ctx.lineTo(e.x + i * e.r * 0.24 + 2 * u, topY - e.r * 0.2);
      ctx.fill();
    }
    // splash
    ctx.strokeStyle = 'rgba(190,214,230,0.4)';
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.ellipse(e.x, WL + 3 * u, e.r * (2.2 - phase), e.r * 0.32, 0, 0, Math.PI);
    ctx.stroke();
  }

  drawSplatter(ctx, e, t) {
    const app = this.app;
    const u = app.S;
    const r = e.r;
    drawBlob(ctx, e.x, e.y, r, {
      seed: e.seed,
      t,
      wobble: 0.24,
      fill: e.hit > 0 ? '#2A1A20' : '#0A0D15',
      stroke: 'rgba(150,184,200,0.26)',
      lineWidth: 1.2 * u,
    });
    if (e.charge > 0) {
      const gl = glowSprite('226, 112, 74', 64);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= 0.8;
      ctx.drawImage(gl, e.x - r, e.y - r, r * 2, r * 2);
      ctx.globalAlpha /= 0.8;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.fillStyle = '#04070C';
    ctx.beginPath();
    ctx.ellipse(e.x + r * 0.05, e.y - r * 0.1, r * 0.32, r * 0.22, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(196,76,48,0.55)';
    ctx.lineWidth = 1.2 * u;
    ctx.beginPath();
    ctx.ellipse(e.x + r * 0.05, e.y - r * 0.1, r * 0.38, r * 0.28, 0, 0, TAU);
    ctx.stroke();
  }

  drawPickups(ctx, run) {
    const app = this.app;
    const u = app.S;
    for (const p of run.pickups) {
      if (p.taken) continue;
      const bob = Math.sin(this.t * 2 + p.seed) * 3 * u;
      const gl = glowSprite('230, 199, 124', 64);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55;
      ctx.drawImage(gl, p.x - 26 * u, p.y + bob - 26 * u, 52 * u, 52 * u);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#E7CE92';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + bob, 4.2 * u, 5.4 * u, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,250,232,0.9)';
      ctx.beginPath();
      ctx.ellipse(p.x - 1.2 * u, p.y + bob - 1.6 * u, 1.1 * u, 1.4 * u, 0, 0, TAU);
      ctx.fill();
    }
  }

  drawFire(ctx, run) {
    const app = this.app;
    const u = app.S;
    for (const f of run.fire) {
      const a = clamp(f.life / f.max, 0, 1);
      const gl = glowSprite('255, 128, 60', 64);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * 0.5;
      const s = (28 + Math.sin(this.t * 7 + f.seed) * 6) * u;
      ctx.drawImage(gl, f.x - s / 2, app.WL - s / 2, s, s * 0.7);
      ctx.globalAlpha = a * 0.5;
      ctx.fillStyle = 'rgba(255, 178, 96, 0.7)';
      ctx.beginPath();
      ctx.ellipse(f.x, app.WL + 1 * u, 9 * u * a, 2 * u * a, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // The stone ----------------------------------------------------------------

  drawStoneTrail(ctx, run) {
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
  }

  drawStone(ctx, run) {
    const app = this.app;
    const u = app.S;
    const st = run.stone;
    const buoyRatio = clamp(run.buoy / run.maxBuoy, 0, 1);
    const low = buoyRatio < 0.24;
    const pulse = low ? 0.55 + 0.45 * Math.sin(this.t * 7) : 1;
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
    const pts = blobPoints(0, 0, st.r, 3.7, this.t * 0.4, { wobble: 0.1, points: 12, squash: 0.86 });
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
      ctx.strokeStyle = `rgba(214, 84, 54, ${0.35 + 0.3 * Math.sin(this.t * 7)})`;
      ctx.lineWidth = 1.4 * u;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r + 6 * u + Math.sin(this.t * 4) * 2 * u, 0, TAU);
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
        t: this.t * 0.6,
        wobble: 0.3,
        points: 14,
        fill: '#05080E',
      });
      ctx.globalAlpha = 1;
    }
  }

  drawAim(ctx, run) {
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
  }

  drawProjectiles(ctx, run) {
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
  }

  drawShockwaves(ctx, run) {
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
  }

  drawParticles(ctx, run) {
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
  }

  drawFloaters(ctx, run) {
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
  }

  drawBossShadow(ctx, run) {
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
  }

  drawBoss(ctx, run) {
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
      const pulse = 0.4 + 0.35 * Math.sin(this.t * 1.6 + i);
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
  }

  // Atmosphere ---------------------------------------------------------------

  drawFog(ctx, run) {
    const app = this.app;
    const { W, WL, H } = app;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const f of this.fog) {
      const x = ((f.x + this.t * f.sp) % 1.4 - 0.2) * W;
      const y = WL - (1 - f.y) * WL * 0.5;
      const rx = f.w * W * 0.5;
      const ry = rx * 0.28;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
      g.addColorStop(0, `rgba(126, 120, 146, ${f.a})`);
      g.addColorStop(0.6, `rgba(110, 108, 132, ${f.a * 0.4})`);
      g.addColorStop(1, 'rgba(100, 100, 120, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y + Math.sin(this.t * 0.2 + f.ph) * 8, rx, ry, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  drawFireflies(ctx, run) {
    const app = this.app;
    const u = app.S;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.fireflies) {
      const sx = f.x - run.camX;
      if (sx < -40 || sx > app.W + 40) continue;
      const blink = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(this.t * 2.2 + f.ph * 2));
      const gl = glowSprite('255, 226, 148', 64);
      const s = 11 * u * f.size;
      ctx.globalAlpha = f.a * blink * 0.24;
      ctx.drawImage(gl, sx - s / 2, f.y - s / 2, s, s);
      ctx.globalAlpha = f.a * blink;
      ctx.fillStyle = 'rgba(255, 240, 186, 0.95)';
      ctx.beginPath();
      ctx.arc(sx, f.y, 0.95 * u * f.size, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = f.a * blink * 0.35;
      ctx.strokeStyle = 'rgba(255, 226, 148, 0.8)';
      ctx.lineWidth = 0.8 * u;
      ctx.beginPath();
      ctx.moveTo(sx, f.y);
      ctx.lineTo(sx - f.vx * 0.08, f.y - f.vy * 0.08);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawSplats(ctx, run) {
    const app = this.app;
    for (const s of run.splats) {
      const p = clamp(s.life / s.max, 0, 1);
      const a = smoothstep(0, 0.15, 1 - p);
      const x = s.nx * app.W;
      const y = s.ny * app.H;
      const r = s.r * Math.min(app.W, app.H);
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      drawSplat(ctx, x, y, r, s.seed, '#120A10', 1, s.wobble);
      ctx.globalAlpha = a * 0.35;
      drawSplat(ctx, x - r * 0.1, y - r * 0.12, r * 0.6, s.seed + 3, 'rgba(226, 214, 202, 0.16)', 1, 0);
      ctx.restore();
    }
  }

  drawAtmosphere(ctx, run) {
    const app = this.app;
    const { W, H } = app;
    if (!this.grainPattern) this.grainPattern = ctx.createPattern(fibreTile('light', 512, 17), 'repeat');
    if (this.grainPattern) {
      ctx.save();
      ctx.globalAlpha = 0.05;
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    const vg = ctx.createRadialGradient(
      W * 0.5,
      app.WL * 0.8,
      Math.min(W, H) * 0.25,
      W * 0.5,
      app.WL * 0.8,
      Math.max(W, H) * 0.78
    );
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.68, 'rgba(0,0,0,0.18)');
    vg.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    if (run.buoy / run.maxBuoy < 0.25 && run.state === 'flight') {
      const p = 0.5 + 0.5 * Math.sin(this.t * 5.5);
      const edge = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.62);
      edge.addColorStop(0, 'rgba(179, 58, 34, 0)');
      edge.addColorStop(1, `rgba(179, 58, 34, ${0.22 + p * 0.16})`);
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, W, H);
    }

    if (run.flash > 0.01) {
      ctx.fillStyle = `rgba(255, 238, 214, ${run.flash * 0.2})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  drawSinking(ctx, run) {
    const app = this.app;
    const p = smoothstep(0, 1.35, run.sinkT);
    ctx.fillStyle = `rgba(3, 5, 9, ${p * 0.72})`;
    ctx.fillRect(0, 0, app.W, app.H);
    const inkTop = app.WL - 60 * app.S;
    ctx.fillStyle = `rgba(6, 9, 15, ${p * 0.9})`;
    ctx.beginPath();
    ctx.moveTo(0, inkTop + 40 * app.S);
    for (let x = 0; x <= app.W + 20; x += 20) {
      ctx.lineTo(x, inkTop + Math.sin(x * 0.021 + this.t) * 12 * app.S);
    }
    ctx.lineTo(app.W, app.H);
    ctx.lineTo(0, app.H);
    ctx.closePath();
    ctx.fill();
  }

  // HUD ----------------------------------------------------------------------

  drawHUD(ctx, run) {
    const app = this.app;
    const { W, H, S } = app;
    const safe = pad(app);
    const left = 18 * S + safe.left;
    const top = 18 * S + safe.top;
    const right = W - 18 * S - safe.right;

    // wave + timer
    ctx.globalAlpha = 0.62;
    drawText(ctx, `WAVE ${String(run.wave).padStart(2, '0')}`, left, top + 10 * S, {
      size: 9 * S,
      role: 'sans',
      weight: 600,
      tracking: 2.4 * S,
      color: '#EDE4D1',
    });
    ctx.globalAlpha = 1;
    const barW = 78 * S;
    const prog = clamp(run.waveTime / 30, 0, 1);
    ctx.fillStyle = 'rgba(237, 228, 209, 0.16)';
    ctx.fillRect(left, top + 20 * S, barW, 1.4 * S);
    ctx.fillStyle = 'rgba(199, 75, 44, 0.8)';
    ctx.fillRect(left, top + 20 * S, barW * prog, 1.4 * S);

    // distance, the quiet number
    const ken = Math.max(0, Math.round((run.stone.x - run.startX) / (64 * S)));
    drawText(ctx, String(ken), W / 2, top + 20 * S, {
      size: 24 * S,
      weight: 500,
      color: 'rgba(237,228,209,0.82)',
      align: 'center',
      tracking: -0.4 * S,
    });
    drawText(ctx, 'ken', W / 2, top + 33 * S, {
      size: 7.5 * S,
      role: 'sans',
      weight: 500,
      tracking: 2.6 * S,
      color: 'rgba(237,228,209,0.36)',
      align: 'center',
    });

    // ink + pause
    this.drawPause(ctx, app);
    const pr = pauseRect(app);
    ctx.fillStyle = 'rgba(230, 199, 124, 0.9)';
    ctx.beginPath();
    ctx.ellipse(pr.x - 26 * S, top + 18 * S, 3.6 * S, 4.6 * S, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.72;
    drawText(ctx, String(run.ink), pr.x - 38 * S, top + 22 * S, {
      size: 12 * S,
      role: 'sans',
      weight: 600,
      tracking: 0.6 * S,
      color: '#E7D9BC',
      align: 'right',
    });
    ctx.globalAlpha = 1;

    if (run.boss && run.boss.active) {
      const bw = Math.min(W * 0.62, 420 * S);
      const bx = (W - bw) / 2;
      const by = top + 52 * S;
      ctx.globalAlpha = 0.42;
      drawText(ctx, 'THE LEVIATHAN', W / 2, by - 7 * S, {
        size: 8 * S,
        role: 'sans',
        weight: 600,
        tracking: 3.2 * S,
        color: '#DCCBA6',
        align: 'center',
      });
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(237,228,209,0.16)';
      ctx.fillRect(bx, by, bw, 2 * S);
      ctx.fillStyle = 'rgba(199,75,44,0.85)';
      ctx.fillRect(bx, by, bw * clamp(run.boss.hp / run.boss.maxHp, 0, 1), 2 * S);
    }

    if (run.streak >= 2) {
      const sx = run.stone.x - run.camX;
      ctx.globalAlpha = clamp(0.45 + run.streak * 0.12, 0.5, 0.95);
      drawText(ctx, `×${run.streak}`, sx + 20 * S, run.stone.y - 18 * S, {
        size: 16 * S,
        weight: 700,
        tracking: 0.6 * S,
        color: '#E57750',
      });
      ctx.globalAlpha = 1;
    }

    this.drawHints(ctx, run);
  }

  drawPause(ctx, app) {
    const { S } = app;
    const r = pauseRect(app);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    ctx.strokeStyle = 'rgba(237,228,209,0.24)';
    ctx.lineWidth = 1 * S;
    ctx.beginPath();
    ctx.arc(cx, cy, 15 * S, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(237,228,209,0.62)';
    ctx.fillRect(cx - 4 * S, cy - 6 * S, 2.4 * S, 12 * S);
    ctx.fillRect(cx + 1.8 * S, cy - 6 * S, 2.4 * S, 12 * S);
  }

  drawHints(ctx, run) {
    const app = this.app;
    const { W, H, S } = app;
    const safe = pad(app);
    if (run.boss) return;
    let text = null;
    if (run.state === 'aim') text = 'pull back  ·  let go';
    else if (run.state === 'flight' && run.perfects < 2 && run.elapsed < 22)
      text = 'tap as it kisses the water';
    if (!text) return;
    const y = H - 28 * S - safe.bottom;
    ctx.globalAlpha = 0.58;
    drawText(ctx, text, W / 2, y, {
      size: 10.5 * S,
      role: 'sans',
      weight: 500,
      tracking: 1.8 * S,
      color: '#EDE4D1',
      align: 'center',
    });
    ctx.globalAlpha = 1;
    if (run.state === 'aim' && run.aim) return;
  }
}

function previewShot(run, pull) {
  return run.previewShot(pull);
}
