'use client';

// Surface d'une planète : le vaisseau s'est posé, on explore à pied un monde au style de la discipline.
// Les œuvres sont exposées le long d'un sentier. Pour changer de planète, il faut redécoller.
// Au clavier : marcher, Entrée devant une œuvre ouvre sa fiche (annoncée au lecteur d'écran).
// Chargé uniquement côté client (next/dynamic, ssr: false).
import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { couleurAnnee } from '@/lib/couleurs';
import { dansPlage } from '@/lib/graphe';
import { biomeDe } from '@/lib/biomes';
import { COURBURE } from './surface/materiaux';
import { creerMonde } from './surface/monde';
import { appliquerPlagePresentoir } from './surface/presentoirs';
import { chargerModele, clonerModele, creerTexturePlume, creerVaisseauRepli, preparerVaisseau } from './espace/objets';
import { creerRegulateur, ratioMaximal } from './espace/qualite';
import { lecteur } from '@/lib/musique';
import { arreterLecture } from '@/lib/voix';
import LecteurMusique from './LecteurMusique';
import styles from './Surface3D.module.css';

const SEUIL_MOBILE = 700;
const URL_VAISSEAU = '/models/vaisseau.glb';
const VITESSE_MARCHE = 5;
const VITESSE_COURSE = 9.5;
const RAYON_EXPLORATEUR = 0.45;
const HAUTEUR_VAISSEAU = 1.7;
const DUREE_ARRIVEE = 2.4;
const DUREE_SORTIE = 0.9;
const DUREE_DEPART = 2.2;
const PORTEE_OEUVRE = 4.6;
const PORTEE_VAISSEAU = 6.8;
const DISTANCE_ETIQUETTES = 42;

const CODES = {
  avant: ['KeyW', 'ArrowUp'],
  arriere: ['KeyS', 'ArrowDown'],
  gauche: ['KeyA'],
  droite: ['KeyD'],
  tourGauche: ['ArrowLeft', 'KeyQ'],
  tourDroite: ['ArrowRight', 'KeyE'],
  course: ['ShiftLeft', 'ShiftRight'],
};
const CODES_MOUVEMENT = new Set(Object.values(CODES).flat());
const LIBELLES_DEFAUT = { KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D', KeyQ: 'Q', KeyE: 'E' };

const lisse = (t) => t * t * (3 - 2 * t);
const angleVers = (de, vers) => {
  let d = (vers - de) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

function estChampInteractif(cible) {
  return Boolean(cible?.closest?.('input, textarea, select, button, a, [role="slider"], [contenteditable="true"]'));
}

function liberer(racine) {
  const textures = new Set();
  racine.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [].concat(o.material ?? [])) {
      if (m.userData?.partagee) continue;
      for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
      for (const u of Object.values(m.uniforms ?? {})) if (u.value?.isTexture) textures.add(u.value);
      m.dispose();
    }
  });
  textures.forEach((t) => !t.userData?.partagee && t.dispose());
}

export default function Surface3D({ planete, plage, reduit, pause, onOuvrirOeuvre, onDecoller }) {
  const hoteRef = useRef(null);
  const etiquettesRef = useRef(null);
  const miniCarteRef = useRef(null);
  const titreRef = useRef(null);
  const commandes = useRef(null);
  const appliquerPlageRef = useRef(null);
  const biome = biomeDe(planete.nom);

  const [pret, setPret] = useState(false);
  const [cible, setCible] = useState(null);
  const [annonce, setAnnonce] = useState('');
  const [aideOuverte, setAideOuverte] = useState(false);
  const [libelles, setLibelles] = useState(LIBELLES_DEFAUT);

  const propsRef = useRef(null);
  propsRef.current = { plage, reduit, pause, onOuvrirOeuvre, onDecoller };

  useEffect(() => {
    titreRef.current?.focus();
  }, [planete.id]);

  // Libellés des touches selon la disposition du clavier (AZERTY : Z, Q, S, D).
  useEffect(() => {
    navigator.keyboard?.getLayoutMap?.().then(
      (carte) => {
        const lu = {};
        for (const code of Object.keys(LIBELLES_DEFAUT)) {
          const touche = carte.get(code);
          if (touche) lu[code] = touche.toUpperCase();
        }
        setLibelles((l) => ({ ...l, ...lu }));
      },
      () => {},
    );
  }, []);

  // À la fermeture d'une fiche, le focus revient à la planète.
  const pauseAvant = useRef(pause);
  useEffect(() => {
    if (pauseAvant.current && !pause) hoteRef.current?.focus({ preventScroll: true });
    pauseAvant.current = pause;
  }, [pause]);

  useEffect(() => {
    appliquerPlageRef.current?.(plage);
  }, [plage]);

  // Construction du monde et boucle d'exploration (une fois par planète).
  useEffect(() => {
    const hote = hoteRef.current;
    if (!hote) return undefined;
    let annule = false;
    let nettoyer = () => {};
    setPret(false);

    chargerModele(new GLTFLoader(), URL_VAISSEAU).then((modele) => {
      if (annule) return;
      nettoyer = monter(hote, modele);
      setPret(true);
    });

    function monter(hote, modeleVaisseau) {
      const mobile = window.innerWidth < SEUIL_MOBILE;
      const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.shadowMap.enabled = !mobile;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.domElement.className = styles.toile;
      hote.appendChild(renderer.domElement);

      const monde = creerMonde({
        planete,
        plage: propsRef.current.plage,
        modeleVaisseau,
        mobile,
        preparerVaisseau: (m) => preparerVaisseau(m ? clonerModele(m) : creerVaisseauRepli(), creerTexturePlume(), !m),
      });
      const { biome, carte, hauteur, presentoirs, explorateur, groupeVaisseau, vaisseau } = monde;

      const scene = new THREE.Scene();
      scene.fog = new THREE.Fog(biome.ciel.brouillard, 28, carte.rayonMonde + 70);
      scene.add(monde.racine, monde.groupeCiel);
      const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const salleEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(salleEnv, 0.04);
      salleEnv.dispose();
      pmrem.dispose();
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.35 * Math.min(1, biome.lumiere.intensite / 2.2);

      // Lumières : le soleil vient de l'astre ; une lanterne accompagne l'explorateur sur les mondes nocturnes.
      const soleil = new THREE.DirectionalLight(biome.lumiere.soleil, biome.lumiere.intensite);
      soleil.castShadow = !mobile;
      soleil.shadow.mapSize.set(1536, 1536);
      Object.assign(soleil.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 200 });
      soleil.shadow.bias = -0.0004;
      soleil.shadow.normalBias = 0.05;
      const hemi = new THREE.HemisphereLight(biome.lumiere.ciel, biome.lumiere.sol, 0.65 + 0.2 * biome.lumiere.intensite);
      scene.add(soleil, soleil.target, hemi);
      const lanterne = new THREE.PointLight(biome.accent, biome.lumiere.intensite < 1.5 ? 3 : 0, 9, 1.6);
      lanterne.position.set(0, 2.6, 0.8);
      explorateur.objet.add(lanterne);

      // --- État de l'exploration ---
      const { depart } = carte;
      const pos = new THREE.Vector3(depart.x, hauteur(depart.x, depart.z), depart.z);
      let cap = depart.rotY;
      let lacet = cap + 0.5;
      let tangage = 0.32;
      let distance = mobile ? 8.5 : 7.5;
      const touches = new Set();
      let marche = null; // { x, z, puis, debut, dernier }
      let phase = propsRef.current.reduit ? 'libre' : 'arrivee';
      let debutPhase = performance.now();
      let cleCible = '';
      let cibleCourante = null;
      const camCible = new THREE.Vector3();
      const camPos = new THREE.Vector3();
      const camVise = new THREE.Vector3();
      let premiereImage = true;

      explorateur.objet.position.copy(pos);
      explorateur.objet.rotation.y = cap;
      explorateur.objet.visible = phase === 'libre';
      groupeVaisseau.position.y = phase === 'arrivee' ? 48 : HAUTEUR_VAISSEAU;

      setAnnonce(
        `Vous êtes sur ${biome.nom}, la planète ${planete.nom}. ${planete.oeuvres.length} œuvres sont exposées le long du sentier. ${biome.accroche}`,
      );

      // Plage de dates : les toiles hors période s'assombrissent.
      appliquerPlageRef.current = (p) => {
        for (const pr of presentoirs) appliquerPlagePresentoir(pr, dansPlage(pr.oeuvre, p));
      };

      // --- Actions ---
      const decoller = () => {
        if (phase === 'depart') return;
        marche = null;
        if (propsRef.current.reduit) {
          propsRef.current.onDecoller();
          return;
        }
        phase = 'depart';
        debutPhase = performance.now();
        setAnnonce('Décollage.');
      };
      const interagir = (c) => {
        if (!c || phase !== 'libre') return;
        if (c.type === 'oeuvre') {
          const pr = presentoirs[c.index];
          cap = pr.rotY + Math.PI;
          // Œuvre « vivante » : la première interaction la fait vivre (écoute, projection, lecture…),
          // la suivante ouvre la fiche.
          if (pr.activer && !pr.estActif()) {
            lecteur().deverrouiller();
            pr.activer();
            const annonce = pr.annonceActivation ?? `Écoute de l'évocation musicale de « ${pr.oeuvre.titre} ».`;
            setAnnonce(`${annonce} Entrée à nouveau pour lire la fiche.`);
            return;
          }
          propsRef.current.onOuvrirOeuvre(pr.oeuvre.id);
        } else if (c.type === 'vaisseau') {
          decoller();
        }
      };
      // Marche automatique vers un repère (clic sur le sol, une œuvre, une étiquette ou le vaisseau).
      const allerVers = (type, index) => {
        if (phase !== 'libre') return;
        const maintenant = performance.now();
        if (type === 'oeuvre') {
          const pr = presentoirs[index];
          // Le clic est un geste de l'utilisateur : c'est le moment d'autoriser le son.
          if (pr.activer) lecteur().deverrouiller();
          if (propsRef.current.reduit) {
            // Animations réduites : pas de trajet, l'explorateur se place devant l'œuvre.
            pos.set(pr.devant.x, hauteur(pr.devant.x, pr.devant.z), pr.devant.z);
            lacet = pr.rotY + Math.PI;
            interagir({ type, index });
            return;
          }
          marche = { x: pr.devant.x, z: pr.devant.z, puis: { type, index }, debut: maintenant };
        } else {
          const d = Math.hypot(pos.x, pos.z) || 1;
          marche = { x: (pos.x / d) * 5, z: (pos.z / d) * 5, puis: null, debut: maintenant };
        }
      };
      commandes.current = { decoller, allerVers, interagir: () => interagir(cibleCourante) };

      // --- Saisie ---
      const surToucheBas = (e) => {
        if (propsRef.current.pause || e.ctrlKey || e.metaKey || e.altKey) return;
        const depuisScene = e.target === hote || e.target === document.body;
        if (!depuisScene && estChampInteractif(e.target)) return;
        if (CODES_MOUVEMENT.has(e.code)) {
          touches.add(e.code);
          marche = null;
          e.preventDefault();
        } else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
          if (cibleCourante) {
            e.preventDefault();
            interagir(cibleCourante);
          }
        } else if (e.code === 'Escape') {
          marche = null;
        } else if (e.code === 'KeyH') {
          setAideOuverte((v) => !v);
        }
      };
      const surToucheHaut = (e) => touches.delete(e.code);
      const surFlou = () => touches.clear();
      window.addEventListener('keydown', surToucheBas);
      window.addEventListener('keyup', surToucheHaut);
      window.addEventListener('blur', surFlou);

      // Souris / doigt : glisser pour tourner la caméra, toucher le sol pour y marcher.
      const canvas = renderer.domElement;
      let appui = null;
      const surAppui = (e) => {
        appui = { x: e.clientX, y: e.clientY, glisse: false, id: e.pointerId };
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // Pointeur déjà relâché : rien à capturer.
        }
      };
      const surDeplacement = (e) => {
        if (!appui || appui.id !== e.pointerId) return;
        const dx = e.clientX - appui.x;
        const dy = e.clientY - appui.y;
        if (!appui.glisse && Math.hypot(dx, dy) > 6) appui.glisse = true;
        if (appui.glisse) {
          lacet -= dx * 0.0055;
          tangage = THREE.MathUtils.clamp(tangage + dy * 0.004, 0.05, 1.15);
          appui.x = e.clientX;
          appui.y = e.clientY;
        }
      };
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      // Le rendu est courbé : on cherche le sol en marchant le long du rayon, avec la même courbure.
      const solSousPointeur = (clientX, clientY) => {
        const r = canvas.getBoundingClientRect();
        ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        const { origin: o, direction: d } = raycaster.ray;
        const dessous = (t) => {
          const x = o.x + d.x * t;
          const z = o.z + d.z * t;
          const ex = x - camera.position.x;
          const ez = z - camera.position.z;
          return o.y + d.y * t <= hauteur(x, z) - (ex * ex + ez * ez) * COURBURE;
        };
        for (let t = 0.5; t < 160; t += 0.5) {
          if (!dessous(t)) continue;
          let a = t - 0.5;
          let b = t;
          for (let i = 0; i < 8; i++) {
            const m = (a + b) / 2;
            if (dessous(m)) b = m;
            else a = m;
          }
          return { x: o.x + d.x * b, z: o.z + d.z * b };
        }
        return null;
      };
      const surRelache = (e) => {
        if (!appui || appui.id !== e.pointerId) return;
        const clic = !appui.glisse;
        appui = null;
        if (!clic || propsRef.current.pause || phase !== 'libre') return;
        const point = solSousPointeur(e.clientX, e.clientY);
        if (!point) return;
        // Un clic près d'une œuvre ou du vaisseau y conduit.
        const i = presentoirs.findIndex((p) => Math.hypot(p.x - point.x, p.z - point.z) < 3);
        if (i >= 0) return allerVers('oeuvre', i);
        if (Math.hypot(point.x, point.z) < 4.5) return allerVers('vaisseau', 0);
        const r = Math.hypot(point.x, point.z);
        const k = r > monde.limite ? monde.limite / r : 1;
        marche = { x: point.x * k, z: point.z * k, puis: null, debut: performance.now() };
      };
      const surAnnulation = () => {
        appui = null;
      };
      const surMolette = (e) => {
        e.preventDefault();
        distance = THREE.MathUtils.clamp(distance + Math.sign(e.deltaY) * 0.8, 4, 16);
      };
      canvas.addEventListener('pointerdown', surAppui);
      canvas.addEventListener('pointermove', surDeplacement);
      canvas.addEventListener('pointerup', surRelache);
      canvas.addEventListener('pointercancel', surAnnulation);
      canvas.addEventListener('wheel', surMolette, { passive: false });

      // --- Repères (étiquettes HTML et mini-carte) ---
      const reperes = [
        ...presentoirs.map((p, index) => ({ type: 'oeuvre', index, x: p.x, z: p.z, haut: 5.6, etat: '' })),
        { type: 'vaisseau', index: 0, x: 0, z: 0, haut: 4.4, etat: '' },
      ];
      for (const r of reperes) r.sol = hauteur(r.x, r.z);
      const projete = new THREE.Vector3();
      const versCamera = new THREE.Vector3();
      const avantCamera = new THREE.Vector3();
      let largeur = 1;
      let hauteurVue = 1;

      // On n'écrit dans le DOM que ce qui change : moins de recalculs de style à chaque image.
      const placerEtiquettes = () => {
        const conteneur = etiquettesRef.current;
        if (!conteneur) return;
        camera.getWorldDirection(avantCamera);
        reperes.forEach((r, i) => {
          const el = conteneur.children[i];
          if (!el) return;
          const dx = r.x - camera.position.x;
          const dz = r.z - camera.position.z;
          const d = Math.hypot(dx, dz);
          projete.set(r.x, r.sol + r.haut - d * d * COURBURE, r.z);
          versCamera.subVectors(projete, camera.position);
          let etat = 'cache';
          let x = 0;
          let y = 0;
          if (d < DISTANCE_ETIQUETTES && versCamera.dot(avantCamera) > 0 && phase !== 'arrivee') {
            projete.project(camera);
            x = Math.round((projete.x * 0.5 + 0.5) * largeur);
            y = Math.round((-projete.y * 0.5 + 0.5) * hauteurVue);
            if (x > -80 && x < largeur + 80 && y > -40 && y < hauteurVue + 40) {
              const proche = cibleCourante && cibleCourante.type === r.type && cibleCourante.index === r.index;
              etat = `${d > 22 ? 'loin' : 'pres'}|${proche ? 'oui' : 'non'}`;
            }
          }
          if (etat !== r.etat) {
            r.etat = etat;
            if (etat === 'cache') el.style.display = 'none';
            else {
              const [loin, proche] = etat.split('|');
              el.style.display = '';
              el.dataset.loin = loin === 'loin' ? 'oui' : 'non';
              el.dataset.proche = proche;
            }
          }
          if (etat !== 'cache' && (x !== r.x2 || y !== r.y2)) {
            r.x2 = x;
            r.y2 = y;
            el.style.transform = `translate(${x}px, ${y}px)`;
          }
        });
      };

      const dessinerMiniCarte = () => {
        const c = miniCarteRef.current;
        if (!c) return;
        const ctx = c.getContext('2d');
        const taille = c.width;
        const echelle = (taille / 2 - 6) / (carte.rayonLointain + 6);
        const centre = taille / 2;
        const px = (x) => centre + x * echelle;
        ctx.clearRect(0, 0, taille, taille);
        ctx.fillStyle = 'rgba(5, 6, 13, 0.72)';
        ctx.beginPath();
        ctx.arc(centre, centre, taille / 2 - 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = biome.sol.chemin;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(centre, centre, carte.rayonSentier * echelle, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        const plageCourante = propsRef.current.plage;
        for (const p of presentoirs) {
          ctx.fillStyle = couleurAnnee(p.oeuvre.annee, dansPlage(p.oeuvre, plageCourante) ? 1 : 0.3);
          ctx.beginPath();
          ctx.arc(px(p.x), px(p.z), 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#dfe8ff';
        ctx.beginPath();
        ctx.arc(centre, centre, 4, 0, Math.PI * 2);
        ctx.fill();
        // Explorateur : flèche orientée selon son cap.
        ctx.save();
        ctx.translate(px(pos.x), px(pos.z));
        ctx.rotate(-cap);
        ctx.fillStyle = biome.accent;
        ctx.strokeStyle = '#05060d';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 7);
        ctx.lineTo(4.5, -4.5);
        ctx.lineTo(0, -2);
        ctx.lineTo(-4.5, -4.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };

      // --- Proximité ---
      const chercherCible = () => {
        let meilleure = null;
        let dMin = Infinity;
        presentoirs.forEach((p, index) => {
          const d = Math.min(Math.hypot(p.devant.x - pos.x, p.devant.z - pos.z), Math.hypot(p.x - pos.x, p.z - pos.z) - 0.6);
          if (d < PORTEE_OEUVRE && d < dMin) [meilleure, dMin] = [{ type: 'oeuvre', index }, d];
        });
        const dv = Math.hypot(pos.x, pos.z);
        if (dv < PORTEE_VAISSEAU && dv < dMin) meilleure = { type: 'vaisseau', index: 0 };
        return meilleure;
      };
      const majCible = () => {
        const c = phase === 'libre' ? chercherCible() : null;
        const pr = c?.type === 'oeuvre' ? presentoirs[c.index] : null;
        const actif = Boolean(pr?.estActif?.());
        const cle = c ? `${c.type}:${c.index}:${actif}` : '';
        if (cle === cleCible) return;
        const memeRepere = c && cleCible.startsWith(`${c.type}:${c.index}:`);
        cleCible = cle;
        cibleCourante = c;
        if (!c) {
          setCible(null);
          return;
        }
        if (pr) {
          const o = pr.oeuvre;
          const action = pr.activer ? (actif ? 'Fiche de' : pr.libelleAction) : 'Voir';
          setCible({ type: 'oeuvre', titre: o.titre, annee: o.annee, action });
          const consigne = action === 'Voir' || action === 'Fiche de' ? "voir la fiche de l'œuvre" : action === 'Écouter' ? "écouter l'évocation musicale" : action.toLowerCase();
          if (!memeRepere) setAnnonce(`« ${o.titre} », ${o.annee}. Entrée pour ${consigne}.`);
        } else {
          setCible({ type: 'vaisseau' });
          setAnnonce('Votre vaisseau. Entrée pour décoller.');
        }
      };

      // --- Déplacement ---
      const direction = new THREE.Vector3();
      const deplacer = (dt) => {
        const tourne = (CODES.tourGauche.some((c) => touches.has(c)) ? 1 : 0) - (CODES.tourDroite.some((c) => touches.has(c)) ? 1 : 0);
        lacet += tourne * 1.9 * dt;
        const avant = (CODES.avant.some((c) => touches.has(c)) ? 1 : 0) - (CODES.arriere.some((c) => touches.has(c)) ? 1 : 0);
        const cote = (CODES.droite.some((c) => touches.has(c)) ? 1 : 0) - (CODES.gauche.some((c) => touches.has(c)) ? 1 : 0);
        const course = CODES.course.some((c) => touches.has(c));
        const fx = Math.sin(lacet);
        const fz = Math.cos(lacet);
        direction.set(fx * avant - fz * cote, 0, fz * avant + fx * cote);
        let vitesse = 0;
        const maintenant = performance.now();
        if (direction.lengthSq() > 0) {
          direction.normalize();
          vitesse = course ? VITESSE_COURSE : VITESSE_MARCHE;
        } else if (marche) {
          const dx = marche.x - pos.x;
          const dz = marche.z - pos.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.35) {
            const fin = marche.puis;
            marche = null;
            if (fin) interagir(fin);
          } else {
            direction.set(dx / d, 0, dz / d);
            vitesse = Math.min(VITESSE_MARCHE * 1.15, d * 4 + 1);
            // Coincé derrière un décor : on se replace directement à destination.
            if (!marche.dernier || maintenant - marche.dernier.t > 1200) {
              if (marche.dernier && Math.hypot(pos.x - marche.dernier.x, pos.z - marche.dernier.z) < 0.6) {
                pos.x = marche.x;
                pos.z = marche.z;
              }
              marche.dernier = { x: pos.x, z: pos.z, t: maintenant };
            }
          }
        }
        if (vitesse > 0) {
          pos.x += direction.x * vitesse * dt;
          pos.z += direction.z * vitesse * dt;
          cap += angleVers(cap, Math.atan2(direction.x, direction.z)) * Math.min(1, dt * 10);
        }
        // Collisions : on glisse le long des obstacles.
        for (const c of monde.collisions) {
          const dx = pos.x - c.x;
          const dz = pos.z - c.z;
          const min = c.r + RAYON_EXPLORATEUR;
          const d2 = dx * dx + dz * dz;
          if (d2 < min * min) {
            const d = Math.sqrt(d2) || 0.001;
            pos.x = c.x + (dx / d) * min;
            pos.z = c.z + (dz / d) * min;
          }
        }
        const r = Math.hypot(pos.x, pos.z);
        if (r > monde.limite) {
          pos.x *= monde.limite / r;
          pos.z *= monde.limite / r;
        }
        return vitesse;
      };

      // --- Caméra ---
      const placerCamera = (dt, vise, dist, tang) => {
        const cosT = Math.cos(tang);
        camCible.set(vise.x - Math.sin(lacet) * dist * cosT, vise.y + Math.sin(tang) * dist, vise.z - Math.cos(lacet) * dist * cosT);
        const solCam = hauteur(camCible.x, camCible.z) + 0.7;
        if (camCible.y < solCam) camCible.y = solCam;
        if (premiereImage) {
          camPos.copy(camCible);
          camVise.copy(vise);
          premiereImage = false;
        } else {
          camPos.lerp(camCible, 1 - Math.exp(-dt * 9));
          camVise.lerp(vise, 1 - Math.exp(-dt * 12));
        }
        camera.position.copy(camPos);
        camera.lookAt(camVise);
      };

      // --- Redimensionnement et résolution adaptative ---
      let echellePoints = 600;
      const redimensionner = () => {
        largeur = Math.max(1, hote.clientWidth);
        hauteurVue = Math.max(1, hote.clientHeight);
        renderer.setSize(largeur, hauteurVue, false);
        camera.aspect = largeur / hauteurVue;
        camera.updateProjectionMatrix();
        echellePoints = (hauteurVue * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
        for (const r of reperes) r.x2 = null;
      };
      const regulateur = creerRegulateur(renderer, { max: ratioMaximal(mobile), surChangement: redimensionner });
      const observateur = new ResizeObserver(redimensionner);
      observateur.observe(hote);
      redimensionner();

      // --- Boucle ---
      const spectre = new Float32Array(16);
      const contexteAnim = { dt: 0, reduit: false, niveau: 0, spectre, camera, renderer, scene, echelle: 600, distance: 0 };
      let prepare = false;
      let precedent = performance.now();
      let tDeco = 0;
      let derniereCarte = 0;
      const vise = new THREE.Vector3();
      renderer.setAnimationLoop(() => {
        const maintenant = performance.now();
        regulateur.mesurer(maintenant - precedent);
        const dt = Math.min(0.05, (maintenant - precedent) / 1000);
        precedent = maintenant;
        const { reduit: animReduites, pause: enPause } = propsRef.current;
        if (!animReduites) tDeco += dt;
        const ecoule = (maintenant - debutPhase) / 1000;
        let vitesse = 0;

        if (phase === 'arrivee') {
          // Le vaisseau descend du ciel et se pose.
          const u = Math.min(1, ecoule / DUREE_ARRIVEE);
          groupeVaisseau.position.y = HAUTEUR_VAISSEAU + 46 * Math.pow(1 - u, 3);
          groupeVaisseau.rotation.y = Math.PI * 0.75 + (1 - u) * 0.8;
          vise.set(0, groupeVaisseau.position.y + 1, 0);
          lacet = Math.PI + 0.5;
          placerCamera(dt, vise, 17, 0.12 + 0.25 * (1 - u));
          if (u >= 1) {
            phase = 'sortie';
            debutPhase = maintenant;
            explorateur.objet.visible = true;
          }
        } else if (phase === 'sortie') {
          // L'explorateur descend du vaisseau.
          const u = Math.min(1, ecoule / DUREE_SORTIE);
          pos.set(depart.x * lisse(u), 0, 3.6 + (depart.z - 3.6) * lisse(u));
          pos.y = hauteur(pos.x, pos.z);
          cap = 0;
          vitesse = VITESSE_MARCHE * (1 - u * 0.5);
          vise.set(pos.x, pos.y + 1.5, pos.z);
          lacet += angleVers(lacet, cap + 0.5) * Math.min(1, dt * 2.5);
          placerCamera(dt, vise, distance, tangage);
          if (u >= 1) {
            phase = 'libre';
            setAnnonce(`Bienvenue sur ${biome.nom}. Suivez le sentier pour voir les œuvres.`);
          }
        } else if (phase === 'depart') {
          // L'explorateur remonte à bord, puis le vaisseau s'élève.
          if (ecoule < 0.6) {
            pos.x += (0 - pos.x) * Math.min(1, dt * 6);
            pos.z += (2.5 - pos.z) * Math.min(1, dt * 6);
            vitesse = VITESSE_MARCHE;
          } else explorateur.objet.visible = false;
          const u2 = Math.max(0, (ecoule - 0.5) / (DUREE_DEPART - 0.5));
          groupeVaisseau.position.y = HAUTEUR_VAISSEAU + 70 * u2 * u2;
          vise.set(0, groupeVaisseau.position.y + 1, 0);
          placerCamera(dt, vise, 14 + u2 * 6, 0.15 + u2 * 0.1);
          if (ecoule >= DUREE_DEPART) {
            renderer.setAnimationLoop(null);
            propsRef.current.onDecoller();
            return;
          }
        } else {
          if (!enPause) vitesse = deplacer(dt);
          pos.y += (hauteur(pos.x, pos.z) - pos.y) * Math.min(1, dt * 14);
          vise.set(pos.x, pos.y + 1.55, pos.z);
          placerCamera(dt, vise, distance, tangage);
          groupeVaisseau.position.y = HAUTEUR_VAISSEAU + Math.sin(tDeco * 1.3) * 0.08;
        }

        explorateur.objet.position.copy(pos);
        explorateur.objet.rotation.y = cap;
        explorateur.animer(vitesse, dt, tDeco);

        // Réacteurs : poussée forte pendant l'atterrissage et le décollage.
        const poussee = phase === 'arrivee' || phase === 'depart' ? 1.4 : 0.25;
        for (const panache of vaisseau.panaches) panache.scale.set(1, 1, 0.3 + poussee);
        for (const { mat, baseOpacity } of vaisseau.materiauxLueur) mat.opacity = Math.min(1, baseOpacity * (0.4 + poussee * 0.5));

        // Monde vivant.
        monde.groupeCiel.position.copy(camera.position);
        monde.ciel.uniforms.uTemps.value = tDeco;
        monde.sol.uniforms.uTemps.value = tDeco;
        monde.astre.animer(tDeco);
        monde.decors.animer(tDeco, camera);
        // Musique : le volume suit la distance à la platine qui joue ; le niveau anime les enceintes.
        const musique = lecteur();
        let niveau = 0;
        if (musique.courant && !musique.enPause) {
          niveau = musique.niveau();
          musique.spectre(spectre.length, spectre);
          const source = presentoirs.find((p) => p.oeuvre.id === musique.courant.id);
          const d = source ? Math.hypot(source.x - pos.x, source.z - pos.z) : 0;
          musique.regler(THREE.MathUtils.clamp(1 - (d - 8) / 30, 0, 1));
        }
        Object.assign(contexteAnim, { dt, reduit: animReduites, niveau, echelle: echellePoints });
        for (const p of presentoirs) {
          contexteAnim.distance = Math.hypot(p.x - pos.x, p.z - pos.z);
          p.animer?.(tDeco, contexteAnim);
        }
        const u = monde.particules.uniforms;
        u.uTemps.value = tDeco;
        u.uCentre.value.copy(pos);
        u.uEchelle.value = echellePoints;
        soleil.position.copy(pos).addScaledVector(monde.astre.direction, 90);
        soleil.target.position.copy(pos);

        majCible();
        renderer.render(scene, camera);
        if (!prepare) {
          // Après la première image : captures qui ont besoin du monde complet (reflets du miroir).
          prepare = true;
          for (const p of presentoirs) p.preparer?.(renderer, scene);
        }
        placerEtiquettes();
        if (maintenant - derniereCarte > 120) {
          derniereCarte = maintenant;
          dessinerMiniCarte();
        }
      });

      return () => {
        renderer.setAnimationLoop(null);
        observateur.disconnect();
        window.removeEventListener('keydown', surToucheBas);
        window.removeEventListener('keyup', surToucheHaut);
        window.removeEventListener('blur', surFlou);
        canvas.removeEventListener('pointerdown', surAppui);
        canvas.removeEventListener('pointermove', surDeplacement);
        canvas.removeEventListener('pointerup', surRelache);
        canvas.removeEventListener('pointercancel', surAnnulation);
        canvas.removeEventListener('wheel', surMolette);
        commandes.current = null;
        appliquerPlageRef.current = null;
        // On quitte la planète : la musique s'arrête avec elle.
        lecteur().arreter();
        arreterLecture();
        for (const p of presentoirs) p.liberer?.();
        liberer(scene);
        envRT.dispose();
        renderer.dispose();
        canvas.remove();
      };
    }

    return () => {
      annule = true;
      nettoyer();
    };
    // La scène est reconstruite à chaque planète ; les autres props passent par propsRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planete]);

  const allerVers = useCallback((type, index) => commandes.current?.allerVers(type, index), []);
  const decoller = () => (commandes.current ? commandes.current.decoller() : onDecoller());

  return (
    <section className={styles.surface} aria-labelledby="titre-planete" style={{ '--biome': biome.accent }}>
      <div
        ref={hoteRef}
        className={styles.scene}
        tabIndex={0}
        aria-label={`Surface de ${biome.nom}. Marcher : flèches ou ${libelles.KeyW} ${libelles.KeyA} ${libelles.KeyS} ${libelles.KeyD}. Entrée devant une œuvre pour l'ouvrir, devant le vaisseau pour décoller. H pour l'aide.`}
      />

      <div ref={etiquettesRef} className={styles.etiquettes} aria-hidden="true">
        {planete.oeuvres.map((o, i) => (
          <button
            key={o.id}
            type="button"
            tabIndex={-1}
            className={`${styles.etiquette} ${dansPlage(o, plage) ? '' : styles.attenuee}`}
            style={{ '--couleur': couleurAnnee(o.annee), display: 'none' }}
            onClick={() => allerVers('oeuvre', i)}
          >
            <span className={styles.etiquetteAnnee}>{o.annee}</span>
            <span className={styles.etiquetteNom}>{o.titre}</span>
          </button>
        ))}
        <button
          type="button"
          tabIndex={-1}
          className={styles.etiquette}
          style={{ '--couleur': '#dfe8ff', display: 'none' }}
          onClick={() => allerVers('vaisseau', 0)}
        >
          <span className={styles.etiquetteNom}>Vaisseau</span>
        </button>
      </div>

      <div className={styles.encart}>
        <div>
          <p className={styles.biome}>{biome.nom}</p>
          <h2 id="titre-planete" ref={titreRef} tabIndex={-1} className={styles.titre}>
            {planete.nom}
          </h2>
          <p className={styles.compte}>
            {planete.oeuvres.length} œuvre{planete.oeuvres.length > 1 ? 's' : ''} le long du sentier
          </p>
        </div>
        <button type="button" className={styles.decoller} onClick={decoller}>
          Décoller
        </button>
      </div>

      {cible && (
        <div className={styles.invite}>
          <button type="button" className={styles.boutonInvite} onClick={() => commandes.current?.interagir()}>
            <kbd>Entrée</kbd>
            {cible.type === 'oeuvre' ? (
              <span>
                {cible.action} « {cible.titre} » <span className={styles.inviteAnnee}>{cible.annee}</span>
              </span>
            ) : (
              <span>Décoller</span>
            )}
          </button>
        </div>
      )}

      <LecteurMusique className={styles.lecteur} />

      <canvas ref={miniCarteRef} className={styles.miniCarte} width={150} height={150} aria-hidden="true" />

      <div className={styles.aideZone}>
        <button
          type="button"
          className={styles.boutonAide}
          aria-expanded={aideOuverte}
          aria-controls="aide-surface"
          onClick={() => setAideOuverte((v) => !v)}
        >
          Commandes <kbd>H</kbd>
        </button>
        <div id="aide-surface" className={styles.aide} hidden={!aideOuverte}>
          <ul>
            <li>
              <kbd>↑</kbd> <kbd>↓</kbd> ou <kbd>{libelles.KeyW}</kbd> <kbd>{libelles.KeyS}</kbd> : avancer, reculer
            </li>
            <li>
              <kbd>{libelles.KeyA}</kbd> <kbd>{libelles.KeyD}</kbd> : pas de côté
            </li>
            <li>
              <kbd>←</kbd> <kbd>→</kbd> ou <kbd>{libelles.KeyQ}</kbd> <kbd>{libelles.KeyE}</kbd> : tourner
            </li>
            <li>
              <kbd>Maj</kbd> : courir
            </li>
            <li>
              <kbd>Entrée</kbd> : voir l&apos;œuvre, décoller depuis le vaisseau
            </li>
            <li>
              Devant une œuvre, <kbd>Entrée</kbd> la fait vivre (écouter, projeter, lire, construire…), puis ouvre sa fiche
            </li>
            <li>Glisser : tourner la caméra · Molette : zoom</li>
            <li>Cliquer ou toucher le sol, une œuvre ou une étiquette : y marcher</li>
          </ul>
        </div>
      </div>

      {!pret && <p className={styles.chargement}>Atterrissage en cours…</p>}
      <p className={styles.masque} aria-live="polite">
        {annonce}
      </p>
    </section>
  );
}
