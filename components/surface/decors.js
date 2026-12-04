// Décors procéduraux de la surface, un jeu de formes par biome, et l'astre du ciel.
// Les décors immobiles sont fusionnés par matériau (quelques appels de dessin par biome) ;
// ceux qui bougent restent séparés et exposent userData.animer(t, camera).
// Client uniquement.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { emplacementsLibres } from '@/lib/surface';
import { courber, contourner } from './materiaux';

// --- Raccourcis de géométrie ---
function maille(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}
const boite = (l, h, p) => new THREE.BoxGeometry(l, h, p);
const cyl = (rh, rb, h, seg = 14, ouvert = false) => new THREE.CylinderGeometry(rh, rb, h, seg, 1, ouvert);
const sphere = (r, l = 14, h = 10) => new THREE.SphereGeometry(r, l, h);
const choisir = (liste, a) => liste[Math.min(liste.length - 1, Math.floor(a * liste.length))];

function canvas(l, h) {
  const c = document.createElement('canvas');
  c.width = l;
  c.height = h;
  return [c, c.getContext('2d')];
}
function texture(c, { repeter = false, pixel = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeter) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (pixel) {
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
  }
  return t;
}

// Plan qui se tourne toujours vers la caméra (bulles, masques).
function panneau(tex, largeur, hauteur) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(largeur, hauteur),
    courber(new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, toneMapped: false })),
  );
}
const faireFace = (objet) => (t, camera) => {
  objet.rotation.y = Math.atan2(camera.position.x - objet.position.x, camera.position.z - objet.position.z);
};

// --- Textures dessinées ---
function textureGraffiti(alea, couleurs) {
  const [c, ctx] = canvas(512, 256);
  ctx.fillStyle = '#5d5d66';
  ctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(${alea() > 0.5 ? 255 : 0},${alea() > 0.5 ? 255 : 0},${alea() > 0.5 ? 255 : 0},0.05)`;
    ctx.fillRect(alea() * 512, alea() * 256, 3, 3);
  }
  // Nuages de bombe.
  for (let i = 0; i < 7; i++) {
    const x = alea() * 512;
    const y = alea() * 256;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 40 + alea() * 70);
    const coul = choisir(couleurs, alea());
    g.addColorStop(0, coul);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
  }
  const mot = choisir(['RÊVE', '2046', 'ART', 'LIBRE', 'NDI', 'WOW', 'FUTUR', 'ICI'], alea());
  ctx.font = `900 ${110 + alea() * 30}px Impact, "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(256, 135);
  ctx.rotate((alea() - 0.5) * 0.25);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#111';
  ctx.strokeText(mot, 0, 0);
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#fff';
  ctx.strokeText(mot, 0, 0);
  const grad = ctx.createLinearGradient(0, -60, 0, 60);
  grad.addColorStop(0, choisir(couleurs, alea()));
  grad.addColorStop(1, choisir(couleurs, alea()));
  ctx.fillStyle = grad;
  ctx.fillText(mot, 0, 0);
  ctx.restore();
  // Coulures.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = choisir(couleurs, alea());
    const x = 60 + alea() * 390;
    ctx.fillRect(x, 170 + alea() * 30, 4, 30 + alea() * 60);
  }
  return texture(c);
}

function textureFenetres(alea) {
  const [c, ctx] = canvas(128, 256);
  ctx.fillStyle = '#15131d';
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 6; y < 256; y += 16) {
    for (let x = 6; x < 128; x += 14) {
      const r = alea();
      ctx.fillStyle = r > 0.62 ? choisir(['#ffd98a', '#ff6fb8', '#7fe8ff', '#fff3c4'], alea()) : '#1f1d2a';
      ctx.fillRect(x, y, 8, 9);
    }
  }
  return texture(c, { repeter: true });
}

function texturePellicule() {
  const [c, ctx] = canvas(1024, 128);
  ctx.fillStyle = '#120d0a';
  ctx.fillRect(0, 0, 1024, 128);
  for (let x = 6; x < 1024; x += 22) {
    ctx.fillStyle = '#e8dcc8';
    ctx.fillRect(x, 8, 10, 12);
    ctx.fillRect(x, 108, 10, 12);
  }
  const teintes = ['#c9772d', '#d8a24a', '#8c3a1d', '#e0b46a', '#a75a2a', '#5a2b18'];
  for (let i = 0; i < 8; i++) {
    const g = ctx.createLinearGradient(i * 128, 0, i * 128 + 120, 128);
    g.addColorStop(0, teintes[i % teintes.length]);
    g.addColorStop(1, teintes[(i + 3) % teintes.length]);
    ctx.fillStyle = g;
    ctx.fillRect(i * 128 + 6, 28, 116, 72);
  }
  return texture(c, { repeter: true });
}

function textureBulle(texte, alea) {
  const [c, ctx] = canvas(512, 384);
  const explosion = /!/.test(texte);
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#111';
  ctx.fillStyle = explosion ? '#ffe14d' : '#ffffff';
  ctx.beginPath();
  if (explosion) {
    const n = 14;
    for (let i = 0; i <= n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2;
      const r = i % 2 ? 120 : 185 + alea() * 20;
      ctx.lineTo(256 + Math.cos(a) * r * 1.25, 180 + Math.sin(a) * r * 0.85);
    }
  } else {
    ctx.ellipse(256, 165, 225, 140, 0, 0, Math.PI * 2);
    ctx.moveTo(200, 290);
    ctx.lineTo(150, 375);
    ctx.lineTo(275, 300);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#111';
  ctx.font = `900 ${texte.length > 6 ? 70 : 96}px "Comic Sans MS", "Chalkboard SE", system-ui`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(texte, 256, 172);
  return texture(c);
}

function textureMasque(tragique) {
  const [c, ctx] = canvas(256, 320);
  ctx.fillStyle = tragique ? '#e8b64c' : '#fbf3e4';
  ctx.strokeStyle = '#2a0a12';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(30, 40);
  ctx.quadraticCurveTo(128, 0, 226, 40);
  ctx.quadraticCurveTo(250, 200, 128, 310);
  ctx.quadraticCurveTo(6, 200, 30, 40);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2a0a12';
  for (const x of [80, 176]) {
    ctx.beginPath();
    if (tragique) ctx.ellipse(x, 125, 30, 16, x < 128 ? 0.35 : -0.35, 0, Math.PI * 2);
    else ctx.ellipse(x, 120, 30, 15, x < 128 ? -0.3 : 0.3, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.lineWidth = 12;
  if (tragique) ctx.arc(128, 265, 50, Math.PI * 1.15, Math.PI * 1.85);
  else ctx.arc(128, 190, 60, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  // Ruban.
  ctx.strokeStyle = tragique ? '#8e1b2b' : '#3a6ad8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(30, 60);
  ctx.bezierCurveTo(0, 120, 20, 200, 4, 260);
  ctx.stroke();
  return texture(c);
}

// Ondulation de plis sur un plan (rideaux).
function plier(geo, amplitude, frequence) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * frequence) * amplitude * (1 - 0.3 * (p.getY(i) / 10)));
  geo.computeVertexNormals();
  return geo;
}

// --- Constructeurs : (ctx, e) -> Object3D posé à l'origine, sol en y = 0 ---
// e : { alea, alea2, alea3 } ; ctx : { mat, biome, alea, cache }
const DECORS = {
  // Peinture
  pinceaux({ mat, biome }, e) {
    const g = new THREE.Group();
    const h = 5 + e.alea * 5;
    const laque = choisir(['#c0392b', '#1f4e8c', '#2d6a4f', '#141414', '#d68c1a'], e.alea2);
    g.add(maille(cyl(0.22, 0.32, h), mat(laque, { rugosite: 0.3 }), 0, h / 2));
    g.add(maille(cyl(0.42, 0.26, 1.2), mat('#c8ccd4', { rugosite: 0.25, metal: 0.9 }), 0, h + 0.6));
    g.add(maille(cyl(0.9, 0.45, 1.8, 16), mat('#e8d2a6', { rugosite: 0.9 }), 0, h + 2.1));
    const peinture = choisir(biome.sol.couleurs, e.alea3);
    g.add(maille(new THREE.ConeGeometry(0.9, 1.6, 16), mat(peinture, { rugosite: 0.2 }), 0, h + 3.8));
    g.add(maille(sphere(0.35, 10, 8), mat(peinture, { rugosite: 0.2 }), 0.5, h + 2.9, 0.62));
    g.rotation.z = (e.alea3 - 0.5) * 0.35;
    return g;
  },
  tubes({ mat, biome }, e) {
    const g = new THREE.Group();
    const peinture = choisir(biome.sol.couleurs, e.alea);
    const corps = maille(cyl(0.9, 0.9, 4, 18), mat('#e6e8ec', { rugosite: 0.35, metal: 0.6 }), 0, 0.75, 0, 0, 0, Math.PI / 2);
    corps.scale.set(1, 1, 0.75);
    g.add(corps);
    g.add(maille(boite(0.3, 1.7, 1.4), mat('#d0d3da', { metal: 0.7, rugosite: 0.3 }), -2.1, 0.75, 0));
    g.add(maille(cyl(0.9, 0.9, 1.2, 18), mat(peinture, { rugosite: 0.4 }), 0.6, 0.75, 0, 0, 0, Math.PI / 2));
    g.add(maille(cyl(0.35, 0.5, 0.6), mat('#ececec'), 2.3, 0.75, 0, 0, 0, Math.PI / 2));
    // Peinture qui sort du tube.
    for (let i = 0; i < 4; i++) {
      const goutte = maille(sphere(0.6 - i * 0.08), mat(peinture, { rugosite: 0.15 }), 2.9 + i * 0.6, 0.35, Math.sin(i * 1.7) * 0.3);
      goutte.scale.set(1.2, 0.55, 1);
      g.add(goutte);
    }
    return g;
  },
  flaques({ mat, biome }, e) {
    const m = maille(cyl(1, 1, 0.06, 20), mat(choisir(biome.sol.couleurs, e.alea), { rugosite: 0.08 }), 0, 0.04);
    m.scale.set(0.8 + e.alea2 * 1.6, 1, 0.6 + e.alea3 * 1.2);
    m.receiveShadow = true;
    m.userData.sansOmbre = true;
    return m;
  },

  // Sculpture
  colonnes({ mat }, e) {
    const g = new THREE.Group();
    const marbre = mat('#f2eee7', { rugosite: 0.3 });
    const brisee = e.alea < 0.45;
    const h = brisee ? 2 + e.alea2 * 3 : 7 + e.alea2 * 2;
    g.add(maille(boite(2, 0.5, 2), marbre, 0, 0.25));
    g.add(maille(cyl(0.7, 0.75, h, 20), marbre, 0, 0.5 + h / 2));
    if (brisee) {
      const morceau = maille(cyl(0.7, 0.7, 3, 20), marbre, 2.2, 0.7, 0.4, Math.PI / 2, 0, 0.3);
      g.add(morceau);
    } else {
      g.add(maille(cyl(1.0, 0.75, 0.4, 20), marbre, 0, h + 0.7));
      g.add(maille(boite(2.1, 0.4, 2.1), marbre, 0, h + 1.1));
    }
    return g;
  },
  monolithes({ mat }, e) {
    const g = new THREE.Group();
    const poli = choisir(
      [mat('#d9b46a', { rugosite: 0.15, metal: 1 }), mat('#f4f1ec', { rugosite: 0.2 }), mat('#2b2b30', { rugosite: 0.1, metal: 0.4 }), mat('#c0c8d2', { rugosite: 0.08, metal: 1 })],
      e.alea2,
    );
    g.add(maille(boite(2.4, 0.8, 2.4), mat('#8a837c', { rugosite: 0.8 }), 0, 0.4));
    const forme = Math.floor(e.alea * 3);
    if (forme === 0) g.add(maille(new THREE.TorusKnotGeometry(1.2, 0.38, 96, 12), poli, 0, 2.7));
    else if (forme === 1) g.add(maille(new THREE.TorusGeometry(1.5, 0.6, 18, 40), poli, 0, 2.9));
    else {
      const geo = new THREE.BoxGeometry(1.1, 5, 1.1, 1, 24, 1);
      const p = geo.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const a = (v.y / 5) * Math.PI * 0.9;
        p.setXYZ(i, v.x * Math.cos(a) - v.z * Math.sin(a), v.y, v.x * Math.sin(a) + v.z * Math.cos(a));
      }
      geo.computeVertexNormals();
      g.add(maille(geo, poli, 0, 3.3));
    }
    return g;
  },
  colonneSansFin({ mat }) {
    // Hommage à la colonne sans fin : modules rhomboïdaux empilés.
    const g = new THREE.Group();
    const bronze = mat('#c58a3a', { rugosite: 0.35, metal: 0.85 });
    const haut = cyl(0.95, 0.55, 1.3, 4);
    const bas = cyl(0.55, 0.95, 1.3, 4);
    for (let i = 0; i < 10; i++) {
      g.add(maille(bas, bronze, 0, i * 2.6 + 0.65, 0, 0, Math.PI / 4));
      g.add(maille(haut, bronze, 0, i * 2.6 + 1.95, 0, 0, Math.PI / 4));
    }
    return g;
  },

  // Street art
  mursGraffiti({ mat, cache, alea, biome }, e) {
    cache.graffitis ??= Array.from({ length: 4 }, () =>
      courber(new THREE.MeshStandardMaterial({ map: textureGraffiti(alea, biome.particules.couleurs), roughness: 0.9 })),
    );
    const g = new THREE.Group();
    const l = 7 + e.alea2 * 5;
    const beton = mat('#55555e', { rugosite: 0.95 });
    g.add(maille(boite(l, 4, 0.6), beton, 0, 2));
    const face = maille(new THREE.PlaneGeometry(l - 0.2, 3.8), choisir(cache.graffitis, e.alea), 0, 2, 0.31);
    g.add(face);
    const dos = maille(new THREE.PlaneGeometry(l - 0.2, 3.8), choisir(cache.graffitis, e.alea3), 0, 2, -0.31, 0, Math.PI);
    g.add(dos);
    return g;
  },
  bombes({ mat, biome }, e) {
    const g = new THREE.Group();
    const h = 7 + e.alea * 5;
    const couleur = choisir(biome.particules.couleurs, e.alea2);
    g.add(maille(cyl(1.4, 1.4, h, 24), mat('#e9e9ee', { rugosite: 0.25, metal: 0.8 }), 0, h / 2));
    g.add(maille(cyl(1.42, 1.42, h * 0.45, 24), mat(couleur, { rugosite: 0.3, emissif: couleur, intensite: 0.3 }), 0, h * 0.45));
    g.add(maille(sphere(1.4, 24, 10), mat('#e9e9ee', { rugosite: 0.25, metal: 0.8 }), 0, h));
    g.add(maille(cyl(0.45, 0.5, 0.9), mat(couleur, { rugosite: 0.4 }), 0, h + 1.5));
    return g;
  },
  lampadaires({ mat, biome }, e) {
    const g = new THREE.Group();
    const metal = mat('#2c2c34', { rugosite: 0.5, metal: 0.6 });
    g.add(maille(cyl(0.12, 0.18, 6), metal, 0, 3));
    g.add(maille(boite(1.6, 0.14, 0.14), metal, 0.7, 6, 0));
    const teinte = e.alea < 0.5 ? '#ffd98a' : biome.accent;
    g.add(maille(boite(0.7, 0.25, 0.5), mat(teinte, { emissif: teinte, intensite: 3 }), 1.3, 5.85, 0));
    const halo = maille(new THREE.ConeGeometry(2.2, 5.6, 24, 1, true), courber(new THREE.MeshBasicMaterial({ color: teinte, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false })), 1.3, 2.9, 0);
    halo.userData.sansContour = true;
    halo.userData.sansOmbre = true;
    g.add(halo);
    // Halo au sol.
    const flaque = maille(cyl(2.2, 2.2, 0.02, 24), courber(new THREE.MeshBasicMaterial({ color: teinte, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false })), 1.3, 0.05, 0);
    flaque.userData.sansOmbre = true;
    g.add(flaque);
    return g;
  },
  immeubles({ cache, alea }, e) {
    cache.fenetres ??= [0, 1, 2].map(() => {
      const t = textureFenetres(alea);
      return courber(new THREE.MeshStandardMaterial({ color: 0x9a96a8, map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.8 }));
    });
    const l = 6 + e.alea * 8;
    const h = 14 + e.alea2 * 28;
    const m = maille(boite(l, h, l * (0.7 + e.alea3 * 0.5)), choisir(cache.fenetres, e.alea3), 0, h / 2 - 0.5);
    return m;
  },

  // Photographie
  objectifs({ mat }, e) {
    const g = new THREE.Group();
    const noir = mat('#151515', { rugosite: 0.45, metal: 0.3 });
    const r = 1.6 + e.alea * 1.2;
    const corps = new THREE.Group();
    corps.add(maille(cyl(r, r, 2.6, 32), noir, 0, 0, 0));
    for (let i = 0; i < 3; i++) corps.add(maille(cyl(r + 0.06, r + 0.06, 0.18, 32), mat('#c9a46a', { metal: 0.9, rugosite: 0.3 }), 0, -0.8 + i * 0.55));
    corps.add(maille(cyl(r * 1.08, r, 0.6, 32), noir, 0, 1.5));
    const lentille = maille(new THREE.SphereGeometry(r * 0.95, 32, 12, 0, Math.PI * 2, 0, Math.PI / 5), mat('#3a6fb0', { rugosite: 0.02, metal: 1, emissif: '#5a2a8a', intensite: 0.35 }), 0, 1.25 - r * 0.0);
    lentille.scale.set(1, 0.5, 1);
    corps.add(lentille);
    corps.rotation.x = e.alea2 < 0.5 ? Math.PI / 2 - 0.25 : 0;
    corps.position.y = e.alea2 < 0.5 ? r : 1.3;
    g.add(corps);
    return g;
  },
  pellicules({ cache }, e) {
    cache.pellicule ??= texturePellicule();
    const geo = new THREE.PlaneGeometry(1, 1.6, 120, 1);
    const p = geo.attributes.position;
    const longueur = 26 + e.alea * 12;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5;
      const s = u * longueur;
      // Ruban qui s'enroule en boucle au-dessus du sol.
      const a = (s / longueur) * Math.PI * 2.4;
      const rayon = 4 + u * 2;
      p.setXYZ(i, Math.sin(a) * rayon, 2.5 + p.getY(i) + (1 - Math.cos(a)) * 2.4 + u * 2, Math.cos(a) * rayon * 0.5 + u * 6);
    }
    geo.computeVertexNormals();
    const tex = cache.pellicule.clone();
    tex.repeat.set(longueur / 8, 1);
    tex.needsUpdate = true;
    const m = new THREE.Mesh(
      geo,
      courber(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffc890, emissiveIntensity: 0.35, side: THREE.DoubleSide, roughness: 0.5, transparent: true, alphaTest: 0.1 })),
    );
    m.userData.sansCollision = true;
    return m;
  },
  flashs({ mat }, e) {
    const g = new THREE.Group();
    const metal = mat('#9aa0a8', { metal: 0.9, rugosite: 0.3 });
    for (let i = 0; i < 3; i++) {
      const pied = maille(cyl(0.06, 0.06, 4.6), metal, 0, 2.2, 0, 0, 0, 0);
      pied.rotation.set(Math.cos((i / 3) * Math.PI * 2) * 0.2, 0, Math.sin((i / 3) * Math.PI * 2) * 0.2);
      g.add(pied);
    }
    const tete = new THREE.Group();
    tete.position.y = 4.6;
    tete.rotation.x = -0.5;
    tete.add(maille(new THREE.SphereGeometry(1.3, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2.2), mat('#e8e8ec', { metal: 1, rugosite: 0.15, double: true }), 0, 0, 0, Math.PI / 2));
    const ampoule = maille(sphere(0.35), new THREE.MeshBasicMaterial({ color: 0xfff3d0 }), 0, 0, 0.45);
    courber(ampoule.material);
    tete.add(ampoule);
    g.add(tete);
    const phase = e.alea * 10;
    g.userData.animer = (t) => {
      const eclair = (t + phase) % 7 < 0.12;
      ampoule.material.color.setScalar(eclair ? 4 : 1);
      ampoule.scale.setScalar(eclair ? 1.8 : 1);
    };
    return g;
  },

  // Cinéma
  projecteurs({ mat }, e) {
    const g = new THREE.Group();
    g.add(maille(cyl(1.2, 1.4, 1.2, 20), mat('#2a2a35', { metal: 0.6, rugosite: 0.4 }), 0, 0.6));
    const tete = new THREE.Group();
    tete.position.y = 2;
    tete.add(maille(cyl(1, 0.8, 2, 24), mat('#3a3a48', { metal: 0.7, rugosite: 0.3 }), 0, 0, 0));
    tete.add(maille(cyl(0.95, 0.95, 0.1, 24), new THREE.MeshBasicMaterial({ color: 0xfff6d8 }), 0, 1.02, 0));
    const faisceau = maille(new THREE.ConeGeometry(4, 60, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, 31, 0, Math.PI);
    faisceau.userData.sansContour = true;
    faisceau.userData.sansOmbre = true;
    tete.add(faisceau);
    tete.traverse((o) => o.material && courber(o.material));
    g.add(tete);
    const phase = e.alea * Math.PI * 2;
    g.userData.animer = (t) => {
      tete.rotation.z = Math.sin(t * 0.35 + phase) * 0.45;
      tete.rotation.x = Math.cos(t * 0.27 + phase) * 0.3;
    };
    g.userData.rayon = 1.6;
    return g;
  },
  bobines({ mat }, e) {
    const g = new THREE.Group();
    const r = 3 + e.alea * 1.5;
    const roue = new THREE.Group();
    const alu = mat('#b7bcc6', { metal: 0.95, rugosite: 0.25 });
    for (const z of [-0.5, 0.5]) {
      roue.add(maille(new THREE.TorusGeometry(r, 0.18, 10, 48), alu, 0, 0, z));
      for (let i = 0; i < 6; i++) roue.add(maille(boite(0.35, r * 2, 0.12), alu, 0, 0, z, 0, 0, (i / 6) * Math.PI));
    }
    roue.add(maille(cyl(0.6, 0.6, 1.2, 20), alu, 0, 0, 0, Math.PI / 2));
    roue.add(maille(cyl(r * 0.7, r * 0.7, 0.9, 40), mat('#2a1a12', { rugosite: 0.5 }), 0, 0, 0, Math.PI / 2));
    roue.position.y = r + 0.2;
    g.add(roue);
    g.add(maille(boite(1.2, 0.4, 2.2), mat('#22222a'), 0, 0.2, 0));
    g.userData.animer = (t) => {
      roue.rotation.z = -t * 0.3 * (e.alea2 + 0.5);
    };
    g.userData.rayon = 1.6;
    return g;
  },
  fauteuils({ mat }) {
    const g = new THREE.Group();
    const velours = mat('#9b1b30', { rugosite: 0.95 });
    const bois = mat('#3a2418', { rugosite: 0.6 });
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 1.5;
      g.add(maille(boite(1.3, 0.5, 1.2), velours, x, 0.75, 0));
      g.add(maille(boite(1.3, 1.6, 0.3), velours, x, 1.3, -0.55, -0.12));
      g.add(maille(boite(0.15, 1, 1.2), bois, x - 0.72, 0.5, 0));
    }
    g.add(maille(boite(0.15, 1, 1.2), bois, 3 + 0.72, 0.5, 0));
    return g;
  },

  // Musique
  enceintes({ mat, biome }, e) {
    const g = new THREE.Group();
    const h = 4 + e.alea * 3;
    g.add(maille(boite(2.6, h, 2), mat('#16121e', { rugosite: 0.8 }), 0, h / 2));
    const membranes = [];
    const nb = h > 5.5 ? 3 : 2;
    for (let i = 0; i < nb; i++) {
      const y = h - 1.2 - i * ((h - 1.4) / nb);
      const r = i === nb - 1 ? 1 : 0.65;
      g.add(maille(new THREE.TorusGeometry(r, 0.08, 8, 32), mat(biome.accent, { emissif: biome.accent, intensite: 1.6 }), 0, y, 1.02));
      const membrane = maille(new THREE.ConeGeometry(r * 0.95, 0.5, 24, 1, true), mat('#2b2535', { rugosite: 0.6, double: true }), 0, y, 0.85, -Math.PI / 2);
      membranes.push(membrane);
      g.add(membrane);
    }
    const phase = e.alea2;
    g.userData.animer = (t) => {
      const battement = Math.pow(Math.max(0, Math.sin((t + phase) * Math.PI * 2 * 1.05)), 8);
      for (const m of membranes) m.position.z = 0.85 + battement * 0.22;
    };
    return g;
  },
  egaliseurs({ mat, biome }, e) {
    const g = new THREE.Group();
    const barres = [];
    const [c1, c2] = [new THREE.Color(biome.sol.couleurs[2]), new THREE.Color(biome.sol.couleurs[3])];
    for (let i = 0; i < 12; i++) {
      const c = c1.clone().lerp(c2, i / 11).getStyle();
      const b = maille(boite(0.8, 1, 0.8), mat(c, { emissif: c, intensite: 1.4 }), (i - 5.5) * 1.05, 0.5);
      b.geometry.translate(0, 0.5, 0);
      b.position.y = 0;
      barres.push(b);
      g.add(b);
    }
    const phase = e.alea * 10;
    g.userData.animer = (t) => {
      barres.forEach((b, i) => {
        const v = 0.5 + 0.5 * Math.sin(t * 3.1 + i * 0.7 + phase) * Math.sin(t * 1.3 + i * 0.31);
        b.scale.y = 0.6 + v * (4 + 3 * Math.sin(i * 0.5 + phase));
      });
    };
    g.userData.rayon = 6.5;
    return g;
  },
  diapasons({ mat, biome }) {
    const g = new THREE.Group();
    const acier = mat('#d7dbe4', { metal: 1, rugosite: 0.12 });
    g.add(maille(cyl(0.3, 0.4, 3, 16), acier, 0, 1.5));
    g.add(maille(new THREE.TorusGeometry(1.1, 0.3, 12, 24, Math.PI), acier, 0, 4.1, 0, 0, 0, Math.PI));
    const dents = [];
    for (const x of [-1.1, 1.1]) {
      const d = maille(cyl(0.3, 0.3, 6, 16), acier, x, 7.1);
      dents.push(d);
      g.add(d);
    }
    const ondes = maille(new THREE.TorusGeometry(2.4, 0.05, 6, 48), courber(new THREE.MeshBasicMaterial({ color: biome.accent, transparent: true, opacity: 0.6, depthWrite: false })), 0, 8.5, 0, Math.PI / 2);
    ondes.userData.sansContour = true;
    ondes.userData.sansOmbre = true;
    g.add(ondes);
    g.userData.animer = (t) => {
      const v = Math.sin(t * 40) * 0.04;
      dents[0].position.x = -1.1 - v;
      dents[1].position.x = 1.1 + v;
      const c = (t * 0.6) % 1;
      ondes.scale.setScalar(0.4 + c * 2.2);
      ondes.material.opacity = 0.7 * (1 - c);
    };
    return g;
  },

  // Littérature
  livres({ mat }, e) {
    const g = new THREE.Group();
    const couvertures = ['#7a1f2b', '#1f3d6b', '#2f5d3a', '#8a5a1f', '#4a2a5a', '#1b1b1b', '#b23a2a'];
    const papier = mat('#f3e7c9', { rugosite: 0.95 });
    const nb = 3 + Math.floor(e.alea * 6);
    let y = 0;
    for (let i = 0; i < nb; i++) {
      const l = 3.4 - i * 0.12 + Math.sin(i * 3.1) * 0.3;
      const p = 2.4 - i * 0.08;
      const ep = 0.5 + ((i * 7 + nb) % 4) * 0.15;
      const livre = new THREE.Group();
      livre.add(maille(boite(l, ep, p), mat(couvertures[(i + Math.floor(e.alea2 * 7)) % couvertures.length], { rugosite: 0.6 })));
      livre.add(maille(boite(l - 0.1, ep - 0.12, p + 0.02), papier, 0.08, 0, 0));
      livre.position.y = y + ep / 2;
      livre.rotation.y = Math.sin(i * 2.3 + e.alea3 * 6) * 0.35;
      g.add(livre);
      y += ep;
    }
    if (e.alea3 > 0.6) {
      // Livre ouvert posé au sommet de la pile.
      const ouvert = new THREE.Group();
      ouvert.add(maille(boite(1.6, 0.08, 2.2), papier, -0.82, 0, 0, 0, 0, 0.12));
      ouvert.add(maille(boite(1.6, 0.08, 2.2), papier, 0.82, 0, 0, 0, 0, -0.12));
      ouvert.position.y = y + 0.15;
      g.add(ouvert);
    }
    return g;
  },
  plumes({ mat }, e) {
    const g = new THREE.Group();
    const h = 7 + e.alea * 4;
    const barbe = maille(sphere(1, 16, 12), mat(choisir(['#f7f2e8', '#3a3a52', '#f0e2c0'], e.alea2), { rugosite: 0.9 }), 0, h * 0.62, 0);
    barbe.scale.set(1.1, h * 0.38, 0.12);
    g.add(barbe);
    g.add(maille(cyl(0.06, 0.12, h, 8), mat('#e8dcc0'), 0, h / 2));
    g.add(maille(new THREE.ConeGeometry(0.14, 0.8, 8), mat('#2a2018', { metal: 0.6 }), 0, -0.3, 0, Math.PI));
    g.rotation.z = 0.35 + e.alea3 * 0.3;
    g.position.y = 0;
    return g;
  },
  encriers({ mat }) {
    const g = new THREE.Group();
    g.add(maille(cyl(2, 2.4, 2.6, 8), mat('#1a2a3a', { rugosite: 0.05, metal: 0.2, transparent: true, opacite: 0.85 }), 0, 1.3));
    g.add(maille(cyl(0.9, 1.6, 0.8, 8), mat('#1a2a3a', { rugosite: 0.05, transparent: true, opacite: 0.85 }), 0, 3));
    g.add(maille(cyl(1.0, 1.0, 0.5, 16), mat('#c9a46a', { metal: 0.9, rugosite: 0.3 }), 0, 3.6));
    const flaque = maille(cyl(1, 1, 0.05, 24), mat('#0d0d1a', { rugosite: 0.05 }), 3, 0.04, 0.6);
    flaque.scale.set(2.6, 1, 1.5);
    flaque.userData.sansOmbre = true;
    g.add(flaque);
    return g;
  },

  // Bande dessinée
  bulles({ cache, alea }, e) {
    cache.bulles ??= ['BOUM !', 'WOW !', '?!', 'Hmm…', 'ZOOM !', 'Bonjour !', '2046 !', 'Ah !'].map((t) => textureBulle(t, alea));
    const p = panneau(choisir(cache.bulles, e.alea), 5, 3.75);
    p.userData.sansContour = true;
    const g = new THREE.Group();
    g.add(p);
    const base = 7 + e.alea2 * 6;
    p.position.y = base;
    const phase = e.alea3 * 10;
    const tourner = faireFace(g);
    g.userData.animer = (t, camera) => {
      p.position.y = base + Math.sin(t * 0.8 + phase) * 0.5;
      tourner(t, camera);
    };
    g.userData.sansCollision = true;
    return g;
  },
  arbresToon({ mat }, e) {
    const g = new THREE.Group();
    const h = 2.5 + e.alea * 2.5;
    g.add(maille(cyl(0.3, 0.45, h, 8), mat('#8b5a2b'), 0, h / 2));
    const feuillage = mat(choisir(['#4caf50', '#7bd389', '#2e8b57', '#ef6aa0'], e.alea2));
    if (e.alea3 < 0.5) g.add(maille(sphere(1.8 + e.alea * 0.8, 16, 12), feuillage, 0, h + 1.3));
    else {
      g.add(maille(new THREE.ConeGeometry(2, 3, 12), feuillage, 0, h + 1));
      g.add(maille(new THREE.ConeGeometry(1.5, 2.4, 12), feuillage, 0, h + 2.6));
    }
    return g;
  },
  rochersToon({ mat }, e) {
    const m = maille(new THREE.DodecahedronGeometry(1.2 + e.alea * 1.4, 0), mat(choisir(['#b0a8a0', '#9a8f86', '#c9bfb4'], e.alea2)), 0, 0.6, 0, e.alea * 3, e.alea2 * 3, 0);
    m.scale.y = 0.7;
    return m;
  },

  // Jeu vidéo
  arbresVoxel({ mat }, e) {
    const g = new THREE.Group();
    const h = 3 + Math.floor(e.alea * 3);
    const tronc = mat('#8b5a2b', { rugosite: 0.9 });
    const feuilles = mat(choisir(['#3f8f2f', '#5cc542', '#2f7a2a'], e.alea2), { rugosite: 0.9 });
    const cube = boite(1, 1, 1);
    for (let y = 0; y < h; y++) g.add(maille(cube, tronc, 0, y + 0.5, 0));
    for (let x = -1; x <= 1; x++)
      for (let z = -1; z <= 1; z++)
        for (let y = 0; y < 3; y++) {
          if (y === 2 && Math.abs(x) + Math.abs(z) > 1) continue;
          if (y === 0 && Math.abs(x) + Math.abs(z) === 2 && (x + z + h) % 3 === 0) continue;
          g.add(maille(cube, feuilles, x, h + y + 0.5, z));
        }
    return g;
  },
  pieces({ mat }, e) {
    const g = new THREE.Group();
    const piece = maille(cyl(0.7, 0.7, 0.16, 20), mat('#ffd23a', { metal: 0.8, rugosite: 0.25, emissif: '#ffb000', intensite: 0.5 }), 0, 0, 0, Math.PI / 2);
    piece.add(maille(boite(0.18, 0.2, 0.7), mat('#fff1a0', { emissif: '#ffe14d', intensite: 0.6 }), 0, 0.02, 0));
    const pivot = new THREE.Group();
    pivot.add(piece);
    const base = 1.6 + e.alea * 2;
    pivot.position.y = base;
    g.add(pivot);
    const phase = e.alea2 * 10;
    g.userData.animer = (t) => {
      pivot.rotation.y = t * 2.4 + phase;
      pivot.position.y = base + Math.sin(t * 2 + phase) * 0.25;
    };
    g.userData.sansCollision = true;
    return g;
  },
  cristauxCubes({ mat }, e) {
    const g = new THREE.Group();
    const c = choisir(['#45e0ff', '#ff5ad8', '#9dff5a'], e.alea);
    const bloc = maille(boite(1.6, 1.6, 1.6), mat(c, { emissif: c, intensite: 0.9, rugosite: 0.2 }), 0, 2.2, 0, Math.PI / 4, 0, Math.PI / 4);
    g.add(bloc);
    g.add(maille(boite(2.4, 0.6, 2.4), mat('#7a7a7a', { rugosite: 0.9 }), 0, 0.3));
    g.userData.animer = (t) => {
      bloc.rotation.y = t * 0.8;
      bloc.position.y = 2.4 + Math.sin(t * 1.6 + e.alea2 * 6) * 0.25;
    };
    return g;
  },
  nuagesPixel({ mat }, e) {
    const g = new THREE.Group();
    const blanc = mat('#ffffff', { rugosite: 1 });
    const n = 3 + Math.floor(e.alea * 4);
    for (let i = 0; i < n; i++) g.add(maille(boite(4 + ((i * 5) % 3) * 2, 2, 4), blanc, i * 3 - n * 1.5, (i % 2) * 1, ((i * 7) % 3) * 1.5));
    g.position.y = 22 + e.alea2 * 10;
    g.userData.sansCollision = true;
    g.userData.sansOmbreCalc = true;
    return g;
  },

  // Art numérique
  cristaux({ mat, biome }, e) {
    const g = new THREE.Group();
    const c = choisir(biome.sol.couleurs.slice(2), e.alea);
    const h = 2.5 + e.alea2 * 4;
    const cristal = maille(new THREE.OctahedronGeometry(1, 0), mat(c, { emissif: c, intensite: 1.2, rugosite: 0.1, transparent: true, opacite: 0.85 }));
    cristal.scale.set(0.9, h, 0.9);
    const base = h + 1;
    cristal.position.y = base;
    g.add(cristal);
    const phase = e.alea3 * 10;
    g.userData.animer = (t) => {
      cristal.rotation.y = t * 0.5 + phase;
      cristal.position.y = base + Math.sin(t + phase) * 0.4;
    };
    g.userData.rayon = 1.2;
    return g;
  },
  cubesFilaires({ biome }, e) {
    const g = new THREE.Group();
    const c = choisir(biome.sol.couleurs.slice(2), e.alea);
    const taille = 2 + e.alea2 * 3;
    const lignes = new THREE.LineSegments(new THREE.EdgesGeometry(boite(taille, taille, taille)), courber(new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.9 })));
    const interieur = new THREE.LineSegments(new THREE.EdgesGeometry(boite(taille * 0.5, taille * 0.5, taille * 0.5)), lignes.material);
    lignes.add(interieur);
    const base = taille + 1.5 + e.alea3 * 3;
    lignes.position.y = base;
    g.add(lignes);
    g.userData.animer = (t) => {
      lignes.rotation.set(t * 0.3, t * 0.45 + e.alea * 6, 0);
      interieur.rotation.set(-t * 0.9, 0, t * 0.7);
      lignes.position.y = base + Math.sin(t * 0.7 + e.alea * 6) * 0.6;
    };
    g.userData.sansCollision = true;
    return g;
  },
  fluxDonnees({ mat, biome }, e) {
    const g = new THREE.Group();
    const c = choisir(biome.sol.couleurs.slice(2), e.alea);
    const h = 16 + e.alea2 * 14;
    const colonne = maille(cyl(0.25, 0.25, h, 8, true), courber(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false })), 0, h / 2);
    colonne.userData.sansContour = true;
    g.add(colonne);
    const paquets = [];
    const matPaquet = mat(c, { emissif: c, intensite: 2.5 });
    const geo = boite(0.35, 0.8, 0.35);
    for (let i = 0; i < 6; i++) {
      const p = maille(geo, matPaquet);
      paquets.push(p);
      g.add(p);
    }
    const phase = e.alea3 * 10;
    g.userData.animer = (t) => {
      paquets.forEach((p, i) => {
        p.position.y = (((t * 4 + i * (h / 6) + phase) % h) + h) % h;
      });
    };
    g.userData.rayon = 0.6;
    return g;
  },

  // Architecture
  echafaudages({ mat }, e) {
    const g = new THREE.Group();
    const acier = mat('#d8a33a', { metal: 0.6, rugosite: 0.4 });
    const planche = mat('#a8794a', { rugosite: 0.9 });
    const etages = 3 + Math.floor(e.alea * 4);
    const tube = cyl(0.07, 0.07, 2.5, 6);
    for (let n = 0; n < etages; n++) {
      const y = n * 2.5;
      for (const x of [-2, 0, 2]) for (const z of [-1, 1]) g.add(maille(tube, acier, x, y + 1.25, z));
      g.add(maille(boite(4.4, 0.12, 2.2), planche, 0, y + 2.5, 0));
      const diag = maille(cyl(0.05, 0.05, 3.2, 6), acier, -1, y + 1.25, 1, 0, 0, n % 2 ? 0.67 : -0.67);
      g.add(diag);
    }
    return g;
  },
  arches({ mat }, e) {
    const g = new THREE.Group();
    const r = 4 + e.alea * 3;
    const beton = mat('#f2f0ea', { rugosite: 0.6 });
    g.add(maille(new THREE.TorusGeometry(r, 0.45, 12, 40, Math.PI), beton, 0, 0, 0));
    g.add(maille(boite(1.3, 0.3, 1.3), mat('#c9d3e0'), -r, 0.15, 0));
    g.add(maille(boite(1.3, 0.3, 1.3), mat('#c9d3e0'), r, 0.15, 0));
    g.userData.rayon = 1.2;
    g.userData.collisions = [
      { x: -r, z: 0, r: 0.9 },
      { x: r, z: 0, r: 0.9 },
    ];
    return g;
  },
  domes({ mat }, e) {
    const g = new THREE.Group();
    const r = 7 + e.alea * 3;
    const geo = new THREE.IcosahedronGeometry(r, 2);
    const vitre = maille(geo, mat('#bfe2ff', { rugosite: 0.05, metal: 0.3, transparent: true, opacite: 0.28, double: true }));
    vitre.userData.sansContour = true;
    vitre.userData.sansOmbre = true;
    g.add(vitre);
    const aretes = new THREE.LineSegments(new THREE.EdgesGeometry(geo), courber(new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })));
    g.add(aretes);
    g.add(maille(cyl(r * 1.02, r * 1.02, 0.4, 40), mat('#e8eef7'), 0, 0.2));
    g.position.y = -r * 0.25;
    g.userData.rayon = r * 0.95;
    return g;
  },
  grues({ mat }, e) {
    const g = new THREE.Group();
    const jaune = mat('#f2b632', { metal: 0.5, rugosite: 0.4 });
    const h = 22 + e.alea * 8;
    // Mât en treillis.
    for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) g.add(maille(boite(0.18, h, 0.18), jaune, x, h / 2, z));
    for (let y = 1.5; y < h; y += 1.5) {
      g.add(maille(boite(1.6, 0.1, 0.1), jaune, 0, y, 0.7, 0, 0, 0.6));
      g.add(maille(boite(1.6, 0.1, 0.1), jaune, 0, y, -0.7, 0, 0, -0.6));
    }
    const fleche = new THREE.Group();
    fleche.position.y = h;
    fleche.add(maille(boite(22, 0.7, 0.7), jaune, 6, 0.4, 0));
    fleche.add(maille(boite(2.4, 1.8, 1.8), mat('#5a5f6a'), -4.5, -0.3, 0));
    fleche.add(maille(boite(1.6, 1.4, 1.4), mat('#e8eef7', { rugosite: 0.3 }), 0, -0.8, 0));
    fleche.add(maille(cyl(0.03, 0.03, 10, 4), mat('#222'), 12, -5, 0));
    fleche.add(maille(boite(1.2, 0.8, 1.2), mat('#ff6b3a'), 12, -10.2, 0));
    g.add(fleche);
    const phase = e.alea2 * 6;
    g.userData.animer = (t) => {
      fleche.rotation.y = Math.sin(t * 0.08 + phase) * 1.4 + phase;
    };
    g.userData.rayon = 1.2;
    return g;
  },

  // Spectacle vivant
  rideaux({ mat, biome }, e) {
    const g = new THREE.Group();
    const l = 12 + e.alea * 6;
    const velours = mat('#8e1b2b', { rugosite: 0.95, double: true });
    for (const cote of [-1, 1]) {
      const pan = maille(plier(new THREE.PlaneGeometry(l / 2, 12, 48, 4), 0.35, 3.2), velours, (cote * l) / 4, 6, 0);
      g.add(pan);
    }
    g.add(maille(plier(new THREE.PlaneGeometry(l + 1, 2.2, 60, 2), 0.25, 2.5), mat('#6e1424', { rugosite: 0.9, double: true }), 0, 12.4, 0.3));
    g.add(maille(boite(l + 1.4, 0.35, 0.35), mat(biome.accent, { metal: 0.9, rugosite: 0.3 }), 0, 13.6, 0.2));
    for (const cote of [-1, 1]) g.add(maille(cyl(0.08, 0.08, 3, 6), mat(biome.accent, { metal: 0.9 }), cote * (l / 2 - 0.6), 4.5, 0.5, 0, 0, cote * 0.6));
    g.userData.rayon = l / 2;
    g.userData.collisions = [-1, -0.5, 0, 0.5, 1].map((u) => ({ x: (u * l) / 2, z: 0, r: l / 8 }));
    return g;
  },
  masques({ cache }, e) {
    cache.masques ??= [textureMasque(false), textureMasque(true)];
    const p = panneau(e.alea < 0.5 ? cache.masques[0] : cache.masques[1], 2.6, 3.25);
    p.userData.sansContour = true;
    const g = new THREE.Group();
    g.add(p);
    const base = 5 + e.alea2 * 5;
    p.position.y = base;
    const phase = e.alea3 * 10;
    const tourner = faireFace(g);
    g.userData.animer = (t, camera) => {
      p.position.y = base + Math.sin(t * 0.6 + phase) * 0.6;
      p.rotation.z = Math.sin(t * 0.4 + phase) * 0.15;
      tourner(t, camera);
    };
    g.userData.sansCollision = true;
    return g;
  },
  poursuites() {
    return null;
  },
};

// Emplacements : les grands décors restent au loin, les immeubles ferment l'horizon.
function optionsPlacement(type, carte) {
  const loin = carte.rayonLointain + 5;
  switch (type) {
    case 'immeubles':
      return { rayonMin: carte.rayonMonde - 2, rayonMax: carte.rayonMonde + 45, marge: 9 };
    case 'colonneSansFin':
    case 'bombes':
    case 'grues':
    case 'domes':
    case 'rideaux':
      return { rayonMin: loin, rayonMax: carte.rayonMonde + 14, marge: 14 };
    case 'projecteurs':
    case 'fluxDonnees':
      return { rayonMin: loin - 3, rayonMax: carte.rayonMonde + 10, marge: 9 };
    case 'flaques':
      return { marge: 2.6 };
    case 'nuagesPixel':
      return { rayonMin: 6, rayonMax: carte.rayonMonde + 30, marge: 14 };
    case 'pieces':
    case 'bulles':
    case 'masques':
      return { rayonMin: 10, rayonMax: carte.rayonLointain + 4, marge: 4 };
    default:
      return { marge: 5 };
  }
}

// Fusionne les maillages immobiles par matériau (et par projection d'ombre).
function fusionner(racine) {
  racine.updateMatrixWorld(true);
  const groupes = new Map();
  const aRetirer = [];
  racine.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const ombre = !o.userData.sansOmbre;
    const cle = `${o.material.uuid}|${ombre}`;
    if (!groupes.has(cle)) groupes.set(cle, { materiau: o.material, ombre, geos: [] });
    const geo = o.geometry.index ? o.geometry.clone() : o.geometry.clone();
    for (const nom of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(nom)) geo.deleteAttribute(nom);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.applyMatrix4(o.matrixWorld);
    groupes.get(cle).geos.push(geo.index ? geo : geo);
    aRetirer.push(o);
  });
  const geometriesSources = new Set(aRetirer.map((o) => o.geometry));
  const resultat = new THREE.Group();
  for (const { materiau, ombre, geos } of groupes.values()) {
    const indexes = geos.filter((g) => g.index);
    const plats = geos.filter((g) => !g.index);
    for (const lot of [indexes, plats]) {
      if (!lot.length) continue;
      const fusion = mergeGeometries(lot, false);
      lot.forEach((g) => g.dispose());
      if (!fusion) continue;
      fusion.computeBoundingSphere();
      const m = new THREE.Mesh(fusion, materiau);
      m.castShadow = ombre;
      m.receiveShadow = true;
      resultat.add(m);
    }
  }
  geometriesSources.forEach((g) => g.dispose());
  // Les lignes (arêtes) ne se fusionnent pas : on les garde telles quelles.
  const lignes = [];
  racine.traverse((o) => {
    if (o.isLine || o.isLineSegments) lignes.push(o);
  });
  for (const l of lignes) {
    l.updateMatrixWorld(true);
    const copie = new THREE.LineSegments(l.geometry, l.material);
    copie.applyMatrix4(l.matrixWorld);
    resultat.add(copie);
  }
  return resultat;
}

const boiteTemp = new THREE.Box3();
const tailleTemp = new THREE.Vector3();

// Construit tous les décors du biome. Renvoie { objet, animes, collisions }.
export function creerDecors({ biome, carte, relief, mat, alea, mobile = false }) {
  const statique = new THREE.Group();
  const animes = [];
  const collisions = [];
  const cache = {};
  const ctx = { mat, biome, alea, cache };
  biome.decors.forEach(({ type, nombre }, k) => {
    const construire = DECORS[type];
    if (!construire || !nombre) return;
    const n = Math.max(1, Math.round(nombre * (mobile && type !== 'immeubles' ? 0.6 : 1)));
    for (const e of emplacementsLibres(carte, n, { ...optionsPlacement(type, carte), graine: k * 101 + 7 })) {
      const objet = construire(ctx, e);
      if (!objet) continue;
      if (biome.toon) contourner(objet, 0.08);
      objet.traverse((o) => {
        if (o.material) for (const m of [].concat(o.material)) courber(m);
      });
      // Hauteur du sol : la plus basse sous l'emprise, pour ne pas laisser flotter les bords.
      const y0 = Math.min(relief(e.x, e.z), relief(e.x + 1, e.z), relief(e.x - 1, e.z), relief(e.x, e.z + 1), relief(e.x, e.z - 1));
      objet.position.x = e.x;
      objet.position.z = e.z;
      objet.position.y += y0 - 0.05;
      objet.rotation.y = e.alea * Math.PI * 2 + e.alea3;
      if (!objet.userData.sansCollision) {
        if (objet.userData.collisions) {
          objet.updateMatrixWorld(true);
          for (const c of objet.userData.collisions) {
            const p = new THREE.Vector3(c.x, 0, c.z).applyMatrix4(objet.matrixWorld);
            collisions.push({ x: p.x, z: p.z, r: c.r });
          }
        } else {
          let r = objet.userData.rayon;
          if (r === undefined) {
            boiteTemp.setFromObject(objet);
            boiteTemp.getSize(tailleTemp);
            r = boiteTemp.min.y - y0 > 2.2 ? 0 : Math.max(tailleTemp.x, tailleTemp.z) * 0.42;
          }
          if (r > 0) collisions.push({ x: e.x, z: e.z, r });
        }
      }
      if (objet.userData.animer) animes.push(objet);
      else statique.add(objet);
    }
  });
  const objet = new THREE.Group();
  objet.name = 'Decors';
  objet.add(fusionner(statique));
  for (const a of animes) {
    a.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = !o.userData.sansOmbre && !(o.material.transparent && o.material.blending === THREE.AdditiveBlending);
        o.receiveShadow = true;
      }
    });
    objet.add(a);
  }
  return {
    objet,
    collisions,
    animer(t, camera) {
      for (const a of animes) a.userData.animer(t, camera);
    },
  };
}

// --- Astre du ciel ---
function dessinerAstre(type, couleur, ctx, t = 0) {
  const S = 512;
  const c = S / 2;
  ctx.clearRect(0, 0, S, S);
  const halo = (r0, r1, alpha) => {
    const g = ctx.createRadialGradient(c, c, r0, c, c, r1);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  };
  ctx.save();
  switch (type) {
    case 'tourbillon': {
      halo(60, 250, 0.35);
      ctx.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        ctx.strokeStyle = k % 2 ? couleur : '#fff8d0';
        ctx.lineWidth = 16 - k;
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 5; a += 0.08) {
          const r = 8 + a * 11 + k * 6;
          ctx.lineTo(c + Math.cos(a + k * 0.9) * r, c + Math.sin(a + k * 0.9) * r);
        }
        ctx.stroke();
      }
      break;
    }
    case 'soleil':
    case 'soleilToon': {
      if (type === 'soleil') {
        halo(70, 250, 0.55);
        ctx.fillStyle = couleur;
        ctx.beginPath();
        ctx.arc(c, c, 90, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.translate(c, c);
        ctx.fillStyle = couleur;
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 10;
        for (let i = 0; i < 12; i++) {
          ctx.rotate(Math.PI / 6);
          ctx.beginPath();
          ctx.moveTo(-26, 120);
          ctx.lineTo(0, 220);
          ctx.lineTo(26, 120);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 115, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(-38, -20, 12, 0, Math.PI * 2);
        ctx.arc(38, -20, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.lineWidth = 9;
        ctx.arc(0, 10, 50, 0.2 * Math.PI, 0.8 * Math.PI);
        ctx.stroke();
      }
      break;
    }
    case 'lune':
    case 'croissant':
    case 'luneTheatre': {
      halo(80, 240, 0.25);
      ctx.fillStyle = couleur;
      ctx.beginPath();
      ctx.arc(c, c, 110, 0, Math.PI * 2);
      ctx.fill();
      if (type === 'lune') {
        ctx.fillStyle = 'rgba(120,100,90,0.25)';
        for (const [x, y, r] of [[-30, -20, 26], [40, 30, 18], [10, 55, 12], [-50, 45, 10], [35, -45, 14]]) {
          ctx.beginPath();
          ctx.arc(c + x, c + y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(c + 62, c - 30, 100, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        if (type === 'luneTheatre') {
          // Visage et cordes de décor de théâtre.
          ctx.fillStyle = '#5a3a1a';
          ctx.beginPath();
          ctx.arc(c - 55, c - 10, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#5a3a1a';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(c - 55, c + 30, 22, 0.2 * Math.PI, 0.9 * Math.PI);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(230,210,170,0.8)';
          ctx.lineWidth = 3;
          for (const x of [c - 70, c + 10]) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, c - 80);
            ctx.stroke();
          }
        }
      }
      break;
    }
    case 'diaphragme': {
      halo(100, 250, 0.3);
      const ouverture = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * 0.5));
      ctx.fillStyle = '#2a201a';
      ctx.beginPath();
      ctx.arc(c, c, 170, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = couleur;
      ctx.beginPath();
      ctx.arc(c, c, 150, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(c, c);
      ctx.fillStyle = '#1b1714';
      ctx.strokeStyle = '#4a3a2a';
      ctx.lineWidth = 3;
      for (let i = 0; i < 7; i++) {
        ctx.save();
        ctx.rotate((i / 7) * Math.PI * 2 + ouverture);
        ctx.beginPath();
        ctx.moveTo(150 * ouverture, -150);
        ctx.lineTo(160, -150);
        ctx.lineTo(160, 60);
        ctx.lineTo(150 * ouverture, 40);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'bobine':
    case 'vinyle': {
      halo(100, 250, 0.25);
      ctx.fillStyle = type === 'vinyle' ? '#111018' : couleur;
      ctx.beginPath();
      ctx.arc(c, c, 160, 0, Math.PI * 2);
      ctx.fill();
      if (type === 'vinyle') {
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        for (let r = 70; r < 158; r += 5) {
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(c, c, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(c, c, 120, -0.9, -0.4);
        ctx.stroke();
        ctx.fillStyle = couleur;
        ctx.beginPath();
        ctx.arc(c, c, 56, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(c, c, 7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(c + Math.cos(a) * 95, c + Math.sin(a) * 95, 38, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(c, c, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      break;
    }
    case 'soleilPixel': {
      ctx.imageSmoothingEnabled = false;
      const n = 16;
      const p = S / n;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const d = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5);
          if (d < 5) ctx.fillStyle = couleur;
          else if (d < 6) ctx.fillStyle = '#ffb92e';
          else if (d < 7.6 && (x + y) % 2 === 0) ctx.fillStyle = 'rgba(255,225,77,0.5)';
          else continue;
          ctx.fillRect(x * p, y * p, p, p);
        }
      break;
    }
    case 'anneauGlitch': {
      halo(120, 250, 0.25);
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = ['#00f0ff', '#ff2bd6', '#ffffff'][k];
        ctx.globalAlpha = k === 2 ? 0.9 : 0.6;
        ctx.lineWidth = k === 2 ? 10 : 14;
        ctx.beginPath();
        ctx.arc(c + (k - 1) * 6, c, 140, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Tranches décalées.
      for (let i = 0; i < 5; i++) {
        const y = ((Math.sin(t * 3 + i * 1.7) + 1) / 2) * S;
        const decal = Math.sin(t * 11 + i) * 26;
        const tranche = ctx.getImageData(0, y, S, 8);
        ctx.putImageData(tranche, decal, y);
      }
      break;
    }
    case 'compas': {
      halo(80, 250, 0.35);
      ctx.strokeStyle = couleur;
      ctx.fillStyle = couleur;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(c, c, 110, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(c, c, 90, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      for (const a of [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]) {
        ctx.beginPath();
        ctx.moveTo(c - Math.cos(a) * 200, c - Math.sin(a) * 200);
        ctx.lineTo(c + Math.cos(a) * 200, c + Math.sin(a) * 200);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(c, c, 160, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }
    default:
      halo(60, 250, 0.5);
  }
  ctx.restore();
}

const ASTRES_ANIMES = new Set(['diaphragme', 'anneauGlitch']);
const ASTRES_TOURNANTS = { vinyle: 0.5, bobine: 0.25, soleilToon: 0.08, tourbillon: -0.05, compas: 0.04 };

export function creerAstre(biome) {
  const { type, couleur, taille, hauteur } = biome.astre;
  const [c, ctx] = canvas(512, 512);
  dessinerAstre(type, couleur, ctx, 0);
  const tex = texture(c, { pixel: type === 'soleilPixel' });
  const materiau = new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: false, toneMapped: false });
  const sprite = new THREE.Sprite(materiau);
  sprite.scale.setScalar(taille * 1.6);
  sprite.renderOrder = -9;
  // Direction : devant le point de départ (vers +Z), légèrement décalée, à la hauteur voulue.
  const elevation = hauteur * (Math.PI / 2) * 0.75;
  const direction = new THREE.Vector3(0.42 * Math.cos(elevation), Math.sin(elevation), 0.9 * Math.cos(elevation)).normalize();
  sprite.position.copy(direction).multiplyScalar(620);
  let dernier = 0;
  return {
    objet: sprite,
    direction,
    animer(t) {
      const vitesse = ASTRES_TOURNANTS[type];
      if (vitesse) materiau.rotation = t * vitesse;
      if (ASTRES_ANIMES.has(type) && t - dernier > 0.1) {
        dernier = t;
        dessinerAstre(type, couleur, ctx, t);
        tex.needsUpdate = true;
      }
    },
  };
}
