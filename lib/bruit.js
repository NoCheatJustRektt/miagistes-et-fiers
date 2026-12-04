// Bruit de valeur 2D déterministe (relief des surfaces, placement des décors). Module pur.

export function hacher(x, y, graine = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(graine | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const lisser = (t) => t * t * (3 - 2 * t);

export function bruit2(x, y, graine = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = lisser(x - xi);
  const fy = lisser(y - yi);
  const a = hacher(xi, yi, graine);
  const b = hacher(xi + 1, yi, graine);
  const c = hacher(xi, yi + 1, graine);
  const d = hacher(xi + 1, yi + 1, graine);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// Somme de 4 octaves, dans [0, 1].
export function fbm2(x, y, graine = 0) {
  let v = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * bruit2(x * f, y * f, graine + i * 17);
    f *= 2.03;
    amp *= 0.5;
  }
  return v / 0.9375;
}

// Générateur pseudo-aléatoire déterministe (mulberry32).
export function aleatoire(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function graineDe(texte) {
  let h = 2166136261;
  for (const c of String(texte)) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
