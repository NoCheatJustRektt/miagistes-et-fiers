// Présentoir de la planète Architecture : une maquette détaillée du bâtiment sur un socle-plan.
// L'interaction rejoue le chantier (les éléments montent un à un) puis allume les fenêtres.
// Volumes évocateurs construits en code (aucun modèle protégé). Regarde vers +Z local. Client uniquement.
import * as THREE from 'three';
import { hacherTexte } from '@/lib/evocations';
import { alea as aleaGraine } from '@/lib/scenes';
import { courber } from './materiaux';
import { creerSculpture } from './sculptures';

const TAU = Math.PI * 2;
const borne01 = (x) => Math.min(1, Math.max(0, x));
const lisse = (x) => {
  const v = borne01(x);
  return v * v * (3 - 2 * v);
};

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

// Vitrages propres à la maquette (hors cache) : leur émission suit l'éclairage des fenêtres.
function vitrage(couleur = '#7fa6c9', lumiere = '#ffe2a8') {
  return courber(new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.15, metalness: 0.55, emissive: lumiere, emissiveIntensity: 0.12 }));
}

// Chaque maquette : ({ mat, r, vitres }) -> { racine, pieces, instances? }
//   pieces : objets dans l'ordre du chantier ; instances : InstancedMesh dont le nombre suit le chantier.
const MAQUETTES = {
  'burj-khalifa'({ mat, vitres }) {
    const racine = new THREE.Group();
    const pieces = [];
    const verre = vitres(vitrage('#8fb0cc', '#fff0c8'));
    const acier = mat('#d9dee6', { rugosite: 0.25, metal: 0.8 });
    const N = 30;
    const h = 0.14;
    const fins = [21, 25, 28];
    for (let i = 0; i < N; i++) {
      const etage = new THREE.Group();
      etage.position.y = i * h + h / 2;
      etage.add(cylindre(acier, 0.22 - i * 0.004, 0.22 - i * 0.004, h, 0, 0, 0, 12));
      for (let w = 0; w < 3; w++) {
        if (i > fins[w]) continue;
        // Les trois ailes du plan en Y reculent en spirale, gradin après gradin.
        const l = 0.95 * (1 - (Math.floor((i + w * 3) / 3) * 3) / (fins[w] + 5)) ** 0.7;
        const aile = boite(i % 5 === 4 ? acier : verre, l, h * 0.96, 0.3, l / 2 + 0.12, 0, 0);
        const pivot = new THREE.Group();
        pivot.rotation.y = (w / 3) * TAU + Math.PI / 2;
        pivot.add(aile);
        etage.add(pivot);
      }
      racine.add(etage);
      pieces.push(etage);
    }
    const fleche = cylindre(acier, 0.015, 0.12, 1.4, 0, N * h + 0.7, 0, 8);
    racine.add(fleche);
    pieces.push(fleche);
    return { racine, pieces, echelle: 1.15 };
  },

  'heydar-aliyev'({ mat, vitres }) {
    const racine = new THREE.Group();
    const pieces = [];
    const blanc = mat('#f6f7f8', { rugosite: 0.35, double: true });
    const verre = vitres(vitrage('#2a3442', '#ffe9c0'));
    const S = 8;
    const D = 1.3;
    const hauteur = (u) => 0.55 + 0.9 * Math.exp(-(((u - 0.28) / 0.17) ** 2)) + 0.55 * Math.exp(-(((u - 0.76) / 0.14) ** 2));
    for (let s = 0; s < S; s++) {
      // Une bande de la coque : nappe qui monte du sol à l'arrière et s'enroule vers l'avant.
      const nu = 10;
      const nv = 24;
      const pos = [];
      const idx = [];
      for (let i = 0; i <= nu; i++) {
        const u = (s + i / nu) / S;
        const x = -2.3 + 4.6 * u;
        for (let j = 0; j <= nv; j++) {
          const a = (j / nv) * Math.PI * 0.86;
          pos.push(x, Math.sin(a) * hauteur(u), -Math.cos(a) * D);
        }
      }
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < nv; j++) {
          const a = i * (nv + 1) + j;
          idx.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1);
        }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const bande = new THREE.Mesh(geo, blanc);
      racine.add(bande);
      pieces.push(bande);
    }
    // Façade vitrée sous la lèvre de la vague.
    const facade = boite(verre, 4.2, 0.5, 0.04, 0, 0.25, D * 0.72);
    racine.add(facade);
    pieces.push(facade);
    return { racine, pieces, echelle: 1 };
  },

  'bosco-verticale'({ mat, vitres, r }) {
    const racine = new THREE.Group();
    const pieces = [];
    const beton = mat('#d8d4cc', { rugosite: 0.8 });
    const verre = vitres(vitrage('#3a4c5c', '#ffe2a8'));
    const arbres = [];
    for (const [x, n] of [
      [-0.85, 17],
      [0.85, 12],
    ])
      for (let i = 0; i < n; i++) {
        const etage = new THREE.Group();
        etage.position.set(x, i * 0.2 + 0.1, 0);
        etage.add(boite(verre, 0.95, 0.16, 0.95));
        const dalle = boite(beton, 1.25, 0.035, 1.25, 0, -0.09, 0);
        dalle.rotation.y = (i % 2) * 0.12;
        etage.add(dalle);
        racine.add(etage);
        pieces.push(etage);
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * TAU + r() * 0.5 + i;
          arbres.push({ etage: pieces.length - 1, x: x + Math.cos(a) * 0.56, y: i * 0.2 + 0.1 + 0.02, z: Math.sin(a) * 0.56, s: 0.08 + r() * 0.07 });
        }
      }
    arbres.sort((a, b) => a.etage - b.etage);
    const feuillage = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat('#ffffff', { rugosite: 0.9 }), arbres.length);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    arbres.forEach((a, i) => {
      m.makeScale(a.s, a.s * 1.3, a.s).setPosition(a.x, a.y + a.s, a.z);
      feuillage.setMatrixAt(i, m);
      feuillage.setColorAt(i, c.setHSL(0.27 + r() * 0.08, 0.55, 0.28 + r() * 0.15));
    });
    racine.add(feuillage);
    return { racine, pieces, instances: [{ mesh: feuillage, ordre: arbres.map((a) => a.etage) }], echelle: 1.15 };
  },

  elbphilharmonie({ mat, vitres }) {
    const racine = new THREE.Group();
    const pieces = [];
    const brique = mat('#8a4a32', { rugosite: 0.9 });
    const sombre = mat('#2a1c18', { rugosite: 0.6 });
    // Ancien entrepôt de briques, en trois tranches, percé de petites fenêtres.
    for (let k = 0; k < 3; k++) {
      const tranche = new THREE.Group();
      tranche.position.y = 0.2 + k * 0.4;
      tranche.add(boite(brique, 3.8, 0.4, 1.3));
      for (let i = 0; i < 16; i++) tranche.add(boite(sombre, 0.1, 0.16, 0.02, -1.7 + i * 0.227, 0, 0.66));
      racine.add(tranche);
      pieces.push(tranche);
    }
    // Volume de verre au toit en vagues : profil extrudé.
    const forme = new THREE.Shape();
    forme.moveTo(-1.9, 0);
    forme.lineTo(1.9, 0);
    const N = 40;
    for (let i = 0; i <= N; i++) {
      const x = 1.9 - (3.8 * i) / N;
      const u = i / N;
      const y = 1.0 + 0.55 * Math.abs(Math.sin(u * Math.PI * 2.2 + 0.3)) * (0.6 + 0.4 * Math.sin(u * Math.PI)) + 0.35 * Math.sin(u * Math.PI);
      forme.lineTo(x, y);
    }
    forme.lineTo(-1.9, 0);
    const geo = new THREE.ExtrudeGeometry(forme, { depth: 1.3, bevelEnabled: false });
    geo.translate(0, 0, -0.65);
    const verre = new THREE.Mesh(geo, vitres(vitrage('#a9c6dc', '#ffe7b8')));
    verre.position.y = 1.2;
    racine.add(verre);
    pieces.push(verre);
    // Lignes de planchers à travers le verre.
    for (let k = 1; k < 4; k++) {
      const plancher = boite(mat('#e6eef5', { rugosite: 0.4 }), 3.82, 0.02, 1.32, 0, 1.2 + k * 0.25, 0);
      racine.add(plancher);
      pieces.push(plancher);
    }
    return { racine, pieces, echelle: 1 };
  },

  'notre-dame-restauree'({ mat }) {
    const racine = new THREE.Group();
    const pieces = [];
    const pierre = mat('#d9cfb8', { rugosite: 0.85 });
    const chene = mat('#a7743f', { rugosite: 0.8 });
    const plomb = mat('#5d6670', { rugosite: 0.45, metal: 0.5 });
    const ajouter = (o) => {
      racine.add(o);
      pieces.push(o);
      return o;
    };
    // Tours de la façade (vers le visiteur), nef, transept et chevet.
    for (const x of [-0.42, 0.42]) ajouter(boite(pierre, 0.42, 2.0, 0.42, x, 1.0, 1.55));
    ajouter(boite(pierre, 0.42, 1.25, 0.4, 0, 0.625, 1.55));
    const rose = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), mat('#3a5aa8', { emissif: '#6a8aff', intensite: 0.4 }));
    rose.position.set(0, 0.95, 1.76);
    ajouter(rose);
    ajouter(boite(pierre, 0.95, 0.95, 2.9, 0, 0.475, 0));
    ajouter(boite(pierre, 2.3, 0.95, 0.75, 0, 0.475, -0.3));
    const chevet = cylindre(pierre, 0.47, 0.47, 0.95, 0, 0.475, -1.45, 20);
    chevet.scale.z = 0.8;
    ajouter(chevet);
    // Arcs-boutants le long de la nef.
    for (const cote of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const z = 1.0 - i * 0.5;
        if (Math.abs(z + 0.3) < 0.4) continue;
        ajouter(boite(pierre, 0.1, 0.75, 0.1, cote * 0.85, 0.37, z));
        const arc = boite(pierre, 0.42, 0.05, 0.06, cote * 0.68, 0.82, z);
        arc.rotation.z = cote * 0.5;
        ajouter(arc);
      }
    // La « forêt » : charpente de chêne, ferme après ferme.
    const fermes = new THREE.Group();
    for (let i = 0; i < 12; i++) {
      const z = 1.3 - i * 0.24;
      const ferme = new THREE.Group();
      ferme.position.set(0, 0.95, z);
      for (const cote of [-1, 1]) {
        const chevron = boite(chene, 0.035, 0.68, 0.035, cote * 0.24, 0.27, 0);
        chevron.rotation.z = cote * 0.95;
        ferme.add(chevron);
      }
      ferme.add(boite(chene, 0.95, 0.03, 0.03, 0, 0.02, 0));
      ferme.add(boite(chene, 0.03, 0.5, 0.03, 0, 0.25, 0));
      fermes.add(ferme);
      pieces.push(ferme);
    }
    racine.add(fermes);
    // Couverture en plomb (prisme), puis la flèche à la croisée.
    const profil = new THREE.Shape();
    profil.moveTo(-0.5, 0);
    profil.lineTo(0.5, 0);
    profil.lineTo(0, 0.55);
    profil.lineTo(-0.5, 0);
    const toit = new THREE.Mesh(new THREE.ExtrudeGeometry(profil, { depth: 2.9, bevelEnabled: false }), plomb);
    toit.position.set(0, 0.95, -1.45);
    ajouter(toit);
    const toitT = new THREE.Mesh(new THREE.ExtrudeGeometry(profil, { depth: 2.3, bevelEnabled: false }), plomb);
    toitT.rotation.y = Math.PI / 2;
    toitT.position.set(-1.15, 0.95, -0.3);
    toitT.scale.set(0.8, 1, 1);
    ajouter(toitT);
    ajouter(cylindre(plomb, 0.12, 0.14, 0.4, 0, 1.6, -0.3, 8));
    ajouter(cylindre(plomb, 0.005, 0.12, 1.3, 0, 2.45, -0.3, 8));
    const coq = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), mat('#d4a24c', { metal: 0.9, rugosite: 0.2 }));
    coq.position.set(0, 3.12, -0.3);
    ajouter(coq);
    return { racine, pieces, echelle: 1.2 };
  },

  'foret-tour-lagos'({ mat, vitres, r }) {
    const racine = new THREE.Group();
    const pieces = [];
    const bois = mat('#b07a45', { rugosite: 0.8 });
    const verre = vitres(vitrage('#4a5a4a', '#ffd9a0'));
    const plantes = [];
    const N = 18;
    for (let i = 0; i < N; i++) {
      const etage = new THREE.Group();
      etage.position.y = i * 0.19 + 0.1;
      etage.rotation.y = i * 0.11;
      const rayon = 0.85 - Math.abs(i - 7) * 0.02;
      etage.add(cylindre(bois, rayon, rayon, 0.04, 0, -0.08, 0, 8));
      etage.add(cylindre(verre, rayon * 0.72, rayon * 0.72, 0.15, 0, 0, 0, 8));
      for (let k = 0; k < 8; k++) etage.add(boite(bois, 0.03, 0.16, 0.03, Math.cos((k / 8) * TAU) * rayon * 0.92, 0, Math.sin((k / 8) * TAU) * rayon * 0.92));
      racine.add(etage);
      pieces.push(etage);
      for (let k = 0; k < 5; k++) {
        const a = r() * TAU;
        plantes.push({ etage: i, x: Math.cos(a) * rayon * 0.88, y: i * 0.19 + 0.06, z: Math.sin(a) * rayon * 0.88, s: 0.05 + r() * 0.05 });
      }
    }
    // Cheminées à vent en terre crue, qui ventilent la tour.
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + 0.4;
      const ch = new THREE.Group();
      ch.position.set(Math.cos(a) * 1.12, 0, Math.sin(a) * 1.12);
      ch.add(cylindre(mat('#c98a5a', { rugosite: 0.95 }), 0.12, 0.16, N * 0.19 + 0.7, 0, (N * 0.19 + 0.7) / 2, 0, 10));
      ch.add(boite(mat('#8a5a34'), 0.34, 0.2, 0.34, 0, N * 0.19 + 0.8, 0));
      racine.add(ch);
      pieces.push(ch);
    }
    const feuillage = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat('#ffffff', { rugosite: 0.9 }), plantes.length);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    plantes.forEach((p, i) => {
      m.makeScale(p.s, p.s, p.s).setPosition(p.x, p.y + p.s, p.z);
      const rot = new THREE.Matrix4().makeRotationY(p.etage * 0.11);
      feuillage.setMatrixAt(i, rot.multiply(m));
      feuillage.setColorAt(i, c.setHSL(0.3 + r() * 0.06, 0.5, 0.3 + r() * 0.12));
    });
    racine.add(feuillage);
    return { racine, pieces, instances: [{ mesh: feuillage, ordre: plantes.map((p) => p.etage) }], echelle: 1.15 };
  },

  // Le vitrail de la cathédrale : fenêtre gothique de pierre aux 72 couleurs tirées au hasard.
  'vitrail-richter'({ mat, r }) {
    const racine = new THREE.Group();
    const pieces = [];
    const pierre = mat('#cfc4ad', { rugosite: 0.85 });
    const L = 2.2;
    const Hd = 2.6;
    const forme = new THREE.Shape();
    forme.moveTo(-L / 2 - 0.35, 0);
    forme.lineTo(L / 2 + 0.35, 0);
    forme.lineTo(L / 2 + 0.35, Hd + 1.6);
    forme.lineTo(-L / 2 - 0.35, Hd + 1.6);
    forme.lineTo(-L / 2 - 0.35, 0);
    // Ouverture en arc brisé.
    const trou = new THREE.Path();
    trou.moveTo(-L / 2, 0.3);
    trou.lineTo(L / 2, 0.3);
    trou.lineTo(L / 2, Hd);
    trou.quadraticCurveTo(L / 2, Hd + 0.9, 0, Hd + 1.3);
    trou.quadraticCurveTo(-L / 2, Hd + 0.9, -L / 2, Hd);
    trou.lineTo(-L / 2, 0.3);
    forme.holes.push(trou);
    const mur = new THREE.Mesh(new THREE.ExtrudeGeometry(forme, { depth: 0.3, bevelEnabled: false }), pierre);
    mur.position.z = -0.15;
    racine.add(mur);
    pieces.push(mur);
    // Carreaux de verre (instances), révélés au hasard.
    const c = 0.1;
    const carreaux = [];
    for (let y = 0.3 + c / 2; y < Hd + 1.3; y += c)
      for (let x = -L / 2 + c / 2; x < L / 2; x += c) {
        const dy = y - Hd;
        if (dy > 0 && Math.abs(x) > (L / 2) * Math.sqrt(Math.max(0, 1 - (dy / 1.3) ** 2)) - c / 2) continue;
        carreaux.push([x, y, r()]);
      }
    carreaux.sort((a, b) => a[2] - b[2]);
    const verre = courber(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, side: THREE.DoubleSide }));
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(c * 0.92, c * 0.92), verre, carreaux.length);
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    carreaux.forEach(([x, y], i) => {
      m.makeTranslation(x, y, 0);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, col.setHSL(((Math.floor(r() * 72) * 137.5) % 360) / 360, 0.6 + r() * 0.3, 0.4 + r() * 0.2));
    });
    mesh.userData.sansContour = true;
    mesh.userData.sansOmbre = true;
    racine.add(mesh);
    return { racine, pieces, instances: [{ mesh, ordre: carreaux.map((_, i) => 1 + Math.floor((i / carreaux.length) * 8)) }], etapes: 9, echelle: 1 };
  },

  abstraite({ mat, vitres, r }) {
    const racine = new THREE.Group();
    const pieces = [];
    const verre = vitres(vitrage());
    for (let i = 0; i < 14; i++) {
      const b = boite(i % 3 ? verre : mat('#e6e6ea', { rugosite: 0.5 }), 0.5 + r() * 1.2, 0.2 + r() * 0.6, 0.5 + r() * 1.0, (r() - 0.5) * 2.4, 0, (r() - 0.5) * 1.6);
      b.position.y = i * 0.18 + b.geometry.parameters.height / 2;
      racine.add(b);
      pieces.push(b);
    }
    return { racine, pieces, echelle: 1 };
  },
};

// Socle imprimé comme un plan d'architecte : grille, cotes, titre et année en texte.
function textureSocle(oeuvre) {
  const T = 512;
  const canvas = document.createElement('canvas');
  canvas.width = T;
  canvas.height = T;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0e3a6e';
  ctx.fillRect(0, 0, T, T);
  ctx.strokeStyle = 'rgba(232,241,255,0.18)';
  for (let k = 0; k <= T; k += 16) {
    ctx.beginPath();
    ctx.moveTo(k, 0);
    ctx.lineTo(k, T);
    ctx.moveTo(0, k);
    ctx.lineTo(T, k);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(232,241,255,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(T / 2, T / 2, T * 0.42, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#e8f1ff';
  ctx.font = '700 30px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(String(oeuvre.annee), T / 2, T - 40);
  ctx.font = '500 18px ui-monospace, monospace';
  ctx.fillText(oeuvre.titre.slice(0, 34).toUpperCase(), T / 2, 44);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function creerMaquette(oeuvre, mat, biome, options = {}) {
  // Le pavillon lunaire est aussi une sculpture : on réutilise son modèle détaillé.
  if (oeuvre.id === 'pavillon-regolithe') return creerSculpture(oeuvre, mat, options);
  const r = aleaGraine(hacherTexte(oeuvre.id));
  const vitresListe = [];
  const vitres = (m) => {
    vitresListe.push(m);
    return m;
  };
  const construire = MAQUETTES[oeuvre.id] ?? MAQUETTES.abstraite;
  const { racine, pieces, instances = [], echelle = 1, etapes = 0 } = construire({ mat, vitres, r });

  const g = new THREE.Group();
  // Socle rond et son plan imprimé.
  g.add(cylindre(mat('#e8eef7', { rugosite: 0.6 }), 2.6, 2.75, 0.5, 0, 0.25, -0.8, 48));
  const texSocle = textureSocle(oeuvre);
  const plan = new THREE.Mesh(new THREE.CircleGeometry(2.55, 48), courber(new THREE.MeshBasicMaterial({ map: texSocle, toneMapped: false })));
  plan.rotation.x = -Math.PI / 2;
  plan.position.set(0, 0.505, -0.8);
  plan.userData.sansContour = true;
  plan.userData.sansOmbre = true;
  g.add(plan);
  racine.scale.setScalar(echelle);
  racine.position.set(0, 0.5, -0.8);
  g.add(racine);

  // État du chantier : chaque pièce garde sa position d'origine.
  for (const p of pieces) p.userData.origine = p.position.clone();
  const n = Math.max(pieces.length, etapes);
  const etat = { actif: false, debut: 0, t: 0, u: 1, lumiere: 0.12 };
  const poser = (u) => {
    if (Math.abs(u - etat.u) < 1e-4 && u !== 0) return;
    etat.u = u;
    const avance = u * (n + 2);
    pieces.forEach((p, i) => {
      const k = lisse((avance - i) / 2.5);
      p.visible = k > 0.001;
      if (!p.visible) return;
      p.position.copy(p.userData.origine);
      p.position.y += (1 - k) * 1.2;
      p.scale.setScalar(0.4 + 0.6 * k);
    });
    for (const { mesh, ordre } of instances) {
      let compte = 0;
      // Les instances suivent leur étage (ordre croissant) : on montre celles des étages posés.
      while (compte < ordre.length && ordre[compte] < avance - 1.5) compte += 1;
      mesh.count = u >= 1 ? ordre.length : compte;
    }
  };
  const eclairer = (v) => {
    if (Math.abs(v - etat.lumiere) < 0.01) return;
    etat.lumiere = v;
    for (const m of vitresListe) m.emissiveIntensity = v;
  };

  const rayon = 2.7;
  return {
    groupe: g,
    collisions: [{ x: 0, z: -0.8, r: rayon }],
    libelleAction: 'Construire la maquette',
    annonceActivation: `Le chantier de « ${oeuvre.titre} » commence : la maquette se construit, puis ses fenêtres s'allument.`,
    activer() {
      etat.actif = true;
      etat.debut = etat.t;
    },
    estActif: () => etat.actif,
    animer(t, c) {
      etat.t = t;
      if (etat.actif && c.distance > 30) {
        etat.actif = false;
        poser(1);
        eclairer(0.12);
      }
      if (!etat.actif) return;
      const duree = 7;
      const u = c.reduit ? 1 : borne01((t - etat.debut) / duree);
      poser(u);
      eclairer(0.12 + 1.6 * lisse((u - 0.85) / 0.15) * (0.9 + 0.1 * Math.sin(t * 2)));
      racine.rotation.y = c.reduit ? 0 : Math.sin((t - etat.debut) * 0.25) * 0.35;
    },
    liberer() {
      texSocle.dispose();
      for (const m of vitresListe) m.dispose();
    },
  };
}
