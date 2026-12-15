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

import { installEnemies } from './render-enemies.js';
import { installStone } from './render-stone.js';
import { installHud } from './render-hud.js';

export { pauseRect } from './render-common.js';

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
    const E = app.E || 1;
    const rand = mulberry32(9182);
    this.stars = [];
    const count = Math.round(clamp(app.W * app.H / 26000, 30, 110));
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: rand() * app.W,
        y: rand() * app.WL * 0.72,
        r: Math.max(0.45, (0.4 + rand() * 1.3) * E),
        ph: rand() * TAU,
        a: 0.2 + rand() * 0.6,
      });
    }
    this.specks = [];
    for (let i = 0; i < 54; i++) {
      this.specks.push({
        x: rand(),
        y: rand(),
        w: (6 + rand() * 26) * E,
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
    const calm = !!app.calm;
    const camX = calm ? 0 : this.lastCamX || 0;
    const x =
      calm && anywhere
        ? rnd(0.04, 0.96) * app.W
        : camX + (anywhere ? rnd(-0.1, 1) : rnd(1, 1.35)) * app.W;
    this.fireflies.push({
      x,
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
    if (app.calm) return;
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
    if (!app.reduced && !app.calm && run.shake > 0.15) {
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
      const tw = app.calm ? 0.8 : 0.55 + 0.45 * Math.sin(this.t * 1.1 + s.ph);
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
      const pulse = app.calm ? 0.7 : 0.55 + 0.45 * Math.sin(this.t * 1.3 + i * 2.1);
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
    const { W, H, WL } = app;
    const E = app.E || 1;
    const t = app.calm ? 0 : this.t;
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
      const rx = (120 + i * 62) * E;
      const ry = (26 + i * 22) * E;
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
    ctx.lineWidth = Math.max(0.7, 1 * E);
    ctx.beginPath();
    ctx.moveTo(0, WL + 0.5);
    ctx.lineTo(W, WL + 0.5);
    ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const x = ((i * 173 + t * 2) % W);
      const a = 0.1 + 0.12 * Math.abs(Math.sin(t * 1.6 + i));
      ctx.fillStyle = `rgba(214, 226, 238, ${a})`;
      ctx.fillRect(x, WL - 0.6 * E, (8 + (i % 4) * 5) * E, 0.7 * E);
    }

    // moon dashes
    for (let i = 0; i < 26; i++) {
      const p = i / 26;
      const y = WL + Math.pow(p, 1.75) * wh * 0.78 + 2;
      const w = (18 + p * 92) * E * (0.65 + 0.35 * Math.sin(t * 0.9 + i * 1.4));
      const x = mx + Math.sin(t * 0.6 + i * 0.8) * (2 + p * 22) * E;
      ctx.fillStyle = `rgba(214, 222, 228, ${(0.16 - p * 0.1) * (0.6 + 0.4 * Math.sin(t * 1.3 + i))})`;
      ctx.fillRect(x - w / 2, y, w, (1 + p * 2.4) * E);
    }

    // drifting ink washes give the surface a painted body
    for (let i = 0; i < 5; i++) {
      const x = ((i * 337 + t * (3 + i) - run.camX * 0.02) % (W + 500)) - 250;
      const y = WL + wh * (0.2 + i * 0.15);
      const rx = (180 + i * 60) * E;
      const ry = (10 + i * 4) * E;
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
      const base = WL + 4 * E + Math.pow(p, 1.62) * wh * 0.9;
      const amp = (0.8 + p * 4.2) * E;
      const alpha = 0.04 + p * 0.1;
      const stride = 16 * E;
      const scroll = run.camX * (0.02 + p * 0.07);
      const segments = 3;
      for (let sIdx = 0; sIdx < segments; sIdx++) {
        const a = alpha * (0.5 + sIdx * 0.3);
        ctx.strokeStyle = `rgba(172, 198, 219, ${a})`;
        ctx.lineWidth = (0.5 + p * 1.7) * E;
        ctx.beginPath();
        const x0 = (sIdx / segments) * W - 20;
        const x1 = ((sIdx + 1) / segments) * W + 20;
        for (let x = x0; x <= x1; x += stride) {
          const wx = (x + scroll) * 0.011 + i * 1.7;
          const edge = Math.sin((x / W) * Math.PI);
          const y = base + Math.sin(wx + t * (0.4 + p * 0.7)) * amp * edge + Math.sin(wx * 2.6 - t * 0.6) * amp * 0.4 * edge;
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
      const offs = (t * (4 + i * 3) - run.camX * 0.02) % (W + 480);
      const x0 = offs - 240;
      ctx.strokeStyle = `rgba(152, 182, 206, ${0.05 - i * 0.01})`;
      ctx.lineWidth = (5 + i * 4) * E;
      ctx.beginPath();
      ctx.moveTo(x0 - 220 * E, y);
      ctx.quadraticCurveTo(x0, y - 7 * E, x0 + 220 * E, y);
      ctx.stroke();
    }

    // caustic flecks
    const drift = run.camX * 0.06;
    for (const s of this.specks) {
      const y = WL + 12 * E + s.y * wh * 0.72;
      const x = ((s.x * W * 2 - drift) % (W + 100)) - 50;
      const a = s.a * (0.4 + 0.6 * Math.abs(Math.sin(t * 1.2 + s.ph)));
      ctx.fillStyle = `rgba(200,220,236,${a * 0.75})`;
      ctx.fillRect(x, y, s.w * (0.6 + 0.4 * Math.sin(s.ph + t)), 0.9 * E);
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
    const t = app.calm ? 0 : this.t;
    const dir = Math.sign(b.current) || 1;
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = '#AFC8D6';
    for (let i = 0; i < 7; i++) {
      const y = WL + (0.14 + i * 0.1) * (H - WL);
      const phase = t * (0.7 + i * 0.1) * dir;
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
      const x = ((t * 60 * dir + i * 210) % (W + 200)) - 100;
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 22 * dir * S, y - 1.6 * S);
      ctx.stroke();
    }
    ctx.restore();
  }
}

installEnemies(Renderer);
installStone(Renderer);
installHud(Renderer);
