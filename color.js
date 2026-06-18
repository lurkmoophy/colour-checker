// color.js — a small, dependency-free colour engine.
// Hub colour space is XYZ (D65). Everything is parsed into XYZ, then projected
// back out into every CSS Color 4 notation. No build step, no CDN, works offline.

/* ------------------------------------------------------------------ *
 * Matrix helpers
 * ------------------------------------------------------------------ */
const mul = (m, v) => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

/* ------------------------------------------------------------------ *
 * Transfer functions (gamma encode / decode)
 * ------------------------------------------------------------------ */
const srgbToLinear = (c) => {
  const a = Math.abs(c);
  const s = Math.sign(c) || 1;
  return a <= 0.04045 ? c / 12.92 : s * Math.pow((a + 0.055) / 1.055, 2.4);
};
const linearToSrgb = (c) => {
  const a = Math.abs(c);
  const s = Math.sign(c) || 1;
  return a <= 0.0031308 ? c * 12.92 : s * (1.055 * Math.pow(a, 1 / 2.4) - 0.055);
};

const rec2020ToLinear = (c) => {
  const a = Math.abs(c);
  const s = Math.sign(c) || 1;
  const A = 1.09929682680944, B = 0.018053968510807;
  return a < B * 4.5 ? c / 4.5 : s * Math.pow((a + A - 1) / A, 1 / 0.45);
};
const linearToRec2020 = (c) => {
  const a = Math.abs(c);
  const s = Math.sign(c) || 1;
  const A = 1.09929682680944, B = 0.018053968510807;
  return a < B ? c * 4.5 : s * (A * Math.pow(a, 0.45) - (A - 1));
};

const a98ToLinear = (c) => Math.sign(c) * Math.pow(Math.abs(c), 563 / 256);
const linearToA98 = (c) => Math.sign(c) * Math.pow(Math.abs(c), 256 / 563);

const proPhotoToLinear = (c) => {
  const a = Math.abs(c);
  const s = Math.sign(c) || 1;
  return a <= 16 / 512 ? c / 16 : s * Math.pow(a, 1.8);
};
const linearToProPhoto = (c) => {
  const a = Math.abs(c);
  const s = Math.sign(c) || 1;
  return a < 1 / 512 ? c * 16 : s * Math.pow(a, 1 / 1.8);
};

/* ------------------------------------------------------------------ *
 * RGB <-> XYZ(D65) matrices
 * ------------------------------------------------------------------ */
const M = {
  srgbToXyz: [
    [0.41239079926595934, 0.357584339383878, 0.1804807884018343],
    [0.21263900587151027, 0.715168678767756, 0.07219231536073371],
    [0.01933081871559182, 0.11919477979462598, 0.9505321522496607],
  ],
  xyzToSrgb: [
    [3.2409699419045226, -1.537383177570094, -0.4986107602930034],
    [-0.9692436362808796, 1.8759675015077202, 0.04155505740717559],
    [0.05563007969699366, -0.20397695888897652, 1.0569715142428786],
  ],
  p3ToXyz: [
    [0.4865709486482162, 0.26566769316909306, 0.19821728523436247],
    [0.2289745640697488, 0.6917385218365064, 0.079286914093745],
    [0.0, 0.04511338185890264, 1.043944368900976],
  ],
  xyzToP3: [
    [2.493496911941425, -0.9313836179191239, -0.40271078445071684],
    [-0.8294889695615747, 1.7626640603183463, 0.023624685841943577],
    [0.03584583024378447, -0.07617238926804182, 0.9568845240076872],
  ],
  rec2020ToXyz: [
    [0.6369580483012914, 0.14461690358620832, 0.16888097516417205],
    [0.2627002120112671, 0.6779980715188708, 0.05930171646986196],
    [0.0, 0.028072693049087428, 1.060985057710791],
  ],
  xyzToRec2020: [
    [1.7166511879712674, -0.35567078377639233, -0.25336628137365974],
    [-0.6666843518324892, 1.6164812366349395, 0.01576854581391113],
    [0.017639857445310783, -0.042770613257808524, 0.9421031212354738],
  ],
  a98ToXyz: [
    [0.5766690429101305, 0.1855582379065463, 0.1882286462349947],
    [0.29734497525053605, 0.6273635662554661, 0.07529145849399788],
    [0.02703136138641234, 0.07068885253582723, 0.9913375368376388],
  ],
  xyzToA98: [
    [2.0415879038107465, -0.5650069742788596, -0.34473135077832406],
    [-0.9692436362808795, 1.8759675015077202, 0.04155505740717557],
    [0.013444280632031142, -0.11836239223101838, 1.0151749943912054],
  ],
  // ProPhoto is D50-referred
  proPhotoToXyzD50: [
    [0.7977604896723027, 0.13518583717574031, 0.0313493495815248],
    [0.2880711282292934, 0.7118432178101014, 0.00008565396060525902],
    [0.0, 0.0, 0.8251046025104601],
  ],
  xyzD50ToProPhoto: [
    [1.3457989731028281, -0.25558010007997534, -0.05110628506753401],
    [-0.5446224939028347, 1.5082327413132781, 0.02053603239147973],
    [0.0, 0.0, 1.2119675456389454],
  ],
  // Bradford chromatic adaptation
  d65ToD50: [
    [1.0479298208405488, 0.022946793341019088, -0.05019222954313557],
    [0.029627815688159344, 0.990434484573249, -0.01707382502938514],
    [-0.009243058152591178, 0.015055144896577895, 0.7518742899580008],
  ],
  d50ToD65: [
    [0.9554734527042182, -0.023098536874261423, 0.0632593086610217],
    [-0.028369706963208136, 1.0099954580058226, 0.021041398966943008],
    [0.012314001688319899, -0.020507696433477912, 1.3303659366080753],
  ],
};

/* ------------------------------------------------------------------ *
 * OKLab matrices
 * ------------------------------------------------------------------ */
const OK = {
  xyzToLms: [
    [0.8190224379967030, 0.3619062600528904, -0.1288737815209879],
    [0.0329836539323885, 0.9292868615863434, 0.0361446663506424],
    [0.0481771893596242, 0.2642395317527308, 0.6335478284694309],
  ],
  lmsToXyz: [
    [1.2268798758459243, -0.5578149944602171, 0.2813910456659647],
    [-0.0405757452148008, 1.1122868032803170, -0.0717110580655164],
    [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816],
  ],
  lmsToOklab: [
    [0.2104542683093140, 0.7936177747023054, -0.0040720430116193],
    [1.9779985324311684, -2.4285922420485799, 0.4505937096174110],
    [0.0259040424655478, 0.7827717124575296, -0.8086757549230774],
  ],
  oklabToLms: [
    [1.0, 0.3963377773761749, 0.2158037573099136],
    [1.0, -0.1055613458156586, -0.0638541728258133],
    [1.0, -0.0894841775298119, -1.2914855480194092],
  ],
};

const D50 = [0.3457 / 0.3585, 1.0, (1 - 0.3457 - 0.3585) / 0.3585];

/* ------------------------------------------------------------------ *
 * XYZ(D65)  <->  various spaces
 * ------------------------------------------------------------------ */
function xyzToOklab([x, y, z]) {
  const lms = mul(OK.xyzToLms, [x, y, z]).map(Math.cbrt);
  return mul(OK.lmsToOklab, lms);
}
function oklabToXyz([L, a, b]) {
  const lms = mul(OK.oklabToLms, [L, a, b]).map((v) => v ** 3);
  return mul(OK.lmsToXyz, lms);
}

function xyzToLab([x, y, z]) {
  const xyz = mul(M.d65ToD50, [x, y, z]).map((v, i) => v / D50[i]);
  const e = 216 / 24389, k = 24389 / 27;
  const f = xyz.map((t) => (t > e ? Math.cbrt(t) : (k * t + 16) / 116));
  return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
}
function labToXyz([L, a, b]) {
  const e = 216 / 24389, k = 24389 / 27;
  const fy = (L + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;
  const xr = fx ** 3 > e ? fx ** 3 : (116 * fx - 16) / k;
  const yr = L > k * e ? ((L + 16) / 116) ** 3 : L / k;
  const zr = fz ** 3 > e ? fz ** 3 : (116 * fz - 16) / k;
  return mul(M.d50ToD65, [xr * D50[0], yr * D50[1], zr * D50[2]]);
}

const toPolar = (a, b) => {
  const C = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return [C, h];
};
const fromPolar = (C, h) => {
  const r = (h * Math.PI) / 180;
  return [C * Math.cos(r), C * Math.sin(r)];
};

// Generic gamma-RGB <-> XYZ given a matrix + transfer fn
const rgbToXyz = (rgb, toLinear, matrix) => mul(matrix, rgb.map(toLinear));
const xyzToRgb = (xyz, toGamma, matrix) => mul(matrix, xyz).map(toGamma);

/* ------------------------------------------------------------------ *
 * sRGB <-> HSL / HWB
 * ------------------------------------------------------------------ */
function srgbToHsl([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  const d = max - min;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s * 100, l * 100];
}
function hslToSrgb([h, s, l]) {
  s /= 100; l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0, g = 0, b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = l - c / 2;
  return [r + m, g + m, b + m];
}
function srgbToHwb(rgb) {
  const [h] = srgbToHsl(rgb);
  return [h, Math.min(...rgb) * 100, (1 - Math.max(...rgb)) * 100];
}
function hwbToSrgb([h, w, b]) {
  w /= 100; b /= 100;
  if (w + b >= 1) { const g = w / (w + b); return [g, g, g]; }
  const rgb = hslToSrgb([h, 100, 50]);
  return rgb.map((c) => c * (1 - w - b) + w);
}

/* ------------------------------------------------------------------ *
 * Colour class — holds XYZ(D65) + alpha, projects to any notation
 * ------------------------------------------------------------------ */
export class Colour {
  constructor(xyz, alpha = 1) {
    this.xyz = xyz;
    this.alpha = alpha;
  }
  get srgb() { return xyzToRgb(this.xyz, linearToSrgb, M.xyzToSrgb); }
  get srgbLinear() { return mul(M.xyzToSrgb, this.xyz); }
  get p3() { return xyzToRgb(this.xyz, linearToSrgb, M.xyzToP3); }
  get rec2020() { return xyzToRgb(this.xyz, linearToRec2020, M.xyzToRec2020); }
  get a98() { return xyzToRgb(this.xyz, linearToA98, M.xyzToA98); }
  get proPhoto() {
    const d50 = mul(M.d65ToD50, this.xyz);
    return mul(M.xyzD50ToProPhoto, d50).map(linearToProPhoto);
  }
  get xyzD50() { return mul(M.d65ToD50, this.xyz); }
  get oklab() { return xyzToOklab(this.xyz); }
  get lab() { return xyzToLab(this.xyz); }
  inGamut(space = 'srgb', eps = 1e-4) {
    const rgb = space === 'p3' ? this.p3 : space === 'rec2020' ? this.rec2020 : this.srgb;
    return rgb.every((c) => c >= -eps && c <= 1 + eps);
  }
}

/* ------------------------------------------------------------------ *
 * Named CSS colours (the common set)
 * ------------------------------------------------------------------ */
const NAMED = {
  black: '#000000', silver: '#c0c0c0', gray: '#808080', grey: '#808080',
  white: '#ffffff', maroon: '#800000', red: '#ff0000', purple: '#800080',
  fuchsia: '#ff00ff', magenta: '#ff00ff', green: '#008000', lime: '#00ff00',
  olive: '#808000', yellow: '#ffff00', navy: '#000080', blue: '#0000ff',
  teal: '#008080', aqua: '#00ffff', cyan: '#00ffff', orange: '#ffa500',
  aliceblue: '#f0f8ff', antiquewhite: '#faebd7', aquamarine: '#7fffd4',
  azure: '#f0ffff', beige: '#f5f5dc', bisque: '#ffe4c4', blanchedalmond: '#ffebcd',
  blueviolet: '#8a2be2', brown: '#a52a2a', burlywood: '#deb887', cadetblue: '#5f9ea0',
  chartreuse: '#7fff00', chocolate: '#d2691e', coral: '#ff7f50', cornflowerblue: '#6495ed',
  cornsilk: '#fff8dc', crimson: '#dc143c', darkblue: '#00008b', darkcyan: '#008b8b',
  darkgoldenrod: '#b8860b', darkgray: '#a9a9a9', darkgreen: '#006400', darkgrey: '#a9a9a9',
  darkkhaki: '#bdb76b', darkmagenta: '#8b008b', darkolivegreen: '#556b2f', darkorange: '#ff8c00',
  darkorchid: '#9932cc', darkred: '#8b0000', darksalmon: '#e9967a', darkseagreen: '#8fbc8f',
  darkslateblue: '#483d8b', darkslategray: '#2f4f4f', darkturquoise: '#00ced1',
  darkviolet: '#9400d3', deeppink: '#ff1493', deepskyblue: '#00bfff', dimgray: '#696969',
  dodgerblue: '#1e90ff', firebrick: '#b22222', floralwhite: '#fffaf0', forestgreen: '#228b22',
  gainsboro: '#dcdcdc', ghostwhite: '#f8f8ff', gold: '#ffd700', goldenrod: '#daa520',
  greenyellow: '#adff2f', honeydew: '#f0fff0', hotpink: '#ff69b4', indianred: '#cd5c5c',
  indigo: '#4b0082', ivory: '#fffff0', khaki: '#f0e68c', lavender: '#e6e6fa',
  lavenderblush: '#fff0f5', lawngreen: '#7cfc00', lemonchiffon: '#fffacd', lightblue: '#add8e6',
  lightcoral: '#f08080', lightcyan: '#e0ffff', lightgoldenrodyellow: '#fafad2',
  lightgray: '#d3d3d3', lightgreen: '#90ee90', lightpink: '#ffb6c1', lightsalmon: '#ffa07a',
  lightseagreen: '#20b2aa', lightskyblue: '#87cefa', lightslategray: '#778899',
  lightsteelblue: '#b0c4de', lightyellow: '#ffffe0', limegreen: '#32cd32', linen: '#faf0e6',
  mediumaquamarine: '#66cdaa', mediumblue: '#0000cd', mediumorchid: '#ba55d3',
  mediumpurple: '#9370db', mediumseagreen: '#3cb371', mediumslateblue: '#7b68ee',
  mediumspringgreen: '#00fa9a', mediumturquoise: '#48d1cc', mediumvioletred: '#c71585',
  midnightblue: '#191970', mintcream: '#f5fffa', mistyrose: '#ffe4e1', moccasin: '#ffe4b5',
  navajowhite: '#ffdead', oldlace: '#fdf5e6', olivedrab: '#6b8e23', orangered: '#ff4500',
  orchid: '#da70d6', palegoldenrod: '#eee8aa', palegreen: '#98fb98', paleturquoise: '#afeeee',
  palevioletred: '#db7093', papayawhip: '#ffefd5', peachpuff: '#ffdab9', peru: '#cd853f',
  pink: '#ffc0cb', plum: '#dda0dd', powderblue: '#b0e0e6', rosybrown: '#bc8f8f',
  royalblue: '#4169e1', saddlebrown: '#8b4513', salmon: '#fa8072', sandybrown: '#f4a460',
  seagreen: '#2e8b57', seashell: '#fff5ee', sienna: '#a0522d', skyblue: '#87ceeb',
  slateblue: '#6a5acd', slategray: '#708090', snow: '#fffafa', springgreen: '#00ff7f',
  steelblue: '#4682b4', tan: '#d2b48c', thistle: '#d8bfd8', tomato: '#ff6347',
  turquoise: '#40e0d0', violet: '#ee82ee', wheat: '#f5deb3', whitesmoke: '#f5f5f5',
  yellowgreen: '#9acd32', rebeccapurple: '#663399', transparent: '#00000000',
};

/* ------------------------------------------------------------------ *
 * Parsing
 * ------------------------------------------------------------------ */
const clampHueComponents = (str) => str.trim();

// Pull the numeric components out of a functional notation body.
function splitComponents(body) {
  // support both comma and space separated, and "/ alpha"
  let alpha = null;
  let main = body;
  const slash = body.split('/');
  if (slash.length === 2) { main = slash[0]; alpha = slash[1].trim(); }
  const parts = main.trim().split(/[\s,]+/).filter(Boolean);
  return { parts, alpha };
}

const num = (t, ref = 1) => {
  if (t == null) return null;
  t = t.trim();
  if (t === 'none') return 0;
  if (t.endsWith('%')) return (parseFloat(t) / 100) * ref;
  return parseFloat(t);
};
const angle = (t) => {
  if (t == null) return 0;
  t = t.trim();
  if (t === 'none') return 0;
  let v = parseFloat(t);
  if (t.endsWith('grad')) v *= 0.9;
  else if (t.endsWith('rad')) v *= 180 / Math.PI;
  else if (t.endsWith('turn')) v *= 360;
  return v;
};
const parseAlpha = (t) => {
  if (t == null) return 1;
  t = t.trim();
  if (t === 'none') return 0;
  if (t.endsWith('%')) return parseFloat(t) / 100;
  return parseFloat(t);
};

export function parse(input) {
  if (!input) return null;
  let s = input.trim().toLowerCase();
  if (!s) return null;

  // named
  if (NAMED[s]) s = NAMED[s];

  // hex
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    if (!/^[0-9a-f]+$/.test(h)) return null;
    const r = parseInt(h.slice(0, 2), 16) / 255;
    const g = parseInt(h.slice(2, 4), 16) / 255;
    const b = parseInt(h.slice(4, 6), 16) / 255;
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return new Colour(rgbToXyz([r, g, b], srgbToLinear, M.srgbToXyz), a);
  }

  const fn = s.match(/^([a-z0-9-]+)\(([^)]*)\)$/);
  if (!fn) return null;
  const name = fn[1];
  const { parts, alpha } = splitComponents(fn[2]);

  switch (name) {
    case 'rgb':
    case 'rgba': {
      const rgb = parts.slice(0, 3).map((p) => num(p, 255) / 255);
      return new Colour(rgbToXyz(rgb, srgbToLinear, M.srgbToXyz),
        parseAlpha(alpha ?? parts[3]));
    }
    case 'hsl':
    case 'hsla': {
      const rgb = hslToSrgb([angle(parts[0]), num(parts[1], 100), num(parts[2], 100)]);
      return new Colour(rgbToXyz(rgb, srgbToLinear, M.srgbToXyz),
        parseAlpha(alpha ?? parts[3]));
    }
    case 'hwb': {
      const rgb = hwbToSrgb([angle(parts[0]), num(parts[1], 100), num(parts[2], 100)]);
      return new Colour(rgbToXyz(rgb, srgbToLinear, M.srgbToXyz), parseAlpha(alpha));
    }
    case 'lab': {
      const L = num(parts[0], 100), a = num(parts[1], 125), b = num(parts[2], 125);
      return new Colour(labToXyz([L, a, b]), parseAlpha(alpha));
    }
    case 'lch': {
      const L = num(parts[0], 100), C = num(parts[1], 150), h = angle(parts[2]);
      const [a, b] = fromPolar(C, h);
      return new Colour(labToXyz([L, a, b]), parseAlpha(alpha));
    }
    case 'oklab': {
      const L = num(parts[0], 1), a = num(parts[1], 0.4), b = num(parts[2], 0.4);
      return new Colour(oklabToXyz([L, a, b]), parseAlpha(alpha));
    }
    case 'oklch': {
      const L = num(parts[0], 1), C = num(parts[1], 0.4), h = angle(parts[2]);
      const [a, b] = fromPolar(C, h);
      return new Colour(oklabToXyz([L, a, b]), parseAlpha(alpha));
    }
    case 'color': {
      const space = parts[0];
      const comps = parts.slice(1, 4).map((p) => num(p, 1));
      return colorFn(space, comps, parseAlpha(alpha ?? parts[4]));
    }
    default:
      return null;
  }
}

function colorFn(space, c, alpha) {
  switch (space) {
    case 'srgb': return new Colour(rgbToXyz(c, srgbToLinear, M.srgbToXyz), alpha);
    case 'srgb-linear': return new Colour(mul(M.srgbToXyz, c), alpha);
    case 'display-p3': return new Colour(rgbToXyz(c, srgbToLinear, M.p3ToXyz), alpha);
    case 'a98-rgb': return new Colour(rgbToXyz(c, a98ToLinear, M.a98ToXyz), alpha);
    case 'prophoto-rgb': {
      const lin = c.map(proPhotoToLinear);
      return new Colour(mul(M.d50ToD65, mul(M.proPhotoToXyzD50, lin)), alpha);
    }
    case 'rec2020': return new Colour(rgbToXyz(c, rec2020ToLinear, M.rec2020ToXyz), alpha);
    case 'xyz':
    case 'xyz-d65': return new Colour(c, alpha);
    case 'xyz-d50': return new Colour(mul(M.d50ToD65, c), alpha);
    default: return null;
  }
}

/* ------------------------------------------------------------------ *
 * Formatting helpers
 * ------------------------------------------------------------------ */
const r = (n, p = 2) => {
  if (!isFinite(n)) n = 0;
  const v = +n.toFixed(p);
  return Object.is(v, -0) ? 0 : v;
};
const pc = (n) => `${r(n * 100, 2)}%`;
const aStr = (a) => (a < 1 ? ` / ${r(a, 3)}` : '');
// round a hue then fold into [0,360) so float noise can't surface as 360
const hue = (n, p = 1) => {
  let v = ((n % 360) + 360) % 360;
  v = r(v, p);
  if (v >= 360) v -= 360;
  return Object.is(v, -0) ? 0 : v;
};

function toHex(rgb, alpha) {
  const h = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255)
    .toString(16).padStart(2, '0');
  let out = '#' + rgb.map(h).join('');
  if (alpha < 1) out += h(alpha);
  return out;
}

const clamp01 = (rgb) => rgb.map((v) => Math.min(1, Math.max(0, v)));

/* ------------------------------------------------------------------ *
 * Produce every notation for a colour
 * ------------------------------------------------------------------ */
export function notations(col) {
  const a = col.alpha;
  const srgb = col.srgb;
  const srgbC = clamp01(srgb);
  const hsl = srgbToHsl(srgbC);
  const hwb = srgbToHwb(srgbC);
  const [L, aa, bb] = col.lab;
  const [lC, lH] = toPolar(aa, bb);
  const [oL, oa, ob] = col.oklab;
  const [oC, oH] = toPolar(oa, ob);
  const colorStr = (sp, v) => `color(${sp} ${v.map((x) => r(x, 4)).join(' ')}${aStr(a)})`;

  return [
    { space: 'hex', label: 'HEX', value: toHex(srgbC, a) },
    {
      space: 'rgb', label: 'RGB',
      value: `rgb(${srgbC.map((v) => Math.round(v * 255)).join(' ')}${aStr(a)})`,
    },
    {
      space: 'hsl', label: 'HSL',
      value: `hsl(${hue(hsl[0])} ${r(hsl[1], 1)}% ${r(hsl[2], 1)}%${aStr(a)})`,
    },
    {
      space: 'hwb', label: 'HWB',
      value: `hwb(${hue(hwb[0])} ${r(hwb[1], 1)}% ${r(hwb[2], 1)}%${aStr(a)})`,
    },
    {
      space: 'lab', label: 'Lab',
      value: `lab(${r(L, 2)}% ${r(aa, 2)} ${r(bb, 2)}${aStr(a)})`,
    },
    {
      space: 'lch', label: 'LCH',
      value: `lch(${r(L, 2)}% ${r(lC, 2)} ${hue(lH, 2)}${aStr(a)})`,
    },
    {
      space: 'oklab', label: 'OKLab',
      value: `oklab(${r(oL, 4)} ${r(oa, 4)} ${r(ob, 4)}${aStr(a)})`,
    },
    {
      space: 'oklch', label: 'OKLCH',
      value: `oklch(${r(oL, 4)} ${r(oC, 4)} ${hue(oH, 2)}${aStr(a)})`,
    },
    { space: 'srgb', label: 'sRGB', value: colorStr('srgb', srgb) },
    { space: 'srgb-linear', label: 'sRGB·lin', value: colorStr('srgb-linear', col.srgbLinear) },
    { space: 'display-p3', label: 'Display P3', value: colorStr('display-p3', col.p3) },
    { space: 'a98-rgb', label: 'A98 RGB', value: colorStr('a98-rgb', col.a98) },
    { space: 'prophoto-rgb', label: 'ProPhoto', value: colorStr('prophoto-rgb', col.proPhoto) },
    { space: 'rec2020', label: 'Rec. 2020', value: colorStr('rec2020', col.rec2020) },
    { space: 'xyz-d65', label: 'XYZ D65', value: colorStr('xyz-d65', col.xyz) },
    { space: 'xyz-d50', label: 'XYZ D50', value: colorStr('xyz-d50', col.xyzD50) },
  ];
}

export function gamut(col) {
  return {
    srgb: col.inGamut('srgb'),
    p3: col.inGamut('p3'),
    rec2020: col.inGamut('rec2020'),
  };
}

// Best CSS string for a live swatch: use a wide-gamut notation when the colour
// is outside sRGB so capable displays show it accurately.
export function swatchCss(col) {
  const a = col.alpha;
  if (col.inGamut('srgb')) return toHex(clamp01(col.srgb), a);
  const p3 = col.p3.map((x) => r(x, 4));
  return `color(display-p3 ${p3.join(' ')}${aStr(a)})`;
}
