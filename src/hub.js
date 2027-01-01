// Ripple Rogue — the washi scroll: hub, ink shop, bestiary.

import {
  C,
  TAU,
  clamp,
  lerp,
  rnd,
  rgba,
  drawText,
  setFont,
  brushStroke,
  inkBarPath,
  blobPoints,
  traceSmooth,
  drawSplat,
  roundRect,
  easeOutCubic,
  smoothstep,
  formatInt,
  drawParagraph,
  wrapLines,
} from './util.js';
import {
  CORES,
  BRUSHES,
  PAGES,
  buyCore,
  buyBrush,
  buyPage,
  equipCore,
  equipBrush,
  coreById,
  brushById,
  writeSave,
  resetProgress,
} from './meta.js';

const INK = '#171A20';
const VOL_STEPS = [0, 0.25, 0.5, 0.75, 1];

function drawSeal(ctx, x, y, size, color = '#B8402A') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.055);
  ctx.fillStyle = color;
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.07);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 235, 214, 0.82)';
  ctx.lineWidth = Math.max(1, size * 0.075);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.24, -0.5, Math.PI * 1.78);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size * 0.17, size * 0.16);
  ctx.lineTo(size * 0.17, size * 0.16);
  ctx.stroke();
  ctx.restore();
}

function inkBead(ctx, x, y, s, color = '#A57F2E') {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.5);
  ctx.bezierCurveTo(x + s, y - s * 0.35, x + s * 0.92, y + s * 0.7, x, y + s * 0.95);
  ctx.bezierCurveTo(x - s * 0.92, y + s * 0.7, x - s, y - s * 0.35, x, y - s * 1.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,250,232,0.5)';
  ctx.beginPath();
  ctx.ellipse(x - s * 0.25, y - s * 0.15, s * 0.22, s * 0.34, -0.3, 0, TAU);
  ctx.fill();
}

function drawBrushProp(ctx, x, y, len, angle, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const w = 5 * scale;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(len * 0.1, 16 * scale, len * 0.55, 5 * scale, 0, 0, TAU);
  ctx.fill();
  // handle
  const g = ctx.createLinearGradient(0, -w, 0, w);
  g.addColorStop(0, '#3A2A20');
  g.addColorStop(0.5, '#5A4130');
  g.addColorStop(1, '#241A14');
  ctx.fillStyle = g;
  roundRect(ctx, -len * 0.5, -w / 2, len, w, w / 2);
  ctx.fill();
  // ferrule
  ctx.fillStyle = '#C9B98F';
  roundRect(ctx, len * 0.38, -w * 0.7, len * 0.1, w * 1.4, 2 * scale);
  ctx.fill();
  // bristles
  ctx.fillStyle = '#151219';
  ctx.beginPath();
  ctx.moveTo(len * 0.48, -w * 0.62);
  ctx.quadraticCurveTo(len * 0.66, -w * 0.4, len * 0.72, 0);
  ctx.quadraticCurveTo(len * 0.66, w * 0.4, len * 0.48, w * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export class Hub {
  constructor(app, save, audio) {
    this.app = app;
    this.save = save;
    this.audio = audio;
    this.t = 0;
    this.hots = [];
    this.pressed = null;
    this.hover = null;
    this.modal = null;
    this.toast = null;
    this.enterT = 0;
    this.focus = null;
    this._welcomeShown = false;
  }

  enter() {
    this.enterT = 0;
    this.modal = null;
    this.pressed = null;
    this.focus = null;
    // First visit: open the short guide before the player meets the lake.
    if (!this.save.seenTutorial && !this._welcomeShown) {
      this._welcomeShown = true;
      this.modal = { tab: 'help', scroll: 0, detail: null, drag: null, confirmReset: false };
      // Mark the guide as seen as soon as it opens, so leaving through another
      // tab or closing the page later does not show it again on the next visit.
      this.markHelpSeen();
    }
  }

  markHelpSeen() {
    if (!this.save.seenTutorial) {
      this.save.seenTutorial = true;
      writeSave(this.save);
    }
  }

  pageUnlocked(id) {
    if (this.save.pages.includes(id)) return true;
    if (id === 'leviathan') return (this.save.bossKills || 0) > 0;
    return !!(this.save.kills && this.save.kills[id] > 0);
  }

  update(dt) {
    this.t += dt;
    this.enterT += dt;
    if (this.toast && this.t > this.toast.until) this.toast = null;
  }

  // -------------------------------------------------------------------------
  // Layout
  // -------------------------------------------------------------------------

  build() {
    const app = this.app;
    const portrait = app.W < app.H * 1.05;
    const compact = !portrait && app.H < 500;
    // app.S is clamped on small screens, so the compact desk scales again with
    // viewport height. This keeps every footer control inside the paper on
    // short landscape phones (320px tall and similar).
    const S = compact ? app.S * Math.min(1, app.H / 390) : app.S;
    const maxW = portrait ? Math.min(app.W * 0.88, 470 * S) : Math.min(app.W * 0.72, 780 * S);
    const paper = {
      x: (app.W - maxW) / 2,
      y: portrait ? app.H * 0.095 : compact ? app.H * 0.045 : app.H * 0.115,
      w: maxW,
      h: portrait ? app.H * 0.79 : compact ? app.H * 0.9 : app.H * 0.76,
      portrait,
      compact,
    };
    const padX = portrait ? 24 * S : 40 * S;
    const content = {
      x: paper.x + padX,
      y: paper.y + 34 * S,
      w: paper.w - padX * 2,
      h: paper.h - 68 * S,
    };

    const hots = [];
    const titleSize = Math.min((portrait ? 40 : compact ? 46 : 52) * S, content.w * 0.115);
    const buttonW = Math.min(content.w * 0.88, 350 * S);
    const buttonH = (compact ? 46 : 56) * S;
    const button = {
      x: paper.x + (paper.w - buttonW) / 2,
      y: compact ? paper.y + 150 * S : content.y + content.h * 0.585,
      w: buttonW,
      h: buttonH,
      label: 'Take the stone',
    };
    hots.push({ id: 'start', action: 'start', ...button });

    const footY = compact ? paper.y + 374 * S : paper.y + paper.h - 78 * S;
    const audioY = compact ? paper.y + 414 * S : paper.y + paper.h - 42 * S;
    const footH = (compact ? 30 : 34) * S;
    const shopW = 86 * S;
    const bestW = 82 * S;
    const sndW = 66 * S;
    const musW = 66 * S;
    const gap = 8 * S;
    const foot = [
      { id: 'shop', action: 'shop', label: 'Ink shop', x: content.x, y: footY, w: shopW + 10 * S, h: footH },
      { id: 'bestiary', action: 'bestiary', label: 'Bestiary', x: content.x + shopW + 14 * S, y: footY, w: bestW + 10 * S, h: footH },
      { id: 'help', action: 'help', label: 'How to play', x: content.x + shopW + bestW + 30 * S, y: footY, w: 86 * S, h: footH },
    ];
    const rightEdge = content.x + content.w;
    const soundOn = this.save.sfx;
    const musicOn = this.save.music;
    foot.push({
      id: 'sound',
      action: 'sound',
      label: soundOn ? 'sound' : 'muted',
      x: rightEdge - musW - sndW - gap,
      y: audioY,
      w: sndW,
      h: footH,
      on: soundOn,
    });
    foot.push({
      id: 'music',
      action: 'music',
      label: musicOn ? 'music' : 'still',
      x: rightEdge - musW,
      y: audioY,
      w: musW,
      h: footH,
      on: musicOn,
    });
    const calmOn = !!this.save.calm;
    foot.push({
      id: 'calm',
      action: 'calm',
      label: calmOn ? 'calm mode on' : 'calm mode off',
      x: content.x,
      y: audioY,
      w: 100 * S,
      h: footH,
      on: calmOn,
    });
    for (const f of foot) hots.push(f);

    this.layout = { paper, content, button, hots, titleSize, foot, portrait, compact };
    this.hots = hots;

    if (this.modal) this.layoutModal();
  }

  layoutModal() {
    const app = this.app;
    const S = app.S;
    const modal = this.modal;
    const w = Math.min(app.W * 0.94, 620 * S);
    const h = Math.min(app.H * 0.9, 700 * S);
    const sheet = { x: (app.W - w) / 2, y: (app.H - h) / 2, w, h };

    const hots = [];
    const closeSize = 42 * S;
    hots.push({
      id: 'close',
      action: 'close',
      x: sheet.x + sheet.w - closeSize - 8 * S,
      y: sheet.y + 8 * S,
      w: closeSize,
      h: closeSize,
    });

    const tabs = ['cores', 'brushes', 'lore', 'records', 'help', 'options'];
    const tabW = Math.min(sheet.w - 48 * S, 444 * S) / tabs.length;
    const tabY = sheet.y + 54 * S;
    const tabX = sheet.x + 24 * S;
    const tabHots = tabs.map((tab, i) => ({
      id: 'tab-' + tab,
      action: 'tab',
      tab,
      x: tabX + i * tabW,
      y: tabY,
      w: tabW,
      h: 40 * S,
    }));

    for (const t of tabHots) hots.push(t);

    const pane = {
      x: sheet.x + 16 * S,
      y: tabY + 52 * S,
      w: sheet.w - 32 * S,
      h: sheet.h - (tabY + 52 * S - sheet.y) - 24 * S,
    };

    let rows = [];
    const rowH = (this.app.H < 640 ? 66 : 78) * S;
    if (!modal.detail) {
      if (modal.tab === 'cores') {
        rows = CORES.map((c) => ({
          kind: 'core',
          id: c.id,
          name: c.name,
          blurb: c.blurb,
          stats: c.stats,
          cost: c.cost,
          owned: this.save.cores.includes(c.id),
          equipped: this.save.core === c.id,
          sigil: 'stone',
        }));
      } else if (modal.tab === 'brushes') {
        rows = BRUSHES.map((b) => ({
          kind: 'brush',
          id: b.id,
          name: b.name,
          blurb: b.blurb,
          cost: b.cost,
          owned: this.save.brushes.includes(b.id),
          equipped: this.save.brush === b.id,
          color: b.ring,
        }));
      } else if (modal.tab === 'lore') {
        rows = PAGES.map((p) => {
          const owned = this.save.pages.includes(p.id);
          const locked = !owned && !this.pageUnlocked(p.id);
          return {
            kind: 'page',
            id: p.id,
            name: p.name,
            blurb: locked ? 'Clear this blot to unlock its page.' : p.haiku[1],
            cost: p.cost,
            owned,
            equipped: false,
            locked,
            haiku: p.haiku,
          };
        });
      }
    }

    const listH = rows.length * rowH;
    const maxScroll = Math.max(0, listH - pane.h + 8 * S);
    modal.scroll = clamp(modal.scroll || 0, 0, maxScroll);
    modal.maxScroll = maxScroll;
    modal.pane = pane;

    if (!modal.detail) {
      rows.forEach((r, i) => {
        const y = pane.y + i * rowH - modal.scroll;
        hots.push({
          id: 'row-' + r.kind + '-' + r.id,
          action: 'row',
          row: r,
          rowIndex: i,
          x: pane.x,
          y,
          w: pane.w,
          h: rowH - 8 * S,
        });
      });
    }

    let helpOk = null;
    if (!modal.detail && modal.tab === 'help') {
      const bw = Math.min(150 * S, sheet.w - 60 * S);
      helpOk = {
        id: 'help-ok',
        action: 'close',
        x: sheet.x + (sheet.w - bw) / 2,
        y: sheet.y + sheet.h - 56 * S,
        w: bw,
        h: 38 * S,
      };
      hots.push(helpOk);
    }

    let resetHot = null;
    if (!modal.detail && modal.tab === 'options') {
      for (let i = 0; i < 2; i++) {
        const target = i === 0 ? 'music' : 'sfx';
        const rowY = pane.y + 10 * S + i * 64 * S;
        const btn = 32 * S;
        const minusX = pane.x + pane.w - 70 * S;
        const plusX = pane.x + pane.w - 34 * S;
        hots.push({
          id: target + '-down',
          action: 'volume',
          target,
          step: -1,
          x: minusX,
          y: rowY,
          w: btn,
          h: btn,
        });
        hots.push({
          id: target + '-up',
          action: 'volume',
          target,
          step: 1,
          x: plusX,
          y: rowY,
          w: btn,
          h: btn,
        });
      }
      resetHot = {
        id: 'reset',
        action: 'reset',
        x: pane.x + 4 * S,
        y: pane.y + 224 * S,
        w: Math.min(pane.w - 8 * S, 230 * S),
        h: 36 * S,
      };
      hots.push(resetHot);
    }

    this.modalLayout = {
      sheet,
      pane,
      rows,
      rowH,
      tabHots,
      close: hots[0],
      helpOk,
      resetHot,
    };
    if (!modal.detail) {
      this.modalHots = hots;
    } else {
      this.modalHots = [
        hots[0],
        { id: 'back', action: 'back', x: sheet.x + 20 * S, y: sheet.y + 16 * S, w: 90 * S, h: 42 * S },
      ];
    }
  }

  activeHots() {
    const list = this.modal ? this.modalHots || [] : this.hots || [];
    return list.filter((h) => h && h.action);
  }

  moveFocus(dir) {
    const list = this.activeHots();
    if (!list.length) return;
    const i = list.findIndex((h) => h.id === this.focus);
    const next = i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
    this.focus = list[next].id;
    this.ensureFocusVisible();
  }

  ensureFocusVisible() {
    if (!this.modal || !this.modalLayout || !this.modal.pane) return;
    const h = (this.modalHots || []).find((x) => x.id === this.focus);
    if (!h || h.rowIndex == null) return;
    const rowH = this.modalLayout.rowH;
    const paneH = this.modal.pane.h;
    const top = h.rowIndex * rowH;
    const bottom = top + rowH;
    if (top < this.modal.scroll) this.modal.scroll = top;
    else if (bottom > this.modal.scroll + paneH) {
      this.modal.scroll = Math.min(this.modal.maxScroll, bottom - paneH);
    }
    this.build();
  }

  handleKey(e) {
    const code = e.code;
    if (code === 'Escape') {
      if (!this.modal) return null;
      if (this.modal.detail) {
        this.modal.detail = null;
        this.modal.confirmReset = false;
        this.focus = null;
        this.build();
        return 'handled';
      }
      if (this.modal.tab === 'help') this.markHelpSeen();
      this.modal = null;
      this.focus = null;
      return 'handled';
    }
    const list = this.activeHots();
    if (!list.length) return null;
    if (code === 'Tab' || code === 'ArrowRight' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowUp') {
      const dir = code === 'ArrowLeft' || code === 'ArrowUp' || (code === 'Tab' && e.shiftKey) ? -1 : 1;
      this.moveFocus(dir);
      return 'handled';
    }
    if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
      const hit = list.find((h) => h.id === this.focus);
      // With nothing focused yet, move the focus ring first. A second press
      // confirms. This stops Space from closing Help or starting a run by accident.
      if (!hit) {
        this.moveFocus(1);
        return 'handled';
      }
      const action = this.fire(hit);
      return action === 'start' ? 'start' : 'handled';
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Input
  // -------------------------------------------------------------------------

  down(x, y) {
    this.pressed = null;
    if (this.modal) {
      const m = this.modal;
      m.drag = { y, scroll: m.scroll, moved: 0, active: true };
      const hit = this.modalHots.find((h) => this.inHit(h, x, y));
      if (hit) this.pressed = hit;
      this.focus = hit ? hit.id : null;
      return true;
    }
    const hit = this.hots.find((h) => this.inHit(h, x, y));
    if (hit) {
      this.pressed = hit;
      this.focus = hit.id;
      return true;
    }
    this.focus = null;
    return false;
  }

  move(x, y) {
    if (this.modal && this.modal.drag && this.modal.drag.active) {
      const d = this.modal.drag;
      const dy = y - d.y;
      d.moved = Math.max(d.moved, Math.abs(dy));
      if (d.moved > 7 && this.modal.maxScroll > 0) {
        this.modal.scroll = clamp(d.scroll - dy, 0, this.modal.maxScroll);
        this.pressed = null;
      }
      return;
    }
    if (!this.modal && (!this.lastMove || Math.hypot(x - this.lastMove[0], y - this.lastMove[1]) > 2)) {
      this.lastMove = [x, y];
      const hit = this.hots.find((h) => this.inHit(h, x, y));
      this.hover = hit ? hit.id : null;
    }
  }

  up(x, y) {
    const drag = this.modal && this.modal.drag;
    if (drag) drag.active = false;
    const hit = this.pressed;
    this.pressed = null;
    if (drag && drag.moved > 7) return null;
    if (!hit || !this.inHit(hit, x, y)) return null;
    return this.fire(hit);
  }

  inHit(h, x, y) {
    if (!h) return false;
    if (this.modal && this.modal.pane && h.action === 'row') {
      const p = this.modal.pane;
      if (y < p.y || y > p.y + p.h) return false;
    }
    return x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h;
  }

  applyAudioFlags() {
    this.audio.setEnabled({
      music: this.save.music,
      sfx: this.save.sfx,
      musicVol: this.save.musicVol,
      sfxVol: this.save.sfxVol,
    });
  }

  fire(hit) {
    this.audio.sfx('ui', { gain: 0.45 });
    if (hit.action === 'start') {
      this.markHelpSeen();
      return 'start';
    }
    if (hit.action === 'shop') {
      this.openModal('cores');
      return null;
    }
    if (hit.action === 'bestiary') {
      this.openModal('lore');
      return null;
    }
    if (hit.action === 'help') {
      this.openModal('help');
      return null;
    }
    if (hit.action === 'sound') {
      this.save.sfx = !this.save.sfx;
      writeSave(this.save);
      this.applyAudioFlags();
      return null;
    }
    if (hit.action === 'music') {
      this.save.music = !this.save.music;
      writeSave(this.save);
      this.applyAudioFlags();
      return null;
    }
    if (hit.action === 'calm') {
      if (this.app.setCalm) this.app.setCalm(!this.save.calm);
      writeSave(this.save);
      return null;
    }
    if (hit.action === 'volume') {
      const key = hit.target === 'music' ? 'musicVol' : 'sfxVol';
      const cur = Number.isFinite(Number(this.save[key])) ? Number(this.save[key]) : 1;
      let idx = VOL_STEPS.findIndex((v) => Math.abs(v - cur) < 0.13);
      if (idx < 0) idx = Math.round(clamp(cur, 0, 1) * 4);
      idx = clamp(idx + hit.step, 0, VOL_STEPS.length - 1);
      this.save[key] = VOL_STEPS[idx];
      writeSave(this.save);
      this.applyAudioFlags();
      if (hit.target === 'sfx' && hit.step > 0) this.audio.sfx('ui', { gain: 0.45 });
      return null;
    }
    if (hit.action === 'reset') {
      if (!this.modal.confirmReset) {
        this.modal.confirmReset = true;
        this.toastMsg('Tap again to erase all progress.');
      } else {
        resetProgress(this.save);
        this.modal.confirmReset = false;
        this.focus = 'reset';
        this.toastMsg('Progress reset. The lake is clean.');
        this.build();
      }
      return null;
    }
    if (hit.action === 'close') {
      if (this.modal.tab === 'help') this.markHelpSeen();
      this.modal = null;
      this.focus = null;
      return null;
    }
    if (hit.action === 'tab') {
      if (this.modal.tab !== hit.tab) {
        this.modal.tab = hit.tab;
        this.modal.scroll = 0;
        this.modal.detail = null;
        this.modal.confirmReset = false;
        this.focus = null;
        this.build();
      }
      return null;
    }
    if (hit.action === 'back') {
      this.modal.detail = null;
      this.modal.confirmReset = false;
      this.focus = null;
      this.build();
      return null;
    }
    if (hit.action === 'row') {
      this.rowAction(hit.row);
      return null;
    }
    return null;
  }

  openModal(tab, markSeen) {
    this.modal = { tab, scroll: 0, detail: null, drag: null, confirmReset: false };
    this.focus = null;
    if (markSeen) this.markHelpSeen();
    this.build();
  }

  rowAction(row) {
    if (row.kind === 'core') {
      if (!row.owned) {
        const res = buyCore(this.save, row.id);
        if (res === 'poor') return this.toastMsg('Not enough ink.');
        if (res === 'ok') {
          equipCore(this.save, row.id);
          this.audio.sfx('upgrade');
          this.toastMsg('Stone core cut. In use.');
          this.build();
        }
        return;
      }
      equipCore(this.save, row.id);
      this.audio.sfx('ui');
    } else if (row.kind === 'brush') {
      if (!row.owned) {
        const res = buyBrush(this.save, row.id);
        if (res === 'poor') return this.toastMsg('Not enough ink.');
        if (res === 'ok') {
          equipBrush(this.save, row.id);
          this.audio.sfx('upgrade');
          this.toastMsg('Brush wet. In use.');
          this.build();
        }
        return;
      }
      equipBrush(this.save, row.id);
      this.audio.sfx('ui');
    } else if (row.kind === 'page') {
      if (row.locked) return this.toastMsg('Clear this blot to unlock its page.');
      if (!row.owned) {
        const res = buyPage(this.save, row.id);
        if (res === 'poor') return this.toastMsg('Not enough ink.');
        if (res === 'ok') {
          this.audio.sfx('upgrade');
          this.modal.detail = row.id;
          this.build();
        }
        return;
      }
      this.modal.detail = row.id;
      this.build();
    }
    this.build();
  }

  toastMsg(text) {
    this.toast = { text, until: this.t + 1.8 };
    this.audio.sfx('hit', { gain: 0.2 });
  }

  // -------------------------------------------------------------------------
  // Draw
  // -------------------------------------------------------------------------

  draw(ctx) {
    this.build();
    const app = this.app;
    this.drawDesk(ctx);
    this.drawPaper(ctx);
    this.drawHome(ctx);
    if (this.modal) this.drawModal(ctx);
    if (this.toast) {
      const a = clamp((this.toast.until - this.t) / 0.4, 0, 1);
      ctx.globalAlpha = a * 0.9;
      const text = this.toast.text;
      setFont(ctx, 12 * app.S, 500, 'sans', 0.6);
      const w = ctx.measureText(text).width + 32 * app.S;
      const x = (app.W - w) / 2;
      const y = app.H - 60 * app.S - (app.safe ? app.safe.bottom : 0);
      ctx.fillStyle = 'rgba(12, 15, 22, 0.82)';
      roundRect(ctx, x, y, w, 34 * app.S, 6 * app.S);
      ctx.fill();
      drawText(ctx, text, app.W / 2, y + 22 * app.S, {
        size: 12 * app.S,
        role: 'sans',
        color: '#EDE4D1',
        align: 'center',
      });
      ctx.globalAlpha = 1;
    }
  }

  drawDesk(ctx) {
    const app = this.app;
    const { W, H, S } = app;
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
    g.addColorStop(0, '#2A1D15');
    g.addColorStop(0.45, '#221711');
    g.addColorStop(1, '#120C09');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // lamp warmth
    const lamp = ctx.createRadialGradient(W * 0.78, H * 0.06, 0, W * 0.78, H * 0.06, Math.max(W, H) * 0.72);
    lamp.addColorStop(0, 'rgba(196, 136, 74, 0.22)');
    lamp.addColorStop(0.5, 'rgba(140, 92, 52, 0.07)');
    lamp.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, W, H);

    // wood grain
    const rand = (n) => {
      const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    ctx.save();
    for (let i = 0; i < 26; i++) {
      const y = (i / 26) * H;
      ctx.strokeStyle = `rgba(${i % 3 ? '58,42,31' : '96,70,50'},${0.1 + rand(i) * 0.1})`;
      ctx.lineWidth = 0.7 + rand(i * 2) * 1.4;
      ctx.beginPath();
      const phase = rand(i * 3) * 10;
      for (let x = -20; x <= W + 20; x += 30) {
        const yy = y + Math.sin(x * 0.005 + phase) * 5 + Math.sin(x * 0.013 + phase * 2) * 2;
        if (x < 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.restore();

    const vign = ctx.createRadialGradient(W * 0.5, H * 0.45, Math.min(W, H) * 0.2, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    vign.addColorStop(0, 'rgba(0,0,0,0)');
    vign.addColorStop(1, 'rgba(0,0,0,0.66)');
    ctx.fillStyle = vign;
    ctx.fillRect(0, 0, W, H);

    // props, partly under the paper
    drawBrushProp(ctx, W * 0.12, H * 0.09, Math.min(W * 0.34, 280 * S), -0.24, S);

    // inkstone
    const ix = W * 0.87;
    const iy = H * 0.845;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(ix, iy + 8 * S, 52 * S, 12 * S, 0, 0, TAU);
    ctx.fill();
    const stoneG = ctx.createLinearGradient(ix - 40 * S, iy - 40 * S, ix + 40 * S, iy + 30 * S);
    stoneG.addColorStop(0, '#3B3A38');
    stoneG.addColorStop(0.5, '#232423');
    stoneG.addColorStop(1, '#131414');
    ctx.fillStyle = stoneG;
    roundRect(ctx, ix - 48 * S, iy - 30 * S, 96 * S, 58 * S, 12 * S);
    ctx.fill();
    ctx.fillStyle = '#0B0C0E';
    roundRect(ctx, ix - 34 * S, iy - 18 * S, 68 * S, 34 * S, 17 * S);
    ctx.fill();
    const gloss = ctx.createLinearGradient(ix - 20 * S, iy - 14 * S, ix + 20 * S, iy + 8 * S);
    gloss.addColorStop(0, 'rgba(120, 140, 160, 0.22)');
    gloss.addColorStop(0.5, 'rgba(40, 50, 62, 0.05)');
    gloss.addColorStop(1, 'rgba(120, 140, 160, 0.1)');
    ctx.fillStyle = gloss;
    ctx.beginPath();
    ctx.ellipse(ix, iy - 1 * S, 30 * S, 13 * S, 0, 0, TAU);
    ctx.fill();

    // a single pebble, waiting
    const px = W * 0.075;
    const py = H * 0.84;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(px + 6 * S, py + 9 * S, 30 * S, 9 * S, 0.1, 0, TAU);
    ctx.fill();
    traceSmooth(ctx, blobPoints(px, py, 20 * S, 4.2, this.app.calm ? 0 : this.t * 0.1, { wobble: 0.12, points: 14, squash: 0.8 }), true);
    ctx.fillStyle = '#15171C';
    ctx.fill();
    ctx.strokeStyle = 'rgba(210, 200, 176, 0.2)';
    ctx.lineWidth = 1.4 * S;
    ctx.stroke();
  }

  drawPaper(ctx) {
    const { paper } = this.layout;
    const S = this.app.S;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 38 * S;
    ctx.shadowOffsetY = 14 * S;
    ctx.fillStyle = '#E9DFC9';
    roundRect(ctx, paper.x, paper.y, paper.w, paper.h, 3 * S);
    ctx.fill();
    ctx.restore();

    const g = ctx.createLinearGradient(paper.x, paper.y, paper.x + paper.w * 0.3, paper.y + paper.h);
    g.addColorStop(0, '#F2EADA');
    g.addColorStop(0.45, '#EAE0CA');
    g.addColorStop(1, '#DCCDAF');
    ctx.save();
    roundRect(ctx, paper.x, paper.y, paper.w, paper.h, 3 * S);
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(paper.x, paper.y, paper.w, paper.h);

    // No grain on the scroll itself: this is where the player reads.

    // persistent stains: faint watercolour blooms, never sharp stars
    for (const s of this.save.stains) {
      const x = paper.x + s.x * paper.w;
      const y = paper.y + s.y * paper.h;
      const base = Math.min(paper.w, paper.h);
      const r = s.r * base * 0.9;
      const a = (s.a == null ? 0.34 : s.a) * 0.5;
      ctx.fillStyle = '#2C2219';
      ctx.globalAlpha = a * 0.3;
      traceSmooth(ctx, blobPoints(x, y, r * 1.3, s.seed, 1.2, { wobble: 0.34, points: 18, squash: 0.86 }), true);
      ctx.fill();
      ctx.globalAlpha = a * 0.52;
      traceSmooth(ctx, blobPoints(x, y, r * 0.66, s.seed + 3, 1.6, { wobble: 0.42, points: 14, squash: 0.92 }), true);
      ctx.fill();
      for (let k = 0; k < 3; k++) {
        const ang = s.seed * 2.1 + k * 2.3;
        const dist = r * (1.15 + (k % 2) * 0.35);
        ctx.globalAlpha = a * 0.7;
        ctx.beginPath();
        ctx.arc(x + Math.cos(ang) * dist, y + Math.sin(ang) * dist * 0.8, (1.1 + (k % 2) * 0.8) * S, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // edge shading, as if the paper curls
    const edgeL = ctx.createLinearGradient(paper.x, 0, paper.x + 26 * S, 0);
    edgeL.addColorStop(0, 'rgba(96, 74, 46, 0.28)');
    edgeL.addColorStop(1, 'rgba(96, 74, 46, 0)');
    ctx.fillStyle = edgeL;
    ctx.fillRect(paper.x, paper.y, 26 * S, paper.h);
    const edgeR = ctx.createLinearGradient(paper.x + paper.w, 0, paper.x + paper.w - 26 * S, 0);
    edgeR.addColorStop(0, 'rgba(96, 74, 46, 0.24)');
    edgeR.addColorStop(1, 'rgba(96, 74, 46, 0)');
    ctx.fillStyle = edgeR;
    ctx.fillRect(paper.x + paper.w - 26 * S, paper.y, 26 * S, paper.h);

    const edgeT = ctx.createLinearGradient(0, paper.y, 0, paper.y + 30 * S);
    edgeT.addColorStop(0, 'rgba(96, 74, 46, 0.2)');
    edgeT.addColorStop(1, 'rgba(96, 74, 46, 0)');
    ctx.fillStyle = edgeT;
    ctx.fillRect(paper.x, paper.y, paper.w, 30 * S);
    ctx.restore();

    // rollers
    const roller = (x, y, w, h, vertical) => {
      const rg = vertical
        ? ctx.createLinearGradient(x, 0, x + w, 0)
        : ctx.createLinearGradient(0, y, 0, y + h);
      rg.addColorStop(0, '#1B120D');
      rg.addColorStop(0.35, '#4A3222');
      rg.addColorStop(0.55, '#6A4830');
      rg.addColorStop(0.8, '#2E1D14');
      rg.addColorStop(1, '#150E0A');
      ctx.fillStyle = rg;
      roundRect(ctx, x, y, w, h, Math.min(w, h) * 0.5);
      ctx.fill();
      // brass caps
      ctx.fillStyle = '#B49B62';
      if (vertical) {
        ctx.fillRect(x, y + h * 0.1, w, h * 0.055);
        ctx.fillRect(x, y + h * 0.845, w, h * 0.055);
      } else {
        ctx.fillRect(x + w * 0.1, y, w * 0.055, h);
        ctx.fillRect(x + w * 0.845, y, w * 0.055, h);
      }
    };
    const rw = 12 * S;
    if (paper.portrait) {
      roller(paper.x - rw * 0.4, paper.y - rw * 0.9, paper.w + rw * 0.8, rw, false);
      roller(paper.x - rw * 0.4, paper.y + paper.h - rw * 0.1, paper.w + rw * 0.8, rw, false);
    } else {
      roller(paper.x - rw * 0.9, paper.y - rw * 0.4, rw, paper.h + rw * 0.8, true);
      roller(paper.x + paper.w - rw * 0.1, paper.y - rw * 0.4, rw, paper.h + rw * 0.8, true);
    }

    // deckled edge
    ctx.strokeStyle = 'rgba(120, 96, 62, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const edgeY = paper.y + paper.h;
    for (let x = paper.x; x <= paper.x + paper.w; x += 12) {
      ctx.lineTo(x, edgeY + Math.sin(x * 0.7) * 1.2);
    }
    ctx.stroke();
  }

  drawHome(ctx) {
    const app = this.app;
    const { paper, content, button, titleSize, compact } = this.layout;
    const S = compact ? app.S * Math.min(1, app.H / 390) : app.S;
    const ink = INK;
    const appear = this.app.calm ? 1 : easeOutCubic(clamp(this.enterT / 0.7, 0, 1));

    ctx.save();
    ctx.globalAlpha = appear;

    const eyebrowY = compact ? paper.y + 26 * S : content.y + content.h * 0.12;
    ctx.globalAlpha = appear * 0.5;
    drawText(ctx, 'THE LAKE KEEPS WHAT YOU THROW', content.x + content.w / 2, eyebrowY, {
      size: 8 * S,
      role: 'sans',
      weight: 600,
      tracking: 2.8 * S,
      color: ink,
      align: 'center',
    });
    ctx.globalAlpha = appear;

    // title
    const titleY = compact ? paper.y + 72 * S : eyebrowY + titleSize * 1.22;
    drawText(ctx, 'Ripple Rogue', content.x + content.w / 2, titleY, {
      size: titleSize,
      weight: 700,
      color: ink,
      align: 'center',
      tracking: -titleSize * 0.018,
    });
    // seal sits just after the title
    setFont(ctx, titleSize, 700, 'display', -titleSize * 0.018);
    const tw = ctx.measureText('Ripple Rogue').width;
    drawSeal(ctx, Math.min(content.x + content.w - 14 * S, content.x + content.w / 2 + tw / 2 + 18 * S), titleY - titleSize * 0.55, 20 * S);

    // brush rule
    const ruleY = titleY + 16 * S;
    ctx.strokeStyle = 'rgba(23, 26, 32, 0.22)';
    ctx.lineWidth = 1 * S;
    ctx.beginPath();
    ctx.moveTo(content.x + content.w * 0.24, ruleY);
    ctx.lineTo(content.x + content.w * 0.76, ruleY);
    ctx.stroke();

    const haiku = ['one stone, seven skies', 'the lake remembers each fall', 'ink stays on the paper'];
    const hay = compact ? ruleY + 22 * S : ruleY + 30 * S;
    haiku.forEach((line, i) => {
      drawText(ctx, line, content.x + content.w / 2, hay + i * (compact ? 14 : 17) * S, {
        size: Math.min((compact ? 11 : 12) * S, content.w * 0.033),
        weight: 500,
        color: 'rgba(23, 26, 32, 0.66)',
        align: 'center',
        tracking: 0.2 * S,
      });
    });

    // a quiet sumi-e vignette in the breathing room
    const gapTop = hay + 58 * S;
    const gapBottom = button.y - 16 * S;
    if (!compact && gapBottom - gapTop > 54 * S) {
      this.drawVignette(ctx, content.x + content.w * 0.5, (gapTop + gapBottom) / 2, Math.min(gapBottom - gapTop, content.w * 0.5), appear);
    }

    // start button: a wet ink stroke
    const pressed = this.pressed && this.pressed.id === 'start';
    const hovered = this.hover === 'start' || this.focus === 'start';
    ctx.save();
    const sc = pressed ? 0.982 : hovered ? 1.006 : 1;
    ctx.translate(button.x + button.w / 2, button.y + button.h / 2);
    ctx.scale(sc, sc);
    ctx.translate(-(button.x + button.w / 2), -(button.y + button.h / 2));
    ctx.globalAlpha = appear * (pressed ? 0.95 : 1);
    inkBarPath(ctx, button.x - 10 * S, button.y, button.w + 20 * S, button.h, 3.7);
    ctx.fillStyle = '#14161D';
    ctx.fill();
    ctx.fillStyle = 'rgba(80, 86, 100, 0.16)';
    inkBarPath(ctx, button.x - 2 * S, button.y + button.h * 0.16, button.w + 4 * S, button.h * 0.7, 1.3);
    ctx.fill();
    ctx.globalAlpha = appear;
    drawText(ctx, button.label, button.x + button.w / 2, button.y + button.h * 0.58, {
      size: 16 * S,
      weight: 500,
      color: '#F0E8D6',
      align: 'center',
      tracking: 0.6 * S,
    });
    // red seal dot on the stroke
    ctx.fillStyle = '#C74B2C';
    ctx.beginPath();
    ctx.arc(button.x + button.w - 20 * S, button.y + button.h / 2, 3.6 * S, 0, TAU);
    ctx.fill();
    if (this.focus === 'start') {
      ctx.globalAlpha = appear;
      ctx.strokeStyle = 'rgba(199, 75, 44, 0.95)';
      ctx.lineWidth = 2 * S;
      roundRect(ctx, button.x - 15 * S, button.y - 4 * S, button.w + 30 * S, button.h + 8 * S, 6 * S);
      ctx.stroke();
    }
    ctx.restore();

    drawText(ctx, 'pull back  ·  let go  ·  tap as it kisses the water', content.x + content.w / 2, button.y + button.h + 22 * S, {
      size: 9 * S,
      role: 'sans',
      weight: 500,
      color: 'rgba(23, 26, 32, 0.46)',
      align: 'center',
      tracking: 0.8 * S,
    });

    // stats
    const statY = compact ? paper.y + 258 * S : paper.y + paper.h * 0.775;
    const stats = [
      ['BEST', `${formatInt(this.save.bestKen)} ken`],
      ['INK', `${formatInt(this.save.ink)}`],
      ['RUNS', `${formatInt(this.save.runs)}`],
    ];
    const statW = content.w / 3;
    stats.forEach((s, i) => {
      const cx = content.x + statW * (i + 0.5);
      ctx.globalAlpha = appear * 0.4;
      drawText(ctx, s[0], cx, statY, {
        size: 7.5 * S,
        role: 'sans',
        weight: 600,
        tracking: 2.4 * S,
        color: ink,
        align: 'center',
      });
      ctx.globalAlpha = appear * 0.78;
      drawText(ctx, s[1], cx, statY + 16 * S, {
        size: 13 * S,
        weight: 700,
        color: ink,
        align: 'center',
      });
      if (i < 2) {
        ctx.globalAlpha = appear * 0.2;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(content.x + statW * (i + 1), statY - 6 * S);
        ctx.lineTo(content.x + statW * (i + 1), statY + 20 * S);
        ctx.stroke();
      }
    });

    // equipped line
    const core = coreById(this.save.core);
    const brush = brushById(this.save.brush);
    ctx.globalAlpha = appear * 0.4;
    drawText(ctx, `${core.name}  ·  ${brush.name}`, content.x + content.w / 2, statY + 38 * S, {
      size: 9 * S,
      weight: 500,
      color: ink,
      align: 'center',
      tracking: 0.4 * S,
    });

    // footer
    ctx.globalAlpha = appear;
    for (const f of this.layout.foot) {
      const h = f;
      const active = this.hover === h.id || this.focus === h.id || (this.pressed && this.pressed.id === h.id);
      ctx.globalAlpha = appear * (active ? 0.95 : 0.62);
      if (this.focus === h.id) {
        ctx.strokeStyle = 'rgba(184, 66, 37, 0.75)';
        ctx.lineWidth = 1.4 * S;
        roundRect(ctx, h.x - 4 * S, h.y + 1 * S, h.w + 8 * S, h.h - 2 * S, 4 * S);
        ctx.stroke();
        ctx.globalAlpha = appear * 0.95;
      }
      drawText(ctx, h.label, h.x + 4 * S, h.y + h.h * 0.62, {
        size: 10 * S,
        weight: 500,
        color: ink,
        tracking: 0.3 * S,
      });
      if (h.on === undefined) {
        ctx.strokeStyle = 'rgba(23,26,32,0.4)';
        ctx.lineWidth = 1;
        const ul = h.id === 'shop' ? 44 : h.id === 'bestiary' ? 42 : 56;
        ctx.beginPath();
        ctx.moveTo(h.x + 4 * S, h.y + h.h * 0.74);
        ctx.lineTo(h.x + 4 * S + ul * S, h.y + h.h * 0.74 + 1);
        ctx.stroke();
      } else {
        setFont(ctx, 10 * S, 500, 'sans', 0.3 * S);
        const dotX = h.x + 4 * S + ctx.measureText(h.label).width + 6 * S;
        ctx.fillStyle = h.on ? 'rgba(199, 75, 44, 0.8)' : 'rgba(23, 26, 32, 0.18)';
        ctx.beginPath();
        ctx.arc(dotX, h.y + h.h * 0.36, 2.2 * S, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.globalAlpha = appear * 0.3;
    drawText(ctx, 'v1.0   ·   no coin, no clock', app.W / 2, paper.y + paper.h + (compact ? 13 : 22) * S, {
      size: 8 * S,
      role: 'sans',
      color: '#C6B395',
      align: 'center',
      tracking: 1.6 * S,
    });
    ctx.globalAlpha = 1;
  }

  drawVignette(ctx, cx, cy, size, appear) {
    const S = this.app.S;
    ctx.save();
          ctx.globalAlpha = appear * 0.17;
      ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3 * S;
    ctx.lineCap = 'round';
    // an open enso, drawn with two passes so the gap reads as a brush lift
    ctx.beginPath();
    ctx.arc(cx + size * 0.16, cy - size * 0.04, size * 0.3, -2.2, Math.PI * 1.25);
    ctx.stroke();
    // ripples
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = appear * (0.12 - i * 0.028);
      ctx.beginPath();
      ctx.ellipse(cx + size * 0.16, cy + size * 0.3, size * (0.2 + i * 0.16), size * (0.035 + i * 0.024), 0, 0, TAU);
      ctx.stroke();
    }
    // a stone, mid-skip
    ctx.globalAlpha = appear * 0.2;
    ctx.fillStyle = INK;
    traceSmooth(ctx, blobPoints(cx - size * 0.36, cy - size * 0.22, 4.2 * S, 3.2, this.app.calm ? 0 : this.t * 0.2, { wobble: 0.14, points: 10 }), true);
    ctx.fill();
    ctx.globalAlpha = appear * 0.13;
    for (let i = 0; i < 7; i++) {
      const t = i / 7;
      ctx.beginPath();
      ctx.arc(cx - size * 0.34 + t * size * 0.44, cy - size * 0.26 - Math.sin(t * Math.PI) * size * 0.16, 1.2 * S, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // Modal
  // -------------------------------------------------------------------------

  drawModal(ctx) {
    const app = this.app;
    const S = app.S;
    const m = this.modalLayout;
    const modal = this.modal;

    ctx.fillStyle = 'rgba(4, 6, 10, 0.62)';
    ctx.fillRect(0, 0, app.W, app.H);

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 30 * S;
    ctx.fillStyle = '#EDE4D1';
    roundRect(ctx, m.sheet.x, m.sheet.y, m.sheet.w, m.sheet.h, 3 * S);
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRect(ctx, m.sheet.x, m.sheet.y, m.sheet.w, m.sheet.h, 3 * S);
    ctx.clip();
    const g = ctx.createLinearGradient(m.sheet.x, m.sheet.y, m.sheet.x, m.sheet.y + m.sheet.h);
    g.addColorStop(0, '#F1E9D8');
    g.addColorStop(1, '#E1D3B7');
    ctx.fillStyle = g;
    ctx.fillRect(m.sheet.x, m.sheet.y, m.sheet.w, m.sheet.h);
    ctx.restore();

    if (modal.detail) {
      this.drawDetail(ctx);
      return;
    }

    // header
    const titles = {
      cores: 'The Ink Shop',
      brushes: 'The Ink Shop',
      lore: 'The Bestiary',
      records: 'Records',
      help: 'How to Play',
      options: 'Options',
    };
    const subs = {
      cores: 'no coin, no hurry',
      brushes: 'no coin, no hurry',
      lore: 'every blot has a page',
      records: 'the lake remembers',
      help: 'one stone, six steps',
      options: 'sound and save',
    };
    drawText(ctx, titles[modal.tab] || 'The Ink Shop', m.sheet.x + 24 * S, m.sheet.y + 38 * S, {
      size: 23 * S,
      weight: 700,
      color: INK,
      tracking: -0.2 * S,
    });
    drawText(ctx, subs[modal.tab] || 'no coin, no hurry', m.sheet.x + 24 * S, m.sheet.y + 52 * S, {
      size: 8 * S,
      role: 'sans',
      color: 'rgba(23,26,32,0.44)',
      tracking: 1.4 * S,
    });

    // ink balance
    const inkX = m.sheet.x + m.sheet.w - 124 * S;
    inkBead(ctx, inkX, m.sheet.y + 34 * S, 4.6 * S);
    drawText(ctx, formatInt(this.save.ink), inkX + 10 * S, m.sheet.y + 39 * S, {
      size: 13 * S,
      role: 'sans',
      weight: 600,
      color: '#3B3222',
      tracking: 0.4 * S,
    });

    // close
    const ch = m.close;
    ctx.strokeStyle = 'rgba(23,26,32,0.55)';
    ctx.lineWidth = 1.6 * S;
    ctx.beginPath();
    ctx.moveTo(ch.x + 16 * S, ch.y + 16 * S);
    ctx.lineTo(ch.x + 26 * S, ch.y + 26 * S);
    ctx.moveTo(ch.x + 26 * S, ch.y + 16 * S);
    ctx.lineTo(ch.x + 16 * S, ch.y + 26 * S);
    ctx.stroke();
    if (this.focus === 'close') {
      ctx.strokeStyle = 'rgba(184, 66, 37, 0.85)';
      ctx.lineWidth = 1.6 * S;
      roundRect(ctx, ch.x + 4 * S, ch.y + 4 * S, ch.w - 8 * S, ch.h - 8 * S, 5 * S);
      ctx.stroke();
    }

    // tabs
    const tabLabels = {
      cores: 'Cores',
      brushes: 'Brushes',
      lore: 'Lore',
      records: 'Records',
      help: 'Help',
      options: 'Options',
    };
    m.tabHots.forEach((t) => {
      const active = modal.tab === t.tab;
      const focused = this.focus === t.id;
      drawText(ctx, tabLabels[t.tab] || t.tab, t.x + 2 * S, t.y + 24 * S, {
        size: 9.5 * S,
        role: 'sans',
        weight: active ? 600 : 500,
        color: active ? INK : focused ? 'rgba(23,26,32,0.8)' : 'rgba(23,26,32,0.42)',
        tracking: 0.8 * S,
      });
      if (active || focused) {
        ctx.strokeStyle = focused ? 'rgba(184, 66, 37, 0.95)' : 'rgba(184, 66, 37, 0.8)';
        ctx.lineWidth = (focused ? 2.4 : 2) * S;
        ctx.beginPath();
        ctx.moveTo(t.x + 2 * S, t.y + 32 * S);
        ctx.lineTo(t.x + t.w - 10 * S, t.y + 32 * S);
        ctx.stroke();
      }
    });
    ctx.strokeStyle = 'rgba(23,26,32,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(m.sheet.x + 20 * S, m.tabHots[0].y + 42 * S);
    ctx.lineTo(m.sheet.x + m.sheet.w - 20 * S, m.tabHots[0].y + 42 * S);
    ctx.stroke();

    const pane = m.pane;
    if (modal.tab === 'help') {
      this.drawHelp(ctx, m);
      return;
    }
    if (modal.tab === 'records') {
      this.drawRecords(ctx, m);
      return;
    }
    if (modal.tab === 'options') {
      this.drawOptions(ctx, m);
      return;
    }

    // rows
    ctx.save();
    ctx.beginPath();
    ctx.rect(pane.x, pane.y, pane.w, pane.h);
    ctx.clip();
    m.rows.forEach((row, i) => {
      const y = pane.y + i * m.rowH - modal.scroll;
      if (y > pane.y + pane.h || y + m.rowH < pane.y) return;
      this.drawRow(ctx, row, pane.x, y, pane.w, m.rowH - 8 * S);
    });
    ctx.restore();

    if (modal.maxScroll > 0) {
      const trackX = m.sheet.x + m.sheet.w - 8 * S;
      const trackY = pane.y;
      const trackH = pane.h;
      const thumbH = Math.max(26 * S, (pane.h / (pane.h + modal.maxScroll)) * trackH);
      const thumbY = trackY + (modal.scroll / modal.maxScroll) * (trackH - thumbH);
      ctx.fillStyle = 'rgba(23,26,32,0.12)';
      ctx.fillRect(trackX, trackY, 2 * S, trackH);
      ctx.fillStyle = 'rgba(23,26,32,0.32)';
      ctx.fillRect(trackX, thumbY, 2 * S, thumbH);
    }
  }

  drawHelp(ctx, m) {
    const S = this.app.S;
    const pane = m.pane;
    const twoCol = pane.w > 480 * S;
    const gap = 20 * S;
    const colW = twoCol ? (pane.w - gap) / 2 : pane.w;
    const x0 = pane.x + 4 * S;
    const clipH = pane.h - 46 * S;
    const intro = 'Skip one stone as far as you can. The lake is full of ink blots. Each skip can hurt them, and each fall can end the run.';
    const sections = [
      [
        '1  AIM',
        'Drag back and down from anywhere on the lake, then let go. A longer pull throws farther.',
      ],
      [
        '2  SKIP',
        'Tap just before the stone reaches the water. The coral ring closes. When the tick sounds, tap. A perfect skip adds speed, buoyancy and a shockwave.',
      ],
      [
        '3  STAY ALIVE',
        'A normal skip costs one buoyancy. At zero, a normal skip sinks the stone. Too steep or too slow also sinks it.',
      ],
      [
        '4  DRAFT',
        'Every 30 seconds of flight clears a wave. Pick one of up to three inks. Red hits, blue controls air, gold cleans up skips.',
      ],
      [
        '5  THE DESK',
        'Spend ink on cores, brushes and bestiary pages. Cores change speed, lift, shockwave and timing. Lift is how high the stone hops.',
      ],
      [
        '6  CONTROLS',
        'Use a mouse or touch. Keys: Space throws and skips, numbers 1–3 pick ink, Tab moves, Enter confirms, Esc pauses or goes back. Volumes and reset are under Options.',
      ],
    ];

    // Fit the guide to short panes (landscape phones) by tightening its type
    // rhythm until every step fits above the Got it button.
    const measure = (k) => {
      const bodySize = 11.5 * S * k;
      const lineH = 15.5 * S * k;
      const headSize = 8 * S * k;
      const gHead = 5 * S * k;
      const gSec = 9 * S * k;
      const gIntro = 14 * S * k;
      const top = 4 * S * k;
      setFont(ctx, bodySize, 500, 'sans', 0);
      const introH = wrapLines(ctx, intro, pane.w - 8 * S).length * lineH;
      const blockH = (body) => {
        setFont(ctx, bodySize, 500, 'sans', 0);
        return headSize + gHead + wrapLines(ctx, body, colW).length * lineH;
      };
      let height = top + introH + gIntro;
      if (twoCol) {
        const half = Math.ceil(sections.length / 2);
        let maxCol = 0;
        for (let col = 0; col < 2; col++) {
          let cy = 0;
          const end = Math.min(sections.length, (col + 1) * half);
          for (let i = col * half; i < end; i++) cy += blockH(sections[i][1]) + gSec;
          maxCol = Math.max(maxCol, cy);
        }
        height += maxCol;
      } else {
        for (const [, body] of sections) height += blockH(body) + gSec;
      }
      return { bodySize, lineH, headSize, gHead, gSec, gIntro, top, height };
    };
    let L = measure(1);
    if (L.height > clipH) {
      let k = Math.max(0.58, clipH / L.height);
      L = measure(k);
      while (L.height > clipH && k > 0.58) {
        k = Math.max(0.58, k - 0.03);
        L = measure(k);
      }
    }
    const { bodySize, lineH, headSize, gHead, gSec, gIntro, top } = L;
    const bodyOpts = { size: bodySize, color: 'rgba(23,26,32,0.64)', role: 'sans', weight: 500 };

    ctx.save();
    ctx.beginPath();
    ctx.rect(pane.x, pane.y, pane.w, clipH);
    ctx.clip();
    let y = pane.y + top;
    const introH = drawParagraph(ctx, intro, x0, y + bodySize, pane.w - 8 * S, lineH, bodyOpts);
    y += introH + gIntro;

    if (twoCol) {
      const half = Math.ceil(sections.length / 2);
      for (let col = 0; col < 2; col++) {
        let cy = y;
        const cx = x0 + col * (colW + gap);
        const end = Math.min(sections.length, (col + 1) * half);
        for (let i = col * half; i < end; i++) {
          const [head, body] = sections[i];
          drawText(ctx, head, cx, cy + headSize, {
            size: headSize,
            role: 'sans',
            weight: 700,
            color: '#B84225',
            tracking: 1.5 * S,
          });
          const h = drawParagraph(ctx, body, cx, cy + headSize + gHead + bodySize, colW, lineH, bodyOpts);
          cy += headSize + gHead + h + gSec;
        }
      }
    } else {
      for (const [head, body] of sections) {
        drawText(ctx, head, x0, y + headSize, {
          size: headSize,
          role: 'sans',
          weight: 700,
          color: '#B84225',
          tracking: 1.5 * S,
        });
        const h = drawParagraph(ctx, body, x0, y + headSize + gHead + bodySize, colW, lineH, bodyOpts);
        y += headSize + gHead + h + gSec;
      }
    }
    ctx.restore();

    const b = m.helpOk;
    if (b) {
      ctx.fillStyle = '#15171D';
      roundRect(ctx, b.x, b.y, b.w, b.h, 4 * S);
      ctx.fill();
      drawText(ctx, 'Got it', b.x + b.w / 2, b.y + b.h * 0.62, {
        size: 12 * S,
        weight: 500,
        color: '#F0E8D6',
        align: 'center',
        tracking: 0.4 * S,
      });
      if (this.focus === b.id) {
        ctx.strokeStyle = 'rgba(184, 66, 37, 0.95)';
        ctx.lineWidth = 2 * S;
        roundRect(ctx, b.x - 3 * S, b.y - 3 * S, b.w + 6 * S, b.h + 6 * S, 6 * S);
        ctx.stroke();
      }
    }
  }

  drawRecords(ctx, m) {
    const S = this.app.S;
    const pane = m.pane;
    const save = this.save;
    ctx.save();
    ctx.beginPath();
    ctx.rect(pane.x, pane.y, pane.w, pane.h);
    ctx.clip();
    const stats = [
      ['BEST DISTANCE', `${formatInt(save.bestKen)} ken`],
      ['BEST WAVE', String(save.bestWave || 0)],
      ['RUNS', formatInt(save.runs)],
      ['PERFECT SKIPS', formatInt(save.totalPerfects)],
      ['BLOTS CLEARED', formatInt(save.totalKills)],
      ['LEVIATHAN KILLS', formatInt(save.bossKills || 0)],
    ];
    const cols = 3;
    const cellW = pane.w / cols;
    stats.forEach((st, i) => {
      const cx = pane.x + 4 * S + (i % cols) * cellW;
      const ry = pane.y + Math.floor(i / cols) * 40 * S;
      drawText(ctx, st[0], cx, ry + 12 * S, {
        size: 7 * S,
        role: 'sans',
        weight: 600,
        tracking: 1.3 * S,
        color: 'rgba(23,26,32,0.38)',
      });
      drawText(ctx, st[1], cx, ry + 30 * S, { size: 15 * S, weight: 700, color: INK, maxWidth: cellW - 8 * S });
    });
    let y = pane.y + 86 * S;
    ctx.strokeStyle = 'rgba(23,26,32,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pane.x, y);
    ctx.lineTo(pane.x + pane.w, y);
    ctx.stroke();
    drawText(ctx, 'BY BLOT', pane.x + 4 * S, y + 17 * S, {
      size: 7 * S,
      role: 'sans',
      weight: 600,
      tracking: 1.5 * S,
      color: 'rgba(23,26,32,0.38)',
    });
    const k = save.kills || {};
    const byBlot = `Drifters ${k.drifter || 0} · Weeds ${k.weed || 0} · Krakens ${k.kraken || 0} · Leapers ${k.leaper || 0} · Splatters ${k.splatter || 0}`;
    const kh = drawParagraph(ctx, byBlot, pane.x + 4 * S, y + 34 * S, pane.w - 8 * S, 13 * S, {
      size: 9.5 * S,
      role: 'sans',
      color: 'rgba(23,26,32,0.62)',
    });
    y += 34 * S + kh + 12 * S;
    ctx.strokeStyle = 'rgba(23,26,32,0.12)';
    ctx.beginPath();
    ctx.moveTo(pane.x, y);
    ctx.lineTo(pane.x + pane.w, y);
    ctx.stroke();
    drawText(ctx, 'RECENT RUNS', pane.x + 4 * S, y + 17 * S, {
      size: 7 * S,
      role: 'sans',
      weight: 600,
      tracking: 1.5 * S,
      color: 'rgba(23,26,32,0.38)',
    });
    y += 24 * S;
    const hist = Array.isArray(save.history) ? save.history : [];
    if (!hist.length) {
      drawText(ctx, 'No runs yet. The lake is waiting.', pane.x + 4 * S, y + 10 * S, {
        size: 10 * S,
        color: 'rgba(23,26,32,0.52)',
      });
    } else {
      hist.slice(0, 5).forEach((h, i) => {
        const ry = y + i * 19 * S;
        drawText(ctx, `${formatInt(h.ken)} ken`, pane.x + 4 * S, ry + 10 * S, {
          size: 10.5 * S,
          weight: 700,
          color: INK,
        });
        drawText(ctx, `Wave ${h.wave} · ${h.perfects} perfect · ${h.kills} blots`, pane.x + 86 * S, ry + 10 * S, {
          size: 8.5 * S,
          role: 'sans',
          color: 'rgba(23,26,32,0.56)',
          maxWidth: pane.w - 160 * S,
        });
        if (h.at) {
          const d = new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
          drawText(ctx, d, pane.x + pane.w - 4 * S, ry + 10 * S, {
            size: 8.5 * S,
            role: 'sans',
            color: 'rgba(23,26,32,0.4)',
            align: 'right',
          });
        }
        ctx.strokeStyle = 'rgba(23,26,32,0.08)';
        ctx.beginPath();
        ctx.moveTo(pane.x, ry + 17 * S);
        ctx.lineTo(pane.x + pane.w, ry + 17 * S);
        ctx.stroke();
      });
    }
    ctx.restore();
  }

  drawMiniButton(ctx, rect, label, focused, S) {
    ctx.save();
    if (focused) {
      ctx.fillStyle = 'rgba(184, 66, 37, 0.1)';
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 5 * S);
      ctx.fill();
    }
    ctx.strokeStyle = focused ? 'rgba(184, 66, 37, 0.9)' : 'rgba(23,26,32,0.28)';
    ctx.lineWidth = (focused ? 1.6 : 1) * S;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 5 * S);
    ctx.stroke();
    drawText(ctx, label, rect.x + rect.w / 2, rect.y + rect.h * 0.62, {
      size: 16 * S,
      role: 'sans',
      weight: 600,
      color: focused ? '#B84225' : INK,
      align: 'center',
    });
    ctx.restore();
  }

  drawOptions(ctx, m) {
    const S = this.app.S;
    const pane = m.pane;
    const save = this.save;
    ctx.save();
    ctx.beginPath();
    ctx.rect(pane.x, pane.y, pane.w, pane.h);
    ctx.clip();
    const rows = [
      { target: 'music', key: 'musicVol', label: 'Music volume' },
      { target: 'sfx', key: 'sfxVol', label: 'Sound volume' },
    ];
    rows.forEach((r, i) => {
      const rowY = pane.y + 10 * S + i * 64 * S;
      const cur = Number.isFinite(Number(save[r.key])) ? clamp(Number(save[r.key]), 0, 1) : 1;
      const val = Math.round(cur * 100);
      drawText(ctx, r.label, pane.x + 4 * S, rowY + 16 * S, {
        size: 12 * S,
        weight: 600,
        color: INK,
      });
      const minusX = pane.x + pane.w - 70 * S;
      drawText(ctx, `${val}%`, minusX - 8 * S, rowY + 16 * S, {
        size: 10 * S,
        role: 'sans',
        weight: 600,
        color: 'rgba(23,26,32,0.6)',
        align: 'right',
      });
      const trackW = Math.max(40 * S, pane.w - 132 * S);
      const trackY = rowY + 26 * S;
      ctx.fillStyle = 'rgba(21,23,29,0.14)';
      roundRect(ctx, pane.x + 4 * S, trackY, trackW, 3.5 * S, 1.75 * S);
      ctx.fill();
      ctx.fillStyle = 'rgba(184, 66, 37, 0.82)';
      roundRect(ctx, pane.x + 4 * S, trackY, Math.max(2 * S, trackW * cur), 3.5 * S, 1.75 * S);
      ctx.fill();
      const btn = 32 * S;
      this.drawMiniButton(ctx, { x: minusX, y: rowY, w: btn, h: btn }, '−', this.focus === r.target + '-down', S);
      this.drawMiniButton(ctx, { x: pane.x + pane.w - 34 * S, y: rowY, w: btn, h: btn }, '+', this.focus === r.target + '-up', S);
    });

    const sepY = pane.y + 154 * S;
    ctx.strokeStyle = 'rgba(23,26,32,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pane.x, sepY);
    ctx.lineTo(pane.x + pane.w, sepY);
    ctx.stroke();
    drawText(ctx, 'RESET PROGRESS', pane.x + 4 * S, sepY + 20 * S, {
      size: 7 * S,
      role: 'sans',
      weight: 600,
      tracking: 1.5 * S,
      color: 'rgba(23,26,32,0.38)',
    });
    drawParagraph(
      ctx,
      'Erase ink, unlocks and records. Sound and calm settings stay.',
      pane.x + 4 * S,
      sepY + 38 * S,
      pane.w - 8 * S,
      13 * S,
      { size: 9.5 * S, role: 'sans', color: 'rgba(23,26,32,0.6)' }
    );
    const b = m.resetHot;
    if (b) {
      const confirm = !!this.modal.confirmReset;
      ctx.fillStyle = confirm ? 'rgba(184, 66, 37, 0.1)' : 'rgba(21,23,29,0.05)';
      roundRect(ctx, b.x, b.y, b.w, b.h, 4 * S);
      ctx.fill();
      ctx.strokeStyle = confirm ? 'rgba(184, 66, 37, 0.85)' : 'rgba(23,26,32,0.26)';
      ctx.lineWidth = 1 * S;
      roundRect(ctx, b.x, b.y, b.w, b.h, 4 * S);
      ctx.stroke();
      drawText(ctx, confirm ? 'Tap again to erase everything' : 'Reset progress', b.x + b.w / 2, b.y + b.h * 0.62, {
        size: 10 * S,
        role: 'sans',
        weight: 600,
        color: confirm ? '#B84225' : 'rgba(23,26,32,0.74)',
        align: 'center',
        maxWidth: b.w - 12 * S,
      });
      if (this.focus === b.id) {
        ctx.strokeStyle = 'rgba(184, 66, 37, 0.95)';
        ctx.lineWidth = 2 * S;
        roundRect(ctx, b.x - 3 * S, b.y - 3 * S, b.w + 6 * S, b.h + 6 * S, 6 * S);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawRow(ctx, row, x, y, w, h) {
    const S = this.app.S;
    const bt = this.app.calm ? 0 : this.t;
    const hovered = this.hover === 'row-' + row.kind + '-' + row.id;
    const pressed = this.pressed && this.pressed.id === 'row-' + row.kind + '-' + row.id;
    const focused = this.focus === 'row-' + row.kind + '-' + row.id;
    if (hovered || pressed || focused) {
      ctx.fillStyle = 'rgba(255, 252, 242, 0.4)';
      roundRect(ctx, x, y, w, h, 4 * S);
      ctx.fill();
    }
    if (focused) {
      ctx.strokeStyle = 'rgba(184, 66, 37, 0.75)';
      ctx.lineWidth = 1.4 * S;
      roundRect(ctx, x + 1 * S, y + 1 * S, w - 2 * S, h - 2 * S, 4 * S);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(23, 26, 32, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + h + 3 * S);
    ctx.lineTo(x + w, y + h + 3 * S);
    ctx.stroke();

    // icon
    const ix = x + 24 * S;
    const iy = y + h / 2;
    if (row.kind === 'page') {
      if (row.owned) {
        ctx.fillStyle = 'rgba(23,26,32,0.8)';
        traceSmooth(ctx, blobPoints(ix, iy, 8 * S, 3.4, bt * 0.6, { wobble: 0.16, points: 10 }), true);
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(23,26,32,0.28)';
        ctx.lineWidth = 1.2 * S;
        ctx.beginPath();
        ctx.arc(ix, iy, 8 * S, 0, TAU);
        ctx.stroke();
      }
    } else if (row.kind === 'brush') {
      ctx.strokeStyle = row.color;
      ctx.lineWidth = 3 * S;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ix - 9 * S, iy + 6 * S);
      ctx.quadraticCurveTo(ix, iy - 8 * S, ix + 9 * S, iy - 5 * S);
      ctx.stroke();
      ctx.fillStyle = row.color;
      ctx.beginPath();
      ctx.arc(ix + 9 * S, iy - 5 * S, 2.2 * S, 0, TAU);
      ctx.fill();
    } else {
      const coreTint = {
        river: ['#2A2F38', 'rgba(150, 166, 180, 0.5)'],
        jade: ['#3E6353', 'rgba(143, 184, 161, 0.65)'],
        ember: ['#6B3223', 'rgba(213, 131, 96, 0.65)'],
        moon: ['#4A463A', 'rgba(226, 216, 184, 0.7)'],
      }[row.id] || ['#171A20', 'rgba(214, 202, 178, 0.55)'];
      traceSmooth(ctx, blobPoints(ix, iy, 9 * S, 2.2, bt * 0.2, { wobble: 0.1, points: 10 }), true);
      ctx.fillStyle = coreTint[0];
      ctx.fill();
      ctx.strokeStyle = coreTint[1];
      ctx.lineWidth = 1.1 * S;
      ctx.stroke();
      ctx.fillStyle = 'rgba(240, 236, 220, 0.16)';
      ctx.beginPath();
      ctx.ellipse(ix - 2.5 * S, iy - 2.5 * S, 2.6 * S, 1.6 * S, -0.5, 0, TAU);
      ctx.fill();
    }

    const textX = x + 46 * S;
    const textW = w - 150 * S;
    drawText(ctx, row.name, textX, y + 24 * S, {
      size: 14 * S,
      weight: 700,
      color: INK,
      tracking: 0.1 * S,
    });
    setFont(ctx, 10.5 * S, 500, 'sans', 0);
    ctx.fillStyle = 'rgba(23,26,32,0.54)';
    const blurb = row.blurb || '';
    const maxW = Math.max(90 * S, w - 176 * S);
    const maxLines = row.stats ? 1 : 2;
    let line = '';
    let ly = y + 40 * S;
    let lines = 0;
    for (const word of blurb.split(' ')) {
      const t = line ? line + ' ' + word : word;
      if (ctx.measureText(t).width > maxW && line) {
        ctx.fillText(line, textX, ly);
        ly += 13 * S;
        line = word;
        if (++lines >= maxLines) break;
      } else line = t;
    }
    if (lines < maxLines && line) ctx.fillText(line, textX, ly);
    if (row.stats) {
      ctx.fillStyle = 'rgba(23,26,32,0.34)';
      ctx.fillText(row.stats, textX, y + h - 4 * S, Math.max(80 * S, w - 176 * S));
    }

    // action on the right
    const rx = x + w - 20 * S;
    if (row.locked) {
      drawText(ctx, 'NOT SEEN', rx, y + h / 2 + 3 * S, {
        size: 8 * S,
        role: 'sans',
        weight: 600,
        color: 'rgba(23,26,32,0.32)',
        align: 'right',
        tracking: 1.4 * S,
      });
    } else if (row.owned && row.equipped) {
      drawText(ctx, 'IN USE', rx, y + h / 2 + 3 * S, {
        size: 8 * S,
        role: 'sans',
        weight: 700,
        color: 'rgba(184, 66, 37, 0.9)',
        align: 'right',
        tracking: 1.4 * S,
      });
      ctx.strokeStyle = 'rgba(184, 66, 37, 0.5)';
      ctx.lineWidth = 1.4 * S;
      ctx.beginPath();
      ctx.arc(rx - 42 * S, y + h / 2, 8 * S, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx - 42 * S, y + h / 2, 3 * S, 0, TAU);
      ctx.stroke();
    } else if (row.owned) {
      drawText(ctx, row.kind === 'page' ? 'READ' : 'USE', rx, y + h / 2 + 3 * S, {
        size: 8.5 * S,
        role: 'sans',
        weight: 600,
        color: 'rgba(23,26,32,0.6)',
        align: 'right',
        tracking: 1.4 * S,
      });
    } else {
      const afford = this.save.ink >= row.cost;
      inkBead(ctx, rx - 34 * S, y + h / 2 - 1 * S, 4 * S, afford ? '#A57F2E' : '#B0A692');
      drawText(ctx, formatInt(row.cost), rx, y + h / 2 + 3 * S, {
        size: 12 * S,
        role: 'sans',
        weight: 600,
        color: afford ? '#3B3222' : 'rgba(23,26,32,0.35)',
        align: 'right',
        tracking: 0.4 * S,
      });
    }
  }

  drawDetail(ctx) {
    const app = this.app;
    const S = app.S;
    const m = this.modalLayout;
    const page = PAGES.find((p) => p.id === this.modal.detail);
    if (!page) {
      this.modal.detail = null;
      return;
    }
    const sheet = m.sheet;
    drawText(ctx, 'From the bestiary', sheet.x + 24 * S, sheet.y + 38 * S, {
      size: 9 * S,
      role: 'sans',
      weight: 600,
      color: 'rgba(23,26,32,0.44)',
      tracking: 2.2 * S,
    });

    const back = { x: sheet.x + 20 * S, y: sheet.y + 16 * S, w: 90 * S, h: 42 * S };
    const focusRing = (r) => {
      ctx.strokeStyle = 'rgba(184, 66, 37, 0.9)';
      ctx.lineWidth = 1.6 * S;
      roundRect(ctx, r.x, r.y, r.w, r.h, 4 * S);
      ctx.stroke();
    };
    ctx.strokeStyle = 'rgba(23,26,32,0.55)';
    ctx.lineWidth = 1.5 * S;
    ctx.beginPath();
    ctx.moveTo(back.x + 4 * S, sheet.y + 56 * S);
    ctx.lineTo(back.x + 16 * S, sheet.y + 50 * S);
    ctx.lineTo(back.x + 16 * S, sheet.y + 62 * S);
    ctx.closePath();
    ctx.stroke();

    drawText(ctx, page.name, sheet.x + 24 * S, sheet.y + 100 * S, {
      size: Math.min(30 * S, sheet.w * 0.08),
      weight: 700,
      color: INK,
      tracking: -0.2 * S,
    });
    ctx.strokeStyle = 'rgba(23,26,32,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sheet.x + 24 * S, sheet.y + 116 * S);
    ctx.lineTo(sheet.x + sheet.w - 24 * S, sheet.y + 116 * S);
    ctx.stroke();

    const artY = sheet.y + sheet.h * 0.4;
    this.drawCreature(ctx, page.id, sheet.x + sheet.w * 0.5, artY, Math.min(112 * S, sheet.w * 0.27));

    const hy = sheet.y + sheet.h * 0.61;
    page.haiku.forEach((line, i) => {
      drawText(ctx, line, sheet.x + sheet.w / 2, hy + i * 22 * S, {
        size: 14 * S,
        color: 'rgba(23,26,32,0.82)',
        align: 'center',
      });
    });

    setFont(ctx, 11.5 * S, 500, 'sans', 0);
    ctx.fillStyle = 'rgba(23,26,32,0.7)';
    ctx.textAlign = 'left';
    const body = page.lore;
    const maxW = sheet.w - 88 * S;
    const words = body.split(' ');
    let line = '';
    let ly = hy + 94 * S;
    for (const word of words) {
      const t = line ? line + ' ' + word : word;
      if (ctx.measureText(t).width > maxW && line) {
        ctx.fillText(line, sheet.x + 44 * S, ly);
        ly += 18 * S;
        line = word;
      } else line = t;
    }
    if (line) ctx.fillText(line, sheet.x + 44 * S, ly);

    // close mark
    ctx.strokeStyle = 'rgba(23,26,32,0.5)';
    ctx.lineWidth = 1.5 * S;
    ctx.beginPath();
    ctx.moveTo(sheet.x + sheet.w - 44 * S, sheet.y + 30 * S);
    ctx.lineTo(sheet.x + sheet.w - 32 * S, sheet.y + 42 * S);
    ctx.moveTo(sheet.x + sheet.w - 32 * S, sheet.y + 30 * S);
    ctx.lineTo(sheet.x + sheet.w - 44 * S, sheet.y + 42 * S);
    ctx.stroke();

    drawSeal(ctx, sheet.x + sheet.w - 46 * S, sheet.y + sheet.h - 46 * S, 26 * S);
    if (this.focus === 'back') focusRing(back);
    if (this.focus === 'close' && m.close) focusRing(m.close);
  }

  drawCreature(ctx, id, x, y, size) {
    const S = this.app.S;
    const t = this.app.calm ? 0 : this.t;
    ctx.save();
    const ink = 'rgba(20, 23, 30, 0.9)';
    if (id === 'leviathan') {
      ctx.fillStyle = ink;
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) {
        const px = x - size * 1.8 + (i / 30) * size * 3.6;
        const py = y + 18 * S - Math.sin((i / 30) * Math.PI) * size * 0.55 - Math.sin((i / 30) * Math.PI * 3) * size * 0.1;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = 30; i >= 0; i--) {
        const px = x - size * 1.8 + (i / 30) * size * 3.6;
        const py = y + 26 * S + Math.sin((i / 30) * Math.PI) * size * 0.06;
        ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#EDE4D1';
      ctx.beginPath();
      ctx.ellipse(x + size * 0.95, y - size * 0.22, 3.4 * S, 5 * S, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(x + size * 0.96, y - size * 0.22, 1.2 * S, 3 * S, 0, 0, TAU);
      ctx.fill();
    } else {
      const r = size * (id === 'kraken' ? 0.62 : 0.4);
      if (id === 'kraken') {
        for (let i = 0; i < 7; i++) {
          const a = Math.PI * 1.05 + (i / 6) * Math.PI * 0.9;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 3.4 * S;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x, y + r * 0.4);
          ctx.quadraticCurveTo(
            x + Math.cos(a) * r * 1.2,
            y + Math.sin(a) * r * 0.3 + r * 0.5,
            x + Math.cos(a) * r * 2,
            y + r * 0.7
          );
          ctx.stroke();
        }
      }
      traceSmooth(ctx, blobPoints(x, y, r, 2.4, t * 0.3, { wobble: 0.16, points: 18 }), true);
      ctx.fillStyle = ink;
      ctx.fill();
      if (id === 'leaper') {
        ctx.fillStyle = '#EDE4D1';
        ctx.beginPath();
        ctx.ellipse(x - r * 0.24, y - r * 0.2, 2.4 * S, 1.4 * S, 0, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x + r * 0.24, y - r * 0.2, 2.4 * S, 1.4 * S, 0, 0, TAU);
        ctx.fill();
      } else if (id !== 'weed') {
        ctx.fillStyle = '#EDE4D1';
        ctx.beginPath();
        ctx.arc(x + r * 0.16, y - r * 0.16, 1.8 * S, 0, TAU);
        ctx.fill();
      }
      if (id === 'weed') {
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5 * S;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x - 6 * S, y + size * 0.5);
        ctx.quadraticCurveTo(x + 10 * S, y, x + 3 * S, y - size * 0.65);
        ctx.stroke();
        ctx.fillStyle = '#B8402A';
        ctx.beginPath();
        ctx.arc(x + 3 * S, y - size * 0.68, 3 * S, 0, TAU);
        ctx.fill();
      }
    }
    // waterline
    ctx.strokeStyle = 'rgba(23,26,32,0.23)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - size * 1.9, y + 26 * S);
    ctx.lineTo(x + size * 1.9, y + 26 * S);
    ctx.stroke();
    ctx.restore();
  }
}
