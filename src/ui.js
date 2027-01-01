// Ripple Rogue — the quiet moments: the draft, the pause, the reckoning.

import {
  TAU,
  C,
  clamp,
  lerp,
  rgba,
  drawText,
  setFont,
  brushStroke,
  inkBarPath,
  roundRect,
  easeOutCubic,
  drawSplat,
  formatInt,
} from './util.js';
import { CATS, drawSigil, upgradeById } from './upgrades.js';

const PAPER = '#EDE4D1';
const INK = '#15171D';

function paperSheet(ctx, x, y, w, h, S) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 30 * S;
  ctx.shadowOffsetY = 10 * S;
  ctx.fillStyle = PAPER;
  roundRect(ctx, x, y, w, h, 3 * S);
  ctx.fill();
  ctx.restore();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#F3EBDA');
  g.addColorStop(1, '#DDCFB2');
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, 3 * S);
  ctx.fill();
}

function waxSeal(ctx, x, y, size, text) {
  const S = size / 30;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.08);
  ctx.fillStyle = '#B8402A';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,232,210,0.85)';
  ctx.lineWidth = 1.4 * S;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.34, 0, TAU);
  ctx.stroke();
  drawText(ctx, text, 0, 3 * S, {
    size: 7 * S,
    role: 'sans',
    weight: 700,
    color: '#F4E8D2',
    align: 'center',
    tracking: 0.4 * S,
  });
  ctx.restore();
}

function button(ctx, rect, label, opts) {
  const S = opts.S;
  const pressed = !!opts.pressed;
  const sc = pressed ? 0.985 : 1;
  ctx.save();
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.scale(sc, sc);
  ctx.translate(-(rect.x + rect.w / 2), -(rect.y + rect.h / 2));
  if (opts.primary) {
    inkBarPath(ctx, rect.x, rect.y, rect.w, rect.h, 2.4);
    ctx.fillStyle = '#15171D';
    ctx.fill();
    ctx.fillStyle = 'rgba(199, 75, 44, 0.85)';
    ctx.beginPath();
    ctx.arc(rect.x + rect.w - 18 * S, rect.y + rect.h / 2, 2.6 * S, 0, TAU);
    ctx.fill();
    drawText(ctx, label, rect.x + rect.w / 2, rect.y + rect.h * 0.585, {
      size: opts.size || 15 * S,
      weight: 500,
      color: '#F0E8D6',
      align: 'center',
      tracking: 0.5 * S,
    });
  } else {
    const size = opts.size || 12 * S;
    setFont(ctx, size, 500, 'display', 0.4 * S);
    const tw = ctx.measureText(label).width;
    ctx.strokeStyle = 'rgba(21,23,29,0.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rect.x + rect.w / 2 - tw / 2 - 8 * S, rect.y + rect.h - 8 * S);
    ctx.lineTo(rect.x + rect.w / 2 + tw / 2 + 8 * S, rect.y + rect.h - 8 * S);
    ctx.stroke();
    drawText(ctx, label, rect.x + rect.w / 2, rect.y + rect.h * 0.6, {
      size,
      weight: 500,
      color: opts.color || 'rgba(21,23,29,0.72)',
      align: 'center',
      tracking: 0.4 * S,
    });
  }
  if (opts.focused) {
    ctx.strokeStyle = 'rgba(199, 75, 44, 0.95)';
    ctx.lineWidth = 2 * S;
    roundRect(ctx, rect.x - 3 * S, rect.y - 3 * S, rect.w + 6 * S, rect.h + 6 * S, 5 * S);
    ctx.stroke();
  }
  ctx.restore();
}

export class Overlays {
  constructor(app, save, audio) {
    this.app = app;
    this.save = save;
    this.audio = audio;
    this.mode = null;
    this.t = 0;
    this.hots = [];
    this.pressed = null;
    this.hover = null;
    this.focus = null;
    this.run = null;
    this.result = null;
    this.newBest = false;
    this.ready = false;
  }

  openDraft(run) {
    this.mode = 'draft';
    this.run = run;
    this.t = 0;
    this.hots = [];
    this.pressed = null;
    this.focus = null;
    this.ready = false;
  }

  openPause(run) {
    this.mode = 'pause';
    this.run = run;
    this.t = 0;
    this.hots = [];
    this.pressed = null;
    this.focus = null;
    this.ready = false;
  }

  openSummary(run, result, newBest) {
    this.mode = 'summary';
    this.run = run;
    this.result = result;
    this.newBest = newBest;
    this.t = 0;
    this.hots = [];
    this.pressed = null;
    this.focus = null;
    this.ready = false;
  }

  close() {
    this.mode = null;
    this.focus = null;
    this.ready = false;
  }

  update(dt) {
    this.t += dt;
    if (!this.ready && this.t > 0.35) this.ready = true;
  }

  // -------------------------------------------------------------------------
  // Input
  // -------------------------------------------------------------------------

  down(x, y) {
    this.pressed = null;
    const hit = this.hots.find((h) => this.inHit(h, x, y));
    if (hit) this.pressed = hit;
    this.focus = hit ? hit.id : null;
  }

  handleKey(e) {
    if (!this.hots.length) return null;
    const code = e.code;
    if (this.mode === 'draft') {
      const map = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 };
      if (code in map) return this.hots[map[code]] || null;
    }
    if (code === 'Tab' || code === 'ArrowRight' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowUp') {
      const list = this.hots.filter((h) => !h.needReady || this.ready);
      if (!list.length) return null;
      const dir = code === 'ArrowLeft' || code === 'ArrowUp' || (code === 'Tab' && e.shiftKey) ? -1 : 1;
      const i = list.findIndex((h) => h.id === this.focus);
      const next = i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
      this.focus = list[next].id;
      return null;
    }
    if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
      const list = this.hots.filter((h) => !h.needReady || this.ready);
      if (!list.length) return null;
      let hit = list.find((h) => h.id === this.focus);
      if (!hit) {
        this.focus = list[0].id;
        // Do not auto-pick the first card just because Space was pressed
        // right as a wave ended. Show the focus ring instead.
        if (this.mode === 'draft') return null;
        hit = list[0];
      }
      return hit;
    }
    return null;
  }

  move(x, y) {
    const hit = this.hots.find((h) => this.inHit(h, x, y));
    this.hover = hit ? hit.id : null;
  }

  up(x, y) {
    const hit = this.pressed;
    this.pressed = null;
    if (!hit || !this.inHit(hit, x, y)) return null;
    if (hit.needReady && !this.ready) return null;
    return hit;
  }

  inHit(h, x, y) {
    return x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h;
  }

  // -------------------------------------------------------------------------
  // Draw dispatch
  // -------------------------------------------------------------------------

  draw(ctx) {
    if (this.mode === 'draft') this.drawDraft(ctx);
    else if (this.mode === 'pause') this.drawPause(ctx);
    else if (this.mode === 'summary') this.drawSummary(ctx);
  }

  // -------------------------------------------------------------------------
  // Draft
  // -------------------------------------------------------------------------

  drawDraft(ctx) {
    const app = this.app;
    const S = app.S;
    const { W, H } = app;
    ctx.fillStyle = 'rgba(4, 6, 10, 0.66)';
    ctx.fillRect(0, 0, W, H);
    const wash = ctx.createLinearGradient(0, 0, W, H);
    wash.addColorStop(0, 'rgba(18, 24, 34, 0.25)');
    wash.addColorStop(1, 'rgba(40, 20, 12, 0.18)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W, H);

    const offers = this.run.offers;
    if (!offers.length) return;
    const column = W > H * 1.15 && W >= 720;
    const cards = [];
    const gap = Math.min(18 * S, W * 0.02);

    if (column) {
      const cw = Math.min(238 * S, (W * 0.92 - gap * 2) / 3);
      const ch = Math.min(H * 0.44, 272 * S);
      const total = cw * offers.length + gap * (offers.length - 1);
      let x = (W - total) / 2;
      const y = H * 0.52 - ch / 2;
      for (const o of offers) {
        cards.push({ o, x, y, w: cw, h: ch });
        x += cw + gap;
      }
      this.headerY = y - 76 * S;
    } else {
      const cw = Math.min(W * 0.9, 440 * S);
      const ch = Math.min(116 * S, H * 0.16);
      const total = ch * offers.length + gap * (offers.length - 1);
      const x = (W - cw) / 2;
      const y0 = H * 0.53 - total / 2;
      offers.forEach((o, i) => cards.push({ o, x, y: y0 + i * (ch + gap), w: cw, h: ch }));
      this.headerY = y0 - 66 * S;
    }

    this.hots = cards.map((c) => ({
      id: 'pick-' + c.o.id,
      action: 'pick',
      upgrade: c.o.id,
      x: c.x,
      y: c.y,
      w: c.w,
      h: c.h,
    }));

    // header
    const hy = this.headerY;
    ctx.globalAlpha = app.calm ? 1 : clamp(this.t / 0.35, 0, 1);
    drawText(ctx, `WAVE ${String(this.run.wave).padStart(2, '0')} CLEARED`, W / 2, hy, {
      size: 9 * S,
      role: 'sans',
      weight: 600,
      tracking: 3 * S,
      color: 'rgba(237,228,209,0.5)',
      align: 'center',
    });
    drawText(ctx, 'Take one ink', W / 2, hy + 34 * S, {
      size: Math.min(30 * S, W * 0.075),
      weight: 700,
      color: '#EDE4D1',
      align: 'center',
      tracking: -0.2 * S,
    });
    drawText(ctx, 'three offered · one kept · press 1–3 or tap', W / 2, hy + 52 * S, {
      size: 9 * S,
      role: 'sans',
      color: 'rgba(237,228,209,0.38)',
      align: 'center',
      tracking: 1.2 * S,
      maxWidth: W * 0.9,
    });
    ctx.globalAlpha = 1;

    cards.forEach((c, i) => {
      const appear = app.calm ? 1 : easeOutCubic(clamp((this.t - i * 0.06) / 0.42, 0, 1));
      ctx.save();
      ctx.globalAlpha = appear;
      ctx.translate(0, (1 - appear) * 18 * S);
      this.drawDraftCard(ctx, c, column);
      ctx.restore();
    });
  }

  drawDraftCard(ctx, c, column) {
    const app = this.app;
    const S = app.S;
    const { o, x, y, w, h } = c;
    const cat = CATS[o.cat];
    const hovered = this.hover === 'pick-' + o.id;
    const pressed = this.pressed && this.pressed.id === 'pick-' + o.id;
    const focused = this.focus === 'pick-' + o.id;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 18 * S;
    ctx.shadowOffsetY = 6 * S;
    ctx.fillStyle = PAPER;
    roundRect(ctx, x, y, w, h, 3 * S);
    ctx.fill();
    ctx.restore();

    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#F2EAD9');
    g.addColorStop(1, '#DED0B3');
    ctx.fillStyle = g;
    roundRect(ctx, x, y, w, h, 3 * S);
    ctx.fill();

    // category stripe
    ctx.fillStyle = cat.color;
    if (column) {
      ctx.fillRect(x, y, w, 4.5 * S);
      ctx.fillRect(x + 18 * S, y + 18 * S, 26 * S, 1.4 * S);
    } else {
      ctx.fillRect(x, y, 4.5 * S, h);
    }

    if (hovered || pressed || focused) {
      ctx.strokeStyle = focused ? 'rgba(184, 66, 37, 0.95)' : 'rgba(184, 66, 37, 0.55)';
      ctx.lineWidth = (focused ? 2.2 : 1.4) * S;
      roundRect(ctx, x + 0.7 * S, y + 0.7 * S, w - 1.4 * S, h - 1.4 * S, 3 * S);
      ctx.stroke();
    }

    const padX = column ? 20 * S : 22 * S;
    const compact = !column && h < 96 * S;
    const topLabelY = column ? y + 34 * S : compact ? y + h * 0.3 : y + 26 * S;
    drawText(ctx, cat.label.toUpperCase(), compact ? x + w - 18 * S : x + padX, topLabelY, {
      size: (compact ? 6.5 : 7.5) * S,
      role: 'sans',
      weight: 700,
      tracking: (compact ? 1.4 : 2) * S,
      color: cat.color,
      align: compact ? 'right' : 'left',
    });

    if (column) {
      // a whisper of the ink colour low on the card
      ctx.save();
      ctx.beginPath();
      roundRect(ctx, x, y, w, h, 3 * S);
      ctx.clip();
      const wash = ctx.createRadialGradient(
        x + w * 0.72,
        y + h * 0.88,
        0,
        x + w * 0.72,
        y + h * 0.88,
        w * 0.72
      );
      wash.addColorStop(0, `${cat.color}22`);
      wash.addColorStop(1, `${cat.color}00`);
      ctx.fillStyle = wash;
      ctx.fillRect(x, y, w, h);
      ctx.restore();

      drawSigil(ctx, o.sigil, x + w / 2, y + 70 * S, 31 * S, INK);
      drawText(ctx, o.name, x + padX, y + 118 * S, {
        size: 19 * S,
        weight: 700,
        color: INK,
        tracking: -0.1 * S,
        maxWidth: w - padX * 2,
      });
      setFont(ctx, 11 * S, 500, 'sans', 0);
      ctx.fillStyle = 'rgba(21,23,29,0.66)';
      const words = o.desc.split(' ');
      let line = '';
      let ly = y + 140 * S;
      for (const word of words) {
        const t = line ? line + ' ' + word : word;
        if (ctx.measureText(t).width > w - padX * 2 && line) {
          ctx.fillText(line, x + padX, ly);
          ly += 15 * S;
          line = word;
        } else line = t;
      }
      if (line) ctx.fillText(line, x + padX, ly);
      ctx.strokeStyle = 'rgba(21,23,29,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + padX, y + h - 34 * S);
      ctx.lineTo(x + w - padX, y + h - 34 * S);
      ctx.stroke();
      drawText(ctx, 'tap to keep', x + padX, y + h - 18 * S, {
        size: 8 * S,
        role: 'sans',
        color: 'rgba(21,23,29,0.4)',
        tracking: 1.2 * S,
      });
      ctx.fillStyle = cat.color;
      ctx.beginPath();
      ctx.arc(x + w - padX - 3 * S, y + h - 22 * S, 3.2 * S, 0, TAU);
      ctx.fill();
    } else if (compact) {
      // Short landscape cards: one tight row so name and blurb never collide
      // with the stripe or the footer.
      const sigR = Math.min(20 * S, h * 0.32);
      drawSigil(ctx, o.sigil, x + padX + sigR, y + h / 2, sigR, INK);
      const tx = x + padX + sigR * 2 + 12 * S;
      const textW = x + w - 18 * S - tx;
      drawText(ctx, o.name, tx, y + h * 0.47, {
        size: Math.min(15 * S, w * 0.04),
        weight: 700,
        color: INK,
        maxWidth: textW,
      });
      drawText(ctx, o.desc, tx, y + h * 0.8, {
        size: 9.5 * S,
        role: 'sans',
        weight: 500,
        color: 'rgba(21,23,29,0.62)',
        maxWidth: textW,
      });
    } else {
      drawSigil(ctx, o.sigil, x + 42 * S, y + h / 2, 25 * S, INK);
      drawText(ctx, o.name, x + 76 * S, y + 36 * S, {
        size: Math.min(17 * S, w * 0.045),
        weight: 700,
        color: INK,
        maxWidth: w - 96 * S,
      });
      setFont(ctx, 10.5 * S, 500, 'sans', 0);
      ctx.fillStyle = 'rgba(21,23,29,0.58)';
      const words = o.desc.split(' ');
      let line = '';
      let ly = y + 54 * S;
      let n = 0;
      for (const word of words) {
        const t = line ? line + ' ' + word : word;
        if (ctx.measureText(t).width > w - 96 * S && line) {
          ctx.fillText(line, x + 76 * S, ly);
          ly += 14 * S;
          line = word;
          if (++n >= 2) break;
        } else line = t;
      }
      if (n < 2 && line) ctx.fillText(line, x + 76 * S, ly);
      ctx.strokeStyle = 'rgba(21,23,29,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 76 * S, y + h - 24 * S);
      ctx.lineTo(x + w - 18 * S, y + h - 24 * S);
      ctx.stroke();
      drawText(ctx, 'keep this one', x + 76 * S, y + h - 10 * S, {
        size: 7.5 * S,
        role: 'sans',
        color: 'rgba(21,23,29,0.36)',
        tracking: 1.1 * S,
      });
    }
  }

  // -------------------------------------------------------------------------
  // Pause
  // -------------------------------------------------------------------------

  drawPause(ctx) {
    const app = this.app;
    const S = app.S;
    const { W, H } = app;
    ctx.fillStyle = 'rgba(4, 6, 10, 0.62)';
    ctx.fillRect(0, 0, W, H);

    const upgrades = this.run.taken || [];
    const upRows = Math.ceil(upgrades.length / 2);
    const cur = upgrades.length ? 174 + upRows * 17 : 184;
    const desired = (cur + 268) * S;
    const w = Math.min(W * 0.9, 430 * S);
    const h = Math.min(H * 0.94, desired);
    const x = (W - w) / 2;
    const y = (H - h) / 2;
    // Short landscape screens squeeze the sheet's vertical rhythm so the
    // build list, toggles and captions stay inside the paper.
    const k = Math.min(1, h / desired);
    paperSheet(ctx, x, y, w, h, S);

    // seal in the corner
    waxSeal(ctx, x + w - 34 * S, y + 34 * S * k, 30 * S, 'II');

    drawText(ctx, 'The lake waits.', x + 28 * S, y + 58 * S * k, {
      size: Math.min(26 * S, w * 0.075),
      weight: 700,
      color: INK,
      tracking: -0.2 * S,
    });
    drawText(ctx, 'The run waits. Not you.', x + 28 * S, y + 78 * S * k, {
      size: 8.5 * S,
      role: 'sans',
      color: 'rgba(21,23,29,0.44)',
      tracking: 1.1 * S,
    });

    const stats = [
      ['WAVE', String(this.run.wave)],
      ['KEN', String(Math.max(0, Math.round((this.run.stone.x - this.run.startX) / (64 * S))))],
      ['INK', String(this.run.ink)],
    ];
    stats.forEach((s, i) => {
      const cx = x + 36 * S + i * ((w - 72 * S) / 3);
      drawText(ctx, s[0], cx, y + 112 * S * k, {
        size: 7 * S,
        role: 'sans',
        weight: 600,
        tracking: 1.8 * S,
        color: 'rgba(21,23,29,0.38)',
      });
      drawText(ctx, s[1], cx, y + 132 * S * k, { size: 17 * S, weight: 700, color: INK });
    });

    // the inks kept on this stone, in two compact columns
    drawText(ctx, 'INKS KEPT', x + 28 * S, y + 150 * S * k, {
      size: 7 * S,
      role: 'sans',
      weight: 600,
      tracking: 1.8 * S,
      color: 'rgba(21,23,29,0.38)',
    });
    if (!upgrades.length) {
      drawText(ctx, 'None yet. Clear a wave to draft ink.', x + 28 * S, y + 170 * S * k, {
        size: 9.5 * S,
        color: 'rgba(21,23,29,0.5)',
      });
    } else {
      const listW = w - 56 * S;
      const colW = listW / 2;
      upgrades.forEach((id, i) => {
        const up = upgradeById(id);
        if (!up) return;
        const c = CATS[up.cat];
        const col = i % 2;
        const rowI = Math.floor(i / 2);
        const sx = x + 28 * S + col * colW + 7 * S;
        const sy = y + (160 + rowI * 17 + 11) * S * k;
        ctx.strokeStyle = 'rgba(21,23,29,0.13)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx, sy - 3.2 * S, 7 * S, 0, TAU);
        ctx.stroke();
        drawSigil(ctx, up.sigil, sx, sy - 3.2 * S, 4.8 * S, c.color);
        drawText(ctx, up.name, sx + 12 * S, sy, {
          size: 9 * S,
          color: 'rgba(21,23,29,0.72)',
          maxWidth: colW - 30 * S,
        });
      });
    }

    const btnW = w - 56 * S;
    const bx = x + 28 * S;
    const by = y + cur * S * k;
    const bh = 46 * S * k;
    const gap = 10 * S * k;
    const hots = [
      { id: 'resume', action: 'resume', x: bx, y: by, w: btnW, h: bh },
      { id: 'restart', action: 'restart', x: bx, y: by + bh + gap, w: btnW, h: bh },
      { id: 'hub', action: 'hub', x: bx, y: by + (bh + gap) * 2, w: btnW, h: bh },
    ];
    const pressed = (id) => this.pressed && this.pressed.id === id;
    const focused = (id) => this.focus === id;
    button(ctx, hots[0], 'Keep skipping', { S, primary: true, pressed: pressed('resume'), focused: focused('resume') });
    button(ctx, hots[1], 'New stone', { S, primary: false, pressed: pressed('restart'), focused: focused('restart') });
    button(ctx, hots[2], 'Return to the desk', { S, primary: false, pressed: pressed('hub'), focused: focused('hub') });

    const ty = by + (bh + gap) * 3 + 18 * S * k;
    ctx.strokeStyle = 'rgba(21,23,29,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 28 * S, ty);
    ctx.lineTo(x + w - 28 * S, ty);
    ctx.stroke();

    const colW = 86 * S;
    const th = Math.max(24, 36 * S * k);
    const soundHot = { id: 'sound', action: 'sound', x: x + 28 * S, y: ty + 6 * S * k, w: colW, h: th };
    const musicHot = { id: 'music', action: 'music', x: x + 28 * S + colW, y: ty + 6 * S * k, w: colW, h: th };
    const calmHot = { id: 'calm', action: 'calm', x: x + 28 * S + colW * 2, y: ty + 6 * S * k, w: colW, h: th };
    const drawToggle = (hot, on, label) => {
      const foc = this.focus === hot.id;
      ctx.fillStyle = on ? 'rgba(184, 66, 37, 0.9)' : 'rgba(21,23,29,0.16)';
      ctx.beginPath();
      ctx.arc(hot.x + 5 * S, hot.y + hot.h / 2, 2.4 * S, 0, TAU);
      ctx.fill();
      drawText(ctx, label, hot.x + 14 * S, hot.y + hot.h / 2 + 3 * S, {
        size: 9 * S,
        role: 'sans',
        color: foc ? '#B84225' : 'rgba(21,23,29,0.6)',
      });
      if (foc) {
        ctx.strokeStyle = 'rgba(184, 66, 37, 0.9)';
        ctx.lineWidth = 1.4 * S;
        ctx.beginPath();
        ctx.moveTo(hot.x + 12 * S, hot.y + hot.h / 2 + 8 * S);
        ctx.lineTo(hot.x + hot.w - 6 * S, hot.y + hot.h / 2 + 8 * S);
        ctx.stroke();
      }
    };
    drawToggle(soundHot, this.save.sfx, `sound ${this.save.sfx ? 'on' : 'off'}`);
    drawToggle(musicHot, this.save.music, `music ${this.save.music ? 'on' : 'off'}`);
    drawToggle(calmHot, this.save.calm, `calm ${this.save.calm ? 'on' : 'off'}`);
    drawText(ctx, 'calm steadies grain and flashes', x + 28 * S, ty + 58 * S * k, {
      size: 7.5 * S,
      role: 'sans',
      color: 'rgba(21,23,29,0.4)',
      tracking: 0.2 * S,
    });
    drawText(ctx, 'your ink is already safe', x + w - 28 * S, ty + 58 * S * k, {
      size: 8.5 * S,
      role: 'sans',
      color: 'rgba(21,23,29,0.34)',
      align: 'right',
      tracking: 0.4 * S,
    });

    this.hots = [...hots, soundHot, musicHot, calmHot];
  }

  // -------------------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------------------

  drawSummary(ctx) {
    const app = this.app;
    const S = app.S;
    const { W, H } = app;
    const r = this.result;

    ctx.fillStyle = 'rgba(3, 5, 9, 0.58)';
    ctx.fillRect(0, 0, W, H);

    const w = Math.min(W * 0.9, 470 * S);
    const h = Math.min(H * 0.94, 630 * S);
    const x = (W - w) / 2;
    const y = (H - h) / 2;
    // Short landscape screens compress the sheet's vertical rhythm so stats,
    // ink, upgrades and actions fit without overlapping.
    const k = Math.min(1, h / (630 * S));
    const open = app.calm ? 1 : easeOutCubic(clamp(this.t / 0.55, 0, 1));
    const openH = Math.max(30 * S, h * open);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 20 * S, y - 20 * S, w + 40 * S, openH + 20 * S);
    ctx.clip();
    paperSheet(ctx, x, y, w, h, S);

    const padX = 30 * S;
    const markY = y + 46 * S * k;
    drawText(ctx, 'THE RUN, IN INK', x + padX, markY, {
      size: 8 * S,
      role: 'sans',
      weight: 600,
      tracking: 2.6 * S,
      color: 'rgba(21,23,29,0.4)',
    });
    if (this.newBest) {
      waxSeal(ctx, x + w - padX - 22 * S, y + 50 * S * k, 38 * S, 'BEST');
    }

    drawText(ctx, 'The stone sleeps.', x + padX, y + 92 * S * k, {
      size: Math.min(30 * S, w * 0.075),
      weight: 700,
      color: INK,
      tracking: -0.3 * S,
    });

    const reasons = {
      steep: 'It came down too steep.',
      slow: 'It was too slow to rise.',
      spent: 'Its momentum was gone.',
      swallowed: 'The kraken kept it.',
    };
    drawText(ctx, reasons[r.reason] || 'The lake took it back.', x + padX, y + 112 * S * k, {
      size: 11 * S,
      color: 'rgba(21,23,29,0.55)',
    });

    // distance
    drawText(ctx, formatInt(r.ken), x + padX, y + 172 * S * k, {
      size: 44 * S,
      weight: 700,
      color: INK,
      tracking: -1 * S,
    });
    setFont(ctx, 44 * S, 700, 'display', -S);
    const numW = ctx.measureText(formatInt(r.ken)).width;
    drawText(ctx, 'ken', x + padX + numW + 10 * S, y + 170 * S * k, {
      size: 9 * S,
      role: 'sans',
      weight: 500,
      tracking: 2.2 * S,
      color: 'rgba(21,23,29,0.36)',
    });

    ctx.strokeStyle = 'rgba(21,23,29,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + padX, y + 188 * S * k);
    ctx.lineTo(x + w - padX, y + 188 * S * k);
    ctx.stroke();

    const cols = [
      ['PERFECT SKIPS', String(r.perfects)],
      ['BEST CHAIN', String(r.bestStreak)],
      ['BLOTS CLEARED', String(r.kills)],
      ['WAVE REACHED', String(r.wave)],
    ];
    cols.forEach((c, i) => {
      const cx = x + padX + (i % 2) * ((w - padX * 2) / 2);
      const cy = y + 214 * S * k + Math.floor(i / 2) * 44 * S * k;
      drawText(ctx, c[0], cx, cy, {
        size: 7.5 * S,
        role: 'sans',
        weight: 600,
        tracking: 1.7 * S,
        color: 'rgba(21,23,29,0.38)',
      });
      drawText(ctx, c[1], cx, cy + 19 * S * k, { size: 17 * S, weight: 700, color: INK });
    });

    // ink gathered
    const iy = y + 306 * S * k;
    ctx.fillStyle = 'rgba(21,23,29,0.06)';
    roundRect(ctx, x + padX, iy, w - padX * 2, 46 * S * k, 3 * S);
    ctx.fill();
    drawText(ctx, 'INK GATHERED', x + padX + 14 * S, iy + 27 * S * k, {
      size: 8 * S,
      role: 'sans',
      weight: 600,
      tracking: 1.9 * S,
      color: 'rgba(21,23,29,0.46)',
    });
    drawText(ctx, `+${formatInt(r.ink)}`, x + w - padX - 16 * S, iy + 29 * S * k, {
      size: 20 * S,
      weight: 700,
      color: '#7A5A1E',
      align: 'right',
    });

    // upgrades kept
    if (r.upgrades.length) {
      const uy = y + 368 * S * k;
      drawText(ctx, 'INKS KEPT', x + padX, uy, {
        size: 7.5 * S,
        role: 'sans',
        weight: 600,
        tracking: 1.9 * S,
        color: 'rgba(21,23,29,0.38)',
      });
      const shown = r.upgrades.slice(0, 6);
      if (r.upgrades.length > 6) {
        drawText(ctx, `+${r.upgrades.length - 6}`, x + w - padX, uy + 4 * S * k, {
          size: 8 * S,
          role: 'sans',
          color: 'rgba(21,23,29,0.36)',
          align: 'right',
        });
      }
      shown.forEach((id, i) => {
        const up = upgradeById(id);
        if (!up) return;
        const c = CATS[up.cat];
        const col = i % 2;
        const rowI = Math.floor(i / 2);
        const sx = x + padX + 9 * S + col * ((w - padX * 2) / 2);
        const sy = uy + 27 * S * k + rowI * 23 * S * k;
        ctx.strokeStyle = 'rgba(21,23,29,0.13)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx, sy - 3.5 * S * k, 9 * S, 0, TAU);
        ctx.stroke();
        drawSigil(ctx, up.sigil, sx, sy - 3.5 * S * k, 6 * S, c.color);
        drawText(ctx, up.name, sx + 15 * S, sy, {
          size: 9.5 * S,
          color: 'rgba(21,23,29,0.7)',
          maxWidth: w / 2 - 34 * S,
        });
      });
    }


    // actions
    const btnW = w - padX * 2;
    const by = y + h - 108 * S * k;
    const again = { id: 'again', action: 'again', x: x + padX, y: by, w: btnW, h: 48 * S * k };
    const hub = { id: 'hub', action: 'hub', x: x + padX, y: by + 54 * S * k, w: btnW, h: 36 * S * k };
    button(ctx, again, 'Skip again', {
      S,
      primary: true,
      pressed: this.pressed && this.pressed.id === 'again',
      focused: this.focus === 'again',
    });
    button(ctx, hub, 'Return to the desk', {
      S,
      primary: false,
      pressed: this.pressed && this.pressed.id === 'hub',
      focused: this.focus === 'hub',
    });

    ctx.restore();

    if (!app.calm && this.t < 0.6) {
      const rolled = openH;
      ctx.fillStyle = '#2A1D14';
      roundRect(ctx, x - 14 * S, y + rolled - 4 * S, w + 28 * S, 10 * S, 5 * S);
      ctx.fill();
      ctx.fillStyle = 'rgba(198, 172, 120, 0.5)';
      ctx.fillRect(x - 14 * S, y + rolled - 2 * S, w + 28 * S, 1.2 * S);
    }

    this.hots = [
      { ...again, needReady: true },
      { ...hub, needReady: true },
    ];
  }
}
