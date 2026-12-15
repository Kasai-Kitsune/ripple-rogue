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

import { pad, pauseRect } from './render-common.js';

export function installHud(Renderer) {
  Renderer.prototype.drawFog = function (ctx, run) {
    const app = this.app;
    const { W, WL, H } = app;
    const t = app.calm ? 0 : this.t;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const f of this.fog) {
      const x = ((f.x + t * f.sp) % 1.4 - 0.2) * W;
      const y = WL - (1 - f.y) * WL * 0.5;
      const rx = f.w * W * 0.5;
      const ry = rx * 0.28;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
      g.addColorStop(0, `rgba(126, 120, 146, ${f.a})`);
      g.addColorStop(0.6, `rgba(110, 108, 132, ${f.a * 0.4})`);
      g.addColorStop(1, 'rgba(100, 100, 120, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y + Math.sin(t * 0.2 + f.ph) * 8, rx, ry, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };

  Renderer.prototype.drawFireflies = function (ctx, run) {
    const app = this.app;
    const u = app.E || 1;
    const calm = !!app.calm;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.fireflies) {
      const sx = calm ? f.x : f.x - run.camX;
      if (sx < -40 || sx > app.W + 40) continue;
      const blink = calm ? 0.85 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(this.t * 2.2 + f.ph * 2));
      const gl = glowSprite('255, 226, 148', 64);
      const s = 11 * u * f.size;
      ctx.globalAlpha = f.a * blink * 0.24;
      ctx.drawImage(gl, sx - s / 2, f.y - s / 2, s, s);
      ctx.globalAlpha = f.a * blink;
      ctx.fillStyle = 'rgba(255, 240, 186, 0.95)';
      ctx.beginPath();
      ctx.arc(sx, f.y, Math.max(0.6, 0.95 * u * f.size), 0, TAU);
      ctx.fill();
      ctx.globalAlpha = f.a * blink * 0.35;
      ctx.strokeStyle = 'rgba(255, 226, 148, 0.8)';
      ctx.lineWidth = Math.max(0.6, 0.8 * u);
      ctx.beginPath();
      ctx.moveTo(sx, f.y);
      ctx.lineTo(sx - f.vx * 0.08, f.y - f.vy * 0.08);
      ctx.stroke();
    }
    ctx.restore();
  };

  Renderer.prototype.drawSplats = function (ctx, run) {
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
  };

  Renderer.prototype.drawAtmosphere = function (ctx, run) {
    const app = this.app;
    const { W, H } = app;
    const E = app.E || 1;
    if (!this.grainPattern) this.grainPattern = ctx.createPattern(fibreTile('light', 512, 17), 'repeat');
    if (this.grainPattern) {
      // The grain is rolled once and laid down in screen space. Scaling it with
      // the viewport keeps the flecks fine on phones and rich on tablets.
      ctx.save();
      ctx.globalAlpha = 0.05;
      ctx.scale(E, E);
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(0, 0, W / E, H / E);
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
      const edgeA = app.calm ? 0.22 : 0.22 + (0.5 + 0.5 * Math.sin(this.t * 5.5)) * 0.16;
      const edge = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.62);
      edge.addColorStop(0, 'rgba(179, 58, 34, 0)');
      edge.addColorStop(1, `rgba(179, 58, 34, ${edgeA})`);
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, W, H);
    }

    if (!app.calm && run.flash > 0.01) {
      ctx.fillStyle = `rgba(255, 238, 214, ${run.flash * 0.2})`;
      ctx.fillRect(0, 0, W, H);
    }
  };

  Renderer.prototype.drawSinking = function (ctx, run) {
    const app = this.app;
    const t = app.calm ? 0 : this.t;
    const p = smoothstep(0, 1.35, run.sinkT);
    ctx.fillStyle = `rgba(3, 5, 9, ${p * 0.72})`;
    ctx.fillRect(0, 0, app.W, app.H);
    const inkTop = app.WL - 60 * app.S;
    ctx.fillStyle = `rgba(6, 9, 15, ${p * 0.9})`;
    ctx.beginPath();
    ctx.moveTo(0, inkTop + 40 * app.S);
    for (let x = 0; x <= app.W + 20; x += 20) {
      ctx.lineTo(x, inkTop + Math.sin(x * 0.021 + t) * 12 * app.S);
    }
    ctx.lineTo(app.W, app.H);
    ctx.lineTo(0, app.H);
    ctx.closePath();
    ctx.fill();
  };

  // HUD ----------------------------------------------------------------------

  Renderer.prototype.drawHUD = function (ctx, run) {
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
  };

  Renderer.prototype.drawPause = function (ctx, app) {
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
  };

  Renderer.prototype.drawHints = function (ctx, run) {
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
  };
}
