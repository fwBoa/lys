/* A lily is this list of traits. Sliders, species, sharing and "Surprise me" all read it. */
const TRAITS = {
  Form: [
    ['tube', 'Trumpet', 0, .75], ['flare', 'Curl back', 0, 1], ['length', 'Petal length', .65, 1.35], ['width', 'Petal width', .08, .42],
    ['point', 'Pointed tip', 0, 1], ['ruffle', 'Ruffle', 0, 1], ['twist', 'Twist', 0, 1], ['layers', 'Petal rows', 1, 5, 1],
  ],
  Colour: [
    ['petal', 'Petal'], ['edge', 'Edge'], ['throat', 'Throat'], ['back', 'Outside'],
    ['edgeW', 'Edge width', 0, 1], ['throatS', 'Throat reach', 0, .8], ['trans', 'Light through petals', 0, 1.2], ['sheen', 'Iridescence', 0, 1],
  ],
  Markings: [
    ['spot', 'Spots'], ['vein', 'Veins and stripe'],
    ['spots', 'How many spots', 0, 1], ['spotSize', 'Spot size', 0, 1], ['veins', 'Vein strength', 0, 1], ['band', 'Central stripe', 0, 1],
  ],
  Heart: [
    ['anther', 'Pollen'], ['fil', 'Filaments'],
    ['stam', 'Stamen length', .2, 1.3], ['spread', 'Stamen spread', 0, .9], ['antherS', 'Anther size', .3, 2], ['pollen', 'Pollen in the air', 0, 1],
  ],
  Plant: [
    ['leaf', 'Stem and leaves'],
    ['count', 'Flowers', 1, 7, 1], ['posture', 'Nodding to upright', -1, 1], ['ages', 'Mixed ages', 0, 1], ['height', 'Height', 1.3, 3], ['leaves', 'Leaves', 0, 16, 1],
  ],
  World: [
    ['dark', 'Darkness', 0, 1], ['hour', 'Time of day', 0, 24], ['mist', 'Mist', 0, 1], ['wind', 'Wind', 0, 1.6], ['field', 'Field around you', 0, 160, 1],
    ['kin', 'Colour variety in field', 0, 1], ['glow', 'Glow', 0, 1],
  ],
};
const MATTERS = [[3, 'Points and lines'], [2, 'Threads'], [0, 'Silk'], [1, 'X-ray']];

/* One-click scenes: how dark, what hour, and three colours for the swatch. World has the same two as sliders. */
const BACKGROUNDS = [
  ['Black', { dark: 1, hour: 12 }, ['#000', '#000', '#000']],
  ['Dawn', { dark: 0, hour: 6.2 }, ['#6f86bd', '#e9bdb6', '#ffc8a0']],
  ['Day', { dark: 0, hour: 8.5 }, ['#86b1d6', '#efe2d6', '#fff0d8']],
  ['Dusk', { dark: 0, hour: 19.8 }, ['#34366f', '#cc6f7e', '#ff8f6c']],
  ['Night', { dark: 0, hour: 23 }, ['#0d1a38', '#2b4868', '#8fb0ea']],
];

const BASE = {
  name: 'Regale', matter: 3, life: .5, tube: .42, flare: .46, length: 1.05, width: .25, point: .55, ruffle: .28, twist: .25, layers: 2,
  petal: '#fbf4ee', edge: '#ffffff', throat: '#f2c230', back: '#b0557c', edgeW: .2, throatS: .38, trans: .8, sheen: 0,
  spot: '#6b1230', vein: '#d98aa6', spots: 0, spotSize: .3, veins: .25, band: .1,
  anther: '#d98a12', fil: '#dfe6a0', stam: .82, spread: .3, antherS: 1, pollen: .5,
  leaf: '#3f6b34', count: 3, ages: 0, posture: .1, height: 2.1, leaves: 9,
  dark: 1, hour: 12, mist: .42, wind: .5, field: 70, kin: .25, glow: 0,
};
const WORLD_KEYS = ['matter', 'life', 'dark', 'hour', 'mist', 'wind', 'field', 'kin', 'glow', 'pollen'];

/* Real species and one cultivar group, described with the same traits. */
const SPECIES = [
  { name: 'Lys', tube: .03, flare: .56, length: 1.14, width: .27, petal: '#d3124a', edge: '#ffd9e4', throat: '#c9b52e', back: '#d06a8c', edgeW: .34, throatS: .3, spot: '#4a0218', spots: .6, spotSize: .3, vein: '#8a0a34', veins: .3, band: .45, anther: '#c4641a', fil: '#dcdc58', stam: .8, spread: .5, count: 5, ages: 1, posture: 0, height: 2.35, ruffle: .5, twist: .5, point: .55, leaf: '#3f7a30', leaves: 8 },
  {},
  { name: 'Longiflorum', tube: .62, flare: .5, length: 1.2, width: .22, petal: '#fdfdf6', edge: '#ffffff', throat: '#b9cf6a', back: '#eef2dc', throatS: .3, vein: '#cfdcae', veins: .15, anther: '#f0c93c', fil: '#e6efc4', count: 2, posture: .02, ruffle: .12, twist: .1 },
  { name: 'Martagon', tube: 0, flare: .97, length: .82, width: .17, petal: '#c0609a', edge: '#dc94bb', throat: '#e9b6c4', back: '#a8568a', throatS: .2, spot: '#4a0f38', spots: .5, spotSize: .22, vein: '#8d2f6c', veins: .3, anther: '#8c3b1c', fil: '#e8c9d0', stam: .78, spread: .55, count: 6, posture: -.8, height: 2.7, ruffle: .1, twist: .2, point: .6 },
  { name: 'Chalcedonicum', tube: 0, flare: 1, length: .85, width: .18, petal: '#e2301a', edge: '#f0532c', throat: '#f2802c', back: '#c92a18', throatS: .16, vein: '#a3150c', veins: .3, anther: '#d3361a', fil: '#f29a5a', stam: .8, spread: .5, count: 4, posture: -.85, height: 2.5, ruffle: .1, twist: .15, leaf: '#4c7a38' },
  { name: 'Bulbiferum', tube: .04, flare: .17, length: .95, width: .29, petal: '#f2701c', edge: '#e2421a', throat: '#f7b53a', back: '#e56a24', edgeW: .7, throatS: .42, spot: '#5a1a0c', spots: .3, spotSize: .16, vein: '#c4400f', veins: .35, anther: '#7a2c12', fil: '#f2913c', stam: .66, spread: .22, count: 3, posture: .95, height: 1.8, ruffle: .12, point: .45 },
  { name: 'Lancifolium', tube: 0, flare: .84, length: 1, width: .2, petal: '#f0732a', edge: '#f58a3e', throat: '#f59a45', back: '#e8824a', throatS: .2, spot: '#2e0b10', spots: .72, spotSize: .42, vein: '#c9481a', veins: .25, anther: '#5c1f14', fil: '#f3a56a', stam: .95, spread: .6, count: 5, posture: -.45, height: 2.6, ruffle: .2, twist: .25, point: .6 },
  { name: 'Speciosum', tube: .04, flare: .62, length: 1.12, width: .3, petal: '#d4245e', edge: '#fff0f4', throat: '#a9c25a', back: '#f0b6c8', edgeW: .42, throatS: .2, spot: '#7a0a30', spots: .55, spotSize: .36, vein: '#a30f44', veins: .4, band: .55, anther: '#9a3a14', fil: '#cfe09a', stam: .85, spread: .55, count: 3, posture: 0, ruffle: .62, twist: .4 },
  { name: 'Nepalense', tube: .34, flare: .66, length: 1.12, width: .22, petal: '#d9de7a', edge: '#e9ecaa', throat: '#4f0f2c', back: '#c3d070', edgeW: .3, throatS: .56, vein: '#8aa03c', veins: .4, anther: '#5c2a3a', fil: '#b98aa0', stam: .78, spread: .35, count: 2, posture: -.55, ruffle: .22, twist: .35, point: .65 },
];

const COLOURS = new Set(['petal', 'edge', 'throat', 'back', 'spot', 'vein', 'anther', 'fil', 'leaf']);
const RANGE = { life: [0, 1], matter: [0, 3] };
for (const rows of Object.values(TRAITS)) for (const [k, , lo, hi] of rows) if (lo !== undefined) RANGE[k] = [lo, hi];

/* Accept only known traits with sane values: genomes also arrive through links. */
function cleanGenome(raw) {
  const g = { ...BASE };
  if (!raw || typeof raw !== 'object') return g;
  for (const k in BASE) {
    const v = raw[k];
    if (k === 'name') { if (typeof v === 'string') g.name = v.slice(0, 28); }
    else if (COLOURS.has(k)) { if (/^#[0-9a-f]{6}$/i.test(v)) g[k] = v; }
    else if (Number.isFinite(v)) g[k] = Math.min(RANGE[k][1], Math.max(RANGE[k][0], v));
  }
  g.matter = Math.round(g.matter);
  return g;
}
const encodeGenome = g => btoa(unescape(encodeURIComponent(JSON.stringify(g, (k, v) => typeof v === 'number' ? +v.toFixed(3) : v)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function decodeGenome(s) {
  try { return cleanGenome(JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))))); } catch { return null; }
}

function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360; const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return '#' + f(0) + f(8) + f(4);
}
/* A chance seedling: shape crossed from two species, colour from one hue family. */
function seedling(now) {
  const r = Math.random, pick = a => a[r() * a.length | 0], a = { ...BASE, ...pick(SPECIES) }, b = { ...BASE, ...pick(SPECIES) }, g = { ...now };
  for (const k of ['tube', 'flare', 'length', 'width', 'point', 'ruffle', 'twist', 'stam', 'spread', 'antherS', 'posture', 'height']) {
    const t = r(), [lo, hi] = RANGE[k]; g[k] = Math.min(hi, Math.max(lo, a[k] + (b[k] - a[k]) * t + (r() - .5) * .16 * (hi - lo)));
  }
  const h = r() * 360, lift = r(), h2 = h + pick([-38, 28, 150, 180, 205]);
  g.petal = hsl(h, .45 + r() * .45, .28 + lift * .58); g.edge = hsl(h + (r() - .5) * 50, .5, .6 + r() * .36);
  g.throat = hsl(h2, .6, .3 + r() * .4); g.back = hsl(h + (r() - .5) * 40, .4, .4 + lift * .35);
  g.spot = hsl(h - 10, .7, .14); g.vein = hsl(h + (r() - .5) * 30, .65, .22 + lift * .4);
  g.anther = hsl(15 + r() * 35, .75, .3 + r() * .25); g.fil = hsl(h2, .4, .75); g.leaf = hsl(95 + r() * 60, .3, .24 + r() * .12);
  g.edgeW = r() * .8; g.throatS = r() * .6; g.spots = r() < .45 ? 0 : r() * .8; g.spotSize = r(); g.veins = r() * .8; g.band = r() < .5 ? 0 : r();
  g.sheen = r() < .75 ? 0 : r() * .7; g.trans = .5 + r() * .6; g.layers = pick([2, 2, 2, 3, 4]); g.count = 1 + (r() * 5 | 0); g.leaves = 5 + (r() * 9 | 0);
  g.name = pick(['Aube', 'Vesper', 'Ondine', 'Solène', 'Nacre', 'Ambre', 'Cendre', 'Iole', 'Maëlle', 'Orage', 'Givre', 'Safran']) + ' ' + pick(['de mai', 'du soir', 'lente', 'sauvage', 'de nuit', 'claire', 'du lac', 'perdue']);
  return g;
}
const START = { ...BASE, ...SPECIES[0] };
