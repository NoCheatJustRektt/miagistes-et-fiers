// Assemblage du monde d'une planète : terrain, ciel, astre, décors, présentoirs, vaisseau.
// Client uniquement.
import * as THREE from 'three';
import { RAYON_AIRE, creerRelief, disposerSurface } from '@/lib/surface';
import { aleatoire, graineDe } from '@/lib/bruit';
import { biomeDe } from '@/lib/biomes';
import { dansPlage } from '@/lib/graphe';
import { contourner, courber, courberTout, creerCiel, creerMateriauSol, creerParticules, fabriqueMateriaux } from './materiaux';
import { creerAstre, creerDecors } from './decors';
import { appliquerPlagePresentoir, creerPresentoir, emprisePresentoir } from './presentoirs';
import { creerExplorateur } from './explorateur';

const TAILLE_VOXEL = 2;
const MARGE_TERRAIN = 70;

// --- Terrain ---
function creerTerrainLisse(materiau, hauteur, rayon, mobile) {
  const taille = rayon * 2;
  const segments = mobile ? 96 : 140;
  const geo = new THREE.PlaneGeometry(taille, taille, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, hauteur(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, materiau);
  mesh.receiveShadow = true;
  mesh.name = 'Sol';
  return mesh;
}

// Textures pixelisées des blocs : dessus et côtés (bande d'herbe en haut du côté).
function textureBloc(dessus, cote, graine, estCote) {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 32;
  const ctx = c.getContext('2d');
  const alea = aleatoire(graine);
  const base = new THREE.Color();
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 16; x++) {
      const herbe = !estCote || y < 5 + (x % 3 === 0 ? 1 : 0);
      base.set(herbe ? dessus : cote).multiplyScalar(0.85 + alea() * 0.3);
      ctx.fillStyle = base.getStyle();
      ctx.fillRect(x, y, 1, 1);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

function materiauxBloc(dessus, cote, graine) {
  const m = (estCote) => courber(new THREE.MeshStandardMaterial({ map: textureBloc(dessus, cote, graine + (estCote ? 1 : 0), estCote), roughness: 0.95 }));
  const flanc = m(true);
  const haut = m(false);
  const bas = courber(new THREE.MeshStandardMaterial({ color: cote, roughness: 1 }));
  // Ordre des faces d'une BoxGeometry : +x, -x, +y, -y, +z, -z.
  return [flanc, flanc, haut, bas, flanc, flanc];
}

function creerTerrainVoxel(biome, carte, hauteur, rayon, mobile) {
  const [herbe, terre] = biome.sol.couleurs;
  const sortes = {
    herbe: materiauxBloc(herbe, terre, 11),
    sable: materiauxBloc(biome.sol.chemin, '#b08a4a', 12),
    pierre: materiauxBloc('#8a8f98', '#6a6f78', 13),
  };
  const cellules = { herbe: [], sable: [], pierre: [] };
  const n = Math.ceil(rayon / TAILLE_VOXEL);
  const rayonMax = rayon * (mobile ? 0.8 : 1);
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) {
      const x = (i + 0.5) * TAILLE_VOXEL;
      const z = (j + 0.5) * TAILLE_VOXEL;
      const r = Math.hypot(x, z);
      if (r > rayonMax) continue;
      const sorte = r < RAYON_AIRE ? 'pierre' : Math.abs(r - carte.rayonSentier) < 1.7 ? 'sable' : 'herbe';
      cellules[sorte].push([x, hauteur(x, z), z]);
    }
  const geo = new THREE.BoxGeometry(TAILLE_VOXEL, TAILLE_VOXEL * 2, TAILLE_VOXEL);
  geo.translate(0, -TAILLE_VOXEL, 0);
  const groupe = new THREE.Group();
  groupe.name = 'Sol';
  const m = new THREE.Matrix4();
  for (const [sorte, liste] of Object.entries(cellules)) {
    if (!liste.length) continue;
    const inst = new THREE.InstancedMesh(geo, sortes[sorte], liste.length);
    liste.forEach(([x, y, z], k) => inst.setMatrixAt(k, m.makeTranslation(x, y, z)));
    inst.receiveShadow = true;
    inst.castShadow = !mobile;
    inst.frustumCulled = false;
    groupe.add(inst);
  }
  // Repères de l'aire d'atterrissage.
  const repere = new THREE.Mesh(new THREE.RingGeometry(RAYON_AIRE - 1.3, RAYON_AIRE - 0.9, 48), courber(new THREE.MeshBasicMaterial({ color: biome.accent })));
  repere.rotation.x = -Math.PI / 2;
  repere.position.y = 0.03;
  groupe.add(repere);
  return groupe;
}

// --- Monde complet ---
export function creerMonde({ planete, plage, modeleVaisseau, preparerVaisseau, mobile }) {
  const biome = biomeDe(planete.nom);
  const graine = graineDe(planete.id);
  const alea = aleatoire(graine);
  const carte = disposerSurface(planete.oeuvres.length, graine % 1000);
  // Les grandes œuvres (platines, sculptures) demandent un terrain plat et dégagé plus large.
  for (const e of carte.expositions) e.emprise = emprisePresentoir(biome);
  const relief = creerRelief(carte, biome.sol.relief, { paliers: biome.sol.style === 8 ? 1 : 0 });
  const voxel = biome.sol.style === 8;
  const hauteur = voxel
    ? (x, z) => relief((Math.floor(x / TAILLE_VOXEL) + 0.5) * TAILLE_VOXEL, (Math.floor(z / TAILLE_VOXEL) + 0.5) * TAILLE_VOXEL)
    : relief;
  const mat = fabriqueMateriaux(biome);
  const racine = new THREE.Group();
  const rayonTerrain = carte.rayonMonde + MARGE_TERRAIN;

  // Sol.
  const sol = creerMateriauSol(biome, carte);
  racine.add(voxel ? creerTerrainVoxel(biome, carte, hauteur, rayonTerrain, mobile) : creerTerrainLisse(sol.materiau, hauteur, rayonTerrain, mobile));

  // Ciel et astre (suivent la caméra).
  const ciel = creerCiel(biome);
  const astre = creerAstre(biome);
  const groupeCiel = new THREE.Group();
  groupeCiel.add(ciel.mesh, astre.objet);

  // Décors.
  const decors = creerDecors({ biome, carte, relief: hauteur, mat, alea, mobile });
  racine.add(decors.objet);
  const collisions = [...decors.collisions];

  // Présentoirs.
  const matAnneau = courber(new THREE.MeshBasicMaterial({ color: biome.accent, transparent: true, opacity: 0.75, depthWrite: false }));
  const presentoirs = planete.oeuvres.map((oeuvre, i) => {
    const e = carte.expositions[i];
    const p = creerPresentoir(oeuvre, biome, mat, { mobile });
    // Contours encrés (la toile de l'œuvre en est exclue).
    if (biome.toon) contourner(p.groupe, 0.05);
    courberTout(p.groupe);
    p.groupe.position.set(e.x, hauteur(e.x, e.z), e.z);
    p.groupe.rotation.y = e.rotY;
    const anneau = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.35, 40), matAnneau);
    anneau.rotation.x = -Math.PI / 2;
    anneau.position.set(0, 0.04, 2.6);
    p.groupe.add(anneau);
    racine.add(p.groupe);
    // Collisions déclarées en coordonnées locales du présentoir.
    const cos = Math.cos(e.rotY);
    const sin = Math.sin(e.rotY);
    for (const c of p.collisions) collisions.push({ x: e.x + c.x * cos + c.z * sin, z: e.z - c.x * sin + c.z * cos, r: c.r });
    appliquerPlagePresentoir(p, dansPlage(oeuvre, plage));
    const devant = { x: e.x + Math.sin(e.rotY) * 4, z: e.z + Math.cos(e.rotY) * 4 };
    return { ...p, oeuvre, x: e.x, z: e.z, rotY: e.rotY, devant };
  });

  // Vaisseau posé au centre de l'aire.
  const vaisseau = preparerVaisseau(modeleVaisseau);
  const pivotVaisseau = new THREE.Group();
  pivotVaisseau.scale.setScalar(2.1);
  pivotVaisseau.add(vaisseau.modele);
  const groupeVaisseau = new THREE.Group();
  groupeVaisseau.add(pivotVaisseau);
  groupeVaisseau.rotation.y = Math.PI * 0.75;
  vaisseau.modele.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  courberTout(groupeVaisseau);
  racine.add(groupeVaisseau);
  collisions.push({ x: 0, z: 0, r: 3.6 });

  // Explorateur.
  const explorateur = creerExplorateur(biome, mat);
  courberTout(explorateur.objet);
  racine.add(explorateur.objet);

  // Particules.
  const particules = creerParticules(biome, alea, { mobile });
  racine.add(particules.points);

  return {
    biome,
    carte,
    hauteur,
    racine,
    groupeCiel,
    ciel,
    astre,
    sol,
    decors,
    presentoirs,
    vaisseau,
    groupeVaisseau,
    explorateur,
    particules,
    collisions,
    limite: carte.rayonMonde + 12,
  };
}
