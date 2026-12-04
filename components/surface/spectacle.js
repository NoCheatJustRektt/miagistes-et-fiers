// Présentoir de la planète Spectacle vivant : une scène de théâtre dont le rideau s'ouvre sur une
// évocation du spectacle (silhouettes animées, lumières, musique ou voix). Personnages stylisés,
// aucun portrait. Regarde vers +Z local. Client uniquement.
import * as THREE from 'three';
import { hacherTexte, sonDe } from '@/lib/evocations';
import { alea as aleaGraine, TEXTES } from '@/lib/scenes';
import { lecteur } from '@/lib/musique';
import { lireTexte, arreterLecture, lectureEnCours, voixDisponible } from '@/lib/voix';
import { courber } from './materiaux';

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

// Plancher de la scène (hauteur du plateau).
const PLATEAU = 0.7;
const Z_SCENE = -1.6;

function additif(couleur, opacite) {
  const m = courber(new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: opacite, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  return m;
}

// Poursuite : cône de lumière et sa flaque au sol.
function poursuite(couleur, x, z, hauteur = 5.5, rayon = 0.9) {
  const g = new THREE.Group();
  const geo = new THREE.ConeGeometry(rayon, hauteur, 24, 1, true);
  geo.translate(0, -hauteur / 2, 0);
  const cone = new THREE.Mesh(geo, additif(couleur, 0.09));
  cone.position.y = PLATEAU + hauteur;
  const flaque = new THREE.Mesh(new THREE.CircleGeometry(rayon, 32), additif(couleur, 0.35));
  flaque.rotation.x = -Math.PI / 2;
  flaque.position.y = PLATEAU + 0.02;
  for (const o of [cone, flaque]) {
    o.userData.sansContour = true;
    o.userData.sansOmbre = true;
    g.add(o);
  }
  g.position.set(x, 0, z);
  return g;
}

// Silhouette d'artiste : corps, tête, bras articulés aux épaules.
function artiste(mat, couleur, { taille = 1.5, emissif = null } = {}) {
  const g = new THREE.Group();
  const m = mat(couleur, emissif ? { emissif, intensite: 1.4, rugosite: 0.4 } : { rugosite: 0.6 });
  const corps = new THREE.Mesh(new THREE.CapsuleGeometry(taille * 0.12, taille * 0.42, 4, 10), m);
  corps.position.y = taille * 0.48;
  g.add(corps);
  const tete = new THREE.Mesh(new THREE.SphereGeometry(taille * 0.1, 14, 10), m);
  tete.position.y = taille * 0.9;
  g.add(tete);
  const bras = [-1, 1].map((cote) => {
    const pivot = new THREE.Group();
    pivot.position.set(cote * taille * 0.15, taille * 0.72, 0);
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(taille * 0.035, taille * 0.3, 3, 6), m);
    b.position.y = -taille * 0.18;
    pivot.add(b);
    pivot.rotation.z = cote * 0.15;
    g.add(pivot);
    return pivot;
  });
  g.userData = { corps, tete, bras, taille };
  return g;
}
const leverBras = (a, gauche, droite) => {
  a.userData.bras[0].rotation.z = -gauche;
  a.userData.bras[1].rotation.z = droite;
};

// Chaque spectacle : ({ mat, r, scene }) -> { animer(t, actif, c) } ; scene est le groupe du plateau.
const SPECTACLES = {
  'artist-is-present'({ mat, scene }) {
    const bois = mat('#a5764a', { rugosite: 0.7 });
    scene.add(boite(bois, 1.2, 0.06, 0.7, 0, 0.75, 0));
    for (const x of [-0.35, 0.35]) for (const z of [-0.25, 0.25]) scene.add(cylindre(bois, 0.03, 0.03, 0.72, x, 0.37, z, 6));
    const assis = [
      [-1.0, Math.PI / 2, '#b3122e'],
      [1.0, -Math.PI / 2, '#3a3f4a'],
    ].map(([x, rot, c]) => {
      scene.add(boite(bois, 0.5, 0.06, 0.5, x, 0.45, 0));
      scene.add(boite(bois, 0.06, 0.6, 0.5, x - Math.sign(x) * 0.25, 0.75, 0));
      const a = artiste(mat, c, { taille: 1.3 });
      a.position.set(x, -0.05, 0);
      a.rotation.y = rot;
      leverBras(a, -0.4, -0.4);
      scene.add(a);
      return a;
    });
    return {
      animer(t) {
        // Immobiles, face à face : seule la respiration se voit.
        assis.forEach((a, i) => {
          const s = 1 + 0.015 * Math.sin(t * 1.1 + i * 2);
          a.userData.corps.scale.set(s, 1, s);
        });
      },
    };
  },

  hamilton({ mat, scene }) {
    const couleurs = ['#2b4c7e', '#7e2b2b', '#d4a24c', '#2b7e5a', '#5a2b7e', '#e8e0cf'];
    const troupe = couleurs.map((c) => {
      const a = artiste(mat, c);
      scene.add(a);
      return a;
    });
    // Escaliers et passerelle en bois du décor.
    const bois = mat('#7a5534', { rugosite: 0.8 });
    scene.add(boite(bois, 5.2, 0.1, 0.6, 0, 2.2, -1.1));
    for (const x of [-2.4, 2.4]) scene.add(boite(bois, 0.1, 2.2, 0.1, x, 1.1, -1.1));
    return {
      animer(t, actif) {
        troupe.forEach((a, i) => {
          const ph = (i / troupe.length) * TAU;
          const rayon = actif ? 1.1 + 0.3 * Math.sin(t * 0.8) : 1.2;
          a.position.set(Math.sin(ph + (actif ? t * 0.6 : 0)) * rayon * 1.6, actif ? Math.abs(Math.sin(t * 4 + i)) * 0.12 : 0, Math.cos(ph + (actif ? t * 0.6 : 0)) * rayon * 0.5);
          a.rotation.y = actif ? t * 0.6 + ph + Math.PI : 0;
          const bras = actif ? 0.4 + 0.9 * Math.abs(Math.sin(t * 2 + i)) : 0.15;
          leverBras(a, bras, i % 2 ? bras : 0.3);
        });
      },
    };
  },

  'the-hill-we-climb'({ mat, scene }) {
    const bois = mat('#e9e2d4', { rugosite: 0.6 });
    scene.add(cylindre(bois, 0.25, 0.3, 1.1, 0, 0.55, 0.15, 12));
    const plateau = boite(bois, 0.7, 0.05, 0.45, 0, 1.12, 0.15);
    plateau.rotation.x = 0.3;
    scene.add(plateau);
    const poete = artiste(mat, '#f2c14e', { taille: 1.6 });
    poete.position.set(0, 0, -0.25);
    scene.add(poete);
    return {
      animer(t, actif) {
        const geste = actif ? 0.3 + 0.5 * Math.abs(Math.sin(t * 1.3)) : 0.1;
        leverBras(poete, geste, actif ? 0.3 + 0.4 * Math.abs(Math.sin(t * 0.9 + 1)) : 0.1);
        poete.userData.tete.position.x = actif ? Math.sin(t * 0.7) * 0.02 : 0;
      },
    };
  },

  'abba-voyage'({ mat, scene, r }) {
    const avatars = ['#ff7ad9', '#7af0ff', '#ffe066', '#b18cff'].map((c, i) => {
      const a = artiste(mat, '#ffffff', { taille: 1.7, emissif: c });
      a.position.set(-1.8 + i * 1.2, 0, 0);
      scene.add(a);
      return a;
    });
    const boule = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), mat('#e8eef7', { metal: 1, rugosite: 0.1 }));
    boule.position.set(0, 3.6, 0.2);
    scene.add(boule);
    const faisceaux = Array.from({ length: 6 }, (_, i) => {
      const geo = new THREE.CylinderGeometry(0.01, 0.12, 4, 6, 1, true);
      geo.translate(0, -2, 0);
      const f = new THREE.Mesh(geo, additif(['#ff7ad9', '#7af0ff', '#ffe066'][i % 3], 0.25));
      f.position.copy(boule.position);
      f.userData = { ph: r() * TAU, sansContour: true, sansOmbre: true };
      scene.add(f);
      return f;
    });
    return {
      animer(t, actif, c) {
        avatars.forEach((a, i) => {
          const pas = actif ? t * 3.2 + i : 0;
          a.position.y = actif ? Math.abs(Math.sin(pas)) * 0.12 : 0;
          a.rotation.y = actif ? Math.sin(t * 1.6 + i) * 0.6 : 0;
          leverBras(a, actif ? 0.6 + Math.sin(pas) * 0.8 : 0.2, actif ? 0.6 - Math.sin(pas) * 0.8 : 0.2);
        });
        boule.rotation.y = t * 0.8;
        for (const f of faisceaux) {
          f.visible = actif && !c.reduit;
          f.rotation.set(Math.sin(t * 0.9 + f.userData.ph) * 0.9, 0, Math.cos(t * 0.7 + f.userData.ph) * 0.9);
        }
      },
    };
  },

  'ouverture-jo-paris'({ mat, scene, r }) {
    const fleuve = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.4), mat('#3a6ea8', { rugosite: 0.15, metal: 0.4 }));
    fleuve.rotation.x = -Math.PI / 2;
    fleuve.position.set(0, 0.03, 0.2);
    scene.add(fleuve);
    // Quais et silhouette d'une tour métallique au fond.
    const pierre = mat('#cfc4ad', { rugosite: 0.85 });
    scene.add(boite(pierre, 6, 0.2, 0.3, 0, 0.1, -0.65));
    const fer = mat('#6b5a4a', { rugosite: 0.6, metal: 0.5 });
    for (let k = 0; k < 4; k++) {
      const pied = boite(fer, 0.05, 2.6, 0.05, 1.9 + (k % 2 ? 0.25 : -0.25), 1.3, -1.2 + (k < 2 ? 0.25 : -0.25));
      pied.rotation.set((k < 2 ? -1 : 1) * 0.09, 0, (k % 2 ? 1 : -1) * 0.09);
      scene.add(pied);
    }
    scene.add(cylindre(fer, 0.01, 0.12, 1.4, 1.9, 3.2, -1.2, 4));
    const bateaux = ['#e8e0cf', '#c8102e', '#13385e', '#f2c14e'].map((c, i) => {
      const b = new THREE.Group();
      b.add(boite(mat(c, { rugosite: 0.5 }), 0.8, 0.14, 0.3, 0, 0.12, 0));
      const passager = artiste(mat, ['#ff4d6d', '#ffffff', '#4ea8de', '#7bd389'][i], { taille: 0.4 });
      passager.position.y = 0.19;
      b.add(passager);
      b.userData.ph = i * 1.6;
      scene.add(b);
      return b;
    });
    // Feux d'artifice : gerbes de petites sphères lumineuses.
    const gerbes = [0, 1, 2].map((k) => {
      const geo = new THREE.SphereGeometry(0.04, 6, 4);
      const m = additif(['#ff4d6d', '#ffe066', '#7af0ff'][k], 0.9);
      const etincelles = new THREE.InstancedMesh(geo, m, 40);
      etincelles.userData = { dirs: Array.from({ length: 40 }, () => new THREE.Vector3(r() - 0.5, r() - 0.3, r() - 0.5).normalize()), ph: k * 1.1, x: -2 + k * 2, sansContour: true, sansOmbre: true };
      etincelles.frustumCulled = false;
      scene.add(etincelles);
      return etincelles;
    });
    const m4 = new THREE.Matrix4();
    return {
      animer(t, actif, c) {
        bateaux.forEach((b, i) => {
          const x = actif ? (((t * 0.35 + b.userData.ph) % 7) - 3.5) : -2.2 + i * 1.4;
          b.position.set(x, 0, 0.2 + (i % 2 ? 0.3 : -0.3));
          b.position.y = Math.sin(t * 2 + i) * 0.02;
        });
        for (const e of gerbes) {
          e.visible = actif && !c.reduit;
          if (!e.visible) continue;
          const vie = (t * 0.45 + e.userData.ph) % 1.6;
          const rayon = Math.min(1, vie) * 1.2;
          e.userData.dirs.forEach((d, i) => {
            m4.makeTranslation(e.userData.x + d.x * rayon, 3.4 + d.y * rayon - vie * vie * 0.3, -0.8 + d.z * rayon);
            e.setMatrixAt(i, m4);
          });
          e.instanceMatrix.needsUpdate = true;
          e.material.opacity = vie < 1 ? 0.95 : 0.95 * (1.6 - vie) / 0.6;
        }
      },
    };
  },

  equilibres({ mat, scene }) {
    const metal = mat('#9aa3ad', { rugosite: 0.3, metal: 0.8 });
    const danseurs = [];
    // Danseuse en fauteuil roulant.
    const fauteuil = new THREE.Group();
    for (const x of [-0.3, 0.3]) {
      const roue = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 8, 24), metal);
      roue.rotation.y = Math.PI / 2;
      roue.position.set(x, 0.32, 0);
      fauteuil.add(roue);
    }
    fauteuil.add(boite(metal, 0.6, 0.05, 0.5, 0, 0.5, 0));
    const assise = artiste(mat, '#ff7a5c', { taille: 1.2 });
    assise.position.y = 0.05;
    fauteuil.add(assise);
    scene.add(fauteuil);
    danseurs.push(fauteuil);
    // Danseur à l'exosquelette.
    const exo = artiste(mat, '#4ea8de', { taille: 1.6 });
    for (const y of [0.25, 0.55, 0.95]) {
      const anneau = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.025, 6, 20), metal);
      anneau.rotation.x = Math.PI / 2;
      anneau.position.y = y;
      exo.add(anneau);
    }
    scene.add(exo);
    danseurs.push(exo);
    for (const c of ['#f2c14e', '#7bd389']) {
      const d = artiste(mat, c, { taille: 1.5 });
      scene.add(d);
      danseurs.push(d);
    }
    return {
      animer(t, actif) {
        danseurs.forEach((d, i) => {
          const a = (i / danseurs.length) * TAU + (actif ? t * 0.5 : 0);
          d.position.set(Math.cos(a) * 1.7, 0, Math.sin(a) * 0.55);
          d.rotation.y = actif ? -a + Math.sin(t * 1.5 + i) : 0;
          if (d.userData.bras) leverBras(d, actif ? 1.2 + Math.sin(t * 1.8 + i) * 0.8 : 0.2, actif ? 1.2 - Math.sin(t * 1.8 + i) * 0.8 : 0.2);
        });
        leverBras(assise, actif ? 1.4 + Math.sin(t * 1.8) * 0.9 : 0.3, actif ? 1.4 - Math.sin(t * 1.8) * 0.9 : 0.3);
      },
    };
  },

  'symphonie-cent-villes'({ mat, scene }) {
    const musiciens = [];
    const bois = mat('#7a5534', { rugosite: 0.7 });
    for (let k = 0; k < 14; k++) {
      const rang = k < 8 ? 0 : 1;
      const i = rang ? k - 8 : k;
      const n = rang ? 6 : 8;
      const a = Math.PI * (0.15 + (0.7 * i) / (n - 1));
      const rayon = rang ? 2.0 : 1.4;
      const m = artiste(mat, ['#1b1b22', '#2b2b38'][k % 2], { taille: 1.15 });
      m.position.set(Math.cos(a) * rayon * 1.3, rang ? 0.25 : 0, -Math.sin(a) * rayon * 0.55 + 0.2);
      m.rotation.y = Math.atan2(-m.position.x, 0.9 - m.position.z);
      scene.add(m);
      const pupitre = cylindre(bois, 0.015, 0.015, 0.7, m.position.x * 0.85, 0.35 + m.position.y, m.position.z + 0.25, 4);
      scene.add(pupitre);
      musiciens.push(m);
    }
    scene.add(boite(bois, 3.6, 0.25, 0.8, 0, 0.125, -1.05));
    const chef = artiste(mat, '#e8e0cf', { taille: 1.4 });
    chef.position.set(0, 0.15, 0.85);
    chef.rotation.y = Math.PI;
    scene.add(chef);
    scene.add(cylindre(bois, 0.35, 0.35, 0.15, 0, 0.075, 0.85, 12));
    return {
      animer(t, actif) {
        const battue = actif ? Math.sin(t * 4.2) : 0;
        leverBras(chef, 0.5 + battue * 0.6, 1.0 + Math.cos(t * 4.2) * (actif ? 0.7 : 0));
        musiciens.forEach((m, i) => {
          const jeu = actif ? 0.9 + Math.sin(t * 6 + i) * 0.25 : 0.4;
          leverBras(m, jeu, i % 3 ? jeu * 0.8 : 0.5);
          m.userData.tete.position.y = m.userData.taille * 0.9 + (actif ? Math.sin(t * 2.1 + i) * 0.015 : 0);
        });
      },
    };
  },

  // Ballet de drones lumineux au-dessus du plateau.
  constellations({ mat, scene }) {
    const N = 90;
    const drones = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 4), additif('#bfe6ff', 1), N);
    drones.frustumCulled = false;
    drones.userData.sansContour = true;
    drones.userData.sansOmbre = true;
    scene.add(drones);
    const formes = [
      (k) => [Math.cos((k / N) * TAU) * 1.4, 2.6 + Math.sin((k / N) * TAU) * 1.0],
      (k) => {
        const a = (k / N) * TAU;
        return [1.6 * Math.sin(a) ** 3, 2.6 + 1.2 * (0.8 * Math.cos(a) - 0.3 * Math.cos(2 * a) - 0.12 * Math.cos(3 * a))];
      },
      (k) => {
        const a = (k / N) * TAU;
        const rr = k % 2 ? 0.55 : 1.3;
        return [Math.cos(a + Math.PI / 2) * rr, 2.6 + Math.sin(a + Math.PI / 2) * rr];
      },
    ];
    const m4 = new THREE.Matrix4();
    const pilote = artiste(mat, '#3a3f4a', { taille: 1.3 });
    pilote.position.set(2.2, 0, 0.6);
    pilote.rotation.y = -0.6;
    scene.add(pilote);
    return {
      animer(t, actif) {
        const cycle = actif ? (t / 5) % formes.length : 0;
        const a = Math.floor(cycle);
        const m = actif ? lisse((cycle - a) * 2.5 - 1.5) : 0;
        for (let k = 0; k < N; k++) {
          let x;
          let y;
          if (actif) {
            const [x1, y1] = formes[a](k);
            const [x2, y2] = formes[(a + 1) % formes.length](k);
            x = x1 + (x2 - x1) * m;
            y = y1 + (y2 - y1) * m;
          } else {
            // Posés en grille sur le plateau.
            x = -2.2 + (k % 15) * 0.31;
            y = 0.06;
          }
          m4.makeTranslation(x, y, actif ? -0.5 : 0.2 + Math.floor(k / 15) * 0.15 - 0.5);
          drones.setMatrixAt(k, m4);
        }
        drones.instanceMatrix.needsUpdate = true;
        leverBras(pilote, actif ? 0.9 : 0.2, actif ? 0.9 : 0.2);
      },
    };
  },

  abstraite({ mat, scene }) {
    const troupe = ['#ff7a5c', '#4ea8de', '#f2c14e'].map((c, i) => {
      const a = artiste(mat, c);
      a.position.x = -1.2 + i * 1.2;
      scene.add(a);
      return a;
    });
    return {
      animer(t, actif) {
        troupe.forEach((a, i) => {
          a.rotation.y = actif ? t * (1 + i * 0.3) : 0;
          leverBras(a, actif ? 1 + Math.sin(t * 2 + i) : 0.2, actif ? 1 - Math.sin(t * 2 + i) : 0.2);
        });
      },
    };
  },
};

// Rideau de velours plissé (une moitié).
function rideau(mat, largeur, hauteur) {
  const geo = new THREE.PlaneGeometry(largeur, hauteur, 40, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / largeur) * 16 * Math.PI) * 0.08);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat('#8e1b2b', { rugosite: 0.85, double: true }));
  return m;
}

// Panneau « Ce soir » : titre et année en texte, et surtitres pendant les lectures.
function panneau(oeuvre) {
  const L = 1024;
  const Hp = 160;
  const canvas = document.createElement('canvas');
  canvas.width = L;
  canvas.height = Hp;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const ecrire = (lignes, { titre = false } = {}) => {
    ctx.fillStyle = '#1a0710';
    ctx.fillRect(0, 0, L, Hp);
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, L - 12, Hp - 12);
    ctx.fillStyle = '#f6e7c8';
    ctx.textAlign = 'center';
    if (titre) {
      ctx.font = '600 30px Georgia, serif';
      ctx.fillStyle = '#e8b64c';
      ctx.fillText('CE SOIR', L / 2, 46);
      ctx.fillStyle = '#f6e7c8';
      ctx.font = '700 44px Georgia, serif';
      ctx.fillText(`${oeuvre.titre} · ${oeuvre.annee}`.slice(0, 44), L / 2, 104);
      ctx.font = '22px system-ui, sans-serif';
      ctx.fillStyle = '#c9b8a0';
      ctx.fillText('Entrée : lever le rideau', L / 2, 140);
    } else {
      ctx.font = 'italic 30px Georgia, serif';
      lignes.forEach((l, i) => ctx.fillText(l, L / 2, 66 + i * 40 - (lignes.length - 1) * 20));
    }
    texture.needsUpdate = true;
  };
  ecrire([], { titre: true });
  return { texture, ecrire, ctx, L };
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

export function creerSpectacle(oeuvre, mat, biome) {
  const r = aleaGraine(hacherTexte(oeuvre.id));
  const g = new THREE.Group();
  const bois = mat('#5a3a22', { rugosite: 0.75 });
  const or = mat('#e8b64c', { rugosite: 0.35, metal: 0.8 });
  const velours = mat('#6e1424', { rugosite: 0.9 });
  // Plateau, nez de scène et cadre de scène.
  g.add(boite(bois, 6.8, PLATEAU, 3.6, 0, PLATEAU / 2, Z_SCENE));
  g.add(boite(or, 6.9, 0.08, 0.1, 0, PLATEAU, Z_SCENE + 1.8));
  for (const x of [-3.5, 3.5]) {
    g.add(boite(velours, 0.5, 5.6, 0.5, x, 2.8, Z_SCENE + 1.3));
    g.add(cylindre(or, 0.08, 0.08, 5.6, x + Math.sign(x) * -0.27, 2.8, Z_SCENE + 1.56, 8));
  }
  g.add(boite(velours, 7.5, 0.9, 0.5, 0, 5.9, Z_SCENE + 1.3));
  g.add(boite(mat('#2a0a14'), 6.6, 5.2, 0.1, 0, 3.3, Z_SCENE - 1.75));
  // Rampe de lumières au nez de scène.
  for (let i = 0; i < 9; i++) {
    const lampe = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat('#fff1c8', { emissif: '#ffd36a', intensite: 1.5 }));
    lampe.position.set(-3 + i * 0.75, PLATEAU + 0.06, Z_SCENE + 1.65);
    lampe.userData.sansContour = true;
    g.add(lampe);
  }
  // Le spectacle, sur le plateau.
  const plateau = new THREE.Group();
  plateau.position.set(0, PLATEAU, Z_SCENE);
  g.add(plateau);
  const construire = SPECTACLES[oeuvre.id] ?? SPECTACLES.abstraite;
  const spectacle = construire({ mat, scene: plateau, r });
  const poursuites = [poursuite('#fff1c8', -1.4, Z_SCENE + 0.2), poursuite('#ffd0e0', 1.4, Z_SCENE + 0.2), poursuite('#cfe4ff', 0, Z_SCENE - 0.4, 5.5, 1.3)];
  poursuites.forEach((p) => {
    p.visible = false;
    g.add(p);
  });
  // Rideaux : deux moitiés qui coulissent vers les côtés.
  const rideaux = [-1, 1].map((cote) => {
    const pivot = new THREE.Group();
    pivot.position.set(cote * 3.3, PLATEAU, Z_SCENE + 1.1);
    const m = rideau(mat, 3.4, 4.9);
    m.position.set(-cote * 1.7, 2.45, 0);
    pivot.add(m);
    g.add(pivot);
    return pivot;
  });
  const affiche = panneau(oeuvre);
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 0.656),
    courber(new THREE.MeshBasicMaterial({ map: affiche.texture, toneMapped: false })),
  );
  plaque.position.set(0, 5.9, Z_SCENE + 1.57);
  plaque.userData.sansContour = true;
  plaque.userData.sansOmbre = true;
  g.add(plaque);

  const evocation = sonDe(oeuvre, 'Spectacle vivant');
  const texte = TEXTES[oeuvre.id];
  const lecture = Boolean(texte);
  let progression = null;
  let derniereLigne = '';
  const etat = { actif: false, debut: 0, t: 0, ouverture: 0 };
  const fermer = () => {
    etat.actif = false;
    if (lecture && lectureEnCours(oeuvre.id)) arreterLecture();
    progression = null;
    derniereLigne = '';
    affiche.ecrire([], { titre: true });
  };

  return {
    groupe: g,
    collisions: [
      { x: -2.4, z: Z_SCENE, r: 1.4 },
      { x: 0, z: Z_SCENE, r: 1.4 },
      { x: 2.4, z: Z_SCENE, r: 1.4 },
      { x: -3.5, z: Z_SCENE + 1.3, r: 0.5 },
      { x: 3.5, z: Z_SCENE + 1.3, r: 0.5 },
    ],
    libelleAction: 'Lever le rideau',
    annonceActivation: lecture ? `Le rideau se lève : lecture à voix haute de « ${oeuvre.titre} ». Le texte est aussi dans la fiche.` : `Le rideau se lève sur « ${oeuvre.titre} ».`,
    activer() {
      etat.actif = true;
      etat.debut = etat.t;
      // Lecture à voix haute (poème) ou musique de scène.
      if (lecture) progression = voixDisponible() ? lireTexte(oeuvre.id, texte) : null;
      else if (evocation) lecteur().jouer(oeuvre, evocation);
    },
    estActif: () => etat.actif,
    animer(t, c) {
      etat.t = t;
      if (etat.actif) {
        if (!lecture && evocation && lecteur().courant?.id !== oeuvre.id) fermer();
        else if (c.distance > (lecture ? 16 : 30)) fermer();
      }
      const cible = etat.actif ? 1 : 0;
      etat.ouverture = c.reduit ? cible : etat.ouverture + (cible - etat.ouverture) * Math.min(1, c.dt * 1.6);
      const o = lisse(etat.ouverture);
      rideaux.forEach((p) => {
        p.scale.x = 1 - 0.82 * o;
      });
      poursuites.forEach((p, i) => {
        p.visible = o > 0.3;
        if (p.visible && !c.reduit && i < 2) p.position.x = (i ? 1 : -1) * (1.4 + Math.sin(t * 0.6 + i) * 0.6);
      });
      if (c.distance < 30) spectacle.animer(t, etat.actif && o > 0.5, c);
      // Surtitres : la phrase en cours de lecture.
      if (lecture && etat.actif) {
        const v = progression?.() ?? 0;
        const f = c.reduit ? 1 : Math.max(v, Math.min(0.98, ((t - etat.debut) * 13) / texte.length));
        const phrases = texte.split(/(?<=[.!?…])\s+/);
        let k = 0;
        let courante = phrases[phrases.length - 1];
        for (const p of phrases) {
          k += p.length + 1;
          if (k / texte.length >= f) {
            courante = p;
            break;
          }
        }
        if (courante !== derniereLigne) {
          derniereLigne = courante;
          affiche.ctx.font = 'italic 30px Georgia, serif';
          affiche.ecrire(decouper(affiche.ctx, courante, affiche.L - 60).slice(0, 3));
        }
      }
    },
    liberer() {
      if (lecture && lectureEnCours(oeuvre.id)) arreterLecture();
      affiche.texture.dispose();
    },
  };
}
