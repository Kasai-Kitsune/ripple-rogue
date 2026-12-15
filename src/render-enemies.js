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

export function installEnemies(Renderer) {
  Renderer.prototype.drawEnemyReflections = function (ctx, run) {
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

  Renderer.prototype.drawEnemyBodies = function (ctx, run) {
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
  };

  Renderer.prototype.drawDrifter = function (ctx, e, t) {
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
  };

  Renderer.prototype.drawWeed = function (ctx, e, t) {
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
  };

  Renderer.prototype.drawKraken = function (ctx, e, t) {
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
  };

  Renderer.prototype.drawLeaper = function (ctx, e, t) {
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
  };

  Renderer.prototype.drawSplatter = function (ctx, e, t) {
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
  };

  Renderer.prototype.drawPickups = function (ctx, run) {
    const app = this.app;
    const u = app.S;
    for (const p of run.pickups) {
      if (p.taken) continue;
      const bob = app.calm ? 0 : Math.sin(this.t * 2 + p.seed) * 3 * u;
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
  };

  Renderer.prototype.drawFire = function (ctx, run) {
    const app = this.app;
    const u = app.S;
    for (const f of run.fire) {
      const a = clamp(f.life / f.max, 0, 1);
      const gl = glowSprite('255, 128, 60', 64);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * 0.5;
      const s = (28 + (app.calm ? 0 : Math.sin(this.t * 7 + f.seed) * 6)) * u;
      ctx.drawImage(gl, f.x - s / 2, app.WL - s / 2, s, s * 0.7);
      ctx.globalAlpha = a * 0.5;
      ctx.fillStyle = 'rgba(255, 178, 96, 0.7)';
      ctx.beginPath();
      ctx.ellipse(f.x, app.WL + 1 * u, 9 * u * a, 2 * u * a, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  };
}
