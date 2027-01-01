// Ripple Rogue — the permanent record: ink, cores, brushes, lore and stains.

export const SAVE_KEY = 'ripple-rogue.save.v1';

export const CORES = [
  {
    id: 'river',
    name: 'River Stone',
    cost: 0,
    blurb: 'What the lake gave you. Balanced in every way.',
    stats: 'Even speed, lift and shockwave',
    mods: { speed: 1, shock: 1, window: 1, buoy: 0, lift: 1, fire: false },
  },
  {
    id: 'jade',
    name: 'Jade Core',
    cost: 140,
    blurb: 'Cut from a shrine step. Heavy, slow, undeniable.',
    stats: '+35% shockwave · −10% lift · −12% speed',
    mods: { speed: 0.88, shock: 1.35, window: 1, buoy: 0, lift: 0.9, fire: false },
  },
  {
    id: 'ember',
    name: 'Ember Core',
    cost: 260,
    blurb: 'A coal that never cooled. It remembers fire.',
    stats: 'Starts with Volcanic Glass  ·  −1 buoyancy',
    mods: { speed: 1, shock: 1, window: 1, buoy: -1, lift: 1, fire: true },
  },
  {
    id: 'moon',
    name: 'Moon Core',
    cost: 420,
    blurb: 'Pale as a fingernail. Forgiving, but quiet.',
    stats: '+20% window · +10% lift · −20% shock',
    mods: { speed: 1, shock: 0.8, window: 1.2, buoy: 0, lift: 1.1, fire: false },
  },
];

export const BRUSHES = [
  {
    id: 'ink',
    name: 'Wet Ink',
    cost: 0,
    blurb: 'Black, with a grey bloom. The lake’s own brush.',
    ring: '#E7DAC0',
    trail: 'E8DCC2',
    spark: '255, 240, 205',
    style: 'ink',
  },
  {
    id: 'blossom',
    name: 'Blossom Wash',
    cost: 90,
    blurb: 'Petals caught in the wake. Soft, but not gentle.',
    ring: '#F0B9B0',
    trail: 'F2C4BC',
    spark: '255, 200, 196',
    style: 'blossom',
  },
  {
    id: 'bolt',
    name: 'Storm Brush',
    cost: 170,
    blurb: 'Every impact is a small lightning strike.',
    ring: '#E8CE86',
    trail: 'EBD79C',
    spark: '255, 236, 170',
    style: 'bolt',
  },
  {
    id: 'tide',
    name: 'Tide Brush',
    cost: 280,
    blurb: 'Foam and cold light, drawn from the deep current.',
    ring: '#9FD0D2',
    trail: 'A9D8D8',
    spark: '190, 245, 245',
    style: 'tide',
  },
];

export const PAGES = [
  {
    id: 'drifter',
    name: 'Drifters',
    cost: 35,
    haiku: ['small shadows wander', 'the lake forgets where they end', 'ink touches the sky'],
    lore: 'Ink that forgot its brush. They drift where the current is kind and gather around anything that sinks. Old fishers called them the lake’s slow thoughts.',
  },
  {
    id: 'weed',
    name: 'Weeds',
    cost: 35,
    haiku: ['tall reeds made of ink', 'they stand where the water breathes', 'waiting for the wind'],
    lore: 'Strokes of a letter never finished. They rise when the water is restless and cut anything that crosses too fast. Their tips are dipped in red, though no one has ever seen them write.',
  },
  {
    id: 'kraken',
    name: 'Krakens',
    cost: 45,
    haiku: ['arms beneath the skin', 'the lake holds its heavy breath', 'one touch wakes the deep'],
    lore: 'The lake’s grip. Nine arms, or ninety; nobody has counted twice. They pull stones down out of curiosity, not hunger, and hold them for a long time.',
  },
  {
    id: 'leaper',
    name: 'Leapers',
    cost: 45,
    haiku: ['a shadow rises', 'patience folded under waves', 'teeth break the surface'],
    lore: 'They sleep folded under the surface, one eye up. When a stone passes, they rise to meet it like a held breath let go. Strike them at the top of their rise and they burst like a wet page.',
  },
  {
    id: 'splatter',
    name: 'Splatters',
    cost: 55,
    haiku: ['spit from a still mouth', 'black rain against the night sky', 'the stone learns to bend'],
    lore: 'A splatter is the ghost of a bad throw. It spits back the ink it swallowed, and it never misses twice. Keep low, keep moving, or make it the first thing you break.',
  },
  {
    id: 'leviathan',
    name: 'The Leviathan',
    cost: 80,
    haiku: ['mountains under glass', 'the spine of the sleeping world', 'a stone wakes the god'],
    lore: 'The first stone ever thrown is still in the lake. It grew. On quiet nights you can see its spine under the water, and the water will not lie flat above it. Every fifth minute, it comes up to be counted.',
  },
];

export const ENEMY_ORDER = ['drifter', 'weed', 'kraken', 'leaper', 'splatter', 'leviathan'];

export function systemReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    return false;
  }
}

export function defaultSave() {
  return {
    version: 1,
    ink: 0,
    bestKen: 0,
    runs: 0,
    totalPerfects: 0,
    totalKills: 0,
    kills: {},
    bossKills: 0,
    history: [],
    cores: ['river'],
    core: 'river',
    brushes: ['ink'],
    brush: 'ink',
    pages: [],
    stains: [],
    music: true,
    sfx: true,
    musicVol: 1,
    sfxVol: 1,
    calm: systemReducedMotion(),
    seenTutorial: false,
    bestWave: 0,
  };
}

function sanitizeArray(v, fallback) {
  return Array.isArray(v) ? v : fallback;
}

export function loadSave() {
  const base = defaultSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;
    const save = { ...base, ...parsed };
    save.ink = Math.max(0, Number(save.ink) || 0);
    save.bestKen = Math.max(0, Number(save.bestKen) || 0);
    save.runs = Math.max(0, Number(save.runs) || 0);
    save.totalPerfects = Math.max(0, Number(save.totalPerfects) || 0);
    save.totalKills = Math.max(0, Number(save.totalKills) || 0);
    save.bestWave = Math.max(0, Number(save.bestWave) || 0);
    save.bossKills = Math.max(0, Number(save.bossKills) || 0);
    save.kills = save.kills && typeof save.kills === 'object' ? save.kills : {};
    save.history = Array.isArray(save.history)
      ? save.history
          .filter((h) => h && typeof h === 'object')
          .map((h) => ({
            ken: Math.max(0, Math.round(Number(h.ken) || 0)),
            wave: Math.max(1, Math.round(Number(h.wave) || 1)),
            perfects: Math.max(0, Math.round(Number(h.perfects) || 0)),
            kills: Math.max(0, Math.round(Number(h.kills) || 0)),
            ink: Math.max(0, Math.round(Number(h.ink) || 0)),
            at: Number(h.at) || 0,
          }))
          .slice(0, 8)
      : [];
    save.musicVol = Math.max(0, Math.min(1, Number.isFinite(Number(save.musicVol)) ? Number(save.musicVol) : 1));
    save.sfxVol = Math.max(0, Math.min(1, Number.isFinite(Number(save.sfxVol)) ? Number(save.sfxVol) : 1));
    if (typeof save.music !== 'boolean') save.music = true;
    if (typeof save.sfx !== 'boolean') save.sfx = true;
    save.cores = sanitizeArray(save.cores, ['river']).filter((id) => CORES.some((c) => c.id === id));
    if (!save.cores.includes('river')) save.cores.unshift('river');
    save.brushes = sanitizeArray(save.brushes, ['ink']).filter((id) => BRUSHES.some((b) => b.id === id));
    if (!save.brushes.includes('ink')) save.brushes.unshift('ink');
    save.pages = sanitizeArray(save.pages, []).filter((id) => PAGES.some((p) => p.id === id));
    save.stains = sanitizeArray(save.stains, [])
      .filter((s) => s && isFinite(s.x) && isFinite(s.y) && isFinite(s.r))
      .slice(-44);
    if (!CORES.some((c) => c.id === save.core && save.cores.includes(c.id))) save.core = 'river';
    if (!BRUSHES.some((b) => b.id === save.brush && save.brushes.includes(b.id))) save.brush = 'ink';
    if (typeof save.calm !== 'boolean') save.calm = systemReducedMotion();
    return save;
  } catch (e) {
    return base;
  }
}

export function writeSave(save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch (e) {
    /* storage may be unavailable; the run still plays */
  }
}

export function coreById(id) {
  return CORES.find((c) => c.id === id) || CORES[0];
}

export function brushById(id) {
  return BRUSHES.find((b) => b.id === id) || BRUSHES[0];
}

export function pageById(id) {
  return PAGES.find((p) => p.id === id) || null;
}

function buy(save, list, ownedKey, cost, id) {
  const item = list.find((i) => i.id === id);
  if (!item) return 'missing';
  if (save[ownedKey].includes(id)) return 'owned';
  if (save.ink < cost) return 'poor';
  save.ink -= cost;
  save[ownedKey].push(id);
  writeSave(save);
  return 'ok';
}

export function buyCore(save, id) {
  const item = CORES.find((c) => c.id === id);
  if (!item) return 'missing';
  if (item.cost === 0) return 'owned';
  return buy(save, CORES, 'cores', item.cost, id);
}

export function buyBrush(save, id) {
  const item = BRUSHES.find((b) => b.id === id);
  if (!item) return 'missing';
  if (item.cost === 0) return 'owned';
  return buy(save, BRUSHES, 'brushes', item.cost, id);
}

export function buyPage(save, id) {
  const item = PAGES.find((p) => p.id === id);
  if (!item) return 'missing';
  return buy(save, PAGES, 'pages', item.cost, id);
}

export function equipCore(save, id) {
  if (!save.cores.includes(id)) return false;
  save.core = id;
  writeSave(save);
  return true;
}

export function equipBrush(save, id) {
  if (!save.brushes.includes(id)) return false;
  save.brush = id;
  writeSave(save);
  return true;
}

export function addStains(save, stains) {
  for (const s of stains) {
    if (s) {
      save.stains.push({
        x: Math.max(0.04, Math.min(0.96, s.x)),
        y: Math.max(0.04, Math.min(0.96, s.y)),
        r: Math.max(0.008, Math.min(0.09, s.r)),
        seed: (s.seed || 1) | 0,
        a: s.a == null ? 0.5 : s.a,
      });
    }
  }
  if (save.stains.length > 44) save.stains = save.stains.slice(-44);
  writeSave(save);
}

export function recordRun(save, result) {
  const totalInk = Math.max(0, Math.round(result.ink || 0));
  // Enemy and pickup ink is already written to the save during the run, so
  // only the end-of-run bonus is added here.
  const bankedInk = Math.max(0, Math.round(result.bankedInk || 0));
  const ink = Math.max(0, totalInk - bankedInk);
  save.ink += ink;
  save.runs += 1;
  save.totalPerfects += result.perfects || 0;
  save.totalKills += result.kills || 0;
  save.bestWave = Math.max(save.bestWave || 0, result.wave || 1);
  save.bossKills = (save.bossKills || 0) + (result.bossKills || 0);
  const newBest = (result.ken || 0) > save.bestKen;
  if (newBest) save.bestKen = result.ken || 0;
  if (result.killsByType) {
    for (const [k, v] of Object.entries(result.killsByType)) {
      save.kills[k] = (save.kills[k] || 0) + v;
    }
  }
  if (!Array.isArray(save.history)) save.history = [];
  save.history.unshift({
    ken: Math.max(0, Math.round(result.ken || 0)),
    wave: Math.max(1, Math.round(result.wave || 1)),
    perfects: Math.max(0, Math.round(result.perfects || 0)),
    kills: Math.max(0, Math.round(result.kills || 0)),
    ink: totalInk,
    at: Date.now(),
  });
  if (save.history.length > 8) save.history.length = 8;
  if (result.stains && result.stains.length) addStains(save, result.stains);
  writeSave(save);
  return { ink, newBest };
}

// Wipe progress but keep the player's audio and calm settings.
export function resetProgress(save) {
  const base = defaultSave();
  const keep = {
    music: save.music !== false,
    sfx: save.sfx !== false,
    musicVol: save.musicVol,
    sfxVol: save.sfxVol,
    calm: !!save.calm,
    seenTutorial: !!save.seenTutorial,
  };
  for (const key of Object.keys(save)) delete save[key];
  Object.assign(save, base, keep);
  writeSave(save);
}
