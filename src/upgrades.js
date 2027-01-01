// Ripple Rogue — the ink draft. Fifteen upgrades, three inks, real effects.

export const CATS = {
  red: { label: 'Red Ink', color: '#B84225', pale: '#E0A18A' },
  blue: { label: 'Blue Ink', color: '#356880', pale: '#96B7C4' },
  gold: { label: 'Gold Ink', color: '#9C7728', pale: '#DEC588' },
};

export const UPGRADES = [
  {
    id: 'shrapnel',
    name: 'Shrapnel Skip',
    cat: 'red',
    sigil: 'shrapnel',
    desc: 'Shockwaves scatter 3 shards that hunt nearby blots.',
    apply(run) {
      run.mods.shrapnel = 3;
    },
  },
  {
    id: 'seismic',
    name: 'Seismic Slam',
    cat: 'red',
    sigil: 'seismic',
    desc: 'Shockwaves hurl blots outward. Collisions wound them.',
    apply(run) {
      run.mods.seismic = true;
    },
  },
  {
    id: 'volcanic',
    name: 'Volcanic Glass',
    cat: 'red',
    sigil: 'volcanic',
    desc: 'Your wake burns. Blots that touch it take damage.',
    apply(run) {
      run.mods.fireTrail = true;
    },
  },
  {
    id: 'meteor',
    name: 'Meteor Weight',
    cat: 'red',
    sigil: 'meteor',
    desc: 'Lower hops, but shockwave reach and damage triple.',
    apply(run) {
      run.mods.meteor = true;
      run.mods.shockRadius *= 3;
      run.mods.shockDamage *= 3;
      run.mods.hopScale *= 0.72;
    },
  },
  {
    id: 'thorned',
    name: 'Thorned Stone',
    cat: 'red',
    sigil: 'thorned',
    desc: 'Blots that survive your blows keep bleeding.',
    apply(run) {
      run.mods.thorned = true;
    },
  },

  {
    id: 'pumice',
    name: 'Pumice Stone',
    cat: 'blue',
    sigil: 'pumice',
    desc: 'A missed tap costs only half the buoyancy.',
    apply(run) {
      run.mods.pumice = true;
    },
  },
  {
    id: 'strider',
    name: 'Water Strider',
    cat: 'blue',
    sigil: 'strider',
    desc: 'Weaker gravity. Twenty percent more air.',
    apply(run) {
      run.mods.gravity *= 0.8;
    },
  },
  {
    id: 'magnet',
    name: 'Magnetic Field',
    cat: 'blue',
    sigil: 'magnet',
    desc: 'Ink drops fly to you from much farther away.',
    apply(run) {
      run.mods.magnet *= 2.8;
    },
  },
  {
    id: 'eddy',
    name: 'Eddy Current',
    cat: 'blue',
    sigil: 'eddy',
    desc: 'In the air, the stone leans toward the nearest blot.',
    apply(run) {
      run.mods.eddy = 1;
    },
  },
  {
    id: 'absorb',
    name: 'Ink Absorption',
    cat: 'blue',
    sigil: 'absorb',
    desc: 'Every ten kills returns one point of buoyancy.',
    apply(run) {
      run.mods.absorb = 10;
    },
  },

  {
    id: 'zen',
    name: 'Zen Stone',
    cat: 'gold',
    sigil: 'zen',
    desc: 'The perfect window is fifty percent wider.',
    apply(run) {
      run.mods.window *= 1.5;
    },
  },
  {
    id: 'ricochet',
    name: 'Ricochet',
    cat: 'gold',
    sigil: 'ricochet',
    desc: 'A fall too steep skips off the surface instead of sinking.',
    apply(run) {
      run.mods.ricochet = true;
    },
  },
  {
    id: 'double',
    name: 'Double-Skip',
    cat: 'gold',
    sigil: 'double',
    desc: 'Tap again just after a perfect skip for a second wave.',
    apply(run) {
      run.mods.doubleSkip = true;
    },
  },
  {
    id: 'tsunami',
    name: 'Tsunami',
    cat: 'gold',
    sigil: 'tsunami',
    desc: 'Three perfect skips in a row raise a clearing wave.',
    apply(run) {
      run.mods.tsunami = true;
    },
  },
  {
    id: 'ghost',
    name: 'Ghost Skip',
    cat: 'gold',
    sigil: 'ghost',
    desc: 'Once per run, rise again with half your momentum.',
    apply(run) {
      run.mods.ghost = true;
    },
  },
];

export function upgradeById(id) {
  return UPGRADES.find((u) => u.id === id) || null;
}

export function offerUpgrades(run, count = 3) {
  const pool = UPGRADES.filter((u) => !run.taken.includes(u.id));
  const out = [];
  while (out.length < count && pool.length) {
    const i = (Math.random() * pool.length) | 0;
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

// Ink-drawn sigils. Deliberately spare: a few strokes, readable at 36px.
export function drawSigil(ctx, id, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 0.09;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const l = (x1, y1, x2, y2) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const arc = (cx, cy, r, a0, a1) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    ctx.stroke();
  };
  const dot = (dx, dy, r) => {
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
  };

  switch (id) {
    case 'shrapnel':
      dot(0, 0, 0.16);
      l(0.1, -0.1, 0.62, -0.62);
      l(0.3, -0.06, 0.76, -0.26);
      l(0.06, -0.3, 0.26, -0.78);
      dot(0.66, -0.66, 0.09);
      dot(0.8, -0.24, 0.08);
      dot(0.24, -0.82, 0.07);
      break;
    case 'seismic':
      dot(0, 0.34, 0.12);
      arc(0, 0.34, 0.36, -2.5, -0.65);
      arc(0, 0.34, 0.62, -2.4, -0.75);
      arc(0, 0.34, 0.88, -2.3, -0.85);
      break;
    case 'volcanic':
      ctx.beginPath();
      ctx.moveTo(0, -0.85);
      ctx.quadraticCurveTo(0.18, -0.38, 0.36, -0.16);
      ctx.quadraticCurveTo(0.52, 0.1, 0, 0.42);
      ctx.quadraticCurveTo(-0.52, 0.34, -0.36, -0.1);
      ctx.quadraticCurveTo(-0.2, -0.44, 0, -0.85);
      ctx.fill();
      l(-0.5, 0.62, 0.5, 0.62);
      break;
    case 'meteor':
      dot(0.18, 0.14, 0.34);
      l(-0.86, -0.72, -0.24, -0.16);
      l(-0.72, -0.14, -0.44, 0.12);
      l(-0.3, -0.86, -0.06, -0.5);
      break;
    case 'thorned':
      ctx.beginPath();
      ctx.arc(0, 0, 0.4, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        l(Math.cos(a) * 0.46, Math.sin(a) * 0.46, Math.cos(a) * 0.85, Math.sin(a) * 0.85);
      }
      dot(0, 0, 0.1);
      break;
    case 'pumice':
      arc(0, 0.1, 0.52, 0, Math.PI * 2);
      dot(-0.18, -0.06, 0.09);
      dot(0.16, 0.16, 0.07);
      dot(0.1, -0.22, 0.05);
      l(-0.5, 0.72, 0.5, 0.72);
      break;
    case 'strider':
      l(-0.85, 0.3, 0.85, 0.22);
      dot(0, -0.22, 0.26);
      l(-0.24, 0.0, -0.3, 0.22);
      l(0, 0.06, 0, 0.22);
      l(0.24, 0.0, 0.3, 0.2);
      break;
    case 'magnet':
      ctx.beginPath();
      ctx.arc(0, -0.06, 0.45, Math.PI, 0);
      ctx.stroke();
      l(-0.45, -0.06, -0.45, 0.56);
      l(0.45, -0.06, 0.45, 0.56);
      l(-0.45, 0.56, -0.25, 0.56);
      l(0.45, 0.56, 0.25, 0.56);
      break;
    case 'eddy':
      ctx.beginPath();
      for (let i = 0; i <= 46; i++) {
        const t = i / 46;
        const a = t * Math.PI * 4.2;
        const r = t * 0.82;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      break;
    case 'absorb':
      arc(0, 0, 0.6, 0, Math.PI * 2);
      l(-0.8, 0, -0.18, 0);
      l(-0.42, -0.2, -0.16, 0);
      l(-0.42, 0.2, -0.16, 0);
      break;
    case 'zen':
      arc(0, 0, 0.66, -0.45, Math.PI * 1.86);
      ctx.lineWidth = 0.14;
      break;
    case 'ricochet':
      l(-0.86, 0.68, 0.86, 0.54);
      ctx.beginPath();
      ctx.moveTo(-0.6, -0.72);
      ctx.lineTo(-0.02, 0.36);
      ctx.lineTo(0.58, -0.5);
      ctx.stroke();
      l(0.38, -0.5, 0.58, -0.5);
      l(0.58, -0.72, 0.58, -0.5);
      break;
    case 'double':
      arc(-0.3, 0.22, 0.3, -2.6, -0.5);
      arc(-0.3, 0.22, 0.58, -2.4, -0.65);
      arc(0.52, 0.06, 0.26, -2.6, -0.5);
      dot(0.52, 0.34, 0.1);
      break;
    case 'tsunami':
      ctx.beginPath();
      ctx.moveTo(-0.88, 0.5);
      ctx.lineTo(0.88, 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-0.78, 0.34);
      ctx.quadraticCurveTo(0.1, 0.06, 0.34, -0.62);
      ctx.quadraticCurveTo(0.46, -0.18, 0.16, 0.06);
      ctx.quadraticCurveTo(0.5, 0.12, 0.72, -0.02);
      ctx.stroke();
      break;
    case 'ghost':
      ctx.setLineDash([0.16, 0.14]);
      arc(0, 0, 0.62, 0, Math.PI * 2);
      ctx.setLineDash([]);
      dot(0, 0, 0.14);
      break;
    default:
      arc(0, 0, 0.5, 0, Math.PI * 2);
  }
  ctx.restore();
}
