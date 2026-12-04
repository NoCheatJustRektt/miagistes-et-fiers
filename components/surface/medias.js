// Présentoirs « vivants » des disciplines visuelles : l'œuvre est montrée en grand dans son médium,
// et l'interaction la fait vivre (on la voit peinte, bombée, développée, projetée, lue, feuilletée,
// jouée ou allumée). Les images sont les scènes génératives de lib/scenes.js. Regardent vers +Z local.
// Client uniquement.
import * as THREE from 'three';
import { sceneDe, PHOTO_COULEUR, TEXTES, ONOMATOPEES, alea } from '@/lib/scenes';
import { hacherTexte, sonDe } from '@/lib/evocations';
import { lecteur } from '@/lib/musique';
import { lireTexte, arreterLecture, lectureEnCours, voixDisponible } from '@/lib/voix';
import { courber } from './materiaux';

const W = 640;
const H = 400;
const TAU = Math.PI * 2;
const borne01 = (x) => Math.min(1, Math.max(0, x));
const lisse = (x) => {
  const v = borne01(x);
  return v * v * (3 - 2 * v);
};
// Distance au-delà de laquelle une œuvre animée revient au repos.
const LOIN = 30;
// Distance en deçà de laquelle l'image est redessinée.
const PROCHE = 24;

function toile2d(l, h) {
  const canvas = document.createElement('canvas');
  canvas.width = l;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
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

// Plan d'image (non éclairé : lisible de jour comme de nuit).
function planImage(texture, largeur, hauteur, { transparent = false, opacite = 1, uv } = {}) {
  const geo = new THREE.PlaneGeometry(largeur, hauteur);
  if (uv) {
    const a = geo.attributes.uv;
    for (let i = 0; i < a.count; i++) a.setX(i, uv[0] + a.getX(i) * (uv[1] - uv[0]));
  }
  const m = new THREE.Mesh(
    geo,
    courber(new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, transparent, opacity: opacite, side: THREE.DoubleSide, depthWrite: !transparent })),
  );
  m.userData.sansContour = true;
  m.userData.sansOmbre = true;
  return m;
}

function faisceau(couleur, longueur, rayon, opacite) {
  const geo = new THREE.ConeGeometry(rayon, longueur, 32, 1, true);
  geo.translate(0, -longueur / 2, 0);
  const m = new THREE.Mesh(
    geo,
    courber(new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: opacite, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })),
  );
  m.userData.sansContour = true;
  m.userData.sansOmbre = true;
  return m;
}

// Calques partagés, dessinés une fois.
let calques = null;
function calquesPartages() {
  if (calques) return calques;
  const r = alea(2024);
  // Trame de toile de peintre.
  const tissage = toile2d(W, H);
  tissage.ctx.strokeStyle = 'rgba(80,60,40,0.5)';
  for (let y = 0; y < H; y += 3) {
    tissage.ctx.beginPath();
    tissage.ctx.moveTo(0, y + 0.5);
    tissage.ctx.lineTo(W, y + 0.5);
    tissage.ctx.stroke();
  }
  tissage.ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  for (let x = 0; x < W; x += 3) {
    tissage.ctx.beginPath();
    tissage.ctx.moveTo(x + 0.5, 0);
    tissage.ctx.lineTo(x + 0.5, H);
    tissage.ctx.stroke();
  }
  // Mur de briques et ses joints.
  const briques = toile2d(W, H);
  const joints = toile2d(W, H);
  briques.ctx.fillStyle = '#8b8580';
  briques.ctx.fillRect(0, 0, W, H);
  const hb = 26;
  const lb = 64;
  for (let j = 0; j * hb < H; j++)
    for (let i = -1; i * lb < W; i++) {
      const x = i * lb + (j % 2 ? lb / 2 : 0);
      const v = 120 + r() * 50;
      briques.ctx.fillStyle = `rgb(${v + 30},${v * 0.62},${v * 0.5})`;
      briques.ctx.fillRect(x + 2, j * hb + 2, lb - 4, hb - 4);
      joints.ctx.fillStyle = 'rgba(40,36,34,0.5)';
      joints.ctx.fillRect(x, j * hb, lb, 2);
      joints.ctx.fillRect(x, j * hb, 2, hb);
    }
  // Grain photographique.
  const grain = toile2d(W, H);
  for (let i = 0; i < 9000; i++) {
    grain.ctx.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.18})` : `rgba(255,255,255,${r() * 0.14})`;
    grain.ctx.fillRect(r() * W, r() * H, 1.5, 1.5);
  }
  // Vignettage de projection.
  const vignette = toile2d(W, H);
  const g = vignette.ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.65)');
  vignette.ctx.fillStyle = g;
  vignette.ctx.fillRect(0, 0, W, H);
  // Trame de points de BD.
  const trame = toile2d(W, H);
  trame.ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < H; y += 6)
    for (let x = (y / 6) % 2 ? 3 : 0; x < W; x += 6) {
      trame.ctx.beginPath();
      trame.ctx.arc(x, y, 1.2, 0, TAU);
      trame.ctx.fill();
    }
  calques = { tissage: tissage.canvas, briques: briques.canvas, joints: joints.canvas, grain: grain.canvas, vignette: vignette.canvas, trame: trame.canvas };
  return calques;
}

// Position de repos (sans interaction) des scènes qui gèrent elles-mêmes l'activation.
const REPOS_SCENE = { 'love-is-in-the-bin': 0 };

// Moteur commun : une texture canvas redessinée quand le visiteur est proche ou que l'œuvre joue.
//   cfg.composer(ctx, image, t, u, etat) : compose l'image finale à partir de la scène (image()).
//   cfg.duree : durée de l'animation d'activation (u va de 0 à 1) ; cfg.son : discipline jouée par le lecteur.
function creerVivant(oeuvre, options, cfg) {
  const L = cfg.l ?? W;
  const Hc = cfg.h ?? H;
  const { canvas, ctx } = toile2d(L, Hc);
  const tampon = toile2d(W, H);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (cfg.pixel) {
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
  } else texture.anisotropy = 4;
  const scene = sceneDe(oeuvre);
  const evocation = cfg.son ? sonDe(oeuvre, cfg.son) : null;
  const etat = { actif: false, debut: 0, t: 0, image: 0, sale: true, reduit: false, oeuvre, evocation };

  const imageScene = (t, u) => {
    tampon.ctx.save();
    scene.dessiner(tampon.ctx, W, H, t, scene.gereU ? (etat.actif ? u : (REPOS_SCENE[oeuvre.id] ?? 1)) : 1);
    tampon.ctx.restore();
    return tampon.canvas;
  };
  const dessiner = (t) => {
    const u = etat.actif ? (etat.reduit ? 1 : borne01((t - etat.debut) / (cfg.duree ?? 6))) : (cfg.uRepos ?? 1);
    ctx.save();
    cfg.composer(ctx, (tt = t) => imageScene(tt, u), t, scene.gereU ? 1 : u, etat);
    ctx.restore();
    texture.needsUpdate = true;
    etat.sale = false;
  };
  const desactiver = () => {
    etat.actif = false;
    etat.sale = true;
    cfg.surRepos?.(etat);
  };
  dessiner(0);

  return {
    texture,
    etat,
    libelleAction: cfg.libelleAction,
    annonceActivation: cfg.annonce,
    activer() {
      etat.actif = true;
      etat.debut = etat.t;
      etat.sale = true;
      if (evocation) lecteur().jouer(oeuvre, evocation);
      cfg.surActivation?.(etat);
    },
    estActif: () => etat.actif,
    animer(t, c) {
      etat.t = t;
      etat.reduit = c.reduit;
      if (etat.actif) {
        // Une musique lancée ailleurs, ou le visiteur parti au loin : l'œuvre se rendort.
        if (evocation && lecteur().courant?.id !== oeuvre.id) desactiver();
        else if (!evocation && c.distance > LOIN) desactiver();
        else cfg.surveiller?.(etat, c, desactiver);
      }
      cfg.animer3D?.(t, c, etat);
      if (c.distance > PROCHE && !etat.sale) return;
      etat.image += 1;
      const statique = !etat.actif && cfg.reposStatique;
      if (statique && !etat.sale) return;
      const cadence = (etat.actif ? 1 : (cfg.cadenceRepos ?? 2)) * (options.mobile ? 2 : 1);
      if (!etat.sale && etat.image % cadence) return;
      dessiner(t);
    },
    liberer() {
      texture.dispose();
      cfg.liberer?.(etat);
    },
  };
}

// Traits de pinceau qui couvrent la toile, des plus larges aux plus fins.
function traitsPinceau(graine, n = 90) {
  const r = alea(graine);
  return Array.from({ length: n }, (_, k) => {
    const largeur = k < 30 ? 70 + r() * 20 : k < 60 ? 38 + r() * 14 : 14 + r() * 10;
    const x = r() * W;
    const y = r() * H;
    const a = (r() - 0.5) * 1.2 + (k % 2 ? 0 : Math.PI / 2) * 0.4;
    const l = 140 + r() * 220;
    return [x - (Math.cos(a) * l) / 2, y - (Math.sin(a) * l) / 2, x + (Math.cos(a) * l) / 2, y + (Math.sin(a) * l) / 2, largeur];
  });
}

// Coups de bombe : balayage en zigzag de haut en bas.
function passesBombe(n = 360) {
  const lignes = 9;
  return Array.from({ length: n }, (_, k) => {
    const ligne = Math.floor((k / n) * lignes);
    const f = ((k / n) * lignes) % 1;
    const x = ligne % 2 ? W * (1.05 - f * 1.1) : W * (-0.05 + f * 1.1);
    return [x, (ligne + 0.5) * (H / lignes) + Math.sin(k * 0.9) * 8];
  });
}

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

// --- Peinture : grand chevalet ; l'interaction rejoue la toile coup de pinceau par coup de pinceau ---
function tableau(oeuvre, mat, biome, options) {
  const traits = traitsPinceau(hacherTexte(oeuvre.id));
  const masque = toile2d(W, H);
  const { tissage } = calquesPartages();
  const vivant = creerVivant(oeuvre, options, {
    libelleAction: 'Regarder peindre',
    annonce: oeuvre.id === 'love-is-in-the-bin' ? `Clic : la toile « ${oeuvre.titre} » passe à la broyeuse.` : `La toile « ${oeuvre.titre} » se peint sous vos yeux.`,
    duree: 9,
    composer(ctx, image, t, u) {
      const img = image();
      if (u >= 1) ctx.drawImage(img, 0, 0);
      else {
        ctx.fillStyle = '#f1ebdf';
        ctx.fillRect(0, 0, W, H);
        // Esquisse au fusain sous la peinture.
        ctx.globalAlpha = 0.22;
        ctx.filter = 'grayscale(1) contrast(1.6)';
        ctx.drawImage(img, 0, 0);
        ctx.filter = 'none';
        ctx.globalAlpha = 1;
        const m = masque.ctx;
        m.globalCompositeOperation = 'source-over';
        m.clearRect(0, 0, W, H);
        m.lineCap = 'round';
        m.strokeStyle = '#000';
        const avance = Math.min(1, u / 0.9) * traits.length;
        let pinceau = null;
        for (let k = 0; k < Math.ceil(avance); k++) {
          const [x0, y0, x1, y1, l] = traits[k];
          const f = Math.min(1, avance - k);
          m.lineWidth = l;
          m.beginPath();
          m.moveTo(x0, y0);
          pinceau = [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f];
          m.lineTo(...pinceau);
          m.stroke();
        }
        m.globalCompositeOperation = 'source-in';
        m.drawImage(img, 0, 0);
        ctx.drawImage(masque.canvas, 0, 0);
        if (u > 0.9) {
          ctx.globalAlpha = (u - 0.9) * 10;
          ctx.drawImage(img, 0, 0);
          ctx.globalAlpha = 1;
        } else if (pinceau) {
          ctx.fillStyle = 'rgba(40,30,20,0.85)';
          ctx.beginPath();
          ctx.arc(pinceau[0], pinceau[1], 7, 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 0.1;
      ctx.drawImage(tissage, 0, 0);
      ctx.globalAlpha = 1;
    },
  });
  const g = new THREE.Group();
  const bois = mat('#8a5a34', { rugosite: 0.8 });
  for (const [x, z, rz, rx] of [
    [-1.7, -0.55, 0.1, -0.08],
    [1.7, -0.55, -0.1, -0.08],
    [0, -1.7, 0, 0.3],
  ]) {
    const pied = boite(bois, 0.16, 5.2, 0.16, x, 2.5, z);
    pied.rotation.set(rx, 0, rz);
    g.add(pied);
  }
  g.add(boite(bois, 4.6, 0.16, 0.45, 0, 0.95, -0.15));
  // Châssis et toile.
  g.add(boite(mat('#e9e2d4', { rugosite: 0.9 }), 4.5, 2.85, 0.12, 0, 2.55, -0.36));
  const image = planImage(vivant.texture, 4.3, 2.69);
  image.position.set(0, 2.55, -0.29);
  g.add(image);
  // Palette et pots de pinceaux au pied du chevalet.
  const palette = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 24), mat('#c49a6c', { rugosite: 0.6 }));
  palette.scale.set(1.3, 1, 1);
  palette.position.set(-2.6, 0.75, 0.4);
  g.add(cylindre(bois, 0.08, 0.1, 0.72, -2.6, 0.36, 0.4));
  g.add(palette);
  ['#f25c54', '#f2c14e', '#4ea8de', '#7bd389', '#ffffff', '#2b2b2b'].forEach((c, i) => {
    const a = (i / 6) * Math.PI * 1.4 + 0.3;
    const tache = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat(c, { rugosite: 0.3 }));
    tache.scale.set(1, 0.4, 1);
    tache.position.set(-2.6 + Math.cos(a) * 0.5, 0.79, 0.4 + Math.sin(a) * 0.32);
    g.add(tache);
  });
  const pot = cylindre(mat('#5a6b7a', { rugosite: 0.4, metal: 0.5 }), 0.18, 0.15, 0.4, 2.4, 0.2, 0.5);
  g.add(pot);
  const pinceaux = [];
  for (let i = 0; i < 4; i++) {
    const p = cylindre(mat(['#d4a24c', '#a33', '#2b5', '#36c'][i]), 0.025, 0.02, 0.9, 2.4 + (i - 1.5) * 0.06, 0.75, 0.5);
    p.rotation.z = (i - 1.5) * 0.15;
    pinceaux.push(p);
    g.add(p);
  }
  return {
    ...vivant,
    groupe: g,
    collisions: [
      { x: 0, z: -0.4, r: 2.1 },
      { x: -2.6, z: 0.4, r: 0.6 },
      { x: 2.4, z: 0.5, r: 0.4 },
    ],
  };
}

// --- Street art : pan de mur en briques ; l'interaction rejoue le graffiti à la bombe ---
function fresque(oeuvre, mat, biome, options) {
  const passes = passesBombe();
  const masque = toile2d(W, H);
  const { briques, joints } = calquesPartages();
  let bombe = null;
  const vivant = creerVivant(oeuvre, options, {
    libelleAction: 'Bomber la fresque',
    annonce: `La fresque « ${oeuvre.titre} » est bombée sur le mur.`,
    duree: 8,
    composer(ctx, image, t, u) {
      const img = image();
      ctx.drawImage(briques, 0, 0);
      ctx.globalAlpha = 0.93;
      if (u >= 1) {
        ctx.drawImage(img, 0, 0);
        bombe = null;
      } else {
        const m = masque.ctx;
        m.globalCompositeOperation = 'source-over';
        m.clearRect(0, 0, W, H);
        m.fillStyle = 'rgba(0,0,0,0.55)';
        const n = Math.floor(u * passes.length);
        for (let k = 0; k < n; k++) {
          const [x, y] = passes[k];
          m.beginPath();
          m.arc(x, y, 30, 0, TAU);
          m.arc(x + 7, y - 5, 24, 0, TAU);
          m.fill();
        }
        m.globalCompositeOperation = 'source-in';
        m.drawImage(img, 0, 0);
        ctx.drawImage(masque.canvas, 0, 0);
        ctx.drawImage(masque.canvas, 0, 0);
        bombe = passes[Math.min(n, passes.length - 1)];
        // Nuage de peinture autour de la bombe.
        const r = alea(Math.floor(t * 30));
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        for (let i = 0; i < 40; i++) ctx.fillRect(bombe[0] + (r() - 0.5) * 50, bombe[1] + (r() - 0.5) * 50, 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(joints, 0, 0);
    },
  });
  const g = new THREE.Group();
  const beton = mat('#5e5a58', { rugosite: 0.95 });
  g.add(boite(beton, 6.9, 4.5, 0.6, 0, 2.25, -1.3));
  g.add(boite(beton, 7.2, 0.25, 0.8, 0, 4.6, -1.3));
  const image = planImage(vivant.texture, 6.6, 4.125);
  image.position.set(0, 2.3, -0.99);
  g.add(image);
  // Bombes de peinture et escabeau.
  const bombes = ['#ff3d9a', '#39e6ff', '#f5d63d', '#7bd389'].map((c, i) => {
    const b = cylindre(mat(c, { rugosite: 0.3, metal: 0.5 }), 0.11, 0.11, 0.42, -2.6 + i * 0.3, 0.21, 0.1 + (i % 2) * 0.2);
    g.add(b);
    return b;
  });
  const acier = mat('#9aa3ad', { rugosite: 0.4, metal: 0.7 });
  for (const x of [2.3, 3.0]) {
    const montant = boite(acier, 0.08, 3.0, 0.08, x, 1.45, -0.55);
    montant.rotation.x = -0.16;
    g.add(montant);
  }
  for (let k = 0; k < 5; k++) g.add(boite(acier, 0.7, 0.05, 0.14, 2.65, 0.4 + k * 0.55, -0.6 + k * 0.09));
  // Bombe volante qui suit le geste pendant l'animation.
  const main = cylindre(mat('#ff3d9a', { rugosite: 0.3, metal: 0.5 }), 0.12, 0.12, 0.45, 0, 2, -0.6);
  main.rotation.x = Math.PI / 2;
  main.visible = false;
  g.add(main);
  return {
    ...vivant,
    groupe: g,
    collisions: [-2.6, -1.3, 0, 1.3, 2.6].map((x) => ({ x, z: -1.3, r: 0.85 })).concat([{ x: 2.65, z: -0.4, r: 0.5 }]),
    animer(t, c) {
      vivant.animer(t, c);
      main.visible = Boolean(bombe) && vivant.etat.actif;
      if (main.visible) main.position.set((bombe[0] / W - 0.5) * 6.6, 2.3 + (0.5 - bombe[1] / H) * 4.125, -0.55);
      bombes[0].visible = !main.visible;
    },
  };
}

// --- Photographie : grand tirage suspendu ; l'interaction rejoue le développement en chambre noire ---
function tirage(oeuvre, mat, biome, options) {
  const { grain } = calquesPartages();
  const couleur = PHOTO_COULEUR.has(oeuvre.id);
  const B = 22;
  const vivant = creerVivant(oeuvre, options, {
    libelleAction: 'Développer le tirage',
    annonce: `Le tirage « ${oeuvre.titre} » se révèle dans le bain de développement.`,
    duree: 7,
    cadenceRepos: 4,
    composer(ctx, image, t, u) {
      ctx.fillStyle = '#f7f5ef';
      ctx.fillRect(0, 0, W, H);
      const img = image();
      ctx.globalAlpha = lisse(u * 1.15);
      ctx.filter = couleur ? `contrast(${0.6 + 0.5 * u})` : `grayscale(1) contrast(${0.6 + 0.6 * u})`;
      ctx.drawImage(img, B, B, W - 2 * B, H - 2 * B);
      ctx.filter = 'none';
      ctx.globalAlpha = 0.6;
      ctx.drawImage(grain, B, B, W - 2 * B, H - 2 * B, B, B, W - 2 * B, H - 2 * B);
      ctx.globalAlpha = 1;
      if (u < 1) {
        // Le bain : reflets qui ondulent sur le papier encore mouillé.
        ctx.fillStyle = `rgba(255,255,255,${0.15 * (1 - u)})`;
        for (let k = 0; k < 6; k++) {
          const y = ((t * 40 + k * 70) % (H + 40)) - 20;
          ctx.fillRect(0, y, W, 6);
        }
      }
      ctx.font = '500 12px Georgia, serif';
      ctx.fillStyle = '#8a857a';
      ctx.fillText(`${oeuvre.auteur ?? ''} · ${oeuvre.annee}`, B, H - 7);
    },
  });
  const g = new THREE.Group();
  const metal = mat('#2a2522', { rugosite: 0.4, metal: 0.6 });
  for (const x of [-2.6, 2.6]) {
    g.add(cylindre(metal, 0.07, 0.09, 4.8, x, 2.4, -0.9));
    g.add(boite(metal, 0.5, 0.08, 0.5, x, 0.04, -0.9));
  }
  const fil = boite(mat('#c9c3b8'), 5.2, 0.02, 0.02, 0, 4.45, -0.9);
  g.add(fil);
  const image = planImage(vivant.texture, 4.2, 2.625);
  image.position.set(0, 3.1, -0.88);
  image.rotation.z = 0.015;
  g.add(image);
  for (const x of [-1.6, 1.6]) g.add(boite(mat('#c9a46a'), 0.14, 0.34, 0.1, x, 4.4, -0.86));
  // Table de chambre noire : trois bacs et la lampe inactinique rouge.
  g.add(boite(mat('#3b3633', { rugosite: 0.7 }), 2.6, 0.12, 1.0, -2.7, 0.95, 1.1));
  for (const x of [-3.6, -2.7, -1.8]) g.add(cylindre(metal, 0.05, 0.05, 0.9, x, 0.45, 1.1, 8));
  ['#d9d3c4', '#c8d4cc', '#d4c8c8'].forEach((c, i) => {
    g.add(boite(mat('#f2f2f2', { rugosite: 0.3 }), 0.75, 0.12, 0.6, -3.5 + i * 0.82, 1.07, 1.1));
    g.add(boite(mat(c, { rugosite: 0.05, metal: 0.2 }), 0.65, 0.02, 0.5, -3.5 + i * 0.82, 1.13, 1.1));
  });
  // Matériau propre (hors cache) : la lampe s'intensifie pendant le développement.
  const lampeMat = courber(new THREE.MeshStandardMaterial({ color: '#ff3b2f', emissive: '#ff2a1a', emissiveIntensity: 0.6, roughness: 0.4 }));
  const lampe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), lampeMat);
  lampe.position.set(-2.6, 2.3, -0.7);
  g.add(lampe);
  g.add(cylindre(metal, 0.02, 0.02, 0.4, -2.6, 2.55, -0.7, 6));
  return {
    ...vivant,
    groupe: g,
    collisions: [
      { x: -2.6, z: -0.9, r: 0.4 },
      { x: 2.6, z: -0.9, r: 0.4 },
      { x: -2.7, z: 1.1, r: 1.2 },
    ],
    animer(t, c) {
      vivant.animer(t, c);
      lampeMat.emissiveIntensity = vivant.etat.actif ? 2.5 + 0.4 * Math.sin(t * 9) : 0.6;
    },
    liberer() {
      vivant.liberer();
      lampeMat.dispose();
    },
  };
}

// --- Cinéma : écran en plein air ; l'interaction lance la projection et la musique du film ---
function cinema(oeuvre, mat, biome, options) {
  const { grain, vignette } = calquesPartages();
  const vivant = creerVivant(oeuvre, options, {
    libelleAction: 'Lancer la projection',
    annonce: `Projection de l'évocation de « ${oeuvre.titre} ».`,
    duree: 2.6,
    son: 'Cinéma',
    reposStatique: true,
    composer(ctx, image, t, u, etat) {
      if (!etat.actif) {
        // Carton de titre, en attendant la séance.
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#3a0a10');
        g.addColorStop(1, '#12040a');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        for (let x = 0; x < W; x += 32) ctx.fillRect(x, 0, 14, H);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f6e7c8';
        ctx.font = '600 22px Georgia, serif';
        ctx.fillText('— PROCHAINE SÉANCE —', W / 2, 90);
        ctx.font = '700 44px Georgia, serif';
        decouper(ctx, oeuvre.titre, W - 100)
          .slice(0, 2)
          .forEach((l, i) => ctx.fillText(l, W / 2, 170 + i * 52));
        ctx.font = '500 26px Georgia, serif';
        ctx.fillText(`${oeuvre.auteur ?? ''} · ${oeuvre.annee}`, W / 2, 290);
        ctx.font = '600 18px system-ui, sans-serif';
        ctx.fillStyle = '#ffd36a';
        ctx.fillText('Entrée : lancer la projection', W / 2, 350);
        return;
      }
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      if (u < 1) {
        // Amorce : compte à rebours de pellicule.
        const n = 3 - Math.floor(u * 3);
        const f = (u * 3) % 1;
        ctx.fillStyle = '#d8d2c4';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#9a948a';
        ctx.beginPath();
        ctx.moveTo(W / 2, H / 2);
        ctx.arc(W / 2, H / 2, W, -Math.PI / 2, -Math.PI / 2 + f * TAU);
        ctx.fill();
        ctx.strokeStyle = '#222';
        ctx.lineWidth = 4;
        for (const r of [110, 140]) {
          ctx.beginPath();
          ctx.arc(W / 2, H / 2, r, 0, TAU);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(0, H / 2);
        ctx.lineTo(W, H / 2);
        ctx.moveTo(W / 2, 0);
        ctx.lineTo(W / 2, H);
        ctx.stroke();
        ctx.fillStyle = '#111';
        ctx.font = '700 150px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(Math.max(1, n)), W / 2, H / 2 + 8);
      } else {
        const bande = H * 0.08;
        ctx.drawImage(image(), 0, 0, W, H, 0, bande, W, H - 2 * bande);
        // Scintillement, rayures et vignettage de la pellicule.
        ctx.fillStyle = `rgba(0,0,0,${0.03 + 0.05 * Math.abs(Math.sin(t * 37))})`;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 0.35;
        ctx.drawImage(grain, (t * 977) % 40, (t * 613) % 40, W - 40, H - 40, 0, 0, W, H);
        ctx.globalAlpha = 1;
        if (Math.sin(t * 3.1) > 0.7) {
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect((Math.sin(t * 7.7) * 0.5 + 0.5) * W, 0, 1.5, H);
        }
        ctx.drawImage(vignette, 0, 0);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, W, bande);
        ctx.fillRect(0, H - bande, W, bande);
      }
    },
  });
  const g = new THREE.Group();
  const noir = mat('#14121c', { rugosite: 0.6 });
  for (const x of [-3.3, 3.3]) g.add(boite(noir, 0.22, 5.4, 0.22, x, 2.7, -1.5));
  g.add(boite(noir, 7.0, 4.3, 0.18, 0, 3.3, -1.6));
  const image = planImage(vivant.texture, 6.4, 4.0);
  image.position.set(0, 3.3, -1.5);
  g.add(image);
  // Chenillard d'ampoules autour de l'écran.
  const ampoules = [];
  const matsAmpoule = [mat('#ffe9a8', { emissif: '#ffd36a', intensite: 2 }), mat('#ffe9a8', { emissif: '#ffd36a', intensite: 0.3 })];
  const geo = new THREE.SphereGeometry(0.08, 8, 6);
  for (let i = 0; i < 34; i++) {
    const per = (i / 34) * 2 * (7 + 4.3);
    let x;
    let y;
    if (per < 7) [x, y] = [-3.5 + per, 5.45];
    else if (per < 11.3) [x, y] = [3.5, 5.45 - (per - 7)];
    else if (per < 18.3) [x, y] = [3.5 - (per - 11.3), 1.15];
    else [x, y] = [-3.5, 1.15 + (per - 18.3)];
    const a = new THREE.Mesh(geo, matsAmpoule[0]);
    a.position.set(x, y, -1.45);
    a.userData.sansContour = true;
    ampoules.push(a);
    g.add(a);
  }
  // Projecteur sur pied, sur le côté du public, et son faisceau.
  const projo = new THREE.Group();
  projo.position.set(-3.6, 0, 2.4);
  projo.add(cylindre(noir, 0.05, 0.05, 1.7, 0, 0.85, 0, 8));
  const corps = boite(mat('#2b2b33', { rugosite: 0.4, metal: 0.6 }), 0.5, 0.42, 0.75, 0, 1.9, 0);
  projo.add(corps);
  for (const z of [-0.18, 0.2]) {
    const bobine = cylindre(mat('#5a5a66', { metal: 0.7, rugosite: 0.3 }), 0.28, 0.28, 0.06, 0, 2.4, z, 20);
    bobine.rotation.z = Math.PI / 2;
    projo.add(bobine);
  }
  g.add(projo);
  const origine = new THREE.Vector3(-3.6, 1.95, 2.0);
  const cible = new THREE.Vector3(0, 3.3, -1.45);
  const dir = cible.clone().sub(origine);
  const rayon = faisceau('#fff3d0', dir.length(), 2.6, 0.08);
  rayon.position.copy(origine);
  rayon.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
  rayon.visible = false;
  g.add(rayon);
  corps.rotation.y = Math.atan2(cible.x - projo.position.x, cible.z - projo.position.z);
  const bobines = projo.children.filter((o) => o.geometry?.type === 'CylinderGeometry' && o.position.y > 2);
  return {
    ...vivant,
    groupe: g,
    collisions: [
      { x: -3.3, z: -1.5, r: 0.4 },
      { x: 3.3, z: -1.5, r: 0.4 },
      { x: 0, z: -1.6, r: 1.2 },
      { x: -1.8, z: -1.6, r: 1.0 },
      { x: 1.8, z: -1.6, r: 1.0 },
      { x: -3.6, z: 2.4, r: 0.5 },
    ],
    animer(t, c) {
      vivant.animer(t, c);
      const actif = vivant.etat.actif;
      rayon.visible = actif && !c.reduit;
      rayon.material.opacity = 0.07 + 0.02 * Math.sin(t * 40);
      for (const b of bobines) b.rotation.x = actif ? t * 3 : 0;
      ampoules.forEach((a, i) => {
        a.material = (i + Math.floor(t * (actif ? 8 : 3))) % 3 === 0 ? matsAmpoule[0] : matsAmpoule[1];
      });
    },
  };
}

// --- Littérature : livre ouvert géant ; l'interaction lit le texte à voix haute, mot à mot ---
function livre(oeuvre, mat, biome, options) {
  const L = 1024;
  const HL = 640;
  const texte = TEXTES[oeuvre.id] ?? oeuvre.description ?? oeuvre.titre;
  let progression = null;
  const vivant = creerVivant(oeuvre, options, {
    l: L,
    h: HL,
    libelleAction: 'Lire à voix haute',
    annonce: `Lecture à voix haute de « ${oeuvre.titre} ». Le texte est aussi dans la fiche.`,
    duree: 1,
    cadenceRepos: 6,
    composer(ctx, image, t, u, etat) {
      const papier = ctx.createLinearGradient(0, 0, L, 0);
      papier.addColorStop(0, '#e8dcc0');
      papier.addColorStop(0.47, '#f6eedb');
      papier.addColorStop(0.5, '#cbbd9c');
      papier.addColorStop(0.53, '#f6eedb');
      papier.addColorStop(1, '#e8dcc0');
      ctx.fillStyle = papier;
      ctx.fillRect(0, 0, L, HL);
      // Page de gauche : gravure (la scène, en sépia).
      const m = 46;
      const lp = L / 2 - 2 * m;
      const hp = lp / 1.6;
      ctx.filter = 'sepia(0.85) contrast(1.05)';
      ctx.drawImage(image(), m, 90, lp, hp);
      ctx.filter = 'none';
      ctx.strokeStyle = '#6b5a3c';
      ctx.lineWidth = 2;
      ctx.strokeRect(m - 6, 84, lp + 12, hp + 12);
      ctx.fillStyle = '#4a3b2a';
      ctx.textAlign = 'center';
      ctx.font = 'italic 26px Georgia, serif';
      decouper(ctx, oeuvre.titre, lp)
        .slice(0, 2)
        .forEach((l, i) => ctx.fillText(l, L / 4, 90 + hp + 60 + i * 32));
      ctx.font = '22px Georgia, serif';
      ctx.fillText(`${oeuvre.auteur ?? ''} — ${oeuvre.annee}`, L / 4, HL - 50);
      // Page de droite : le texte, qui s'encre au fil de la lecture.
      ctx.textAlign = 'left';
      const x0 = L / 2 + m;
      if (!etat.actif) {
        ctx.fillStyle = '#4a3b2a';
        ctx.font = '700 40px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText('❦', L * 0.75, 170);
        ctx.font = '26px Georgia, serif';
        decouper(ctx, oeuvre.titre, lp)
          .slice(0, 3)
          .forEach((l, i) => ctx.fillText(l, L * 0.75, 240 + i * 34));
        ctx.font = 'italic 21px Georgia, serif';
        ctx.fillStyle = '#7a6a4a';
        ctx.fillText('Entrée : lecture à voix haute', L * 0.75, HL - 110);
        return;
      }
      let f = 1;
      if (!etat.reduit) {
        const v = progression?.() ?? 0;
        const parTemps = Math.min(0.98, ((t - etat.debut) * 13) / texte.length);
        f = v >= 1 ? 1 : Math.max(v, parTemps);
      }
      const visibles = Math.floor(f * texte.length);
      ctx.font = '25px Georgia, serif';
      const lignes = decouper(ctx, texte, lp);
      let k = 0;
      lignes.forEach((ligne, i) => {
        const y = 110 + i * 37;
        ctx.fillStyle = 'rgba(74,59,42,0.22)';
        ctx.fillText(ligne, x0, y);
        const n = Math.max(0, Math.min(ligne.length, visibles - k));
        if (n > 0) {
          ctx.fillStyle = '#2e2418';
          ctx.fillText(ligne.slice(0, n), x0, y);
        }
        k += ligne.length + 1;
      });
    },
    surActivation() {
      progression = voixDisponible() ? lireTexte(oeuvre.id, texte) : null;
    },
    surveiller(etat, c, desactiver) {
      if (c.distance > 16) desactiver();
    },
    surRepos() {
      if (lectureEnCours(oeuvre.id)) arreterLecture();
      progression = null;
    },
    liberer() {
      if (lectureEnCours(oeuvre.id)) arreterLecture();
    },
  });
  const g = new THREE.Group();
  const bois = mat('#6b4a30', { rugosite: 0.7 });
  g.add(boite(bois, 1.6, 0.3, 1.3, 0, 0.15, -0.4));
  g.add(boite(bois, 0.6, 2.0, 0.6, 0, 1.2, -0.4));
  const inclinaison = 0.5;
  const plateau = new THREE.Group();
  plateau.position.set(0, 2.25, -0.2);
  plateau.rotation.x = -(Math.PI / 2 - inclinaison);
  g.add(plateau);
  plateau.add(boite(mat('#6e1f1f', { rugosite: 0.6 }), 4.8, 3.2, 0.12, 0, 0, -0.08));
  // Deux pages légèrement creusées vers la reliure.
  for (const [cote, uv] of [
    [-1, [0, 0.5]],
    [1, [0.5, 1]],
  ]) {
    const page = planImage(vivant.texture, 2.25, 2.8125, { uv });
    page.position.set(cote * 1.12, 0, 0.06);
    page.rotation.y = -cote * 0.08;
    plateau.add(page);
    const tranche = boite(mat('#efe4c8', { rugosite: 0.95 }), 2.2, 2.75, 0.1, cote * 1.12, 0, 0);
    tranche.rotation.y = -cote * 0.08;
    plateau.add(tranche);
  }
  // Pile de livres et plume.
  ['#2b4c7e', '#7e2b4c', '#2b7e5a', '#c9a23a'].forEach((c, i) => {
    const b = boite(mat(c, { rugosite: 0.7 }), 1.1 - i * 0.08, 0.22, 0.8, 2.7, 0.11 + i * 0.22, 0.6);
    b.rotation.y = i * 0.2;
    g.add(b);
  });
  return {
    ...vivant,
    groupe: g,
    collisions: [
      { x: 0, z: -0.4, r: 1.3 },
      { x: 2.7, z: 0.6, r: 0.6 },
    ],
  };
}

// --- Bande dessinée : planche géante en quatre cases ; l'interaction les fait apparaître une à une ---
function planche(oeuvre, mat, biome, options) {
  const { trame } = calquesPartages();
  const bruits = ONOMATOPEES[oeuvre.id] ?? ['BOUM !', 'TOC', 'WOUF'];
  const legende = TEXTES[oeuvre.id];
  const G = 12;
  const cases = [
    [G, G, W * 0.58 - 1.5 * G, H / 2 - 1.5 * G, [0, 0, 1]],
    [W * 0.58 + G / 2, G, W * 0.42 - 1.5 * G, H / 2 - 1.5 * G, [0.62, 0.3, 2.2]],
    [G, H / 2 + G / 2, W * 0.4 - 1.5 * G, H / 2 - 1.5 * G, [0.3, 0.6, 2.6]],
    [W * 0.4 + G / 2, H / 2 + G / 2, W * 0.6 - 1.5 * G, H / 2 - 1.5 * G, [0.5, 0.5, 1.4]],
  ];
  const vivant = creerVivant(oeuvre, options, {
    libelleAction: 'Feuilleter la planche',
    annonce: `La planche « ${oeuvre.titre} » se dévoile case après case.`,
    duree: 6,
    composer(ctx, image, t, u) {
      ctx.fillStyle = '#fbf8ef';
      ctx.fillRect(0, 0, W, H);
      const img = image();
      cases.forEach(([x, y, l, h, [fx, fy, zoom]], i) => {
        const apparition = lisse((u - i / 4) * 5);
        if (apparition <= 0) return;
        ctx.save();
        ctx.globalAlpha = apparition;
        ctx.beginPath();
        ctx.rect(x, y, l, h);
        ctx.clip();
        // Cadrage : chaque case zoome sur une partie de la scène.
        const sl = W / zoom;
        const sh = sl * (h / l);
        const sx = Math.min(W - sl, Math.max(0, fx * W - sl / 2));
        const sy = Math.min(H - sh, Math.max(0, fy * H - sh / 2));
        ctx.drawImage(img, sx, sy, sl, Math.min(sh, H), x, y, l, h);
        ctx.drawImage(trame, x, y, l, h, x, y, l, h);
        if (i === 1 || i === 3) {
          const b = bruits[i === 1 ? 0 : 1] ?? '';
          ctx.save();
          ctx.translate(x + l * 0.55, y + h * 0.35);
          ctx.rotate(-0.12);
          ctx.scale(0.6 + 0.4 * apparition, 0.6 + 0.4 * apparition);
          ctx.font = '900 46px "Comic Sans MS", Impact, sans-serif';
          ctx.textAlign = 'center';
          ctx.lineWidth = 8;
          ctx.strokeStyle = '#111';
          ctx.strokeText(b, 0, 0);
          ctx.fillStyle = '#ffe14d';
          ctx.fillText(b, 0, 0);
          ctx.restore();
        }
        ctx.restore();
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 4;
        ctx.strokeRect(x, y, l, h);
        if (i === 0 && legende) {
          ctx.font = '600 15px "Comic Sans MS", system-ui';
          const lignes = decouper(ctx, legende, l * 0.62).slice(0, 3);
          ctx.fillStyle = '#fff3a8';
          ctx.fillRect(x + 6, y + 6, l * 0.62 + 14, lignes.length * 19 + 12);
          ctx.strokeStyle = '#111';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 6, y + 6, l * 0.62 + 14, lignes.length * 19 + 12);
          ctx.fillStyle = '#111';
          lignes.forEach((ln, k) => ctx.fillText(ln, x + 13, y + 24 + k * 19));
        }
      });
    },
  });
  const g = new THREE.Group();
  const noir = mat('#111111', { rugosite: 1 });
  for (const x of [-2.9, 2.9]) g.add(boite(noir, 0.22, 5.2, 0.22, x, 2.6, -1.0));
  g.add(boite(noir, 6.2, 4.0, 0.2, 0, 3.0, -1.1));
  const image = planImage(vivant.texture, 5.9, 3.6875);
  image.position.set(0, 3.0, -0.99);
  g.add(image);
  // Bulle de l'année, au-dessus de la planche.
  const bulle = toile2d(512, 256);
  const b = bulle.ctx;
  b.fillStyle = '#fff';
  b.strokeStyle = '#111';
  b.lineWidth = 10;
  b.beginPath();
  b.ellipse(256, 108, 225, 92, 0, 0, TAU);
  b.moveTo(190, 180);
  b.lineTo(150, 250);
  b.lineTo(250, 190);
  b.fill();
  b.stroke();
  b.fillStyle = '#fff';
  b.beginPath();
  b.ellipse(256, 108, 214, 82, 0, 0, TAU);
  b.fill();
  b.fillStyle = '#111';
  b.font = '900 96px "Comic Sans MS", system-ui';
  b.textAlign = 'center';
  b.textBaseline = 'middle';
  b.fillText(String(oeuvre.annee), 256, 112);
  const texBulle = new THREE.CanvasTexture(bulle.canvas);
  texBulle.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texBulle, depthWrite: false }));
  sprite.scale.set(2.2, 1.1, 1);
  sprite.position.set(2.4, 5.7, -1);
  sprite.userData.courbeSprite = true;
  g.add(sprite);
  return {
    ...vivant,
    groupe: g,
    collisions: [-2.2, -0.8, 0.8, 2.2].map((x) => ({ x, z: -1.05, r: 0.8 })),
    liberer() {
      vivant.liberer();
      texBulle.dispose();
    },
  };
}

// --- Jeu vidéo : borne d'arcade géante, image en gros pixels ; l'interaction lance la partie ---
function arcade(oeuvre, mat, biome, options) {
  const PL = 160;
  const PH = 100;
  const vivant = creerVivant(oeuvre, options, {
    l: PL,
    h: PH,
    pixel: true,
    libelleAction: 'Jouer',
    annonce: `Partie lancée : évocation de « ${oeuvre.titre} », en musique 8 bits.`,
    duree: 1,
    son: 'Jeu vidéo',
    composer(ctx, image, t, u, etat) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(image(), 0, 0, PL, PH);
      // Palette réduite : on écrase un peu les couleurs.
      ctx.fillStyle = 'rgba(20,10,40,0.12)';
      ctx.fillRect(0, 0, PL, PH);
      ctx.font = '8px monospace';
      ctx.textBaseline = 'top';
      if (etat.actif) {
        const score = Math.floor((t - etat.debut) * 137) * 10;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, PL, 10);
        ctx.fillStyle = '#fff';
        ctx.fillText(`1UP ${String(score).padStart(6, '0')}`, 2, 1);
        ctx.fillStyle = '#ff4d6d';
        ctx.fillText('♥♥♥', PL - 22, 1);
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(0, 0, PL, PH);
        ctx.fillStyle = '#ffe14d';
        ctx.textAlign = 'center';
        ctx.fillText(String(oeuvre.annee), PL / 2, 22);
        if (Math.floor(t * 2) % 2 === 0) {
          ctx.fillStyle = '#fff';
          ctx.fillText('INSÉREZ UNE PIÈCE', PL / 2, 56);
          ctx.fillText('ENTRÉE', PL / 2, 68);
        }
        ctx.textAlign = 'left';
      }
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let y = 0; y < PH; y += 2) ctx.fillRect(0, y, PL, 1);
    },
  });
  const g = new THREE.Group();
  const caisse = mat('#2a1f6e', { rugosite: 0.5 });
  g.add(boite(caisse, 2.6, 2.0, 1.6, 0, 1.0, -0.6));
  g.add(boite(caisse, 2.6, 2.6, 1.0, 0, 3.3, -0.9));
  const fronton = boite(mat(biome.accent, { emissif: biome.accent, intensite: 1.4 }), 2.7, 0.6, 1.1, 0, 4.9, -0.85);
  g.add(fronton);
  const cadreEcran = boite(mat('#0b0820'), 2.3, 1.65, 0.1, 0, 3.15, -0.38);
  cadreEcran.rotation.x = -0.12;
  g.add(cadreEcran);
  const ecran = planImage(vivant.texture, 2.1, 1.3125);
  ecran.position.set(0, 3.15, -0.32);
  ecran.rotation.x = -0.12;
  g.add(ecran);
  const tablette = boite(mat('#151030'), 2.6, 0.18, 0.9, 0, 2.05, 0.05);
  tablette.rotation.x = -0.25;
  g.add(tablette);
  const manche = new THREE.Group();
  manche.position.set(-0.6, 2.15, 0.1);
  manche.add(cylindre(mat('#111'), 0.04, 0.04, 0.4, 0, 0.2, 0));
  const boule = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), mat('#ef3b3b', { rugosite: 0.3 }));
  boule.position.y = 0.42;
  manche.add(boule);
  g.add(manche);
  const boutons = ['#ef3b3b', '#ffe14d', '#5cc542'].map((c, i) => {
    const bt = cylindre(mat(c, { emissif: c, intensite: 0.4 }), 0.1, 0.1, 0.08, 0.15 + i * 0.32, 2.17, 0.1 - i * 0.02);
    bt.rotation.x = -0.25;
    g.add(bt);
    return bt;
  });
  // Pixels qui flottent autour de la borne.
  const cubes = [];
  const r = alea(hacherTexte(oeuvre.id));
  for (let i = 0; i < 10; i++) {
    const c = boite(mat(['#ff4d6d', '#ffe14d', '#5cc542', '#4ea8de'][i % 4], { emissif: '#ffffff', intensite: 0.15 }), 0.28, 0.28, 0.28);
    c.userData.base = [(r() - 0.5) * 6.5, 1 + r() * 4, -1.5 + r() * 1.5, r() * TAU];
    if (Math.abs(c.userData.base[0]) < 1.8) c.userData.base[0] += Math.sign(c.userData.base[0] || 1) * 1.8;
    cubes.push(c);
    g.add(c);
  }
  return {
    ...vivant,
    groupe: g,
    collisions: [{ x: 0, z: -0.6, r: 1.6 }],
    animer(t, c) {
      vivant.animer(t, c);
      const actif = vivant.etat.actif;
      manche.rotation.set(actif ? Math.sin(t * 5.3) * 0.35 : 0, 0, actif ? Math.sin(t * 3.7) * 0.35 : 0);
      boutons.forEach((b, i) => {
        b.position.y = 2.17 - (actif && Math.sin(t * 9 + i * 2) > 0.6 ? 0.04 : 0);
      });
      for (const cu of cubes) {
        const [x, y, z, ph] = cu.userData.base;
        cu.position.set(x, y + Math.sin(t * 1.2 + ph) * 0.25, z);
        cu.rotation.set(t * 0.6 + ph, t * 0.8, 0);
      }
    },
  };
}

// --- Art numérique : hologramme flottant ; l'interaction l'allume pleinement, avec son ambiance ---
function holo(oeuvre, mat, biome, options) {
  const vivant = creerVivant(oeuvre, options, {
    libelleAction: "Allumer l'œuvre",
    annonce: `L'œuvre numérique « ${oeuvre.titre} » s'allume.`,
    duree: 1.4,
    son: 'Art numérique',
    composer(ctx, image, t, u, etat) {
      const img = image();
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(2,10,24,0.55)';
      ctx.fillRect(0, 0, W, H);
      const allume = etat.actif ? lisse(u) : 0;
      ctx.globalAlpha = 0.35 + 0.65 * allume;
      // Glitch : quelques tranches décalées.
      const glitch = Math.sin(t * 1.7) > 0.85 || (etat.actif && u < 1);
      if (glitch) {
        const r = alea(Math.floor(t * 20));
        for (let y = 0; y < H; y += 20) {
          const dx = r() < 0.25 ? (r() - 0.5) * 40 : 0;
          ctx.drawImage(img, 0, y, W, 20, dx, y, W, 20);
        }
      } else ctx.drawImage(img, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (let y = (t * 30) % 4; y < H; y += 4) ctx.fillRect(0, y, W, 1.5);
      ctx.strokeStyle = 'rgba(120,240,255,0.8)';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, W - 4, H - 4);
      if (!etat.actif) {
        ctx.fillStyle = 'rgba(120,240,255,0.9)';
        ctx.font = '600 22px ui-monospace, monospace';
        ctx.fillText(`${oeuvre.annee} · EN VEILLE · ENTRÉE`, 18, H - 18);
      }
    },
  });
  const g = new THREE.Group();
  g.add(cylindre(mat('#0b1730', { rugosite: 0.3, metal: 0.8 }), 1.6, 1.8, 0.4, 0, 0.2, -0.5, 40));
  const anneaux = [0, 1, 2].map((i) => {
    const a = new THREE.Mesh(new THREE.TorusGeometry(1.3 + i * 0.5, 0.035, 8, 64), mat(biome.accent, { emissif: biome.accent, intensite: 2.5 }));
    a.position.set(0, 0.45 + i * 0.02, -0.5);
    a.rotation.x = Math.PI / 2;
    a.userData.sansContour = true;
    g.add(a);
    return a;
  });
  const cone = faisceau(biome.accent, 3.2, 3.0, 0.08);
  cone.rotation.x = Math.PI;
  cone.position.set(0, 0.45, -0.5);
  g.add(cone);
  const image = planImage(vivant.texture, 5.2, 3.25, { transparent: true, opacite: 0.95 });
  image.position.set(0, 2.9, -0.5);
  g.add(image);
  return {
    ...vivant,
    groupe: g,
    collisions: [{ x: 0, z: -0.5, r: 1.9 }],
    animer(t, c) {
      vivant.animer(t, c);
      const actif = vivant.etat.actif;
      image.position.y = 2.9 + Math.sin(t * 1.1) * 0.1;
      cone.material.opacity = actif ? 0.12 : 0.05;
      anneaux.forEach((a, i) => {
        a.rotation.z = t * (0.3 + i * 0.25) * (i % 2 ? -1 : 1);
        a.rotation.x = Math.PI / 2 + Math.sin(t * 0.7 + i) * (actif ? 0.25 : 0.05);
      });
    },
  };
}

export const MEDIAS = { tableau, fresque, tirage, cinema, livre, planche, arcade, holo };
