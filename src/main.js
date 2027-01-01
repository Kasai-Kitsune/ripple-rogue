// Ripple Rogue — boot, screen flow and the one loop.

import { audio } from './audio.js';
import { loadSave, recordRun, writeSave } from './meta.js';
import { Run } from './game.js';
import { Renderer, pauseRect } from './render.js';
import { Hub } from './hub.js';
import { Overlays } from './ui.js';
import { clamp } from './util.js';

const canvas = document.getElementById('lake');
// Keep the normal double-buffered canvas. The low-latency 'desynchronized' hint
// lets Android show frames mid-draw, which causes real tearing and flashing chunks.
const ctx = canvas.getContext('2d', { alpha: false });

const app = {
  W: 0,
  H: 0,
  S: 1,
  WL: 0,
  dpr: 1,
  E: 1,
  safe: { top: 0, right: 0, bottom: 0, left: 0 },
  reduced: false,
  calm: false,
};

const save = loadSave();
const hub = new Hub(app, save, audio);
const overlay = new Overlays(app, save, audio);
const renderer = new Renderer(app);

// Calm mode is the accessibility switch: no flashes, no shake, no twinkle or
// pulsing. Ambient specks and grain are laid down once and stay where they are.
app.setCalm = (next) => {
  save.calm = !!next;
  app.calm = save.calm;
  app.reduced = app.calm;
  document.documentElement.classList.toggle('calm', app.calm);
  renderer.resize();
};

let run = null;
let screen = 'hub';
let dragging = false;
let started = false;
let booted = false;

// ---------------------------------------------------------------------------
// Canvas and safe areas
// ---------------------------------------------------------------------------

const safeProbe = document.createElement('div');
safeProbe.setAttribute('aria-hidden', 'true');
safeProbe.style.cssText =
  'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
  'padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right);' +
  'padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left);';
document.body.appendChild(safeProbe);

function readSafe() {
  const cs = getComputedStyle(safeProbe);
  return {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
}

function resize() {
  const W = Math.max(280, window.innerWidth);
  const H = Math.max(320, window.innerHeight);
  app.W = W;
  app.H = H;
  app.dpr = Math.min(window.devicePixelRatio || 1, 2);
  app.S = clamp(H / 880, 0.72, 1.55);
  // Environment detail (grain, specks, glints, stars) follows the short side of
  // the screen, so it stays delicate on phones and full on tablets or desktops.
  app.E = clamp(Math.min(W, H) / 720, 0.55, 1.5);
  app.WL = Math.round(H * 0.6);
  app.safe = readSafe();
  app.calm = !!save.calm;
  app.reduced = app.calm;
  document.documentElement.classList.toggle('calm', app.calm);
  canvas.width = Math.round(W * app.dpr);
  canvas.height = Math.round(H * app.dpr);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);
  renderer.resize();
}

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    resize();
  }, 90);
});
window.addEventListener('orientationchange', () => setTimeout(resize, 260));

// ---------------------------------------------------------------------------
// Flow
// ---------------------------------------------------------------------------

function setSceneForRun() {
  if (!run) return;
  audio.setScene(run.boss ? 'boss' : 'run');
}

function audioFlags() {
  return {
    music: save.music,
    sfx: save.sfx,
    musicVol: save.musicVol,
    sfxVol: save.sfxVol,
  };
}

function wakeAudio() {
  audio.init();
  if (!started) {
    started = true;
    audio.setEnabled(audioFlags());
    const scene = screen === 'hub' || screen === 'summary' ? 'hub' : 'run';
    audio.setScene(scene);
  }
}

// Leaving a run early still keeps what the player earned.
function bankRun() {
  if (!run || run.recorded || run.state === 'aim') return;
  if (!run.result) run.buildResult();
  recordRun(save, run.result);
  run.recorded = true;
}

function startRun() {
  bankRun();
  run = new Run(app, save, audio);
  overlay.close();
  screen = 'run';
  dragging = false;
  audio.setScene('run');
  hub.enterT = 0;
  writeSave(save);
}

function goHub() {
  bankRun();
  screen = 'hub';
  run = null;
  overlay.close();
  hub.enter();
  audio.setScene('hub');
}

function pauseRun() {
  if (!run || screen !== 'run') return;
  if (run.state !== 'flight' && run.state !== 'aim') return;
  screen = 'pause';
  overlay.openPause(run);
  audio.sfx('ui', { gain: 0.4 });
}

function resumeRun() {
  if (!run) return goHub();
  screen = 'run';
  overlay.close();
  setSceneForRun();
}

function finishRun() {
  if (!run || !run.result) return;
  const result = run.result;
  const newBest = result.ken > save.bestKen;
  recordRun(save, result);
  run.recorded = true;
  overlay.openSummary(run, result, newBest);
  screen = 'summary';
  audio.setScene('hub');
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function pointFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function onDown(e) {
  if (e.cancelable) e.preventDefault();
  wakeAudio();
  const p = pointFromEvent(e);
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (err) {
    /* pointer capture can fail on some browsers */
  }

  if (screen === 'hub') {
    hub.down(p.x, p.y);
    return;
  }
  if (screen === 'run' && run) {
    const pr = pauseRect(app);
    if (p.x >= pr.x - 6 && p.x <= pr.x + pr.w + 6 && p.y >= pr.y - 6 && p.y <= pr.y + pr.h + 6) {
      pauseRun();
      return;
    }
    if (run.state === 'aim') {
      dragging = run.beginAim(p.x, p.y);
    } else if (run.state === 'flight') {
      run.tap();
    }
    return;
  }
  if (screen === 'draft' || screen === 'pause' || screen === 'summary') {
    overlay.down(p.x, p.y);
  }
}

function onMove(e) {
  const p = pointFromEvent(e);
  if (screen === 'hub') {
    hub.move(p.x, p.y);
  } else if (screen === 'run' && run) {
    if (dragging) run.moveAim(p.x, p.y);
  } else if (screen === 'draft' || screen === 'pause' || screen === 'summary') {
    overlay.move(p.x, p.y);
  }
}

function applyOverlayHit(hit) {
  if (!hit) return;
  if (screen === 'draft' && hit.action === 'pick') {
    run.chooseUpgrade(hit.upgrade);
    overlay.close();
    screen = 'run';
    setSceneForRun();
    return;
  }
  if (screen === 'pause') {
    if (hit.action === 'resume') resumeRun();
    else if (hit.action === 'restart') startRun();
    else if (hit.action === 'hub') goHub();
    else if (hit.action === 'sound') {
      save.sfx = !save.sfx;
      writeSave(save);
      audio.setEnabled(audioFlags());
    } else if (hit.action === 'music') {
      save.music = !save.music;
      writeSave(save);
      audio.setEnabled(audioFlags());
    } else if (hit.action === 'calm') {
      app.setCalm(!save.calm);
      writeSave(save);
    }
    return;
  }
  if (screen === 'summary') {
    if (hit.action === 'again') startRun();
    else if (hit.action === 'hub') goHub();
  }
}

function onUp(e) {
  const p = pointFromEvent(e);
  if (screen === 'hub') {
    const action = hub.up(p.x, p.y);
    if (action === 'start') {
      audio.sfx('launch', { gain: 0.6 });
      startRun();
    }
    return;
  }
  if (screen === 'run' && run) {
    if (dragging) {
      dragging = false;
      run.endAim(p.x, p.y);
    }
    return;
  }
  applyOverlayHit(overlay.up(p.x, p.y));
}

canvas.addEventListener('pointerdown', onDown, { passive: false });
window.addEventListener('pointermove', onMove, { passive: true });
window.addEventListener('pointerup', onUp, { passive: true });
window.addEventListener('pointercancel', onUp, { passive: true });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (code === 'Escape') {
    if (screen === 'run') {
      e.preventDefault();
      pauseRun();
    } else if (screen === 'pause') {
      e.preventDefault();
      resumeRun();
    } else if (screen === 'hub') {
      const res = hub.handleKey(e);
      if (res) {
        wakeAudio();
        e.preventDefault();
      }
    }
    return;
  }
  if (code === 'Space' && screen === 'run' && run) {
    e.preventDefault();
    wakeAudio();
    if (run.state === 'aim') {
      const S = app.S;
      run.launch({ x: 170 * S, y: -72 * S, len: 185 * S, maxPull: 230 * S });
    } else if (run.state === 'flight') {
      run.tap();
    }
    return;
  }
  if (screen === 'hub') {
    const res = hub.handleKey(e);
    if (res) {
      wakeAudio();
      e.preventDefault();
    }
    if (res === 'start') {
      audio.sfx('launch', { gain: 0.6 });
      startRun();
    }
    return;
  }
  if (screen === 'draft' || screen === 'pause' || screen === 'summary') {
    const hit = overlay.handleKey(e);
    const keys = [
      'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
      'Enter', 'NumpadEnter', 'Space',
      'Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3',
    ];
    if (hit || keys.includes(code)) e.preventDefault();
    if (hit) {
      wakeAudio();
      applyOverlayHit(hit);
    }
  }
});

// Pause when the tab goes away; helpful on phones.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audio.suspend();
    if (screen === 'run' && run && (run.state === 'flight' || run.state === 'aim')) pauseRun();
  } else {
    audio.resume();
  }
});

// ---------------------------------------------------------------------------
// The loop
// ---------------------------------------------------------------------------

let last = performance.now();
let bootHideAt = 0;
let frameCount = 0;
let lastError = null;

function update(dt) {
  audio.update();
  if (screen === 'hub') {
    hub.update(dt);
    return;
  }
  if (!run) {
    screen = 'hub';
    return;
  }
  if (screen === 'run') {
    run.update(dt);
    renderer.update(dt, run);
    if (run.state === 'draft') {
      screen = 'draft';
      overlay.openDraft(run);
      return;
    }
    if (run.state === 'over') {
      finishRun();
      return;
    }
  } else if (screen === 'draft') {
    overlay.update(dt);
  } else if (screen === 'pause') {
    overlay.update(dt);
  } else if (screen === 'summary') {
    overlay.update(dt);
    renderer.update(dt, run);
  }
}

function draw() {
  ctx.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);
  ctx.fillStyle = '#06080E';
  ctx.fillRect(0, 0, app.W, app.H);

  if (screen === 'hub') {
    hub.draw(ctx);
  } else if (run) {
    renderer.draw(ctx, run, screen === 'run');
    if (screen === 'draft' || screen === 'pause' || screen === 'summary') overlay.draw(ctx);
  }

  if (!booted) {
    booted = true;
    bootHideAt = performance.now();
  }
}

function frame(now) {
  frameCount++;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  try {
    update(dt || 0.016);
  } catch (e) {
    lastError = 'update ' + e.message + '\n' + e.stack;
    console.error('update failed', e);
  }
  try {
    draw();
  } catch (e) {
    lastError = 'draw ' + e.message + '\n' + e.stack;
    console.error('draw failed', e);
  }
  const boot = document.getElementById('boot');
  if (boot && !boot.classList.contains('gone') && bootHideAt && performance.now() - bootHideAt > 420) {
    boot.classList.add('gone');
  }
  requestAnimationFrame(frame);
}

resize();
hub.enter();
audio.setScene('hub');
requestAnimationFrame(frame);

// A small, stable hook for testing and for the curious.
window.__ripple = {
  app,
  audio,
  save,
  hub,
  overlay,
  get run() {
    return run;
  },
  get screen() {
    return screen;
  },
  get frames() {
    return frameCount;
  },
  get lastError() {
    return lastError;
  },
  startRun,
  goHub,
  pauseRun,
  resumeRun,
  setCalm: (on) => {
    app.setCalm(on);
    writeSave(save);
  },
};

// Wait for the display face before the first real frame if it loads quickly.
if (document.fonts && document.fonts.ready) {
  document.fonts.ready
    .then(() => {
      if (!booted) {
        resize();
        draw();
      }
    })
    .catch(() => {});
}
