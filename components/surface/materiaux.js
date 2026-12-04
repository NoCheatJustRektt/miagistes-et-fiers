// Matériaux de la surface : courbure de petite planète, sol à motifs, ciel, particules.
// Client uniquement.
import * as THREE from 'three';
import { SOLS } from '@/lib/biomes';
import { RAYON_AIRE } from '@/lib/surface';

// L'horizon s'arrondit : chaque sommet descend avec le carré de sa distance horizontale à la caméra.
// La logique (marche, collisions) reste à plat ; seul le rendu est courbé.
export const COURBURE = 0.0016;

const GLSL_BRUIT = /* glsl */ `
  float hachage2(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float bruit2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hachage2(i), hachage2(i + vec2(1.0, 0.0)), f.x),
               mix(hachage2(i + vec2(0.0, 1.0)), hachage2(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * bruit2(p);
      p = p * 2.03 + vec2(17.1, 9.4);
      a *= 0.5;
    }
    return v;
  }
`;

export const GLSL_COURBURE = /* glsl */ `
  vec4 mvPosition = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    mvPosition = batchingMatrix * mvPosition;
  #endif
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
  #endif
  vec4 posCourbe = modelMatrix * mvPosition;
  vec2 ecartCam = posCourbe.xz - cameraPosition.xz;
  posCourbe.y -= dot(ecartCam, ecartCam) * ${COURBURE.toFixed(5)};
  mvPosition = viewMatrix * posCourbe;
  gl_Position = projectionMatrix * mvPosition;
`;

export function courber(mat) {
  if (!mat || mat.userData.courbe || mat.isSpriteMaterial || mat.isShaderMaterial || mat.isPointsMaterial) return mat;
  const avant = mat.onBeforeCompile;
  const cle = mat.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? null : mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    avant.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', GLSL_COURBURE);
  };
  mat.customProgramCacheKey = () => `${cle ? cle() : ''}|courbe`;
  mat.userData.courbe = true;
  return mat;
}

export function courberTout(racine) {
  racine.traverse((o) => {
    if (o.isMesh || o.isLine || o.isLineSegments) for (const m of [].concat(o.material ?? [])) courber(m);
  });
}

// Matériaux des décors. En biome « toon », ombrage en aplats (3 tons) façon bande dessinée.
let degradeToon = null;
function gradientToon() {
  if (!degradeToon) {
    degradeToon = new THREE.DataTexture(new Uint8Array([70, 70, 70, 255, 160, 160, 160, 255, 255, 255, 255, 255]), 3, 1);
    degradeToon.minFilter = THREE.NearestFilter;
    degradeToon.magFilter = THREE.NearestFilter;
    degradeToon.needsUpdate = true;
    degradeToon.userData.partagee = true;
  }
  return degradeToon;
}

export function fabriqueMateriaux(biome) {
  const cache = new Map();
  return (couleur, { rugosite = 0.7, metal = 0, emissif = null, intensite = 1, transparent = false, opacite = 1, double = false } = {}) => {
    const cle = [couleur, rugosite, metal, emissif, intensite, transparent, opacite, double].join('|');
    if (cache.has(cle)) return cache.get(cle);
    const options = {
      color: new THREE.Color(couleur),
      transparent,
      opacity: opacite,
      side: double ? THREE.DoubleSide : THREE.FrontSide,
    };
    if (emissif) {
      options.emissive = new THREE.Color(emissif);
      options.emissiveIntensity = intensite;
    }
    const mat = biome.toon
      ? new THREE.MeshToonMaterial({ ...options, gradientMap: gradientToon() })
      : new THREE.MeshStandardMaterial({ ...options, roughness: rugosite, metalness: metal });
    courber(mat);
    cache.set(cle, mat);
    return mat;
  };
}

// Contour noir épais (coque inversée) pour le style bande dessinée.
const matContour = courber(new THREE.MeshBasicMaterial({ color: 0x0a0a0a, side: THREE.BackSide }));
matContour.userData.partagee = true;
export function contourner(racine, epaisseur = 0.06) {
  const meshes = [];
  racine.traverse((o) => {
    if (o.isMesh && !o.userData.sansContour) meshes.push(o);
  });
  for (const o of meshes) {
    const coque = new THREE.Mesh(o.geometry, matContour);
    coque.userData.sansContour = true;
    o.geometry.computeBoundingSphere();
    const r = o.geometry.boundingSphere?.radius || 1;
    coque.scale.setScalar(1 + epaisseur / r);
    coque.castShadow = false;
    o.add(coque);
  }
}

// --- Sol ---
const GLSL_SOL = /* glsl */ `
  vec2 p = vPosSol.xz;
  float r = length(p);
  float n = fbm2(p * 0.08 + uGraine);
  float d = fbm2(p * 0.6 + uGraine * 2.0);
  vec3 col = uC1;
  vec3 emiSol = vec3(0.0);
  float rugSol = 0.85;
  int s = int(uStyle + 0.5);
  if (s == 0) {
    // Impasto : couleurs tourbillonnantes et touches de pinceau.
    vec2 q = p * 0.05 + uGraine;
    vec2 w = vec2(fbm2(q), fbm2(q + 5.2));
    float t = fbm2(q + w * 2.6);
    vec3 a = t < 0.4 ? uC3 : (t < 0.52 ? uC4 : (t < 0.62 ? uC1 : uC2));
    vec3 b = t < 0.4 ? uC4 : (t < 0.52 ? uC1 : (t < 0.62 ? uC2 : uC3));
    col = mix(a, b, smoothstep(0.0, 0.1, fract(t * 10.0)) * 0.35);
    float trait = sin(dot(p, vec2(cos(t * 9.0), sin(t * 9.0))) * 5.0 + d * 4.0);
    col *= 0.86 + 0.2 * smoothstep(-0.2, 1.0, trait);
    rugSol = 0.35 + 0.3 * d;
  } else if (s == 1) {
    float veine = abs(sin(p.x * 0.18 + p.y * 0.11 + fbm2(p * 0.07 + uGraine) * 9.0));
    col = mix(uC1, uC2, smoothstep(0.35, 0.75, n));
    col = mix(col, uC3, smoothstep(0.05, 0.0, veine) * 0.75);
    // Dalles de marbre autour de l'aire et du sentier.
    vec2 dalle = abs(fract(p / 3.0) - 0.5);
    col *= 1.0 - smoothstep(0.47, 0.5, max(dalle.x, dalle.y)) * 0.12 * step(r, uRayonSentier + 2.5);
    rugSol = 0.25;
  } else if (s == 2) {
    col = mix(uC1, uC2, d) * (0.85 + 0.3 * hachage2(floor(p * 8.0)));
    float flaque = smoothstep(0.66, 0.7, n);
    float teinte = fbm2(p * 0.03 + 9.0);
    vec3 neon = mix(uC3, uC4, smoothstep(0.4, 0.6, teinte));
    col = mix(col, neon * 0.35, flaque);
    emiSol += neon * flaque * 0.35;
    rugSol = mix(0.9, 0.05, flaque);
    // Marquages au sol : lignes et flèches peintes.
    float ligne = step(abs(fract(p.x / 9.0) - 0.5), 0.012) * step(0.5, fract(p.y / 4.0));
    col = mix(col, vec3(0.9), ligne * 0.6 * step(uRayonSentier + 5.0, r));
  } else if (s == 3) {
    col = mix(uC1, uC2, n) * (0.75 + 0.5 * hachage2(floor(p * 40.0)));
    col = mix(col, uC3 * 0.7, smoothstep(0.6, 0.75, d) * 0.4);
    // Planche contact : grands cadres d'images au sol.
    vec2 cadre = abs(fract(p / vec2(9.0, 6.0)) - 0.5);
    float bord = smoothstep(0.46, 0.48, max(cadre.x, cadre.y));
    col = mix(col, uC3 * 0.8, bord * 0.5 * step(uRayonSentier + 4.0, r));
    rugSol = 0.4;
  } else if (s == 4) {
    vec2 g = floor(p / 3.0);
    col = mix(uC1, uC2, mod(g.x + g.y, 2.0) * 0.6) * (0.9 + 0.2 * d);
    // Étoile dorée à cinq branches dans certaines dalles.
    vec2 c = (fract(p / 3.0) - 0.5) * 2.0;
    float a = atan(c.y, c.x);
    float rayon = 0.6 * mix(0.42, 1.0, pow(0.5 + 0.5 * cos(a * 5.0 + 1.57), 2.5));
    float etoile = smoothstep(0.03, 0.0, length(c) - rayon) * step(0.82, hachage2(g + 3.0));
    col = mix(col, uC3, etoile);
    emiSol += uC3 * etoile * 0.35;
    rugSol = mix(0.75, 0.35, etoile);
  } else if (s == 5) {
    float onde = sin(r * 1.3 - uTemps * 2.2 + n * 3.0);
    float trait = smoothstep(0.9, 1.0, onde);
    vec3 neon = mix(uC3, uC4, 0.5 + 0.5 * sin(r * 0.08 + uTemps * 0.3));
    col = mix(uC1, uC2, d) ;
    col = mix(col, neon, trait * 0.7);
    emiSol += neon * trait * 0.9;
    rugSol = 0.7;
  } else if (s == 6) {
    col = uC1 * (0.9 + 0.15 * fbm2(p * 3.0)) ;
    col = mix(col, uC2, smoothstep(0.45, 0.8, n) * 0.6);
    float rangee = step(abs(fract(p.y / 1.3) - 0.5), 0.035);
    float mots = step(0.42, bruit2(vec2(p.x * 1.6, floor(p.y / 1.3) * 7.0)));
    col = mix(col, uC3, rangee * mots * 0.7 * step(0.5, fbm2(p * 0.05 + 3.0)));
    rugSol = 0.95;
  } else if (s == 7) {
    // Aplats et trame de bande dessinée, contours d'encre.
    col = n < 0.6 ? uC1 : uC2;
    float ombre = smoothstep(0.42, 0.38, n);
    float point = length(fract(p * 1.5) - 0.5);
    col = mix(col, col * 0.6, ombre * smoothstep(0.32, 0.27, point));
    float contour = smoothstep(0.012, 0.0, abs(n - 0.6));
    col = mix(col, uC3, contour);
    rugSol = 1.0;
  } else if (s == 9) {
    col = mix(uC1, uC2, d * 0.6);
    vec2 g = abs(fract(p / 2.0) - 0.5);
    float ligne = smoothstep(0.46, 0.5, max(g.x, g.y));
    float vague = 0.5 + 0.5 * sin(r * 0.25 - uTemps * 1.5);
    vec3 neon = mix(uC3, uC4, step(0.85, hachage2(floor(p / 2.0))));
    emiSol += neon * ligne * (0.5 + 0.9 * vague);
    col = mix(col, neon, ligne * 0.4);
    rugSol = 0.65;
  } else if (s == 10) {
    col = mix(uC1, uC2, d * 0.5);
    vec2 fin = abs(fract(p) - 0.5);
    vec2 fort = abs(fract(p / 5.0) - 0.5);
    float l1 = smoothstep(0.47, 0.5, max(fin.x, fin.y));
    float l2 = smoothstep(0.485, 0.5, max(fort.x, fort.y));
    vec2 cellule = floor(p / 10.0);
    float cercle = smoothstep(0.05, 0.0, abs(length(fract(p / 10.0) - 0.5) * 10.0 - 3.0)) * step(0.6, hachage2(cellule));
    col = mix(col, uC3, clamp(l1 * 0.18 + l2 * 0.7 + cercle * 0.8, 0.0, 1.0));
    rugSol = 0.9;
  } else if (s == 11) {
    // Planches de scène, velours au-delà, galon doré entre les deux.
    float rang = floor(p.x / 0.7);
    float decal = hachage2(vec2(rang, 1.0)) * 4.0;
    float joint = step(0.94, fract(p.x / 0.7)) + step(0.985, fract((p.y + decal) / 4.0));
    vec3 bois = mix(uC1, uC2, hachage2(vec2(rang, floor((p.y + decal) / 4.0))));
    bois *= 0.9 + 0.12 * sin(p.y * 6.0 + d * 8.0);
    bois *= 1.0 - clamp(joint, 0.0, 1.0) * 0.5;
    float scene = step(r, uRayonSentier + 7.0);
    float plis = 0.6 + 0.4 * sin(atan(p.y, p.x) * 90.0 + d);
    col = mix(uC3 * plis, bois, scene);
    float galon = smoothstep(0.5, 0.0, abs(r - uRayonSentier - 7.0));
    col = mix(col, uC4, galon);
    rugSol = mix(0.95, 0.6, scene);
  }
  // Sentier circulaire et aire d'atterrissage.
  float sentier = smoothstep(1.7, 1.2, abs(r - uRayonSentier));
  col = mix(col, uChemin * (0.88 + 0.2 * d), sentier * 0.85);
  float aire = smoothstep(${RAYON_AIRE.toFixed(1)}, ${(RAYON_AIRE - 0.4).toFixed(1)}, r);
  col = mix(col, vec3(0.16, 0.17, 0.2) * (0.9 + 0.2 * d), aire);
  float cercles = smoothstep(0.1, 0.0, abs(r - ${(RAYON_AIRE - 1).toFixed(1)})) + smoothstep(0.08, 0.0, abs(r - 3.0));
  col = mix(col, uAccent, cercles * aire);
  emiSol += uAccent * cercles * aire * 0.6;
  diffuseColor.rgb = col;
`;

export function creerMateriauSol(biome, carte) {
  const [c1, c2, c3, c4 = c3] = biome.sol.couleurs.map((c) => new THREE.Color(c));
  const uniforms = {
    uStyle: { value: biome.sol.style },
    uC1: { value: c1 },
    uC2: { value: c2 },
    uC3: { value: c3 },
    uC4: { value: c4 },
    uChemin: { value: new THREE.Color(biome.sol.chemin) },
    uAccent: { value: new THREE.Color(biome.accent) },
    uRayonSentier: { value: carte.rayonSentier },
    uTemps: { value: 0 },
    uGraine: { value: (carte.graine % 97) * 0.37 },
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
  mat.customProgramCacheKey = () => 'sol-surface-v1';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPosSol;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPosSol = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPosSol;
        uniform float uStyle;
        uniform vec3 uC1;
        uniform vec3 uC2;
        uniform vec3 uC3;
        uniform vec3 uC4;
        uniform vec3 uChemin;
        uniform vec3 uAccent;
        uniform float uRayonSentier;
        uniform float uTemps;
        uniform float uGraine;
        ${GLSL_BRUIT}`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${GLSL_SOL}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rugSol;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += emiSol;');
  };
  courber(mat);
  return { materiau: mat, uniforms, voxel: biome.sol.style === SOLS.voxel };
}

// --- Ciel ---
const FRAGMENT_CIEL = /* glsl */ `
  uniform vec3 uHaut;
  uniform vec3 uHorizon;
  uniform vec3 uBas;
  uniform float uEffet;
  uniform float uEtoiles;
  uniform float uTemps;
  varying vec3 vDir;
  ${GLSL_BRUIT}
  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    vec3 col = h > 0.0 ? mix(uHorizon, uHaut, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(uHorizon, uBas, pow(clamp(-h, 0.0, 1.0), 0.4));
    float a = atan(dir.z, dir.x);
    int e = int(uEffet + 0.5);
    if (e == 1) {
      // Ciel tourbillonnant aux larges touches de pinceau.
      float spirale = sin(a * 5.0 + fbm2(vec2(a * 2.0, h * 6.0) + uTemps * 0.02) * 7.0 + h * 18.0 - uTemps * 0.05);
      float trait = smoothstep(0.55, 1.0, spirale) * smoothstep(0.02, 0.25, h);
      col = mix(col, mix(uHorizon, vec3(1.0, 0.98, 0.85), 0.5), trait * 0.35);
    } else if (e == 2) {
      // Trame de points comme dans une case de bande dessinée.
      vec2 g = vec2(a * 30.0, h * 30.0);
      float rayon = 0.42 * (1.0 - clamp(h, 0.0, 1.0));
      float point = smoothstep(rayon, rayon - 0.06, length(fract(g) - 0.5));
      col = mix(col, col * 0.86, point * step(0.0, h));
    } else if (e == 3) {
      vec2 g = abs(fract(vec2(a * 12.0, h * 12.0)) - 0.5);
      col = mix(col, vec3(1.0), smoothstep(0.48, 0.5, max(g.x, g.y)) * 0.12 * step(0.0, h));
    } else if (e == 4) {
      // Aurores : rideaux verticaux ondulants.
      float rideau = fbm2(vec2(a * 3.0 + sin(h * 4.0 + uTemps * 0.1), uTemps * 0.05));
      float bande = smoothstep(0.08, 0.25, h) * smoothstep(0.7, 0.3, h);
      vec3 teinte = mix(vec3(0.0, 0.95, 0.8), vec3(0.9, 0.2, 1.0), smoothstep(0.3, 0.6, h + rideau * 0.3));
      col += teinte * pow(rideau, 3.0) * bande * 1.4;
    }
    if (uEtoiles > 0.5 && h > 0.0) {
      vec2 cellule = floor(vec2(a * 160.0, h * 160.0));
      float eclat = step(0.996, hachage2(cellule)) * smoothstep(0.0, 0.3, h);
      float scintille = 0.6 + 0.4 * sin(uTemps * 2.0 + hachage2(cellule + 7.0) * 30.0);
      col += vec3(eclat * scintille);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function creerCiel(biome) {
  const uniforms = {
    uHaut: { value: new THREE.Color(biome.ciel.haut) },
    uHorizon: { value: new THREE.Color(biome.ciel.horizon) },
    uBas: { value: new THREE.Color(biome.ciel.bas) },
    uEffet: { value: biome.ciel.effet },
    uEtoiles: { value: biome.ciel.etoiles ? 1 : 0 },
    uTemps: { value: 0 },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(900, 48, 24),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: FRAGMENT_CIEL,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

// --- Particules thématiques (atlas de glyphes 4×4) ---
const GLYPHES = {
  pigments: ['●'],
  poussiere: ['●'],
  confettis: ['■', '▬', '●'],
  pixels: ['■'],
  etincelles: ['✦', '●'],
  etoiles: ['★', '✦'],
  notes: ['♪', '♫', '♩', '♬'],
  lettres: ['A', 'é', 'R', 'ç', 'L', '&', 'M', 'ß', 'Q', 'ñ', '¶', 'Ω', 'W', 'à', '?', '«'],
  binaire: ['0', '1'],
};
// Vitesse moyenne (x, y, z) et balancement, par type.
const MOUVEMENTS = {
  pigments: [0.2, 0.15, 0.1, 0.6],
  poussiere: [0.15, 0.05, 0.1, 0.3],
  confettis: [0.3, -1.1, 0.1, 1.2],
  pixels: [0, 0.6, 0, 0.2],
  etincelles: [0, 0.3, 0, 0.4],
  etoiles: [0.1, 0.2, 0, 0.5],
  notes: [0.2, 0.7, 0.1, 0.8],
  lettres: [0.7, 0.25, 0.3, 0.9],
  binaire: [0, -2.2, 0, 0],
};

function atlasGlyphes(liste) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  liste.slice(0, 16).forEach((g, i) => {
    const cx = (i % 4) * 64 + 32;
    const cy = Math.floor(i / 4) * 64 + 32;
    if (g === '●') {
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 26);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.6, 'rgba(255,255,255,0.8)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - 32, cy - 32, 64, 64);
      ctx.fillStyle = '#fff';
    } else if (g === '■') ctx.fillRect(cx - 18, cy - 18, 36, 36);
    else if (g === '▬') ctx.fillRect(cx - 24, cy - 9, 48, 18);
    else {
      ctx.font = '700 46px Georgia, "Segoe UI Symbol", serif';
      ctx.fillText(g, cx, cy + 2);
    }
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function creerParticules(biome, alea, { mobile = false } = {}) {
  const { type, nombre, couleurs } = biome.particules;
  const liste = GLYPHES[type] ?? GLYPHES.poussiere;
  const total = Math.round(nombre * (mobile ? 0.45 : 1));
  const demi = 34;
  const positions = new Float32Array(total * 3);
  const teintes = new Float32Array(total * 3);
  const infos = new Float32Array(total * 2); // glyphe, phase
  const c = new THREE.Color();
  for (let i = 0; i < total; i++) {
    positions.set([(alea() * 2 - 1) * demi, alea() * 16, (alea() * 2 - 1) * demi], i * 3);
    c.set(couleurs[Math.floor(alea() * couleurs.length)]);
    teintes.set([c.r, c.g, c.b], i * 3);
    infos.set([Math.floor(alea() * liste.length), alea() * 100], i * 2);
  }
  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometrie.setAttribute('teinte', new THREE.BufferAttribute(teintes, 3));
  geometrie.setAttribute('infos', new THREE.BufferAttribute(infos, 2));
  const [vx, vy, vz, balance] = MOUVEMENTS[type] ?? MOUVEMENTS.poussiere;
  const uniforms = {
    uAtlas: { value: atlasGlyphes(liste) },
    uCentre: { value: new THREE.Vector3() },
    uTemps: { value: 0 },
    uDemi: { value: demi },
    uVitesse: { value: new THREE.Vector3(vx, vy, vz) },
    uBalance: { value: balance },
    uEchelle: { value: 600 },
    uTaille: { value: type === 'lettres' || type === 'notes' ? 0.55 : type === 'binaire' ? 0.35 : 0.22 },
  };
  const materiau = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 teinte;
      attribute vec2 infos;
      uniform vec3 uCentre;
      uniform float uTemps;
      uniform float uDemi;
      uniform vec3 uVitesse;
      uniform float uBalance;
      uniform float uEchelle;
      uniform float uTaille;
      varying vec3 vTeinte;
      varying float vGlyphe;
      varying float vAlpha;
      void main() {
        float phase = infos.y;
        vec3 p = position + uVitesse * uTemps + vec3(sin(uTemps * 0.7 + phase), 0.0, cos(uTemps * 0.6 + phase)) * uBalance;
        vec2 xz = mod(p.xz - uCentre.xz + uDemi, 2.0 * uDemi) - uDemi;
        float y = mod(p.y, 16.0);
        vec3 monde = vec3(xz.x + uCentre.x, uCentre.y - 2.0 + y, xz.y + uCentre.z);
        vec2 ecart = monde.xz - cameraPosition.xz;
        monde.y -= dot(ecart, ecart) * ${COURBURE.toFixed(5)};
        vec4 mv = viewMatrix * vec4(monde, 1.0);
        float dist = max(-mv.z, 0.01);
        gl_PointSize = clamp(uTaille * uEchelle / dist, 1.0, 48.0);
        float bord = 1.0 - smoothstep(uDemi * 0.6, uDemi, length(xz));
        vAlpha = bord * smoothstep(0.0, 1.5, y) * smoothstep(16.0, 13.0, y) * smoothstep(0.5, 2.5, dist);
        vTeinte = teinte;
        vGlyphe = infos.x;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec3 vTeinte;
      varying float vGlyphe;
      varying float vAlpha;
      void main() {
        vec2 cellule = vec2(mod(vGlyphe, 4.0), floor(vGlyphe / 4.0));
        vec2 uv = (vec2(gl_PointCoord.x, gl_PointCoord.y) + cellule) / 4.0;
        uv.y = 1.0 - uv.y;
        float a = texture2D(uAtlas, uv).a;
        if (a * vAlpha < 0.02) discard;
        gl_FragColor = vec4(vTeinte, a * vAlpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geometrie, materiau);
  points.frustumCulled = false;
  return { points, uniforms };
}
