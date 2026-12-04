// Décor de la galaxie : disque spiral de poussière d'étoiles, bulbe lumineux, nébuleuses,
// ciel lointain et poussière de vitesse autour du vaisseau. Client uniquement.
import * as THREE from 'three';
import { RAYON_NOYAU, RAYON_GALAXIE, angleSpirale } from '@/lib/carteGalaxie';

// Générateur déterministe : la galaxie a la même forme à chaque visite.
export function creerAlea(graine) {
  let etat = graine >>> 0;
  const alea = () => {
    etat = (etat * 1664525 + 1013904223) >>> 0;
    return etat / 4294967296;
  };
  // Loi normale (Box-Muller), pour l'épaisseur du disque et la dispersion des bras.
  alea.gauss = () => Math.sqrt(-2 * Math.log(alea() + 1e-9)) * Math.cos(2 * Math.PI * alea());
  return alea;
}

// Points ronds et doux dont la taille est en unités de scène, bornée à l'écran :
// une étoile traversée par le vaisseau ne devient jamais une tache géante.
const VERTEX_POINTS = /* glsl */ `
  attribute float taille;
  attribute vec3 couleur;
  uniform float uEchelle;
  uniform float uTailleMax;
  uniform float uFonduProche;
  uniform float uOpacite;
  varying vec3 vCouleur;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float d = max(-mv.z, 0.001);
    float px = taille * uEchelle / d;
    gl_PointSize = clamp(px, 1.0, uTailleMax);
    vAlpha = uOpacite * clamp(px, 0.12, 1.0) * smoothstep(0.0, uFonduProche, d);
    vCouleur = couleur;
    gl_Position = projectionMatrix * mv;
  }
`;

// Variante pour la poussière : les points sont repliés dans un cube qui suit la caméra.
const VERTEX_POUSSIERE = /* glsl */ `
  attribute float taille;
  uniform float uEchelle;
  uniform vec3 uCentre;
  uniform float uDemi;
  uniform float uOpacite;
  varying vec3 vCouleur;
  varying float vAlpha;
  void main() {
    vec3 p = mod(position - uCentre + uDemi, 2.0 * uDemi) - uDemi;
    vec4 mv = viewMatrix * vec4(p + uCentre, 1.0);
    float d = max(-mv.z, 0.001);
    float px = taille * uEchelle / d;
    gl_PointSize = clamp(px, 1.0, 3.0);
    float bord = 1.0 - smoothstep(uDemi * 0.45, uDemi * 0.95, length(p));
    vAlpha = uOpacite * bord * clamp(px, 0.2, 1.0) * smoothstep(1.5, 6.0, d);
    vCouleur = vec3(0.78, 0.86, 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAGMENT_POINTS = /* glsl */ `
  varying vec3 vCouleur;
  varying float vAlpha;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float a = 1.0 - smoothstep(0.0, 1.0, r);
    gl_FragColor = vec4(vCouleur, a * a * vAlpha);
  }
`;

function materiauPoints(vertexShader, uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: FRAGMENT_POINTS,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

function nuage(positions, couleurs, tailles, materiau) {
  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (couleurs) geometrie.setAttribute('couleur', new THREE.BufferAttribute(couleurs, 3));
  geometrie.setAttribute('taille', new THREE.BufferAttribute(tailles, 1));
  const points = new THREE.Points(geometrie, materiau);
  points.frustumCulled = false;
  return points;
}

const COULEUR_COEUR = new THREE.Color('#ffe0ad');
const COULEURS_BRAS = ['#8fb6ff', '#a98bff', '#ff9fd2', '#9fe3ff'].map((c) => new THREE.Color(c));
const BLANC = new THREE.Color('#f4f6ff');

export function creerDisqueGalactique(nombre, alea) {
  const positions = new Float32Array(nombre * 3);
  const couleurs = new Float32Array(nombre * 3);
  const tailles = new Float32Array(nombre);
  const c = new THREE.Color();

  for (let i = 0; i < nombre; i++) {
    const tirage = alea();
    let x;
    let y;
    let z;
    let r;
    if (tirage < 0.16) {
      // Bulbe central : boule aplatie, dense au centre.
      r = Math.pow(alea(), 1.8) * RAYON_NOYAU * 1.3;
      const theta = alea() * Math.PI * 2;
      const cosPhi = 2 * alea() - 1;
      const sinPhi = Math.sqrt(1 - cosPhi * cosPhi);
      x = r * sinPhi * Math.cos(theta);
      y = r * cosPhi * 0.5;
      z = r * sinPhi * Math.sin(theta);
    } else {
      r = RAYON_NOYAU * 0.5 + Math.pow(alea(), 0.85) * (RAYON_GALAXIE - RAYON_NOYAU * 0.5);
      const theta =
        tirage < 0.26
          ? alea() * Math.PI * 2 // disque diffus entre les bras
          : angleSpirale(Math.max(r, RAYON_NOYAU * 0.5), alea() < 0.5 ? 0 : 1) +
            alea.gauss() * (0.2 + 0.16 * (r / RAYON_GALAXIE));
      x = Math.cos(theta) * r + alea.gauss() * 7;
      z = Math.sin(theta) * r + alea.gauss() * 7;
      y = alea.gauss() * (5 + 30 * Math.exp(-r / 240));
    }

    const t = Math.min(1, r / RAYON_GALAXIE);
    c.copy(COULEUR_COEUR).lerp(COULEURS_BRAS[Math.floor(alea() * COULEURS_BRAS.length)], Math.pow(t, 0.55));
    if (alea() < 0.12) c.lerp(BLANC, 0.7);
    const eclat = 0.55 + alea() * 0.45;
    couleurs.set([c.r * eclat, c.g * eclat, c.b * eclat], i * 3);
    positions.set([x, y, z], i * 3);
    tailles[i] = (tirage < 0.16 ? 1.5 : 0.9) + Math.pow(alea(), 7) * 5;
  }

  const materiau = materiauPoints(VERTEX_POINTS, {
    uEchelle: { value: 600 },
    uTailleMax: { value: 6 },
    uFonduProche: { value: 14 },
    uOpacite: { value: 1 },
  });
  return nuage(positions, couleurs, tailles, materiau);
}

export function creerCielLointain(nombre, alea) {
  const positions = new Float32Array(nombre * 3);
  const couleurs = new Float32Array(nombre * 3);
  const tailles = new Float32Array(nombre);
  const palette = ['#f5f7ff', '#b9d4ff', '#ffe7b8', '#d8d2ff'].map((h) => new THREE.Color(h));
  for (let i = 0; i < nombre; i++) {
    const theta = alea() * Math.PI * 2;
    const cosPhi = 2 * alea() - 1;
    const sinPhi = Math.sqrt(1 - cosPhi * cosPhi);
    const rayon = 4200 + alea() * 1800;
    positions.set([rayon * sinPhi * Math.cos(theta), rayon * cosPhi, rayon * sinPhi * Math.sin(theta)], i * 3);
    const teinte = palette[Math.floor(alea() * palette.length)];
    const eclat = 0.5 + alea() * 0.5;
    couleurs.set([teinte.r * eclat, teinte.g * eclat, teinte.b * eclat], i * 3);
    tailles[i] = 7 + Math.pow(alea(), 4) * 16;
  }
  const materiau = materiauPoints(VERTEX_POINTS, {
    uEchelle: { value: 600 },
    uTailleMax: { value: 3.5 },
    uFonduProche: { value: 1 },
    uOpacite: { value: 0.9 },
  });
  return nuage(positions, couleurs, tailles, materiau);
}

export function creerPoussiere(nombre, demi, alea) {
  const positions = new Float32Array(nombre * 3);
  const tailles = new Float32Array(nombre);
  for (let i = 0; i < nombre; i++) {
    positions.set([(alea() * 2 - 1) * demi, (alea() * 2 - 1) * demi, (alea() * 2 - 1) * demi], i * 3);
    tailles[i] = 0.04 + alea() * 0.05;
  }
  const materiau = materiauPoints(VERTEX_POUSSIERE, {
    uEchelle: { value: 600 },
    uCentre: { value: new THREE.Vector3() },
    uDemi: { value: demi },
    uOpacite: { value: 0.8 },
  });
  return nuage(positions, null, tailles, materiau);
}

function textureHalo(arrets, taille = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = taille;
  canvas.height = taille;
  const ctx = canvas.getContext('2d');
  const degrade = ctx.createRadialGradient(taille / 2, taille / 2, 0, taille / 2, taille / 2, taille / 2);
  for (const [pos, couleur] of arrets) degrade.addColorStop(pos, couleur);
  ctx.fillStyle = degrade;
  ctx.fillRect(0, 0, taille, taille);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function textureNebuleuse(alea) {
  const taille = 128;
  const canvas = document.createElement('canvas');
  canvas.width = taille;
  canvas.height = taille;
  const ctx = canvas.getContext('2d');
  // Amas de taches floues : un nuage irrégulier plutôt qu'un disque parfait.
  for (let i = 0; i < 26; i++) {
    const angle = alea() * Math.PI * 2;
    const dist = Math.pow(alea(), 0.7) * taille * 0.28;
    const cx = taille / 2 + Math.cos(angle) * dist;
    const cy = taille / 2 + Math.sin(angle) * dist;
    const r = taille * (0.12 + alea() * 0.2);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, taille, taille);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function creerNebuleuses(nombre, alea) {
  const groupe = new THREE.Group();
  const texture = textureNebuleuse(alea);
  const teintes = ['#5b6cff', '#9a5bff', '#ff5fa8', '#3fb5ff', '#7a4dff'].map((h) => new THREE.Color(h));
  for (let i = 0; i < nombre; i++) {
    const r = RAYON_NOYAU * 1.4 + alea() * (RAYON_GALAXIE * 0.95 - RAYON_NOYAU * 1.4);
    const theta = angleSpirale(r, i % 2) + alea.gauss() * 0.18;
    const materiau = new THREE.SpriteMaterial({
      map: texture,
      color: teintes[Math.floor(alea() * teintes.length)],
      transparent: true,
      opacity: 0.22 + alea() * 0.2,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    materiau.rotation = alea() * Math.PI * 2;
    const sprite = new THREE.Sprite(materiau);
    sprite.position.set(Math.cos(theta) * r, alea.gauss() * 10, Math.sin(theta) * r);
    sprite.scale.setScalar(150 + alea() * 260);
    groupe.add(sprite);
  }
  return groupe;
}

export function creerCoeurGalactique() {
  const groupe = new THREE.Group();
  const couches = [
    { taille: 640, opacite: 0.55, arrets: [[0, 'rgba(255,214,160,0.9)'], [0.25, 'rgba(255,170,110,0.35)'], [1, 'rgba(255,140,90,0)']] },
    { taille: 180, opacite: 1, arrets: [[0, 'rgba(255,255,245,1)'], [0.3, 'rgba(255,232,190,0.85)'], [1, 'rgba(255,200,140,0)']] },
  ];
  for (const { taille, opacite, arrets } of couches) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textureHalo(arrets),
        transparent: true,
        opacity: opacite,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    sprite.scale.setScalar(taille);
    groupe.add(sprite);
  }
  return groupe;
}

// Met à jour l'échelle des points (taille écran) après un redimensionnement ou un changement de FOV.
export function mettreAJourEchellePoints(materiaux, camera, hauteurPixels) {
  const echelle = hauteurPixels / (2 * Math.tan((camera.fov * Math.PI) / 360));
  for (const m of materiaux) m.uniforms.uEchelle.value = echelle;
}

export function libererScene(racine) {
  racine.traverse((o) => {
    o.geometry?.dispose?.();
    for (const m of [].concat(o.material ?? [])) {
      m.map?.dispose?.();
      m.dispose?.();
    }
  });
}
