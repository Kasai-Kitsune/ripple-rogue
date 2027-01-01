// Ripple Rogue — the run: stone physics, the ink blots, the draft, the record.

import { clamp, lerp, rnd, chance, TAU, smoothstep } from './util.js';
import { offerUpgrades } from './upgrades.js';
import { coreById, brushById, writeSave } from './meta.js';

export const BASE_BUOY = 5;
export const WAVE_SECONDS = 30;
export const BOSS_FIRST = 300;
export const BOSS_EVERY = 300;
const KEN = 64;
const LOW_SPEED = 215;

const INK_REWARD = { drifter: 1, weed: 2, kraken: 6, leaper: 4, splatter: 3, boss: 60 };
const PITCHES = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2];
const MAX_PARTICLES = 320;

export class Run {
  constructor(app, save, audio) {
    this.app = app;
    this.save = save;
    this.audio = audio;
    this.core = coreById(save.core);
    this.brush = brushById(save.brush);
    this.u = app.S;
    this.G = 1750 * this.u;
    this.reset();
  }

  reset() {
    const app = this.app;
    const u = this.u;
    const core = this.core;
    this.state = 'aim';
    this.t = 0;
    this.elapsed = 0;
    this.wave = 1;
    this.waveTime = 0;
    this.camX = 0;
    this.startX = app.W * 0.28;
    this.maxBuoy = BASE_BUOY + core.mods.buoy;
    this.buoy = this.maxBuoy;
    this.taken = [];
    this.offers = [];
    this.perfects = 0;
    this.kills = 0;
    this.killsByType = {};
    this.streak = 0;
    this.bestStreak = 0;
    this.combo = 0;
    this.ink = 0;
    this.pendingPerfect = 0;
    this.windowOpen = false;
    this.tickPlayed = false;
    this.lastSkipAt = -9;
    this.lastSkipPerfect = false;
    this.shake = 0;
    this.shakeSeed = Math.random() * 100;
    this.flash = 0;
    this.freeze = 0;
    this.ghostUsed = false;
    this.ricochetAt = -99;
    this.sinkT = 0;
    this.sinkReason = '';
    this.graceT = 0;
    this.nextBossAt = BOSS_FIRST;
    this.boss = null;
    this.bossCount = 0;
    this.aim = null;
    this.lastImpactT = -99;
    this.hintT = 0;

    this.mods = {
      speed: core.mods.speed,
      shockRadius: core.mods.shock,
      shockDamage: 1,
      window: core.mods.window,
      gravity: 1,
      hopScale: core.mods.lift == null ? 1 : core.mods.lift,
      magnet: 1,
      shrapnel: 0,
      seismic: false,
      fireTrail: !!core.mods.fire,
      meteor: false,
      thorned: false,
      pumice: false,
      eddy: 0,
      absorb: 0,
      ricochet: false,
      doubleSkip: false,
      tsunami: false,
      ghost: false,
    };

    this.stone = {
      x: this.startX,
      y: app.WL - 12 * u,
      vx: 0,
      vy: 0,
      r: 10 * u,
      spin: 0,
      spinV: 0,
      trail: [],
      glow: 1,
    };

    this.enemies = [];
    this.drops = [];
    this.shards = [];
    this.pickups = [];
    this.particles = [];
    this.ripples = [];
    this.shockwaves = [];
    this.floaters = [];
    this.fire = [];
    this.waves = [];
    this.splats = [];
    this.spawnCursor = app.W * 0.95;
    this.fireTimer = 0;
    this.absorbCount = 0;
    this.result = null;
  }

  // -------------------------------------------------------------------------
  // Input
  // -------------------------------------------------------------------------

  beginAim(x, y) {
    if (this.state !== 'aim') return false;
    this.aim = { sx: x, sy: y, cx: x, cy: y, dragging: true, moved: 0 };
    return true;
  }

  moveAim(x, y) {
    if (!this.aim || !this.aim.dragging) return;
    this.aim.cx = x;
    this.aim.cy = y;
    this.aim.moved = Math.max(this.aim.moved, Math.hypot(x - this.aim.sx, y - this.aim.sy));
  }

  endAim(x, y) {
    if (!this.aim) return false;
    this.moveAim(x, y);
    const a = this.aim;
    this.aim = null;
    if (a.moved < 18 * this.u) return false;
    const pull = this.pullVector(a);
    if (Math.hypot(pull.x, pull.y) < 26 * this.u) return false;
    this.launch(pull);
    return true;
  }

  pullVector(a) {
    const maxPull = Math.min(this.app.W * 0.42, 230 * this.u);
    let dx = a.sx - a.cx;
    let dy = a.sy - a.cy;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(len, maxPull);
    return { x: (dx / len) * clamped, y: (dy / len) * clamped, len: clamped, maxPull };
  }

  previewShot(pull) {
    const u = this.u;
    const len = Math.hypot(pull.x, pull.y) || 1;
    const power = clamp(len / (170 * u), 0.12, 1);
    const speed = (830 + power * 660) * u * this.mods.speed;
    // Screen y grows downward: a downward drag (pull.y < 0) throws the stone up.
    const up = clamp(-pull.y / len, 0.03, 0.58);
    const vx = speed * Math.sqrt(1 - up * up);
    let vy = -speed * up;
    let x = this.stone.x;
    let y = this.app.WL - 14 * u;
    const pts = [];
    const dt = 1 / 60;
    for (let i = 0; i < 150; i++) {
      vy += this.G * this.mods.gravity * dt;
      x += vx * dt;
      y += vy * dt;
      if (i % 4 === 0) pts.push({ x, y });
      if (y > this.app.WL - 8 * u) break;
    }
    return pts;
  }

  launch(pull) {
    const u = this.u;
    const len = Math.hypot(pull.x, pull.y) || 1;
    const power = clamp(len / (170 * u), 0.12, 1);
    const speed = (830 + power * 660) * u * this.mods.speed;
    const up = clamp(-pull.y / len, 0.03, 0.58);
    this.stone.vx = speed * Math.sqrt(1 - up * up);
    this.stone.vy = -speed * up;
    this.stone.y = this.app.WL - 14 * u;
    this.state = 'flight';
    this.stone.trail.length = 0;
    this.audio.sfx('launch', { gain: 0.5 + power * 0.3 });
    this.audio.duck(0.25);
    this.burst(this.stone.x, this.stone.y, 10, 'spray', 0.7);
    this.ripple(this.stone.x, 0.12, 0.9);
    this.save.seenTutorial = true;
    this.hintT = 0;
  }

  perfectWindow() {
    return 0.15 * this.mods.window;
  }

  tap() {
    if (this.state !== 'flight') return;
    // A second tap right after a perfect skip makes a second wave (Double-Skip).
    if (
      this.mods.doubleSkip &&
      this.lastSkipPerfect &&
      this.t - this.lastSkipAt < 0.3 &&
      this.buoy > 0.6
    ) {
      this.lastSkipPerfect = false;
      this.buoy = Math.max(0, this.buoy - 0.5);
      this.shockwave(this.stone.x, this.shockRadius(0.8), this.mods.shockDamage, false, true);
      this.audio.sfx('shock', { gain: 0.45 });
      this.shake = Math.max(this.shake, 4 * this.u);
      return;
    }
    const t = this.timeToWater();
    if (t >= 0 && t <= this.perfectWindow()) {
      this.pendingPerfect = 0.22;
      this.perfectT = this.t;
    }
  }

  timeToWater() {
    const st = this.stone;
    const gap = this.app.WL - (st.y + st.r);
    if (gap <= 0) return 0;
    if (st.vy <= 0) return -1;
    const g = this.G * this.mods.gravity;
    const disc = st.vy * st.vy + 2 * g * gap;
    return (-st.vy + Math.sqrt(Math.max(0, disc))) / g;
  }

  // -------------------------------------------------------------------------
  // Frame
  // -------------------------------------------------------------------------

  update(dt) {
    if (this.state === 'over' || this.state === 'draft') return;
    dt = Math.min(dt, 1 / 30);
    this.t += dt;

    // Hitstop and screen feedback keep ticking while the sim is frozen.
    if (this.freeze > 0) {
      this.freeze -= dt;
      this.flash = Math.max(0, this.flash - dt * 3.4);
      this.updateEffects(dt * 0.35);
      return;
    }

    if (this.state === 'aim') {
      const st = this.stone;
      st.y = this.app.WL - st.r - Math.sin(this.t * 1.8) * 1.6 * this.u;
      st.spin = Math.sin(this.t * 0.9) * 0.1;
      this.spawnAhead();
      this.updateEnemies(dt, false);
      this.updateAmbient(dt);
      return;
    }

    if (this.state === 'sinking') {
      this.updateSinking(dt);
      return;
    }

    if (this.state !== 'flight') return;

    this.elapsed += dt;
    this.waveTime += dt;
    this.graceT = Math.max(0, this.graceT - dt);
    this.pendingPerfect = Math.max(0, this.pendingPerfect - dt);
    this.flash = Math.max(0, this.flash - dt * 4);
    this.shake *= Math.pow(0.004, dt);

    if (this.waveTime >= WAVE_SECONDS) {
      this.beginDraft();
      return;
    }

    if (!this.boss && this.elapsed >= this.nextBossAt) this.spawnBoss();
    if (this.boss) this.updateBoss(dt);

    this.updateStone(dt);
    if (this.state !== 'flight') return;

    if (!this.boss) this.spawnAhead();
    this.updateEnemies(dt, true);
    this.updateStoneContacts(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateFire(dt);
    this.updateEffects(dt);
    this.updateCamera(dt);
    this.updatePerfectCue();

    if (this.stone.x - this.camX < 20 * this.u) {
      this.stone.x = this.camX + 20 * this.u;
    }
  }

  updateStone(dt) {
    const st = this.stone;
    const u = this.u;

    if (this.mods.eddy && this.stone.y < this.app.WL - 30 * u) {
      let best = null;
      let bestD = 520 * u;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = Math.abs(e.x - st.x);
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
      if (best) st.vx += Math.sign(best.x - st.x) * 120 * u * dt;
    }

    if (this.boss && this.boss.active) {
      st.vx += this.boss.current * dt;
    }

    st.vy += this.G * this.mods.gravity * dt;
    st.vx *= Math.exp(-0.05 * dt);
    st.x += st.vx * dt;
    st.y += st.vy * dt;
    st.spin += st.spinV * dt;
    st.vx = Math.max(st.vx, 40 * u);

    if (st.y < 26 * this.u) {
      st.y = 26 * this.u;
      st.vy = Math.max(st.vy, 0) + 40 * this.u;
    }

    st.trail.push({ x: st.x, y: st.y, t: this.t });
    if (st.trail.length > 26) st.trail.shift();

    if (this.mods.fireTrail) {
      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        this.fireTimer = 0.09;
        this.fire.push({ x: st.x, y: this.app.WL, life: 1.5, max: 1.5, seed: Math.random() * 10 });
        if (this.fire.length > 44) this.fire.shift();
      }
    }

    if (st.y + st.r >= this.app.WL && st.vy > 0) {
      st.y = this.app.WL - st.r;
      this.onWater();
    }
  }

  onWater() {
    const st = this.stone;
    const u = this.u;
    const angle = Math.atan2(st.vy, Math.max(90 * u, st.vx));
    const steep = angle > Math.PI / 4;
    const slow = st.vx < LOW_SPEED * u;

    const spineH = this.spineAt(st.x);
    if (spineH != null && spineH > 16 * u) {
      this.hitSpine(spineH);
      return;
    }

    const perfect = this.pendingPerfect > 0;
    this.pendingPerfect = 0;
    this.windowOpen = false;
    this.tickPlayed = false;

    if ((steep || slow) && this.mods.ricochet && this.t - this.ricochetAt > 2.5) {
      this.ricochetAt = this.t;
      st.vy = -560 * u;
      st.vx = Math.max(st.vx, 620 * u) * 0.92;
      this.shockwave(st.x, this.shockRadius(0.7), 1, false, false);
      this.ripple(st.x, 0.1, 1.3);
      this.freeze = 0.035;
      this.flash = 0.25;
      this.shake = Math.max(this.shake, 5 * u);
      this.audio.sfx('shock', { gain: 0.55 });
      this.audio.duck(0.55);
      this.floater(st.x, st.y - 30 * u, 'RICOCHET', '#E6C77C', 13 * u);
      return;
    }

    if (steep || slow) {
      this.sink(steep ? 'steep' : 'slow');
      return;
    }

    if (!perfect && this.buoy <= 0) {
      this.sink('spent');
      return;
    }

    const hop = this.mods.hopScale;
    if (perfect) {
      this.perfects++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.combo = this.streak;
      this.buoy = Math.min(this.maxBuoy, this.buoy + 0.42);
      st.vx = Math.min(st.vx * 1.01, 1900 * u);
      st.vy = -Math.min(900 * u, (Math.abs(st.vy) * 0.55 + 520 * u) * hop);
      this.freeze = 0.05;
      this.flash = 0.42;
      this.shake = Math.max(this.shake, 8 * u);
      this.audio.sfx('perfect', {
        gain: 0.85,
        pitch: PITCHES[(this.streak - 1) % PITCHES.length],
      });
      this.audio.duck(1);
      // Each link in the chain feeds the next shockwave, up to eight links.
      const chainBoost = 1 + Math.max(0, Math.min(this.streak - 1, 8)) * 0.07;
      const radius = this.shockRadius(2 * chainBoost);
      this.shockwave(st.x, radius, 2 * this.mods.shockDamage * chainBoost, true, false);
      this.ripple(st.x, 0.1, 1.8);
      this.splash(st.x, 1.2, true);
      this.floater(st.x, st.y - 34 * u, this.streak > 1 ? `PERFECT ×${this.streak}` : 'PERFECT', '#E57750', 14 * u);
      if (this.mods.tsunami && this.streak > 0 && this.streak % 3 === 0) this.tsunami();
      this.shakeSeed = Math.random() * 100;
    } else {
      this.streak = 0;
      this.combo = 0;
      const cost = this.mods.pumice ? 0.5 : 1;
      this.buoy -= cost;
      st.vx *= 0.85;
      st.vy = -Math.min(620 * u, (Math.abs(st.vy) * 0.5 + 250 * u) * hop);
      this.shake = Math.max(this.shake, 3.2 * u);
      this.audio.sfx('skip', { gain: clamp(0.4 + Math.abs(st.vy) / (1500 * u), 0.4, 0.95) });
      this.audio.duck(0.6);
      this.shockwave(st.x, this.shockRadius(1), this.mods.shockDamage, false, false);
      this.ripple(st.x, 0.1, 1.0);
      this.splash(st.x, 0.75, false);
    }

    st.y = this.app.WL - st.r - 1;
    this.lastSkipAt = this.t;
    this.lastSkipPerfect = perfect;
    this.lastImpactT = this.t;
    this.lastImpactX = st.x;

    for (const e of this.enemies) {
      if (e.dead) continue;
      if (Math.hypot(e.x - st.x, (e.y || this.app.WL) - st.y) < 260 * u && chance(0.55)) {
        e.startled = 0.35;
      }
    }
  }

  shockRadius(mult) {
    return 118 * this.u * this.mods.shockRadius * (mult || 1);
  }

  // -------------------------------------------------------------------------
  // Skip consequences
  // -------------------------------------------------------------------------

  shockwave(x, radius, damage, perfect, extra) {
    this.shockwaves.push({
      x,
      radius,
      t: 0,
      life: perfect ? 0.55 : 0.42,
      perfect,
      extra: !!extra,
    });
    const u = this.u;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, (e.y || this.app.WL) - this.app.WL);
      if (d > radius + (e.r || 20 * u) * 0.7) continue;
      if (e.type === 'weed' && e.up < 0.35) continue;
      const mult = perfect ? 1.3 : 1;
      this.damageEnemy(e, Math.max(1, Math.round(damage * mult)), 'wave', x);
      if (this.mods.seismic) {
        e.bump = Math.sign(e.x - x || 1) * 180 * u;
        e.bumpT = 0.4;
      }
    }
    if (this.boss && this.boss.active) {
      const bd = Math.abs(this.stone.x - this.boss.x - this.boss.width * 0.5);
      if (bd < this.boss.width * 0.6 && perfect) this.boss.hp -= 1;
      if (this.boss.hp <= 0) this.killBoss();
    }
    if (this.mods.shrapnel) {
      for (let i = 0; i < this.mods.shrapnel; i++) {
        this.shards.push({
          x,
          y: this.app.WL - 16 * u,
          vx: rnd(-120, 160) * u,
          vy: -rnd(300, 480) * u,
          life: 1.6,
          max: 1.6,
          seed: Math.random() * 10,
        });
      }
    }
    if (this.mods.seismic) {
      const list = this.enemies.filter((e) => !e.dead && Math.abs(e.x - x) < radius * 1.4);
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          if (Math.abs(list[i].x - list[j].x) < 55 * u) {
            this.damageEnemy(list[i], 1, 'seismic', list[i].x);
            this.damageEnemy(list[j], 1, 'seismic', list[j].x);
          }
        }
      }
    }
    for (const f of this.fire) {
      f.life = Math.max(f.life, 0);
    }
    this.burst(x, this.app.WL, perfect ? 18 : 8, perfect ? 'spark' : 'spray', perfect ? 1.6 : 0.9);
  }

  splash(x, power, perfect) {
    const u = this.u;
    const n = Math.round(5 + power * 8);
    for (let i = 0; i < n; i++) {
      this.particle({
        x: x + rnd(-10, 10) * u,
        y: this.app.WL - rnd(0, 6) * u,
        vx: rnd(-130, 130) * u * power,
        vy: -rnd(60, 330) * u * power,
        life: rnd(0.3, 0.75),
        size: rnd(1.4, 3.6) * u,
        color: perfect ? this.brush.spark : '191, 214, 232',
        kind: 'spray',
        gravity: 900,
      });
    }
    if (perfect) {
      for (let i = 0; i < 7; i++) {
        this.particle({
          x: x + rnd(-40, 40) * u,
          y: this.app.WL - rnd(0, 20) * u,
          vx: rnd(-200, 240) * u,
          vy: -rnd(120, 420) * u,
          life: rnd(0.35, 0.8),
          size: rnd(1.4, 3) * u,
          color: this.brush.spark,
          kind: 'star',
          gravity: 100,
        });
      }
    }
  }

  ripple(x, depth, strength, kind) {
    this.ripples.push({
      x,
      depth,
      r: 6 * this.u,
      life: 0,
      max: 1.1 + (strength || 1) * 0.65,
      strength: strength || 1,
      kind: kind || 'water',
    });
    if (this.ripples.length > 90) this.ripples.shift();
  }

  // -------------------------------------------------------------------------
  // Sinking, ghost, finish
  // -------------------------------------------------------------------------

  sink(reason, silentGhost) {
    if (this.state !== 'flight') return;
    if (this.mods.ghost && !this.ghostUsed && !silentGhost) {
      this.ghostUsed = true;
      const u = this.u;
      this.stone.x += 80 * u;
      this.stone.y = this.app.WL - 160 * u;
      this.stone.vy = -140 * u;
      this.stone.vx = Math.max(this.stone.vx, 660 * u);
      this.buoy = Math.max(2, this.maxBuoy * 0.5);
      this.pendingPerfect = 0;
      this.flash = 0.5;
      this.freeze = 0.08;
      this.shake = 9 * u;
      this.audio.sfx('ghost');
      this.audio.duck(1);
      this.ripple(this.stone.x, 0.3, 1.8);
      this.burst(this.stone.x, this.app.WL, 22, 'spark', 1.4);
      this.floater(this.stone.x, this.stone.y - 40 * u, 'GHOST SKIP', '#DCE9E7', 16 * u);
      return;
    }
    this.state = 'sinking';
    this.sinkT = 0;
    this.sinkReason = reason;
    this.graceT = 0;
    this.stone.vy = 0;
    this.stone.vx *= 0.25;
    this.audio.sfx('sink');
    this.audio.duck(1);
    this.ripple(this.stone.x, 0.3, 2.2);
    for (let i = 0; i < 18; i++) {
      this.particle({
        x: this.stone.x + rnd(-24, 24) * this.u,
        y: this.app.WL + rnd(0, 6) * this.u,
        vx: rnd(-40, 40) * this.u,
        vy: -rnd(20, 120) * this.u,
        life: rnd(0.5, 1.4),
        size: rnd(1.2, 3.4) * this.u,
        color: '168, 196, 216',
        kind: 'bubble',
        gravity: -60,
      });
    }
  }

  updateSinking(dt) {
    this.sinkT += dt;
    this.shake *= Math.pow(0.002, dt);
    this.flash = Math.max(0, this.flash - dt * 2);
    this.stone.y += 70 * this.u * dt;
    this.stone.x += this.stone.vx * dt;
    this.stone.vx *= 0.94;
    this.updateEffects(dt);
    this.updateEnemies(dt, false);
    if (this.sinkT > 1.35 && this.state !== 'over') {
      this.state = 'over';
      this.buildResult();
    }
  }

  buildResult() {
    const ken = Math.max(0, Math.round((this.stone.x - this.startX) / (KEN * this.u)));
    const ink = Math.round(this.ink + this.perfects * 0.6 + ken / 22);
    const bankedInk = Math.round(this.ink);
    const stains = [];
    const n = 2 + (Math.random() < 0.6 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      stains.push({
        x: rnd(0.12, 0.88),
        y: rnd(0.34, 0.92),
        r: rnd(0.012, 0.042),
        seed: (Math.random() * 9999) | 0,
        a: rnd(0.22, 0.5),
      });
    }
    this.result = {
      ken,
      ink,
      bankedInk,
      perfects: this.perfects,
      bestStreak: this.bestStreak,
      kills: this.kills,
      killsByType: { ...this.killsByType },
      wave: this.wave,
      elapsed: this.elapsed,
      upgrades: [...this.taken],
      bossKills: this.bossCount,
      reason: this.sinkReason,
      stains,
    };
    this.stains = stains;
  }

  // Ink from kills and pickups is written to the save at once, so closing
  // the tab mid-run never loses what the player has gathered.
  earnInk(amount) {
    const n = Math.max(0, Math.round(amount || 0));
    if (!n) return;
    this.ink += n;
    this.save.ink = (Number(this.save.ink) || 0) + n;
    writeSave(this.save);
  }

  // -------------------------------------------------------------------------
  // Enemies
  // -------------------------------------------------------------------------

  spawnAhead() {
    const limit = this.camX + this.app.W * 1.16;
    let guard = 0;
    while (this.spawnCursor < limit && guard++ < 5) {
      this.spawnPattern(this.spawnCursor);
      const gap = (560 - Math.min(150, this.wave * 12)) * this.u;
      this.spawnCursor += rnd(gap * 0.92, gap * 1.3);
    }
  }

  spawnPattern(x) {
    if (this.graceT > 0) return;
    const u = this.u;
    const w = this.wave;
    const bag = ['drifter', 'drifter', 'drifter'];
    if (w >= 2) bag.push('weed', 'drifter');
    if (w >= 3) bag.push('leaper', 'kraken', 'drifter');
    if (w >= 4) bag.push('splatter', 'weed');
    if (w >= 6) bag.push('kraken', 'leaper', 'splatter');
    const type = bag[(Math.random() * bag.length) | 0];

    if (type === 'drifter') {
      const group = chance(0.34) ? 2 + ((Math.random() * 2) | 0) : 1;
      for (let i = 0; i < group; i++) {
        this.addDrifter(x + i * rnd(46, 74) * u);
      }
    } else if (type === 'weed') {
      this.addWeed(x);
    } else if (type === 'kraken') {
      if (this.enemies.filter((e) => e.type === 'kraken' && !e.dead).length >= 3) {
        this.addDrifter(x);
      } else {
        this.addKraken(x);
      }
    } else if (type === 'leaper') {
      this.addLeaper(x);
    } else if (type === 'splatter') {
      this.addSplatter(x);
    }

    if (chance(0.5)) {
      this.pickups.push({
        x: x + rnd(90, 260) * u,
        y: this.app.WL - rnd(20, 80) * u,
        seed: Math.random() * 10,
        t: 0,
        taken: false,
      });
    }
  }

  baseEnemy(type, x, r) {
    return {
      type,
      x,
      y: this.app.WL - r,
      r,
      seed: Math.random() * 10,
      age: 0,
      dead: false,
      deathT: 0,
      hp: 1,
      maxHp: 1,
      hit: 0,
      bump: 0,
      bumpT: 0,
      startle: 0,
      rippleT: Math.random() * 2,
    };
  }

  addDrifter(x) {
    const r = rnd(13, 21) * this.u;
    const e = this.baseEnemy('drifter', x, r);
    e.y = this.app.WL - r * 0.25;
    e.hp = e.maxHp = 1;
    e.bob = Math.random() * TAU;
    this.enemies.push(e);
  }

  addWeed(x) {
    const u = this.u;
    const r = 9 * u;
    const e = this.baseEnemy('weed', x, r);
    e.hp = e.maxHp = 3;
    e.height = rnd(105, 185) * u;
    e.rise = 0.55;
    e.hold = rnd(1.9, 2.8);
    e.fall = 0.55;
    e.period = e.rise + e.hold + e.fall + rnd(0.7, 1.6);
    e.age = Math.random() * e.period * 0.5;
    e.up = 1;
    e.sway = Math.random() * TAU;
    e.y = this.app.WL - e.height * 0.4;
    this.enemies.push(e);
  }

  addKraken(x) {
    const u = this.u;
    const r = rnd(46, 62) * u;
    const e = this.baseEnemy('kraken', x, r);
    e.hp = e.maxHp = 6;
    e.y = this.app.WL - r * 0.35;
    e.arms = 5 + ((Math.random() * 3) | 0);
    e.bob = Math.random() * TAU;
    this.enemies.push(e);
  }

  addLeaper(x) {
    const u = this.u;
    const r = 18 * u;
    const e = this.baseEnemy('leaper', x, r);
    e.hp = e.maxHp = 3;
    e.height = rnd(190, 290) * u;
    e.breachT = -1;
    e.y = this.app.WL;
    e.telegraph = 0;
    this.enemies.push(e);
  }

  addSplatter(x) {
    const u = this.u;
    const r = 20 * u;
    const e = this.baseEnemy('splatter', x, r);
    e.hp = e.maxHp = 2;
    e.y = this.app.WL - r * 0.5;
    e.shootT = rnd(1.2, 2.4);
    e.charge = 0;
    this.enemies.push(e);
  }

  updateEnemies(dt, aggressive) {
    const u = this.u;
    const st = this.stone;
    const WL = this.app.WL;

    for (const e of this.enemies) {
      e.age += dt;
      e.hit = Math.max(0, e.hit - dt);
      e.startle = Math.max(0, e.startle - dt);
      if (e.dead) {
        e.deathT += dt;
        continue;
      }
      if (e.bumpT > 0) {
        e.bumpT -= dt;
        e.x += e.bump * dt;
        e.bump *= 0.9;
      }
      e.rippleT -= dt;
      if (e.rippleT <= 0) {
        e.rippleT = rnd(1.4, 3.2);
        if (Math.abs(e.x - st.x) < this.app.W * 1.2) this.ripple(e.x, 0.4, 0.35);
      }

      if (e.type === 'drifter') {
        e.y = WL - e.r * 0.25 + Math.sin(e.age * 1.3 + e.bob) * 2.4 * u;
      } else if (e.type === 'weed') {
        const cyc = e.age % e.period;
        if (cyc < e.rise) e.up = cyc / e.rise;
        else if (cyc < e.rise + e.hold) e.up = 1;
        else if (cyc < e.rise + e.hold + e.fall) e.up = 1 - (cyc - e.rise - e.hold) / e.fall;
        else e.up = 0;
        e.up = smoothstep(0, 0.25, e.up);
        e.y = WL - e.height * 0.45;
      } else if (e.type === 'kraken') {
        e.y = WL - e.r * 0.35 + Math.sin(e.age * 0.8 + e.bob) * 4 * u;
        if (aggressive) {
          const dx = e.x - st.x;
          const d = Math.abs(dx);
          if (d < 360 * u && st.y < WL) {
            const dy = e.y - st.y;
            const len = Math.hypot(dx, dy) || 1;
            const f = 380 * u * (1 - d / (360 * u));
            st.vx += (dx / len) * f * dt;
            st.vy += (dy / len) * f * 0.3 * dt;
          }
        }
      } else if (e.type === 'leaper') {
        if (e.breachT < -0.001) {
          if (aggressive && e.x > st.x - 40 * u && e.x - st.x < 430 * u) {
            e.breachT = -0.4;
            e.telegraph = 0.4;
          }
        } else {
          e.breachT += dt;
          e.telegraph = Math.max(0, 0.4 - e.breachT) * (e.breachT < 0 ? 1 : 0);
          const phase = clamp(e.breachT / 0.8, 0, 1);
          if (e.breachT >= 0.8) {
            e.breachT = -rnd(1.1, 2.2);
            e.y = WL;
          } else {
            e.y = WL - Math.sin(phase * Math.PI) ** 0.85 * e.height;
            if (phase > 0.72) e.y -= Math.sin(phase * Math.PI) * 18 * u;
          }
          if (e.telegraph > 0 && chance(0.4)) this.ripple(e.x, 0.2, 0.8);
        }
      } else if (e.type === 'splatter') {
        e.y = WL - e.r * 0.5 + Math.sin(e.age * 1.1 + e.seed) * 2 * u;
        if (aggressive) {
          const ahead = e.x - st.x;
          e.charge = Math.max(0, e.charge - dt);
          if (ahead > 30 * u && ahead < 680 * u) {
            e.shootT -= dt;
            if (e.shootT <= 0.35 && e.shootT > 0) e.charge = Math.max(e.charge, 0.35);
            if (e.shootT <= 0) {
              e.shootT = rnd(2.4, 3.4);
              this.fireDrop(e);
            }
          }
        }
      }
    }

    this.enemies = this.enemies.filter((e) => {
      if (e.dead && e.deathT > 0.85) return false;
      if (!e.dead && e.x < this.camX - 260 * u) return false;
      return true;
    });
  }

  updateStoneContacts(dt) {
    const st = this.stone;
    const u = this.u;
    const WL = this.app.WL;
    if (this.state !== 'flight') return;

    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.bleed > 0) {
        e.bleed -= dt;
        e.hp -= 1.0 * dt;
        if (e.hp <= 0) {
          this.killEnemy(e, 'bleed', e.x);
          continue;
        }
      }
      if (e.type === 'weed') {
        if (e.up < 0.35) continue;
        const top = WL - e.height * e.up;
        if (Math.abs(e.x - st.x) < e.r + st.r * 1.1 && st.y + st.r > top && st.y < WL) {
          this.hitWeed(e);
        }
        continue;
      }
      const hx = Math.abs(e.x - st.x);
      const hy = Math.abs((e.y || WL) - st.y);
      const rad = (e.r || 18 * u) + st.r * 0.85;

      if (e.type === 'leaper') {
        if (e.breachT > 0 && e.breachT < 0.8) {
          if (hx < rad + 10 * u && hy < rad + 12 * u) {
            if (e.breachT < 0.58) {
              this.damageEnemy(e, 99, 'critical', e.x);
              st.vy = -Math.min(820 * u, Math.abs(st.vy) * 0.4 + 520 * u);
              this.buoy = Math.min(this.maxBuoy, this.buoy + 0.8);
              this.lastSkipAt = this.t;
              this.freeze = 0.03;
              this.flash = 0.28;
              this.shake = Math.max(this.shake, 6 * u);
              this.audio.sfx('kill', { gain: 0.9 });
              this.floater(e.x, e.y - 26 * u, 'CRITICAL', '#E57750', 13 * u);
              this.perfects++;
            } else {
              this.stoneHit('leaper');
            }
          }
        }
        continue;
      }

      if (hx < rad && hy < rad) {
        if (e.type === 'drifter') {
          this.damageEnemy(e, 99, 'contact', e.x);
          this.buoy = Math.min(this.maxBuoy, this.buoy + 0.7);
          st.vy = -Math.min(700 * u, Math.abs(st.vy) * 0.35 + 330 * u);
          st.vx = Math.min(st.vx * 1.06, 2000 * u);
          this.audio.sfx('splat', { gain: 0.5 });
          this.audio.duck(0.5);
          this.lastSkipAt = this.t;
          this.floater(e.x, e.y - 22 * u, '+LIFT', '#B6D9C8', 11 * u);
        } else if (e.type === 'kraken') {
          if (st.vy > 0) {
            this.damageEnemy(e, 4, 'kraken', e.x);
            st.vy = -Math.min(880 * u, Math.abs(st.vy) * 0.4 + 430 * u);
            this.shake = Math.max(this.shake, 8 * u);
            this.freeze = 0.035;
            this.shockwave(e.x, this.shockRadius(1.6), 2, false, false);
            this.audio.sfx('shock', { gain: 0.7 });
          } else if (st.vx < 360 * u) {
            this.sink('swallowed');
            this.cameraSplat(3);
          }
        } else if (e.type === 'splatter') {
          this.damageEnemy(e, 2, 'contact', e.x);
          st.vy = -Math.min(680 * u, Math.abs(st.vy) * 0.3 + 300 * u);
          this.audio.sfx('splat', { gain: 0.55 });
        }
      }

    }
  }

  stoneHit(type) {
    const u = this.u;
    const st = this.stone;
    st.vx *= 0.55;
    st.vy = Math.max(st.vy, 160 * u);
    this.buoy = Math.max(0, this.buoy - 1);
    this.shake = Math.max(this.shake, 10 * u);
    this.freeze = 0.04;
    this.flash = 0.2;
    this.audio.sfx('hit');
    this.audio.duck(1);
    this.cameraSplat(1, 0.5);
    this.floaters.push({
      x: st.x,
      y: st.y - 20 * u,
      text: 'HIT',
      color: '#D06A50',
      life: 0.7,
      max: 0.7,
      size: 12 * u,
    });
  }

  hitWeed(e) {
    if (this.t - (this.lastWeedHit || -9) < 0.5) return;
    this.lastWeedHit = this.t;
    this.stoneHit('weed');
    e.hit = 0.3;
    this.burst(e.x, e.y, 12, 'ink', 1);
  }

  fireDrop(e) {
    const st = this.stone;
    const u = this.u;
    const wy = this.app.WL;
    const lead = 0.18;
    const tx = st.x + st.vx * lead;
    const ty = st.y + st.vy * lead;
    const dx = tx - e.x;
    const dy = ty - (e.y - e.r * 0.6);
    const len = Math.hypot(dx, dy) || 1;
    const speed = 620 * u;
    this.drops.push({
      x: e.x,
      y: e.y - e.r * 0.8,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed,
      life: 3,
      r: 6 * u,
      seed: Math.random() * 10,
    });
    e.hit = 0.1;
    this.audio.sfx('shoot', { gain: 0.4 });
  }

  updateProjectiles(dt) {
    const st = this.stone;
    const u = this.u;
    const WL = this.app.WL;
    for (const d of this.drops) {
      d.life -= dt;
      d.vy += 220 * u * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (Math.hypot(d.x - st.x, d.y - st.y) < d.r + st.r) {
        d.life = 0;
        st.vx *= 0.72;
        st.vy += 260 * u;
        this.buoy = Math.max(0, this.buoy - 1);
        this.cameraSplat(1, 0.7);
        this.audio.sfx('hit', { gain: 0.7 });
        this.shake = Math.max(this.shake, 6 * u);
        this.flash = 0.12;
      }
      if (d.y > WL) {
        d.life = 0;
        this.ripple(d.x, 0.08, 0.4);
        this.burst(d.x, WL, 5, 'ink', 0.6);
      }
    }
    this.drops = this.drops.filter((d) => d.life > 0);

    for (const s of this.shards) {
      s.life -= dt;
      let target = null;
      let best = 620 * u;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.x - s.x, (e.y || WL) - s.y);
        if (d < best) {
          best = d;
          target = e;
        }
      }
      if (target) {
        const dx = target.x - s.x;
        const dy = (target.y || WL) - s.y;
        const len = Math.hypot(dx, dy) || 1;
        s.vx += (dx / len) * 1600 * u * dt;
        s.vy += (dy / len) * 1600 * u * dt;
      }
      const sp = Math.hypot(s.vx, s.vy) || 1;
      const maxSp = 720 * u;
      if (sp > maxSp) {
        s.vx = (s.vx / sp) * maxSp;
        s.vy = (s.vy / sp) * maxSp;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - s.x, (e.y || WL) - s.y) < (e.r || 18 * u) + 6 * u) {
          this.damageEnemy(e, 1, 'shard', s.x);
          s.life = 0;
          break;
        }
      }
      if (s.y > WL) {
        s.life = 0;
        this.ripple(s.x, 0.12, 0.4);
      }
    }
    this.shards = this.shards.filter((s) => s.life > 0);
  }

  updatePickups(dt) {
    const st = this.stone;
    const u = this.u;
    const radius = 130 * u * this.mods.magnet;
    for (const p of this.pickups) {
      p.t += dt;
      if (p.taken) continue;
      const dx = st.x - p.x;
      const dy = st.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < radius) {
        const pull = 1 - d / radius;
        p.x += (dx / (d || 1)) * 420 * u * pull * dt;
        p.y += (dy / (d || 1)) * 420 * u * pull * dt;
      }
      if (d < 34 * u) {
        p.taken = true;
        this.earnInk(2);
        this.audio.sfx('pickup', { gain: 0.5, pitch: rnd(0.94, 1.1) });
        this.burst(p.x, p.y, 8, 'star', 0.8);
        this.floater(p.x, p.y - 14 * u, '+2', '#E6C77C', 11 * u);
      }
    }
    this.pickups = this.pickups.filter((p) => p.x > this.camX - 200 * u && !p.taken);
  }

  updateFire(dt) {
    const u = this.u;
    const WL = this.app.WL;
    for (const f of this.fire) {
      f.life -= dt;
      if (f.life <= 0) continue;
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.abs(e.x - f.x) < 34 * u) this.damageEnemy(e, 4 * dt, 'fire', f.x);
      }
      if (chance(0.2)) {
        this.particle({
          x: f.x + rnd(-14, 14) * u,
          y: WL - rnd(0, 12) * u,
          vx: rnd(-14, 14) * u,
          vy: -rnd(20, 80) * u,
          life: rnd(0.3, 0.7),
          size: rnd(1, 2.4) * u,
          color: '255, 148, 80',
          kind: 'ember',
          gravity: -40,
        });
      }
    }
    this.fire = this.fire.filter((f) => f.life > 0);
  }

  tsunami() {
    const u = this.u;
    this.waves.push({ x: this.stone.x, t: 0, life: 1.2 });
    this.audio.sfx('tsunami');
    this.audio.duck(1);
    this.shake = Math.max(this.shake, 12 * u);
    this.flash = 0.3;
    this.floater(this.stone.x, this.app.WL - 120 * u, 'TSUNAMI', '#E6C77C', 20 * u);
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.x > this.stone.x - 200 * u && e.x < this.stone.x + 900 * u) {
        this.damageEnemy(e, 99, 'tsunami', e.x);
      }
    }
    if (this.boss && this.boss.active) {
      this.boss.hp -= 10;
      this.boss.flash = 0.4;
      if (this.boss.hp <= 0) this.killBoss();
    }
    this.ripple(this.stone.x, 0.1, 2.4);
    for (let i = 0; i < 30; i++) {
      this.particle({
        x: this.stone.x + rnd(-40, 90) * u,
        y: this.app.WL - rnd(0, 30) * u,
        vx: rnd(200, 700) * u,
        vy: -rnd(60, 420) * u,
        life: rnd(0.4, 1),
        size: rnd(2, 5) * u,
        color: '198, 230, 240',
        kind: 'spray',
        gravity: 700,
      });
    }
  }

  damageEnemy(e, dmg, source, atX) {
    if (e.dead) return;
    e.hp -= dmg;
    e.hit = 0.2;
    if (e.hp <= 0) {
      this.killEnemy(e, source, atX);
    } else {
      if (this.mods.thorned && source !== 'bleed' && source !== 'fire') {
        e.bleed = Math.max(e.bleed || 0, 3);
      }
      if (dmg >= 0.5) {
        this.audio.sfx('splat', { gain: 0.22 });
        this.burst(e.x, e.y, 4, 'ink', 0.55);
      }
    }
  }

  killEnemy(e, source, atX) {
    if (e.dead) return;
    e.dead = true;
    e.deathT = 0;
    e.deadBy = source || 'hit';
    this.kills++;
    this.killsByType[e.type] = (this.killsByType[e.type] || 0) + 1;
    this.earnInk(INK_REWARD[e.type] || 1);
    if (this.mods.absorb) {
      this.absorbCount++;
      if (this.absorbCount % this.mods.absorb === 0) {
        this.buoy = Math.min(this.maxBuoy, this.buoy + 1);
        this.floater(e.x, e.y - 20 * this.u, '+1 BUOYANCY', '#96B7C4', 11 * this.u);
      }
    }
    const u = this.u;
    this.burst(e.x, e.y, e.type === 'kraken' ? 34 : 16, 'ink', e.type === 'kraken' ? 1.8 : 1);
    this.ripple(e.x, 0.2, e.type === 'kraken' ? 1.6 : 0.8);
    this.audio.sfx('kill', { gain: e.type === 'kraken' ? 0.9 : 0.55 });
    this.audio.duck(e.type === 'kraken' ? 0.8 : 0.35);
    this.shake = Math.max(this.shake, e.type === 'kraken' ? 8 * u : 2 * u);
    if (e.type === 'kraken') {
      this.cameraSplat(3, 0.8);
      this.freeze = Math.max(this.freeze, 0.03);
    }
    this.floaters.push({
      x: e.x,
      y: (e.y || this.app.WL) - 30 * u,
      text: `+${INK_REWARD[e.type] || 1}`,
      color: '#DCCBA6',
      life: 0.85,
      max: 0.85,
      size: 11 * u,
    });
  }

  // -------------------------------------------------------------------------
  // The Leviathan
  // -------------------------------------------------------------------------

  spawnBoss() {
    const u = this.u;
    const W = this.app.W;
    this.boss = {
      active: true,
      hp: 40,
      maxHp: 40,
      x: this.camX + Math.max(W * 0.95, 700 * u),
      width: Math.min(Math.max(520 * u, W * 0.9), W * 1.05),
      t: 0,
      current: 0,
      flash: 0,
      deadT: -1,
    };
    this.nextBossAt = this.elapsed + BOSS_EVERY;
    this.audio.sfx('boss', { gain: 0.9 });
    this.audio.setScene('boss');
    this.floater(this.stone.x, this.app.WL - 160 * u, 'THE LEVIATHAN', '#E3D3B0', 22 * u);
    this.shake = 6 * u;
    this.cameraSplat(0);
  }

  updateBoss(dt) {
    const b = this.boss;
    const u = this.u;
    b.t += dt;
    b.flash = Math.max(0, b.flash - dt * 3);
    if (b.deadT >= 0) {
      b.deadT += dt;
      if (b.deadT > 2.4) {
        this.boss = null;
        this.audio.setScene('run');
      }
      return;
    }
    if (!b.active) return;

    const st = this.stone;
    if (st.x > b.x + b.width * 0.5) {
      b.x = st.x + Math.max(this.app.W * 0.8, 620 * u);
      this.ripple(st.x + 120 * u, 0.5, 1.6);
      this.audio.sfx('breach', { gain: 0.5 });
    }
    const dir = Math.sin(b.t * 0.45) > 0 ? 1 : -1;
    b.current = dir * 170 * u * (0.6 + 0.4 * Math.sin(b.t * 0.31));
    if (b.hp < b.maxHp * 0.5) b.current *= 1.3;
  }

  spineAt(x) {
    const b = this.boss;
    if (!b || !b.active || b.deadT >= 0) return null;
    const u = this.u;
    const lx = (x - b.x) / b.width;
    if (lx < 0 || lx > 1) return null;
    const taper = Math.sin(lx * Math.PI);
    const wave = 0.5 + 0.5 * Math.sin(lx * Math.PI * 5 - b.t * 1.7);
    return (18 + wave * 92) * u * taper;
  }

  hitSpine(height) {
    const st = this.stone;
    const b = this.boss;
    const u = this.u;
    const perfect = this.pendingPerfect > 0;
    this.pendingPerfect = 0;
    this.windowOpen = false;
    b.hp -= perfect ? 6.5 : 3.2;
    b.flash = 0.3;
    st.y = this.app.WL - height - st.r;
    st.vy = -Math.min(900 * u, (Math.abs(st.vy) * 0.4 + 440 * u) * this.mods.hopScale);
    this.lastSkipAt = this.t;
    this.lastImpactT = this.t;
    this.shake = Math.max(this.shake, perfect ? 11 * u : 6 * u);
    this.audio.sfx(perfect ? 'perfect' : 'skip', { gain: 0.9 });
    this.audio.sfx('hit', { gain: 0.35 });
    this.audio.duck(1);
    this.ripple(st.x, 0.2, 1.4);
    this.burst(st.x, st.y, 16, perfect ? 'spark' : 'ink', 1.1);
    if (perfect) {
      this.perfects++;
      this.streak++;
      this.flash = 0.3;
      this.freeze = 0.045;
      this.floater(st.x, st.y - 30 * u, 'SPINE CRACK', '#E6C77C', 14 * u);
    }
    if (b.hp <= 0) this.killBoss();
  }

  killBoss() {
    const b = this.boss;
    const u = this.u;
    const WL = this.app.WL;
    b.active = false;
    b.deadT = 0;
    b.hp = 0;
    this.bossCount++;
    this.spawnCursor = Math.max(this.spawnCursor, this.stone.x + this.app.W * 0.8);
    this.earnInk(INK_REWARD.boss);
    this.cameraSplat(6, 1);
    this.shake = 20 * u;
    this.flash = 0.55;
    this.freeze = 0.08;
    this.audio.sfx('death');
    this.audio.setScene('run');
    this.burst(b.x + b.width * 0.5, WL, 70, 'ink', 2.2);
    this.ripple(b.x + b.width * 0.4, 0.3, 2.6);
    this.ripple(b.x + b.width * 0.6, 0.3, 2.2);
    this.floaters.push({
      x: b.x + b.width * 0.5,
      y: WL - 140 * u,
      text: 'THE LAKE REMEMBERS',
      color: '#E3D3B0',
      life: 2.2,
      max: 2.2,
      size: 20 * u,
    });
  }

  // -------------------------------------------------------------------------
  // Draft
  // -------------------------------------------------------------------------

  beginDraft() {
    if (this.state !== 'flight') return;
    this.offers = offerUpgrades(this, 3);
    if (!this.offers.length) {
      this.wave++;
      this.waveTime = 0;
      this.buoy = this.maxBuoy;
      return;
    }
    this.state = 'draft';
    this.audio.sfx('wave');
    this.audio.duck(0.9);
  }

  chooseUpgrade(id) {
    if (this.state !== 'draft') return;
    const up = this.offers.find((o) => o.id === id);
    if (up) {
      up.apply(this);
      this.taken.push(up.id);
      this.audio.sfx('upgrade', { gain: 0.8 });
      this.flash = 0.18;
    }
    this.offers = [];
    this.wave++;
    this.waveTime = 0;
    this.graceT = 1.1;
    this.spawnCursor = Math.max(this.spawnCursor, this.stone.x + this.app.W * 0.7);
    this.state = 'flight';
  }

  // -------------------------------------------------------------------------
  // Effects, camera, ambient
  // -------------------------------------------------------------------------

  particle(p) {
    if (this.particles.length >= MAX_PARTICLES) return;
    p.max = p.life;
    p.gravity = p.gravity == null ? 420 * this.u : p.gravity * this.u;
    p.drag = p.drag == null ? 0.4 : p.drag;
    p.rot = p.rot == null ? Math.random() * TAU : p.rot;
    p.vr = p.vr == null ? rnd(-6, 6) : p.vr;
    this.particles.push(p);
  }

  burst(x, y, count, kind, power) {
    const u = this.u;
    const n = this.app.reduced ? Math.ceil(count * 0.5) : count;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU);
      const sp = rnd(40, 260) * u * (power || 1);
      let color = '14, 18, 26';
      let size = rnd(1.6, 4.6) * u;
      let gravity = 500;
      if (kind === 'spray') {
        color = '186, 214, 234';
        size = rnd(1.2, 3) * u;
        gravity = 780;
      } else if (kind === 'spark') {
        color = this.brush.spark;
        size = rnd(1.4, 3.2) * u;
        gravity = 160;
      } else if (kind === 'star') {
        color = this.brush.spark;
        size = rnd(1.2, 2.6) * u;
        gravity = 60;
      }
      this.particle({
        x: x + rnd(-8, 8) * u,
        y: y + rnd(-8, 8) * u,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - rnd(0, 140) * u,
        life: rnd(0.35, 0.95),
        size,
        color,
        kind,
        gravity,
      });
    }
  }

  floater(x, y, text, color, size) {
    this.floaters.push({ x, y, text, color, life: 1.05, max: 1.05, size });
    if (this.floaters.length > 22) this.floaters.shift();
  }

  cameraSplat(n, strength) {
    if (n <= 0) return;
    for (let i = 0; i < n; i++) {
      this.splats.push({
        nx: rnd(0.12, 0.88),
        ny: rnd(0.1, 0.86),
        r: rnd(0.04, 0.13) * (strength || 0.6),
        seed: (Math.random() * 9999) | 0,
        life: 3.2,
        max: 3.2,
        wobble: rnd(-1, 1),
      });
    }
    if (this.splats.length > 16) this.splats.splice(0, this.splats.length - 16);
  }

  updateEffects(dt) {
    const u = this.u;
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.vx *= Math.exp(-p.drag * dt);
      p.vy *= Math.exp(-p.drag * 0.4 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.kind === 'bubble' && p.y < this.app.WL - 30 * u) p.life = 0;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const r of this.ripples) {
      r.life += dt;
      r.r += (260 * u * r.strength * (r.kind === 'boss' ? 2.4 : 1)) * dt;
    }
    this.ripples = this.ripples.filter((r) => r.life < r.max);

    for (const s of this.shockwaves) s.t += dt;
    this.shockwaves = this.shockwaves.filter((s) => s.t < s.life);

    for (const f of this.floaters) {
      f.life -= dt;
      f.y -= dt * 40 * u;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);

    for (const s of this.splats) s.life -= dt;
    this.splats = this.splats.filter((s) => s.life > 0);

    for (const w of this.waves) w.t += dt;
    this.waves = this.waves.filter((w) => w.t < w.life);

    for (const p of this.pickups) p.t += dt;
  }

  updateCamera(dt) {
    const target = Math.max(this.camX, this.stone.x - this.app.W * 0.34);
    this.camX += (target - this.camX) * Math.min(1, dt * 5.5);
  }

  updatePerfectCue() {
    const t = this.timeToWater();
    const window = this.perfectWindow();
    if (t < 0) {
      this.windowOpen = false;
      this.tickPlayed = false;
    } else if (t > 0 && t <= window) {
      this.windowOpen = true;
      if (!this.tickPlayed) {
        this.tickPlayed = true;
        this.audio.sfx('tick', { gain: 0.35 });
      }
    } else {
      this.windowOpen = false;
      this.tickPlayed = false;
    }
  }

  updateAmbient(dt) {
    if (this.ripples.length < 8 && chance(dt * 0.7)) {
      this.ripple(this.camX + rnd(30, this.app.W - 30), rnd(0.2, 0.9), 0.25);
    }
    this.updateEffects(dt);
    this.updateCamera(dt);
  }
}
