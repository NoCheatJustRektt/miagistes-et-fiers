'use client';

// Chargé uniquement côté client (next/dynamic, ssr: false) : les imports Three.js/GSAP sont sûrs ici.
import { useEffect, useMemo, useRef } from 'react';
import ForceGraph3D from '3d-force-graph';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import SpriteText from 'three-spritetext';
import gsap from 'gsap';
import { couleurAnnee } from '@/lib/couleurs';
import { dansPlage, idDe } from '@/lib/graphe';
import styles from './Espace3D.module.css';

const OPACITE_HORS_PLAGE = 0.1;
const SEUIL_MOBILE = 700;
const SEUIL_ANNEAU = 4;
const DUREE_PIVOT_S = 0.6;
const COULEUR_ACCENT = 0x7fb2ff;
const COULEUR_REACTEUR = 0x62b4ff;
const URL_MODELES = {
  planete: '/models/planete.glb',
  anneau: '/models/anneau.glb',
  vaisseau: '/models/vaisseau.glb',
};

const cacheModeles = new Map();

const echapper = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const formaterPeriode = (p) => (p.anneeMin === p.anneeMax ? `${p.anneeMin}` : `${p.anneeMin}–${p.anneeMax}`);

const formaterNbOeuvres = (n) => `${n} œuvre${n > 1 ? 's' : ''}`;

const estPlaneteActive = (planete, plage) => planete.oeuvres.some((o) => dansPlage(o, plage));

const rayonPlanete = (planete) => 4.2 + Math.sqrt(Math.max(1, planete.oeuvres.length)) * 2.1;

function formaterInfobulleRoute(route, parId) {
  const nomA = parId.get(idDe(route.source))?.nom ?? idDe(route.source);
  const nomB = parId.get(idDe(route.target))?.nom ?? idDe(route.target);
  const raisons = [...new Set((route.liens ?? []).map((l) => l.raison).filter(Boolean))];
  const titre = `<strong>${echapper(nomA)} ↔ ${echapper(nomB)}</strong>`;
  if (raisons.length === 0) {
    const n = route.liens?.length ?? 0;
    return `${titre}<br/>${n} lien${n > 1 ? 's' : ''}`;
  }
  const lignes = raisons.map((r) => `<li>${echapper(r)}</li>`).join('');
  return `${titre}<ul style="margin:4px 0 0;padding-left:16px">${lignes}</ul>`;
}

async function chargerModele(loader, url) {
  if (cacheModeles.has(url)) return cacheModeles.get(url);
  try {
    const gltf = await loader.loadAsync(url);
    cacheModeles.set(url, gltf.scene);
    return gltf.scene;
  } catch {
    return null;
  }
}

// Clone géométries et matériaux pour isoler chaque instance : three-forcegraph dispose les objets lors d'un refresh.
function clonerModele(modele) {
  const clone = modele.clone(true);
  clone.traverse((enfant) => {
    if (!enfant.isMesh) return;
    if (enfant.geometry) enfant.geometry = enfant.geometry.clone();
    if (Array.isArray(enfant.material)) {
      enfant.material = enfant.material.map((m) => m.clone());
    } else if (enfant.material) {
      enfant.material = enfant.material.clone();
    }
  });
  return clone;
}

function libererMateriau(mat) {
  if (!mat) return;
  if (Array.isArray(mat)) {
    mat.forEach(libererMateriau);
    return;
  }
  if (mat.map) mat.map.dispose();
  mat.dispose();
}

function libererObjet(obj) {
  if (!obj) return;
  obj.traverse((enfant) => {
    if (enfant.geometry) enfant.geometry.dispose();
    if (enfant.material) libererMateriau(enfant.material);
  });
}

function listerMateriaux(racine) {
  const resultats = [];
  racine.traverse((enfant) => {
    if (!enfant.isMesh || !enfant.material) return;
    const liste = Array.isArray(enfant.material) ? enfant.material : [enfant.material];
    for (const mat of liste) resultats.push(mat);
  });
  return resultats;
}

function creerPlaneteRepli(segments) {
  const groupe = new THREE.Group();
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(1, segments, segments),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.08 }),
  );
  sphere.name = 'Surface';
  groupe.add(sphere);
  return groupe;
}

function creerAnneauRepli(segments) {
  const groupe = new THREE.Group();
  const geometrie = new THREE.RingGeometry(1.25, 1.8, segments * 2);
  geometrie.rotateX(-Math.PI / 2);
  const anneau = new THREE.Mesh(
    geometrie,
    new THREE.MeshStandardMaterial({
      color: 0xdce6ff,
      roughness: 0.55,
      metalness: 0.15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
    }),
  );
  anneau.name = 'Anneau';
  groupe.add(anneau);
  return groupe;
}

function creerVaisseauRepli() {
  const groupe = new THREE.Group();
  const geomCoque = new THREE.ConeGeometry(0.75, 4.0, 8);
  geomCoque.rotateX(-Math.PI / 2);
  const coque = new THREE.Mesh(
    geomCoque,
    new THREE.MeshStandardMaterial({ color: 0xcbd6f2, roughness: 0.35, metalness: 0.55 }),
  );
  coque.name = 'Coque';

  const geomReacteurs = new THREE.CylinderGeometry(0.4, 0.48, 0.32, 12);
  geomReacteurs.rotateX(Math.PI / 2);
  const reacteurs = new THREE.Mesh(
    geomReacteurs,
    new THREE.MeshStandardMaterial({
      color: 0x99cdff,
      emissive: COULEUR_REACTEUR,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );
  reacteurs.name = 'Reacteurs';
  reacteurs.position.z = 1.95;

  groupe.add(coque, reacteurs);
  return groupe;
}

function preparerVaisseau(modele) {
  const cibleReacteurs = modele.getObjectByName('Reacteurs');
  const materiauxReacteurs = (cibleReacteurs ? listerMateriaux(cibleReacteurs) : []).map((mat) => {
    if (mat.emissive && mat.emissive.getHex() === 0) {
      mat.emissive.setHex(COULEUR_REACTEUR);
    }
    const intensiteBase = mat.emissiveIntensity > 0 ? mat.emissiveIntensity : 1.2;
    if ('emissiveIntensity' in mat) mat.emissiveIntensity = intensiteBase;
    return { mat, intensiteBase };
  });

  const geomLueur = new THREE.ConeGeometry(0.42, 1.35, 12);
  geomLueur.rotateX(Math.PI / 2);
  const matLueur = new THREE.MeshBasicMaterial({
    color: COULEUR_REACTEUR,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lueur = new THREE.Mesh(geomLueur, matLueur);
  lueur.position.z = 2.55;
  modele.add(lueur);

  return { modele, materiauxReacteurs, lueur };
}

function creerTextureEtoile() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const degrade = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  degrade.addColorStop(0, 'rgba(255,255,255,1)');
  degrade.addColorStop(0.35, 'rgba(225,238,255,0.8)');
  degrade.addColorStop(1, 'rgba(225,238,255,0)');
  ctx.fillStyle = degrade;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

function creerChampEtoiles(nbEtoiles) {
  const positions = new Float32Array(nbEtoiles * 3);
  const couleurs = new Float32Array(nbEtoiles * 3);
  const palette = [
    new THREE.Color('#f5f7ff'),
    new THREE.Color('#b9d4ff'),
    new THREE.Color('#ffe7b8'),
    new THREE.Color('#d8d2ff'),
  ];

  // Générateur déterministe pour un ciel équilibré d'une visite à l'autre.
  let graine = 20260406;
  const alea = () => {
    graine = (graine * 1664525 + 1013904223) >>> 0;
    return graine / 4294967296;
  };

  for (let i = 0; i < nbEtoiles; i++) {
    const theta = alea() * Math.PI * 2;
    const cosPhi = 2 * alea() - 1;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const rayon = 800 + alea() * 1400;
    positions[i * 3] = rayon * sinPhi * Math.cos(theta);
    positions[i * 3 + 1] = rayon * cosPhi;
    positions[i * 3 + 2] = rayon * sinPhi * Math.sin(theta);

    const teinte = palette[Math.floor(alea() * palette.length)];
    const eclat = 0.65 + alea() * 0.35;
    couleurs[i * 3] = teinte.r * eclat;
    couleurs[i * 3 + 1] = teinte.g * eclat;
    couleurs[i * 3 + 2] = teinte.b * eclat;
  }

  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometrie.setAttribute('color', new THREE.BufferAttribute(couleurs, 3));

  const texture = creerTextureEtoile();
  const materiau = new THREE.PointsMaterial({
    size: 11,
    map: texture,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geometrie, materiau);
  points.frustumCulled = false;
  return {
    points,
    liberer() {
      geometrie.dispose();
      materiau.dispose();
      texture.dispose();
    },
  };
}

function appliquerEtatPlanete(ctrl, active, courante) {
  const facteur = active ? 1 : OPACITE_HORS_PLAGE;
  for (const { mat, baseOpacity } of ctrl.materiaux) {
    const opacite = active ? baseOpacity : OPACITE_HORS_PLAGE;
    const transparent = opacite < 1;
    if (mat.transparent !== transparent) {
      mat.transparent = transparent;
      mat.needsUpdate = true;
    }
    mat.opacity = opacite;
    mat.depthWrite = !transparent;
  }

  ctrl.label.material.opacity = facteur;
  ctrl.halo.visible = courante;
  for (const { mat, baseOpacity } of ctrl.materiauxHalo) {
    mat.opacity = active ? baseOpacity : baseOpacity * 0.35;
  }
}

function creerObjetPlanete(planete, { modeles, segments, active, courante }) {
  const rayon = rayonPlanete(planete);
  const couleur = new THREE.Color(couleurAnnee(planete.anneeMoyenne));
  const groupe = new THREE.Group();
  const corps = new THREE.Group();
  corps.scale.setScalar(rayon);

  const materiaux = [];
  const modelePlanete = modeles.planete ? clonerModele(modeles.planete) : creerPlaneteRepli(segments);
  const cibleSurface = modelePlanete.getObjectByName('Surface') ?? modelePlanete;
  for (const mat of listerMateriaux(cibleSurface)) {
    if (mat.color) mat.color.copy(couleur);
    if (mat.emissive) {
      mat.emissive.copy(couleur);
      mat.emissiveIntensity = 0.16;
    }
  }
  for (const mat of listerMateriaux(modelePlanete)) {
    materiaux.push({ mat, baseOpacity: mat.opacity ?? 1 });
  }
  corps.add(modelePlanete);

  const aAnneau = planete.oeuvres.length >= SEUIL_ANNEAU;
  if (aAnneau) {
    const modeleAnneau = modeles.anneau ? clonerModele(modeles.anneau) : creerAnneauRepli(segments);
    const teinteAnneau = new THREE.Color(0xdce6ff).lerp(couleur, 0.45);
    const cibleAnneau = modeleAnneau.getObjectByName('Anneau') ?? modeleAnneau;
    for (const mat of listerMateriaux(cibleAnneau)) {
      if (mat.color) mat.color.copy(teinteAnneau);
      mat.side = THREE.DoubleSide;
    }
    for (const mat of listerMateriaux(modeleAnneau)) {
      materiaux.push({ mat, baseOpacity: mat.opacity ?? 0.65 });
    }
    modeleAnneau.rotation.set(0.28, 0, -0.22);
    corps.add(modeleAnneau);
  }

  // Halo distinct de l'anneau planétaire pour signaler la planète d'où l'on vient.
  const halo = new THREE.Group();
  const rayonHalo = aAnneau ? 2.05 : 1.42;
  const matTore = new THREE.MeshBasicMaterial({
    color: COULEUR_ACCENT,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const tore = new THREE.Mesh(new THREE.TorusGeometry(rayonHalo, 0.045, 10, segments * 2), matTore);
  tore.rotation.set(Math.PI / 2 - 0.18, 0, 0.18);

  const matAura = new THREE.MeshBasicMaterial({
    color: COULEUR_ACCENT,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const aura = new THREE.Mesh(new THREE.SphereGeometry(1.18, 16, 16), matAura);
  halo.add(tore, aura);
  corps.add(halo);

  // L'année reste toujours écrite en texte au-dessus de la planète (accessibilité daltonisme).
  const label = new SpriteText(
    `${planete.nom} · ${formaterPeriode(planete)}\n${formaterNbOeuvres(planete.oeuvres.length)}`,
    3.8,
    '#f2f2f2',
  );
  label.fontFace = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  label.fontWeight = '600';
  label.backgroundColor = 'rgba(5, 6, 13, 0.78)';
  label.borderColor = couleurAnnee(planete.anneeMoyenne);
  label.borderWidth = 0.35;
  label.borderRadius = 1.6;
  label.padding = [2.4, 1.3];
  label.material.depthWrite = false;
  label.position.set(0, rayon + 6.2, 0);

  groupe.add(corps, label);

  const ctrl = {
    corps,
    label,
    halo,
    materiaux,
    materiauxHalo: [
      { mat: matTore, baseOpacity: 0.92 },
      { mat: matAura, baseOpacity: 0.2 },
    ],
  };
  appliquerEtatPlanete(ctrl, active, courante);

  return { groupe, ctrl };
}

export default function Espace3D({ galaxie, plage, planeteCouranteId, cibleId, reduit, onSauter }) {
  const conteneurRef = useRef(null);
  const grapheRef = useRef(null);
  const objetsPlanetesRef = useRef(new Map());
  const vaisseauRef = useRef(null);
  const cameraInitialiseeRef = useRef(false);
  const tweensSautRef = useRef([]);
  const mobileRef = useRef(false);

  const onSauterRef = useRef(onSauter);
  const plageRef = useRef(plage);
  const planeteCouranteIdRef = useRef(planeteCouranteId);
  const cibleIdRef = useRef(cibleId);
  const reduitRef = useRef(reduit);
  const appliquerSautRef = useRef(() => {});

  useEffect(() => {
    onSauterRef.current = onSauter;
    plageRef.current = plage;
    planeteCouranteIdRef.current = planeteCouranteId;
    cibleIdRef.current = cibleId;
    reduitRef.current = reduit;
  });

  // Création de la scène 3D (une fois par galaxie).
  useEffect(() => {
    const el = conteneurRef.current;
    if (!el) return undefined;

    let demonte = false;
    cameraInitialiseeRef.current = false;
    objetsPlanetesRef.current.clear();

    const mobile = window.innerWidth < SEUIL_MOBILE;
    mobileRef.current = mobile;
    const segments = mobile ? 16 : 28;
    const modeles = { planete: null, anneau: null, vaisseau: null };

    const donnees = structuredClone({ nodes: galaxie.planetes, links: galaxie.routes });
    const parId = new Map(donnees.nodes.map((n) => [n.id, n]));

    const construireNoeud = (planete) => {
      const { groupe, ctrl } = creerObjetPlanete(planete, {
        modeles,
        segments,
        active: estPlaneteActive(planete, plageRef.current),
        courante: planete.id === planeteCouranteIdRef.current,
      });
      objetsPlanetesRef.current.set(planete.id, ctrl);
      return groupe;
    };

    const graphe = new ForceGraph3D(el, { controlType: 'orbit' })
      .graphData(donnees)
      .backgroundColor('#05060d')
      .showNavInfo(false)
      .enableNodeDrag(false)
      .warmupTicks(120)
      .cooldownTicks(1)
      .nodeThreeObject(construireNoeud)
      .nodeThreeObjectExtend(false)
      .nodeLabel((n) => `<strong>${echapper(n.nom)}</strong> · ${formaterPeriode(n)} (${formaterNbOeuvres(n.oeuvres.length)})`)
      .linkOpacity(1)
      .linkWidth((l) => 0.45 + Math.min(l.liens?.length ?? 1, 6) * 0.4)
      .linkHoverPrecision(3)
      .linkLabel((l) => formaterInfobulleRoute(l, parId))
      .linkDirectionalParticleSpeed(0.004)
      .linkDirectionalParticleWidth(1.5)
      .linkDirectionalParticleColor(() => 'rgba(185, 220, 255, 0.9)')
      .onNodeClick((n) => onSauterRef.current(n.id))
      .width(el.clientWidth)
      .height(el.clientHeight);

    graphe.d3Force('link')?.distance(72);
    graphe.d3Force('charge')?.strength(-220);
    // Rappel gravitationnel doux : évite que des composantes connexes sans route entre elles ne s'éloignent à l'infini.
    graphe.d3Force('gravite', (alpha) => {
      for (const n of donnees.nodes) {
        n.vx -= (n.x ?? 0) * alpha * 0.08;
        n.vy -= (n.y ?? 0) * alpha * 0.14;
        n.vz -= (n.z ?? 0) * alpha * 0.08;
      }
    });
    graphe.renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1 : 2));

    const controls = graphe.controls();
    if (controls && 'enableDamping' in controls) {
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
    }

    const scene = graphe.scene();
    const camera = graphe.camera();
    const etoiles = creerChampEtoiles(mobile ? 700 : 2200);
    scene.add(etoiles.points);

    // Three.js ne rend les enfants de la caméra (le vaisseau) que si la caméra est dans la scène.
    scene.add(camera);
    const vaisseauAncre = new THREE.Group();
    vaisseauAncre.position.set(0, mobile ? -2.4 : -3.6, mobile ? -12.5 : -11.5);
    vaisseauAncre.scale.setScalar(mobile ? 0.58 : 0.72);
    vaisseauAncre.rotation.x = 0.22;

    const vaisseauPivot = new THREE.Group();
    const vaisseauActif = preparerVaisseau(creerVaisseauRepli());
    vaisseauPivot.add(vaisseauActif.modele);
    vaisseauAncre.add(vaisseauPivot);

    // Éclairage de proximité sur la caméra pour sculpter le vaisseau sans éclairer les planètes lointaines.
    const lumiereCoque = new THREE.PointLight(0xdce8ff, 2.4, 18);
    lumiereCoque.position.set(1.6, -1.0, -9.0);
    const lumiereReacteurs = new THREE.PointLight(COULEUR_REACTEUR, 1.5, 10);
    lumiereReacteurs.position.set(0, mobile ? -2.4 : -3.6, -9.0);

    camera.add(vaisseauAncre, lumiereCoque, lumiereReacteurs);

    vaisseauRef.current = {
      ancre: vaisseauAncre,
      pivot: vaisseauPivot,
      actuel: vaisseauActif,
      lumiereReacteurs,
    };

    const placerCameraInitiale = () => {
      if (demonte || cameraInitialiseeRef.current) return;
      const noeuds = graphe.graphData().nodes;
      if (!noeuds.length || noeuds[0].x === undefined) return;
      cameraInitialiseeRef.current = true;

      const courante = planeteCouranteIdRef.current
        ? noeuds.find((n) => n.id === planeteCouranteIdRef.current)
        : null;

      if (courante) {
        const px = courante.x ?? 0;
        const py = courante.y ?? 0;
        const pz = courante.z ?? 0;
        const norm = Math.hypot(px, py, pz);
        const ux = norm > 1 ? px / norm : 0;
        const uy = norm > 1 ? py / norm : 0;
        const uz = norm > 1 ? pz / norm : 1;
        const dist = rayonPlanete(courante) * 4.5 + 52;
        graphe.cameraPosition(
          { x: px + ux * dist, y: py + uy * dist + 18, z: pz + uz * dist },
          { x: px, y: py, z: pz },
          0,
        );
      } else {
        // Cadrage direct depuis les positions simulées : onEngineStop s'exécute avant la copie dans obj.position.
        let cx = 0;
        let cy = 0;
        let cz = 0;
        for (const n of noeuds) {
          cx += n.x ?? 0;
          cy += n.y ?? 0;
          cz += n.z ?? 0;
        }
        cx /= noeuds.length;
        cy /= noeuds.length;
        cz /= noeuds.length;

        let rayonGalaxie = 40;
        for (const n of noeuds) {
          const d = Math.hypot((n.x ?? 0) - cx, (n.y ?? 0) - cy, (n.z ?? 0) - cz) + rayonPlanete(n) * 2.4;
          if (d > rayonGalaxie) rayonGalaxie = d;
        }

        const vFov = (camera.fov * Math.PI) / 180;
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (camera.aspect || 1));
        const dist = (rayonGalaxie / Math.sin(Math.min(vFov, hFov) / 2)) * 1.15;
        // Léger décalage à droite du point visé sur bureau pour laisser respirer la scène à gauche du menu Destinations.
        const decalX = mobileRef.current ? 0 : rayonGalaxie * 0.18;
        graphe.cameraPosition(
          { x: cx + decalX, y: cy + dist * 0.24, z: cz + dist * 0.97 },
          { x: cx + decalX, y: cy, z: cz },
          0,
        );
      }

      controls?.update?.();
      if (cibleIdRef.current) appliquerSautRef.current();
    };

    graphe.onEngineStop(placerCameraInitiale);
    grapheRef.current = graphe;

    const loader = new GLTFLoader();
    Promise.all([
      chargerModele(loader, URL_MODELES.planete),
      chargerModele(loader, URL_MODELES.anneau),
      chargerModele(loader, URL_MODELES.vaisseau),
    ]).then(([mPlanete, mAnneau, mVaisseau]) => {
      if (demonte) return;
      if (mPlanete || mAnneau) {
        modeles.planete = mPlanete;
        modeles.anneau = mAnneau;
        objetsPlanetesRef.current.clear();
        graphe.nodeThreeObject((p) => construireNoeud(p));
      }
      if (mVaisseau && vaisseauRef.current) {
        const ancien = vaisseauRef.current.actuel;
        vaisseauPivot.remove(ancien.modele);
        libererObjet(ancien.modele);
        const nouveau = preparerVaisseau(clonerModele(mVaisseau));
        vaisseauPivot.add(nouveau.modele);
        vaisseauRef.current.actuel = nouveau;
        if (cibleIdRef.current) appliquerSautRef.current();
      }
    });

    const observateur = new ResizeObserver(() => {
      const estMobile = window.innerWidth < SEUIL_MOBILE;
      mobileRef.current = estMobile;
      graphe.width(el.clientWidth).height(el.clientHeight);
      graphe.renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, estMobile ? 1 : 2));
      vaisseauAncre.position.set(0, estMobile ? -2.4 : -3.6, estMobile ? -12.5 : -11.5);
      vaisseauAncre.scale.setScalar(estMobile ? 0.58 : 0.72);
      lumiereReacteurs.position.set(0, estMobile ? -2.4 : -3.6, -9.0);
    });
    observateur.observe(el);

    return () => {
      demonte = true;
      observateur.disconnect();
      tweensSautRef.current.forEach((tw) => tw.kill());
      tweensSautRef.current = [];
      scene.remove(etoiles.points);
      etoiles.liberer();
      camera.remove(vaisseauAncre, lumiereCoque, lumiereReacteurs);
      libererObjet(vaisseauAncre);
      scene.remove(camera);
      objetsPlanetesRef.current.clear();
      vaisseauRef.current = null;
      graphe._destructor();
      grapheRef.current = null;
    };
  }, [galaxie]);

  // Atténuation hors plage, halo de planète courante et trafic des routes.
  useEffect(() => {
    const graphe = grapheRef.current;
    if (!graphe) return;

    const actifs = new Map(galaxie.planetes.map((p) => [p.id, estPlaneteActive(p, plage)]));
    for (const p of galaxie.planetes) {
      const ctrl = objetsPlanetesRef.current.get(p.id);
      if (ctrl) appliquerEtatPlanete(ctrl, actifs.get(p.id), p.id === planeteCouranteId);
    }

    const routeActive = (l) => Boolean(actifs.get(idDe(l.source)) && actifs.get(idDe(l.target)));
    const mobile = mobileRef.current;

    graphe
      .linkColor((l) => (routeActive(l) ? 'rgba(145, 190, 255, 0.55)' : 'rgba(145, 190, 255, 0.08)'))
      .linkDirectionalParticles((l) => {
        if (reduit || !routeActive(l)) return 0;
        return mobile ? 1 : Math.min(4, Math.max(1, l.liens?.length ?? 1));
      });
  }, [galaxie, plage, planeteCouranteId, reduit]);

  // Oscillation du vaisseau et rotation lente des planètes (désactivées si reduit).
  useEffect(() => {
    const vaisseau = vaisseauRef.current;
    if (!vaisseau) return undefined;

    if (reduit) {
      vaisseau.pivot.position.set(0, 0, 0);
      vaisseau.pivot.rotation.set(0, 0, 0);
      return undefined;
    }

    let rafId = 0;
    let precedent = performance.now();
    const animer = (maintenant) => {
      const dt = Math.min(0.1, (maintenant - precedent) / 1000);
      precedent = maintenant;
      const t = maintenant / 1000;
      const amp = mobileRef.current ? 0.6 : 1;

      vaisseau.pivot.position.y = Math.sin(t * 1.4) * 0.14 * amp;
      vaisseau.pivot.rotation.z = Math.sin(t * 0.95) * 0.038 * amp;
      vaisseau.pivot.rotation.x = Math.cos(t * 1.1) * 0.015 * amp;

      for (const ctrl of objetsPlanetesRef.current.values()) {
        ctrl.corps.rotation.y += dt * 0.08;
      }
      rafId = requestAnimationFrame(animer);
    };

    rafId = requestAnimationFrame(animer);
    return () => cancelAnimationFrame(rafId);
  }, [galaxie, reduit]);

  // Saut en hyperespace : pivot sur place de la caméra (~0,6 s) et poussée des réacteurs.
  useEffect(() => {
    const appliquerSaut = () => {
      const graphe = grapheRef.current;
      const vaisseau = vaisseauRef.current;
      if (!graphe || !vaisseau) return;

      tweensSautRef.current.forEach((tw) => tw.kill());
      tweensSautRef.current = [];

      const { materiauxReacteurs, lueur } = vaisseau.actuel;
      const { lumiereReacteurs } = vaisseau;

      if (!cibleId) {
        graphe.enableNavigationControls(true);
        for (const { mat, intensiteBase } of materiauxReacteurs) {
          if ('emissiveIntensity' in mat) mat.emissiveIntensity = intensiteBase;
        }
        lueur.scale.set(1, 1, 1);
        lueur.material.opacity = 0.42;
        lumiereReacteurs.intensity = 1.5;
        return;
      }

      if (!cameraInitialiseeRef.current) return;

      const cible = graphe.graphData().nodes.find((n) => n.id === cibleId);
      if (!cible) return;

      graphe.enableNavigationControls(false);

      const intensifier = (duree) => {
        for (const { mat, intensiteBase } of materiauxReacteurs) {
          if (!('emissiveIntensity' in mat)) continue;
          const cibleIntensite = Math.max(4.2, intensiteBase * 3.2);
          if (duree === 0) {
            mat.emissiveIntensity = cibleIntensite;
          } else {
            tweensSautRef.current.push(gsap.to(mat, { emissiveIntensity: cibleIntensite, duration: duree, ease: 'power2.in' }));
          }
        }
        if (duree === 0) {
          lueur.scale.set(1.5, 1.5, 2.8);
          lueur.material.opacity = 0.95;
          lumiereReacteurs.intensity = 6.5;
        } else {
          tweensSautRef.current.push(
            gsap.to(lueur.scale, { x: 1.5, y: 1.5, z: 2.8, duration: duree, ease: 'power2.in' }),
            gsap.to(lueur.material, { opacity: 0.95, duration: duree, ease: 'power2.in' }),
            gsap.to(lumiereReacteurs, { intensity: 6.5, duration: duree, ease: 'power2.in' }),
          );
        }
      };

      const camera = graphe.camera();
      const controls = graphe.controls();
      const cibleVec = new THREE.Vector3(cible.x ?? 0, cible.y ?? 0, cible.z ?? 0);

      intensifier(reduit ? 0 : 0.45);

      if (camera.position.distanceToSquared(cibleVec) < 1e-4) return;

      const direction = cibleVec.clone().sub(camera.position).normalize();
      const haut = Math.abs(direction.dot(camera.up)) > 0.99 ? new THREE.Vector3(0, 0, 1) : camera.up;
      const matrice = new THREE.Matrix4().lookAt(camera.position, cibleVec, haut);
      const qDebut = camera.quaternion.clone();
      const qFin = new THREE.Quaternion().setFromRotationMatrix(matrice);

      if (reduit) {
        camera.quaternion.copy(qFin);
        controls?.target?.copy(cibleVec);
        return;
      }

      const etatPivot = { t: 0 };
      tweensSautRef.current.push(
        gsap.to(etatPivot, {
          t: 1,
          duration: DUREE_PIVOT_S,
          ease: 'power2.inOut',
          onUpdate: () => {
            camera.quaternion.slerpQuaternions(qDebut, qFin, etatPivot.t);
          },
          onComplete: () => {
            controls?.target?.copy(cibleVec);
          },
        }),
      );
    };

    appliquerSautRef.current = appliquerSaut;
    appliquerSaut();

    return () => {
      tweensSautRef.current.forEach((tw) => tw.kill());
      tweensSautRef.current = [];
    };
  }, [galaxie, cibleId, reduit]);

  const planetesMenu = useMemo(
    () =>
      galaxie.planetes.map((p) => ({
        ...p,
        active: estPlaneteActive(p, plage),
        periode: formaterPeriode(p),
        nbTexte: formaterNbOeuvres(p.oeuvres.length),
      })),
    [galaxie.planetes, plage],
  );

  return (
    <div className={styles.espace}>
      <div
        ref={conteneurRef}
        className={styles.canvas}
        role="img"
        aria-label="Carte spatiale 3D des planètes thématiques du musée. Cliquez sur une planète pour lancer un saut, ou utilisez le menu Destinations au clavier."
      />

      <nav className={styles.destinations} aria-label="Destinations">
        <h2 className={styles.titre}>Destinations</h2>
        <ul className={styles.liste}>
          {planetesMenu.map((p) => {
            const estCourante = p.id === planeteCouranteId;
            const classes = [
              styles.bouton,
              estCourante ? styles.courante : '',
              !p.active ? styles.attenuee : '',
            ]
              .filter(Boolean)
              .join(' ');
            const couleur = couleurAnnee(p.anneeMoyenne);

            return (
              <li key={p.id}>
                <button
                  type="button"
                  className={classes}
                  aria-current={estCourante ? 'location' : undefined}
                  onClick={() => onSauter(p.id)}
                >
                  <span className={styles.entetePlanete}>
                    <span className={styles.pastille} style={{ background: couleur, color: couleur }} aria-hidden="true" />
                    <span className={styles.nom}>{p.nom}</span>
                    {estCourante && <span className={styles.badgeCourante}>Ici</span>}
                  </span>
                  <span className={styles.details}>
                    <span>{p.periode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{p.nbTexte}</span>
                    {!p.active && <span className={styles.badgeAttenuee}>atténuée</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
