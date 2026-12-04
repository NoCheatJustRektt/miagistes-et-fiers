// Présentoirs des œuvres, un style par biome. Chaque présentoir regarde vers +Z local.
// Client uniquement.
import * as THREE from 'three';
import { couleurAnnee } from '@/lib/couleurs';
import { courber } from './materiaux';
import { creerPlatine } from './platine';
import { creerSculpture } from './sculptures';
import { MEDIAS } from './medias';
import { creerMaquette } from './architecture';
import { creerSpectacle } from './spectacle';

const L_TOILE = 640;
const H_TOILE = 400;

function decouper(ctx, texte, largeurMax) {
  const lignes = [];
  let ligne = '';
  for (const mot of texte.split(' ')) {
    const essai = ligne ? `${ligne} ${mot}` : mot;
    if (ctx.measureText(essai).width > largeurMax && ligne) {
      lignes.push(ligne);
      ligne = mot;
    } else ligne = essai;
  }
  if (ligne) lignes.push(ligne);
  return lignes;
}

// Les teintes des extrémités (bleu foncé, rouge) manquent de contraste sur le fond sombre des toiles.
const anneeLisible = (annee) => new THREE.Color(couleurAnnee(annee)).lerp(new THREE.Color(0xffffff), 0.4).getStyle();

// Toile d'une œuvre : année en gros (toujours en texte), titre, auteur, bandeau couleur de l'année.
function dessinerToile(ctx, oeuvre, image, fond) {
  ctx.fillStyle = fond;
  ctx.fillRect(0, 0, L_TOILE, H_TOILE);
  if (image) {
    const ratio = Math.max(L_TOILE / image.width, H_TOILE / image.height);
    ctx.drawImage(image, (L_TOILE - image.width * ratio) / 2, (H_TOILE - image.height * ratio) / 2, image.width * ratio, image.height * ratio);
    ctx.fillStyle = 'rgba(5, 6, 13, 0.72)';
    ctx.fillRect(0, 0, L_TOILE, H_TOILE);
  }
  ctx.fillStyle = couleurAnnee(oeuvre.annee);
  ctx.fillRect(0, 0, 18, H_TOILE);
  ctx.fillStyle = anneeLisible(oeuvre.annee);
  ctx.font = '700 120px system-ui, sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(String(oeuvre.annee), 48, 140);
  ctx.fillStyle = '#f2f2f2';
  ctx.font = '600 38px system-ui, sans-serif';
  decouper(ctx, oeuvre.titre, L_TOILE - 90)
    .slice(0, 3)
    .forEach((l, i) => ctx.fillText(l, 48, 210 + i * 46));
  ctx.fillStyle = '#b9bfdc';
  ctx.font = '28px system-ui, sans-serif';
  if (oeuvre.auteur) ctx.fillText(decouper(ctx, oeuvre.auteur, L_TOILE - 90)[0], 48, H_TOILE - 30);
}

function textureToile(oeuvre, fond = '#0b0d1f') {
  const canvas = document.createElement('canvas');
  canvas.width = L_TOILE;
  canvas.height = H_TOILE;
  const ctx = canvas.getContext('2d');
  dessinerToile(ctx, oeuvre, null, fond);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (oeuvre.image) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      dessinerToile(ctx, oeuvre, img, fond);
      texture.needsUpdate = true;
    };
    img.src = oeuvre.image;
  }
  return texture;
}

const boite = (mat, l, h, p, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), mat);
  m.position.set(x, y, z);
  return m;
};
const cylindre = (mat, r1, r2, h, x = 0, y = 0, z = 0, seg = 16) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.position.set(x, y, z);
  return m;
};

// Plan portant la toile de l'œuvre. Basique (non éclairé) : lisible de jour comme de nuit.
function creerToile(oeuvre, largeur, { lumineuse = false, fond } = {}) {
  const mat = courber(
    new THREE.MeshBasicMaterial({
      map: textureToile(oeuvre, fond),
      toneMapped: false,
      transparent: lumineuse,
      opacity: lumineuse ? 0.92 : 1,
      side: THREE.DoubleSide,
    }),
  );
  const toile = new THREE.Mesh(new THREE.PlaneGeometry(largeur, largeur / 1.6), mat);
  toile.name = 'Toile';
  toile.userData.sansContour = true;
  return toile;
}

function cone(couleur, hauteur, rayon, opacite = 0.16) {
  const geo = new THREE.ConeGeometry(rayon, hauteur, 32, 1, true);
  geo.translate(0, -hauteur / 2, 0);
  const m = new THREE.Mesh(
    geo,
    courber(
      new THREE.MeshBasicMaterial({
        color: couleur,
        transparent: true,
        opacity: opacite,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    ),
  );
  m.userData.sansContour = true;
  m.castShadow = false;
  return m;
}

function texteCanvas(lignes, { largeur = 512, hauteur = 256, fond = '#fff', encre = '#111', bord = '#111', police = '800 72px "Comic Sans MS", system-ui', forme = 'bulle' } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = largeur;
  canvas.height = hauteur;
  const ctx = canvas.getContext('2d');
  if (forme === 'bulle') {
    ctx.fillStyle = fond;
    ctx.strokeStyle = bord;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(largeur / 2, hauteur * 0.42, largeur * 0.44, hauteur * 0.36, 0, 0, Math.PI * 2);
    ctx.moveTo(largeur * 0.38, hauteur * 0.7);
    ctx.lineTo(largeur * 0.3, hauteur * 0.97);
    ctx.lineTo(largeur * 0.52, hauteur * 0.74);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fond;
    ctx.beginPath();
    ctx.ellipse(largeur / 2, hauteur * 0.42, largeur * 0.42, hauteur * 0.33, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = encre;
  ctx.font = police;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lignes.forEach((l, i) => ctx.fillText(l, largeur / 2, hauteur * 0.42 + (i - (lignes.length - 1) / 2) * 70));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Chaque constructeur : (oeuvre, mat, biome) -> { groupe, toile, animer? }
const CONSTRUCTEURS = {
  chevalet(oeuvre, mat) {
    const g = new THREE.Group();
    const bois = mat('#8a5a34', { rugosite: 0.8 });
    for (const [x, z, rz, rx] of [
      [-0.8, 0.25, 0.12, -0.1],
      [0.8, 0.25, -0.12, -0.1],
      [0, -0.6, 0, 0.28],
    ]) {
      const pied = boite(bois, 0.12, 3.4, 0.12, x, 1.6, z);
      pied.rotation.set(rx, 0, rz);
      g.add(pied);
    }
    g.add(boite(bois, 2.6, 0.12, 0.3, 0, 1.15, 0.32));
    g.add(boite(mat('#f4efe4', { rugosite: 0.9 }), 2.5, 1.6, 0.08, 0, 2.0, 0.28));
    const toile = creerToile(oeuvre, 2.3);
    toile.position.set(0, 2.0, 0.33);
    g.add(toile);
    // Taches de peinture sur le cadre.
    for (const [x, y, c] of [[-1.1, 1.3, '#f25c54'], [1.05, 2.7, '#4ea8de'], [0.6, 1.25, '#f2c14e']]) {
      const tache = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mat(c, { rugosite: 0.3 }));
      tache.scale.set(1.4, 1, 0.4);
      tache.position.set(x, y, 0.34);
      g.add(tache);
    }
    return { groupe: g, toile };
  },

  socle(oeuvre, mat) {
    const g = new THREE.Group();
    const marbre = mat('#f1ece4', { rugosite: 0.25 });
    g.add(boite(marbre, 1.8, 1.0, 1.4, 0, 0.5));
    g.add(boite(mat('#c9a96e', { rugosite: 0.35, metal: 0.6 }), 1.9, 0.12, 1.5, 0, 1.04));
    g.add(boite(marbre, 2.8, 1.9, 0.35, 0, 2.05, -0.1));
    const toile = creerToile(oeuvre, 2.5);
    toile.position.set(0, 2.05, 0.09);
    g.add(toile);
    return { groupe: g, toile };
  },

  mur(oeuvre, mat) {
    const g = new THREE.Group();
    const beton = mat('#6b6b73', { rugosite: 0.95 });
    g.add(boite(beton, 3.6, 3.2, 0.5, 0, 1.6, -0.1));
    const toile = creerToile(oeuvre, 3.0);
    toile.position.set(0, 1.75, 0.16);
    g.add(toile);
    // Coulures de peinture sous l'affiche.
    ['#ff3d9a', '#39e6ff', '#f5d63d'].forEach((c, i) => {
      const coulure = boite(mat(c, { emissif: c, intensite: 0.6 }), 0.08, 0.5 + i * 0.25, 0.02, -1 + i * 0.9, 0.55 - i * 0.12, 0.16);
      g.add(coulure);
    });
    for (const x of [-1.3, 1.4]) {
      const bombe = cylindre(mat(x < 0 ? '#ff3d9a' : '#39e6ff', { rugosite: 0.3, metal: 0.5 }), 0.14, 0.14, 0.5, x, 0.25, 0.6);
      g.add(bombe);
    }
    return { groupe: g, toile };
  },

  polaroid(oeuvre, mat) {
    const g = new THREE.Group();
    g.add(cylindre(mat('#2a2522', { rugosite: 0.4, metal: 0.6 }), 0.06, 0.06, 1.4, 0, 0.7, -0.1));
    const cadre = boite(mat('#f6f3ec', { rugosite: 0.8 }), 2.6, 2.9, 0.06, 0, 2.6, -0.05);
    cadre.rotation.z = 0.04;
    g.add(cadre);
    const toile = creerToile(oeuvre, 2.3, { fond: '#1b1714' });
    toile.position.set(0.02, 2.95, 0.0);
    toile.rotation.z = 0.04;
    g.add(toile);
    // Pince en bois.
    g.add(boite(mat('#c9a46a'), 0.25, 0.4, 0.12, 0, 4.05, 0));
    return { groupe: g, toile };
  },

  ecran(oeuvre, mat) {
    const g = new THREE.Group();
    const noir = mat('#14121c', { rugosite: 0.6 });
    for (const x of [-1.4, 1.4]) g.add(boite(noir, 0.16, 2.2, 0.16, x, 1.1, -0.15));
    g.add(boite(noir, 3.4, 2.3, 0.18, 0, 2.6, -0.2));
    const toile = creerToile(oeuvre, 3.0);
    toile.position.set(0, 2.6, -0.1);
    g.add(toile);
    // Ampoules du fronton, qui clignotent en chenillard.
    const ampoules = [];
    const matsAmpoule = [mat('#ffe9a8', { emissif: '#ffd36a', intensite: 2 }), mat('#ffe9a8', { emissif: '#ffd36a', intensite: 0.3 })];
    const geo = new THREE.SphereGeometry(0.07, 8, 6);
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const per = t * 2 * (3.4 + 2.3);
      let x;
      let y;
      if (per < 3.4) [x, y] = [-1.7 + per, 3.75];
      else if (per < 5.7) [x, y] = [1.7, 3.75 - (per - 3.4)];
      else if (per < 9.1) [x, y] = [1.7 - (per - 5.7), 1.45];
      else [x, y] = [-1.7, 1.45 + (per - 9.1)];
      const a = new THREE.Mesh(geo, matsAmpoule[0]);
      a.position.set(x, y, -0.08);
      a.userData.sansContour = true;
      ampoules.push(a);
      g.add(a);
    }
    return {
      groupe: g,
      toile,
      animer(t) {
        ampoules.forEach((a, i) => {
          a.material = (i + Math.floor(t * 6)) % 3 === 0 ? matsAmpoule[0] : matsAmpoule[1];
        });
      },
    };
  },

  pupitreMusique(oeuvre, mat, biome) {
    const g = new THREE.Group();
    const metal = mat('#1d1430', { rugosite: 0.3, metal: 0.7 });
    g.add(cylindre(metal, 0.05, 0.05, 2.2, 0, 1.1, -0.2));
    for (let i = 0; i < 3; i++) {
      const pied = boite(metal, 0.06, 0.06, 0.9, 0, 0.05, 0);
      pied.rotation.y = (i / 3) * Math.PI * 2;
      pied.position.set(Math.sin(pied.rotation.y) * 0.4, 0.05, -0.2 + Math.cos(pied.rotation.y) * 0.4);
      g.add(pied);
    }
    const toile = creerToile(oeuvre, 2.6);
    toile.position.set(0, 2.7, 0);
    toile.rotation.x = -0.25;
    g.add(toile);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.05, 8, 48), mat(biome.accent, { emissif: biome.accent, intensite: 2 }));
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.05, 0.4);
    g.add(halo);
    return {
      groupe: g,
      toile,
      animer(t) {
        const s = 1 + 0.08 * Math.sin(t * 2 * Math.PI * 1.6);
        halo.scale.set(s, s, 1);
      },
    };
  },

  pupitre(oeuvre, mat) {
    const g = new THREE.Group();
    const bois = mat('#6b4a30', { rugosite: 0.7 });
    g.add(boite(bois, 0.9, 0.2, 0.9, 0, 0.1, -0.2));
    g.add(boite(bois, 0.35, 2.2, 0.35, 0, 1.2, -0.25));
    const plateau = boite(bois, 2.8, 0.12, 1.9, 0, 2.35, 0);
    plateau.rotation.x = 0.45;
    g.add(plateau);
    const pages = boite(mat('#f3e7c9', { rugosite: 0.95 }), 2.6, 0.08, 1.75, 0, 2.43, 0.03);
    pages.rotation.x = 0.45;
    g.add(pages);
    const toile = creerToile(oeuvre, 2.4, { fond: '#2b2018' });
    toile.position.set(0, 2.5, 0.08);
    toile.rotation.x = 0.45 - Math.PI / 2;
    g.add(toile);
    return { groupe: g, toile };
  },

  case(oeuvre, mat) {
    const g = new THREE.Group();
    const noir = mat('#111111', { rugosite: 1 });
    g.add(boite(noir, 0.2, 2.2, 0.2, -1.2, 1.1, -0.2));
    g.add(boite(noir, 0.2, 2.2, 0.2, 1.2, 1.1, -0.2));
    g.add(boite(noir, 3.3, 2.3, 0.2, 0, 3.0, -0.2));
    g.add(boite(mat('#ffffff', { rugosite: 1 }), 3.0, 2.0, 0.05, 0, 3.0, -0.08));
    const toile = creerToile(oeuvre, 2.8);
    toile.position.set(0, 3.0, -0.04);
    g.add(toile);
    const bulle = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texteCanvas([String(oeuvre.annee)], { police: '900 92px "Comic Sans MS", system-ui' }), depthWrite: false }),
    );
    bulle.scale.set(2, 1, 1);
    bulle.position.set(1.4, 4.7, 0);
    bulle.userData.courbeSprite = true;
    g.add(bulle);
    return { groupe: g, toile };
  },

  borne(oeuvre, mat, biome) {
    const g = new THREE.Group();
    const caisse = mat('#2a1f6e', { rugosite: 0.5 });
    g.add(boite(caisse, 1.8, 3.2, 1.2, 0, 1.6, -0.3));
    g.add(boite(mat(biome.accent, { emissif: biome.accent, intensite: 1.2 }), 1.8, 0.45, 1.25, 0, 3.4, -0.3));
    const tableau = boite(mat('#151030'), 1.8, 0.2, 0.7, 0, 1.55, 0.45);
    tableau.rotation.x = -0.3;
    g.add(tableau);
    g.add(cylindre(mat('#111'), 0.04, 0.04, 0.35, -0.4, 1.8, 0.5));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mat('#ef3b3b', { rugosite: 0.3 })));
    g.children.at(-1).position.set(-0.4, 1.98, 0.5);
    ['#ef3b3b', '#ffe14d', '#5cc542'].forEach((c, i) => g.add(cylindre(mat(c, { emissif: c, intensite: 0.4 }), 0.08, 0.08, 0.06, 0.1 + i * 0.25, 1.72, 0.45)));
    const toile = creerToile(oeuvre, 1.6);
    toile.position.set(0, 2.55, 0.32);
    toile.rotation.x = -0.12;
    g.add(toile);
    return { groupe: g, toile };
  },

  hologramme(oeuvre, mat, biome) {
    const g = new THREE.Group();
    g.add(cylindre(mat('#0b1730', { rugosite: 0.3, metal: 0.8 }), 1.1, 1.3, 0.35, 0, 0.17));
    const anneau = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.05, 8, 48), mat(biome.accent, { emissif: biome.accent, intensite: 2.5 }));
    anneau.rotation.x = Math.PI / 2;
    anneau.position.y = 0.36;
    g.add(anneau);
    const faisceau = cone(biome.accent, 2.6, 1.6, 0.1);
    faisceau.rotation.x = Math.PI;
    faisceau.position.y = 0.4;
    g.add(faisceau);
    const toile = creerToile(oeuvre, 2.8, { lumineuse: true, fond: '#03101c' });
    toile.position.set(0, 2.5, 0);
    g.add(toile);
    return {
      groupe: g,
      toile,
      animer(t) {
        toile.position.y = 2.5 + Math.sin(t * 1.3) * 0.12;
        toile.material.opacity = 0.82 + 0.1 * Math.sin(t * 23.0) * (Math.sin(t * 0.7) > 0.92 ? 1 : 0.1);
      },
    };
  },

  tablePlan(oeuvre, mat) {
    const g = new THREE.Group();
    const acier = mat('#c9d3e0', { rugosite: 0.4, metal: 0.7 });
    for (const x of [-1.2, 1.2]) for (const z of [-0.6, 0.4]) g.add(cylindre(acier, 0.05, 0.05, 1.6, x, 0.8, z));
    const plateau = boite(mat('#e8eef7', { rugosite: 0.9 }), 3.0, 0.08, 2.0, 0, 1.9, 0);
    plateau.rotation.x = 0.6;
    g.add(plateau);
    const toile = creerToile(oeuvre, 2.7, { fond: '#0e3a6e' });
    toile.position.set(0, 1.97, 0.04);
    toile.rotation.x = 0.6 - Math.PI / 2;
    g.add(toile);
    // Lampe d'architecte articulée.
    const bras = boite(acier, 0.05, 1.4, 0.05, 1.5, 2.6, -0.4);
    bras.rotation.z = 0.5;
    g.add(bras);
    g.add(cone('#fff2c8', 1.3, 0.6, 0.12));
    g.children.at(-1).position.set(1.15, 3.3, -0.2);
    return { groupe: g, toile };
  },

  scene(oeuvre, mat, biome) {
    const g = new THREE.Group();
    g.add(cylindre(mat('#7a4f2e', { rugosite: 0.7 }), 2.0, 2.1, 0.45, 0, 0.22, 0, 32));
    const rebord = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.07, 8, 48), mat(biome.accent, { rugosite: 0.3, metal: 0.8 }));
    rebord.rotation.x = Math.PI / 2;
    rebord.position.y = 0.45;
    g.add(rebord);
    g.add(boite(mat('#2b0a12'), 0.12, 2.0, 0.12, 0, 1.45, -0.4));
    const toile = creerToile(oeuvre, 2.6);
    toile.position.set(0, 2.6, -0.3);
    g.add(toile);
    const poursuite = cone('#fff1c8', 9, 2.4, 0.09);
    poursuite.position.set(0, 9.4, 0.2);
    g.add(poursuite);
    return { groupe: g, toile };
  },
};

// Cartel de musée : petit pupitre incliné portant l'année (en texte), le titre et l'auteur.
function creerCartel(oeuvre, mat, { x, z, rotY }) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const metal = mat('#2b2b33', { rugosite: 0.4, metal: 0.5 });
  g.add(boite(metal, 0.1, 0.95, 0.1, 0, 0.47, -0.08));
  g.add(boite(metal, 0.5, 0.04, 0.4, 0, 0.02, -0.08));
  const inclinaison = 0.55;
  const plateau = boite(mat('#1d1d24', { rugosite: 0.5 }), 1.45, 0.05, 0.95, 0, 0.98, 0);
  plateau.rotation.x = inclinaison;
  g.add(plateau);
  const toile = creerToile(oeuvre, 1.35);
  toile.position.set(0, 0.98 + Math.cos(inclinaison) * 0.03, Math.sin(inclinaison) * 0.03);
  toile.rotation.x = inclinaison - Math.PI / 2;
  g.add(toile);
  return { groupe: g, toile };
}

// Présentoirs « œuvre en grand » : l'œuvre elle-même, dans son médium, et un cartel sur le côté.
const media = (nom) => (oeuvre, mat, biome, options) => MEDIAS[nom](oeuvre, mat, biome, options);
const EXPOSITIONS = {
  platine: { creer: (oeuvre, mat, biome) => creerPlatine(oeuvre, mat, biome), cartel: { x: 3.3, z: 1.0, rotY: -0.5 } },
  sculpture: { creer: (oeuvre, mat, biome, options) => creerSculpture(oeuvre, mat, options), cartel: { x: 3.0, z: 1.3, rotY: -0.45 } },
  tableau: { creer: media('tableau'), cartel: { x: 3.5, z: 1.5, rotY: -0.5 } },
  fresque: { creer: media('fresque'), cartel: { x: 4.1, z: 1.2, rotY: -0.55 } },
  tirage: { creer: media('tirage'), cartel: { x: 3.4, z: 1.2, rotY: -0.5 } },
  cinema: { creer: media('cinema'), cartel: { x: 4.1, z: 1.0, rotY: -0.55 } },
  livre: { creer: media('livre'), cartel: { x: -2.7, z: 1.3, rotY: 0.5 } },
  planche: { creer: media('planche'), cartel: { x: 3.9, z: 1.0, rotY: -0.55 } },
  arcade: { creer: media('arcade'), cartel: { x: 2.9, z: 1.4, rotY: -0.5 } },
  holo: { creer: media('holo'), cartel: { x: 3.1, z: 1.4, rotY: -0.5 } },
  maquette: { creer: (oeuvre, mat, biome, options) => creerMaquette(oeuvre, mat, biome, options), cartel: { x: 3.5, z: 1.6, rotY: -0.6 } },
  spectacle: { creer: (oeuvre, mat, biome) => creerSpectacle(oeuvre, mat, biome), cartel: { x: 4.4, z: 1.5, rotY: -0.6 } },
};

// Rayon autour du présentoir à garder plat et libre de décors.
export const emprisePresentoir = (biome) => (EXPOSITIONS[biome.presentoir] ? 7 : 3);

export function creerPresentoir(oeuvre, biome, mat, options = {}) {
  let resultat;
  const expo = EXPOSITIONS[biome.presentoir];
  if (expo) {
    const base = expo.creer(oeuvre, mat, biome, options);
    const cartel = creerCartel(oeuvre, mat, expo.cartel);
    base.groupe.add(cartel.groupe);
    resultat = { ...base, toile: cartel.toile, collisions: [...base.collisions, { x: expo.cartel.x, z: expo.cartel.z, r: 0.55 }] };
  } else {
    const construire = CONSTRUCTEURS[biome.presentoir] ?? CONSTRUCTEURS.socle;
    resultat = { collisions: [{ x: 0, z: 0, r: 1.8 }], ...construire(oeuvre, mat, biome) };
  }
  resultat.groupe.traverse((o) => {
    if (o.isMesh && o.name !== 'Toile' && !o.userData.sansOmbre) o.castShadow = true;
  });
  return resultat;
}

export function appliquerPlagePresentoir(presentoir, dedans) {
  const m = presentoir.toile.material;
  m.color.set(dedans ? 0xffffff : 0x4a4a55);
}

export { texteCanvas };
