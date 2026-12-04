'use client';

// Vue Espace : une galaxie spirale où chaque discipline est une planète.
// Le visiteur pilote un vaisseau (clavier, souris ou tactile) jusqu'à une planète puis atterrit.
// Cliquer l'étiquette d'une planète engage le pilote automatique jusqu'à elle.
// Chargé uniquement côté client (next/dynamic, ssr: false).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { couleurAnnee } from '@/lib/couleurs';
import { dansPlage, idDe } from '@/lib/graphe';
import { LIMITE_VOL, placerPlanetes } from '@/lib/carteGalaxie';
import {
  REGLAGES,
  avancerVol,
  commandesAutopilote,
  commandesNeutres,
  creerEtatVol,
  ramenerDansLimite,
  repousser,
} from '@/lib/pilotage';
import {
  COULEUR_ACCENT,
  appliquerEtatPlanete,
  chargerModele,
  clonerModele,
  creerObjetPlanete,
  creerTextureAnneau,
  creerTexturePlume,
  creerVaisseauRepli,
  preparerVaisseau,
  rayonPlanete,
} from './espace/objets';
import {
  creerAlea,
  creerCielLointain,
  creerCoeurGalactique,
  creerDisqueGalactique,
  creerNebuleuses,
  creerPoussiere,
  libererScene,
  mettreAJourEchellePoints,
} from './espace/galaxie3d';
import { creerRegulateur, ratioMaximal } from './espace/qualite';
import styles from './Espace3D.module.css';

const SEUIL_MOBILE = 700;
const URL_MODELES = {
  planete: '/models/planete.glb',
  anneau: '/models/anneau.glb',
  vaisseau: '/models/vaisseau.glb',
};
const FOV_BASE = 70;
const DUREE_ATTERRISSAGE_S = 1.4;
const ECHELLE_VAISSEAU = 0.72;
// Caméra de poursuite, dans le repère du vaisseau.
const CAMERA_ARRIERE = 9.5;
const CAMERA_HAUT = 2.4;

// Distances autour d'une planète, en fonction de son rayon.
const distancePortee = (rayon) => rayon * 3 + 26; // atterrissage possible
const distanceArretAuto = (rayon) => rayon * 2.4 + 14; // le pilote automatique s'arrête ici
const rayonSecurite = (rayon) => rayon * 1.25 + 2; // le vaisseau ne descend pas plus bas

const CODES_VOL = new Set([
  'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyF',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'Space',
]);
// Libellés de secours (AZERTY / QWERTY) si le navigateur ne donne pas la disposition du clavier.
const LIBELLES_DEFAUT = { KeyW: 'Z/W', KeyS: 'S', KeyA: 'Q/A', KeyD: 'D', KeyQ: 'A/Q', KeyE: 'E', KeyR: 'R', KeyF: 'F', KeyL: 'L', KeyH: 'H' };

const formaterPeriode = (p) => (p.anneeMin === p.anneeMax ? `${p.anneeMin}` : `${p.anneeMin}–${p.anneeMax}`);
const formaterDistance = (u) => `${Math.round(u).toLocaleString('fr-FR')} al`;
const estPlaneteActive = (planete, plage) => planete.oeuvres.some((o) => dansPlage(o, plage));
const estInteractif = (el) =>
  Boolean(el?.closest?.('input, textarea, select, button, a[href], [role="slider"], [contenteditable="true"]'));
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function regarder(depuis, vers) {
  const m = new THREE.Matrix4().lookAt(depuis, vers, new THREE.Vector3(0, 1, 0));
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

export default function Espace3D({ galaxie, plage, planeteCouranteId, cibleId, reduit, onAtterrir }) {
  const hoteRef = useRef(null);
  const etiquettesRef = useRef(new Map());
  const vitesseRef = useRef(null);
  const gazRef = useRef(null);
  const gazTexteRef = useRef(null);
  const boostRef = useRef(null);
  const joystickRef = useRef(null);
  const manetteRef = useRef(null);

  const [pret, setPret] = useState(false);
  const [hud, setHud] = useState({ portee: null, autopilote: null, atterrissage: null, horsLimite: false });
  const [aideOuverte, setAideOuverte] = useState(false);
  const [annonce, setAnnonce] = useState('');
  const [libelles, setLibelles] = useState(LIBELLES_DEFAUT);

  // État partagé avec la boucle de rendu (modifié par les gestionnaires, lu à chaque image).
  const controleRef = useRef({ autopilote: null, atterrissage: null, demandeAtterrissage: false });
  const entreesRef = useRef({ touches: new Set(), pointeur: null, tactile: {} });
  const sceneRef = useRef(null);

  const propsRef = useRef({});
  useEffect(() => {
    propsRef.current = { plage, reduit, cibleId, onAtterrir };
  });

  const positions = useMemo(() => placerPlanetes(galaxie.planetes), [galaxie.planetes]);
  const nomDe = useCallback((id) => galaxie.planetes.find((p) => p.id === id)?.nom ?? '', [galaxie.planetes]);

  // Disposition réelle du clavier (Chrome, Edge) pour afficher Z ou W selon le cas.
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

  // Construction de la scène et boucle de vol (une fois par galaxie).
  useEffect(() => {
    const hote = hoteRef.current;
    if (!hote) return undefined;
    let annule = false;
    let nettoyer = () => {};

    const loader = new GLTFLoader();
    Promise.all([
      chargerModele(loader, URL_MODELES.planete),
      chargerModele(loader, URL_MODELES.anneau),
      chargerModele(loader, URL_MODELES.vaisseau),
    ]).then(([planete, anneau, vaisseau]) => {
      if (annule) return;
      nettoyer = monter(hote, { planete, anneau, vaisseau });
      setPret(true);
    });

    function monter(hote, modeles) {
      const mobile = window.innerWidth < SEUIL_MOBILE;
      const alea = creerAlea(20460406);

      const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.domElement.className = styles.toile;
      hote.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#04050c');
      const camera = new THREE.PerspectiveCamera(FOV_BASE, 1, 0.1, 14000);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const salleEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(salleEnv, 0.04);
      salleEnv.dispose();
      scene.environment = envRT.texture;

      // Le cœur de la galaxie éclaire tout : chaque planète a un côté jour tourné vers lui.
      const lumiereCoeur = new THREE.PointLight(0xffe6c4, 2.8, 0, 0);
      const ambiante = new THREE.HemisphereLight(0x3a4f86, 0x090d1a, 0.55);
      const lumiereCoque = new THREE.PointLight(0xe4eeff, 6, 40, 2);
      scene.add(lumiereCoeur, ambiante, lumiereCoque);

      // Décor.
      const disque = creerDisqueGalactique(mobile ? 8000 : 18000, alea);
      const ciel = creerCielLointain(mobile ? 1200 : 3000, alea);
      const poussiere = creerPoussiere(mobile ? 160 : 380, 70, alea);
      const nebuleuses = creerNebuleuses(mobile ? 8 : 18, alea);
      const coeur = creerCoeurGalactique();
      scene.add(disque, ciel, poussiere, nebuleuses, coeur);
      const materiauxPoints = [disque.material, ciel.material, poussiere.material];

      // Planètes.
      const textureAnneau = creerTextureAnneau();
      const texturePlume = creerTexturePlume();
      const segments = mobile ? 20 : 40;
      const planetes = galaxie.planetes.map((p) => {
        const pos = positions.get(p.id);
        const position = new THREE.Vector3(pos.x, pos.y, pos.z);
        const dirSoleil = position.clone().negate().normalize();
        const { groupe, ctrl } = creerObjetPlanete(p, {
          modeles,
          textureAnneau,
          segments,
          dirSoleil,
          active: estPlaneteActive(p, propsRef.current.plage),
        });
        groupe.position.copy(position);
        scene.add(groupe);
        return { id: p.id, nom: p.nom, donnees: p, position, rayon: rayonPlanete(p), ctrl, marquee: false };
      });
      const planeteParId = new Map(planetes.map((p) => [p.id, p]));

      // Routes entre disciplines : visibles seulement autour de la planète visée.
      const routes = galaxie.routes.map((r) => {
        const a = planeteParId.get(idDe(r.source));
        const b = planeteParId.get(idDe(r.target));
        const geometrie = new THREE.BufferGeometry().setFromPoints([a.position, b.position]);
        const materiau = new THREE.LineBasicMaterial({
          color: COULEUR_ACCENT,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        });
        const ligne = new THREE.Line(geometrie, materiau);
        ligne.visible = false;
        scene.add(ligne);
        return { a: a.id, b: b.id, ligne };
      });

      // Vaisseau.
      const vaisseau = preparerVaisseau(
        modeles.vaisseau ? clonerModele(modeles.vaisseau) : creerVaisseauRepli(),
        texturePlume,
        !modeles.vaisseau,
      );
      const groupeVaisseau = new THREE.Group();
      const pivotVaisseau = new THREE.Group();
      pivotVaisseau.scale.setScalar(ECHELLE_VAISSEAU);
      pivotVaisseau.add(vaisseau.modele);
      groupeVaisseau.add(pivotVaisseau);
      scene.add(groupeVaisseau);

      // Point de départ : en orbite de la planète quittée, sinon à l'entrée de la galaxie.
      const { cibleId: cibleInitiale } = propsRef.current;
      const origine = planeteParId.get(planeteCouranteId);
      const cible = planeteParId.get(cibleInitiale);
      let depart;
      let regard;
      if (origine) {
        const dehors = new THREE.Vector3(origine.position.x, 0, origine.position.z).normalize();
        depart = origine.position.clone().addScaledVector(dehors, distancePortee(origine.rayon) + 14);
        depart.y += 8;
        // Départ en tangente à l'orbite : la planète quittée reste sur le côté, la galaxie devant.
        const tangente = new THREE.Vector3(-dehors.z, 0, dehors.x);
        regard = cible ? cible.position : depart.clone().addScaledVector(tangente, 200).addScaledVector(dehors, -90);
      } else {
        depart = new THREE.Vector3(0, 400, 1020);
        regard = new THREE.Vector3(0, -120, 0);
      }
      const etat = creerEtatVol(depart, regarder(depart, regard));
      if (cible) etat.gaz = 1;

      const quatCamera = etat.quaternion.clone();
      const decalageCamera = new THREE.Vector3();
      const inclinaison = new THREE.Quaternion();
      const tmp = new THREE.Vector3();
      const tmp2 = new THREE.Vector3();
      const avantCamera = new THREE.Vector3();
      let roulisVisuel = 0;
      let fov = FOV_BASE;
      let largeur = 1;
      let hauteur = 1;

      const redimensionner = () => {
        largeur = Math.max(1, hote.clientWidth);
        hauteur = Math.max(1, hote.clientHeight);
        renderer.setSize(largeur, hauteur);
        camera.aspect = largeur / hauteur;
        camera.updateProjectionMatrix();
        mettreAJourEchellePoints(materiauxPoints, camera, renderer.domElement.height);
      };
      // Résolution adaptative : moins de pixels si les images tardent.
      const regulateur = creerRegulateur(renderer, { max: ratioMaximal(mobile), surChangement: () => redimensionner() });
      redimensionner();
      const observateur = new ResizeObserver(redimensionner);
      observateur.observe(hote);

      const lireCommandesManuelles = () => {
        const { touches, pointeur, tactile } = entreesRef.current;
        const t = (...codes) => (codes.some((c) => touches.has(c)) ? 1 : 0);
        return {
          ...commandesNeutres(),
          lacet: clamp(t('KeyD', 'ArrowRight') - t('KeyA', 'ArrowLeft') + (pointeur?.dx ?? 0), -1, 1),
          tangage: clamp(t('ArrowUp', 'KeyR') - t('ArrowDown', 'KeyF') - (pointeur?.dy ?? 0), -1, 1),
          roulis: t('KeyE') - t('KeyQ'),
          gaz: clamp(t('KeyW') - t('KeyS') + (tactile.gazPlus ? 1 : 0) - (tactile.gazMoins ? 1 : 0), -1, 1),
          boost: Boolean(t('ShiftLeft', 'ShiftRight') || tactile.boost),
          frein: Boolean(t('Space') || tactile.frein),
        };
      };
      const estActive = (c) => c.lacet || c.tangage || c.roulis || c.gaz || c.frein;

      const demarrerAtterrissage = (id) => {
        const p = planeteParId.get(id);
        if (!p) return;
        controleRef.current.autopilote = null;
        const dir = tmp.subVectors(etat.position, p.position).normalize();
        controleRef.current.atterrissage = {
          id,
          t: 0,
          depart: etat.position.clone(),
          arrivee: p.position.clone().addScaledVector(dir, p.rayon * 1.02),
          quatDepart: etat.quaternion.clone(),
          quatArrivee: regarder(etat.position, p.position),
          fini: false,
        };
        setAnnonce(`Atterrissage sur la planète ${p.nom}.`);
      };

      const marquer = (id) => {
        for (const p of planetes) {
          const marquee = p.id === id;
          if (p.marquee !== marquee) {
            p.marquee = marquee;
            appliquerEtatPlanete(p.ctrl, estPlaneteActive(p.donnees, propsRef.current.plage), marquee);
          }
        }
        for (const r of routes) {
          const visible = Boolean(id) && (r.a === id || r.b === id);
          r.ligne.visible = visible;
          r.ligne.material.opacity = visible ? 0.32 : 0;
        }
      };

      let dernierHud = { portee: null, autopilote: null, atterrissage: null, horsLimite: false };
      let horloge = 0;
      let precedent = performance.now();
      let raf = 0;

      const boucle = (maintenant) => {
        raf = requestAnimationFrame(boucle);
        regulateur.mesurer(maintenant - precedent);
        const dt = Math.min(0.05, (maintenant - precedent) / 1000);
        precedent = maintenant;
        horloge += dt;
        const controle = controleRef.current;
        const { reduit: animReduites, cibleId: sautEnCours } = propsRef.current;

        // --- Pilotage ---
        let horsLimite = false;
        let cmd = commandesNeutres();
        if (controle.atterrissage) {
          const a = controle.atterrissage;
          a.t = animReduites ? 1 : Math.min(1, a.t + dt / DUREE_ATTERRISSAGE_S);
          const e = a.t * a.t; // piqué qui accélère vers la surface
          etat.position.lerpVectors(a.depart, a.arrivee, e);
          etat.quaternion.slerpQuaternions(a.quatDepart, a.quatArrivee, Math.min(1, a.t * 2.2));
          etat.gaz = 1;
          etat.boost = true;
          if (a.t >= 1 && !a.fini) {
            a.fini = true;
            propsRef.current.onAtterrir?.(a.id);
          }
        } else {
          if (!sautEnCours) {
            const manuel = lireCommandesManuelles();
            if (controle.autopilote && estActive(manuel)) {
              controle.autopilote = null;
              setAnnonce('Pilote automatique désengagé. Vous avez les commandes.');
            }
            cmd = manuel;
            if (controle.autopilote) {
              const p = planeteParId.get(controle.autopilote);
              const arret = distanceArretAuto(p.rayon);
              if (animReduites) {
                // Animations réduites : pas de trajet, le vaisseau se place directement devant la planète.
                const dir = tmp.subVectors(etat.position, p.position).normalize();
                etat.position.copy(p.position).addScaledVector(dir, arret);
                etat.quaternion.copy(regarder(etat.position, p.position));
                etat.vitesse.set(0, 0, 0);
                demarrerAtterrissage(p.id);
              } else {
                cmd = commandesAutopilote(etat, p.position, arret);
                if (cmd.arrive) demarrerAtterrissage(p.id);
              }
            }
          } else {
            cmd.gazCible = 1;
            cmd.boost = true;
          }
          if (!controle.atterrissage) {
            avancerVol(etat, cmd, dt);
            for (const p of planetes) repousser(etat, p.position, rayonSecurite(p.rayon));
            horsLimite = ramenerDansLimite(etat, LIMITE_VOL, dt);
          }
        }

        // Planète à portée : la plus proche dans son rayon d'atterrissage.
        let portee = null;
        let meilleure = Infinity;
        for (const p of planetes) {
          const d = etat.position.distanceTo(p.position);
          p.distance = d;
          if (d < distancePortee(p.rayon) && d < meilleure) {
            meilleure = d;
            portee = p.id;
          }
        }
        if (controle.demandeAtterrissage) {
          controle.demandeAtterrissage = false;
          if (portee && !controle.atterrissage) demarrerAtterrissage(portee);
        }
        marquer(controle.atterrissage?.id ?? controle.autopilote ?? portee);

        // --- Vaisseau : pose, inclinaison en virage, réacteurs ---
        groupeVaisseau.position.copy(etat.position);
        roulisVisuel += (clamp(etat.rotation.y * 0.45, -0.55, 0.55) - roulisVisuel) * (1 - Math.exp(-6 * dt));
        inclinaison.setFromAxisAngle(tmp.set(0, 0, 1), roulisVisuel);
        groupeVaisseau.quaternion.copy(etat.quaternion).multiply(inclinaison);
        if (!animReduites) {
          pivotVaisseau.position.y = Math.sin(horloge * 1.4) * 0.08;
        }
        const poussee = Math.max(0, etat.gaz) + (etat.boost ? 1 : 0);
        for (const panache of vaisseau.panaches) panache.scale.set(1 + poussee * 0.15, 1 + poussee * 0.15, 0.5 + poussee * 1.2);
        for (const { mat, baseOpacity } of vaisseau.materiauxLueur) mat.opacity = Math.min(1, baseOpacity * (0.6 + poussee * 0.5));
        for (const { mat, intensiteBase } of vaisseau.materiauxReacteurs) {
          if ('emissiveIntensity' in mat) mat.emissiveIntensity = intensiteBase * (0.7 + poussee * 0.9);
        }

        // --- Caméra de poursuite : rotation amortie, position rigide (pas de traîne à grande vitesse) ---
        quatCamera.slerp(etat.quaternion, 1 - Math.exp(-(animReduites ? 14 : 6) * dt));
        const vitesse = etat.vitesse.length();
        decalageCamera.set(0, CAMERA_HAUT, CAMERA_ARRIERE + Math.min(vitesse, 260) * 0.008).applyQuaternion(quatCamera);
        camera.position.copy(etat.position).add(decalageCamera);
        camera.quaternion.copy(quatCamera);
        const fovCible = animReduites ? FOV_BASE : FOV_BASE + (etat.boost ? 12 : 0) + (vitesse / REGLAGES.vitesseMaxBoost) * 6;
        fov += (fovCible - fov) * (1 - Math.exp(-3 * dt));
        if (Math.abs(camera.fov - fov) > 0.01) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
          mettreAJourEchellePoints(materiauxPoints, camera, renderer.domElement.height);
        }
        lumiereCoque.position.copy(camera.position).add(tmp.set(3, 2, 0).applyQuaternion(quatCamera));
        poussiere.material.uniforms.uCentre.value.copy(camera.position);

        if (!animReduites) {
          for (const p of planetes) p.ctrl.corps.rotation.y += dt * 0.05;
        }

        // --- HUD : étiquettes projetées à l'écran, rabattues sur les bords hors champ ---
        const majTexte = horloge % 0.25 < dt;
        avantCamera.set(0, 0, -1).applyQuaternion(camera.quaternion);
        for (const p of planetes) {
          const el = etiquettesRef.current.get(p.id);
          if (!el) continue;
          const derriere = tmp.copy(p.position).sub(camera.position).dot(avantCamera) < 0;
          tmp2.copy(p.position);
          tmp2.y += p.rayon * 1.35;
          tmp2.project(camera);
          let x = tmp2.x;
          let y = tmp2.y;
          if (derriere) {
            x = -x;
            y = -y;
          }
          const dansChamp = !derriere && Math.abs(x) <= 1 && Math.abs(y) <= 1;
          if (!dansChamp) {
            if (derriere && Math.abs(x) < 1e-3 && Math.abs(y) < 1e-3) y = -1;
            const facteur = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.82, 1e-6);
            x /= facteur;
            y /= facteur;
            el.style.setProperty('--angle', `${Math.atan2(-y, x)}rad`);
          }
          el.dataset.hors = dansChamp ? 'non' : 'oui';
          el.dataset.loin = p.distance > 420 ? 'oui' : 'non';
          el.style.transform = `translate(${((x + 1) / 2) * largeur}px, ${((1 - y) / 2) * hauteur}px)`;
          if (majTexte) {
            const champ = el.querySelector('[data-distance]');
            if (champ) champ.textContent = formaterDistance(p.distance);
          }
        }

        if (majTexte) {
          if (vitesseRef.current) vitesseRef.current.textContent = `${Math.round(vitesse)}`;
          if (gazTexteRef.current) gazTexteRef.current.textContent = `${Math.round(etat.gaz * 100)} %`;
        }
        if (gazRef.current) gazRef.current.style.setProperty('--gaz', etat.gaz.toFixed(3));
        if (boostRef.current) boostRef.current.dataset.actif = etat.boost ? 'oui' : 'non';

        const etatHud = {
          portee,
          autopilote: controle.autopilote,
          atterrissage: controle.atterrissage?.id ?? null,
          horsLimite,
        };
        if (
          etatHud.portee !== dernierHud.portee ||
          etatHud.autopilote !== dernierHud.autopilote ||
          etatHud.atterrissage !== dernierHud.atterrissage ||
          etatHud.horsLimite !== dernierHud.horsLimite
        ) {
          if (etatHud.portee && etatHud.portee !== dernierHud.portee && !etatHud.autopilote && !etatHud.atterrissage) {
            setAnnonce(`Planète ${planeteParId.get(portee).nom} à portée. Appuyez sur Entrée pour atterrir.`);
          }
          dernierHud = etatHud;
          setHud(etatHud);
        }

        renderer.render(scene, camera);
      };
      raf = requestAnimationFrame(boucle);

      sceneRef.current = {
        appliquerPlage(plage) {
          for (const p of planetes) appliquerEtatPlanete(p.ctrl, estPlaneteActive(p.donnees, plage), p.marquee);
        },
      };

      return () => {
        cancelAnimationFrame(raf);
        observateur.disconnect();
        sceneRef.current = null;
        libererScene(scene);
        textureAnneau.dispose();
        texturePlume.dispose();
        scene.environment = null;
        envRT.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    }

    return () => {
      annule = true;
      nettoyer();
      controleRef.current = { autopilote: null, atterrissage: null, demandeAtterrissage: false };
    };
    // La scène ne se reconstruit que si la galaxie change ; le reste passe par des refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [galaxie, positions]);

  useEffect(() => {
    sceneRef.current?.appliquerPlage(plage);
  }, [plage, pret]);

  // Clavier : actif tant que le focus n'est pas dans un contrôle (slider, bouton, champ).
  useEffect(() => {
    const { touches } = entreesRef.current;
    const appui = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || estInteractif(e.target)) return;
      const controle = controleRef.current;
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyL') {
        controle.demandeAtterrissage = true;
        e.preventDefault();
      } else if (e.code === 'Escape') {
        if (controle.autopilote) {
          controle.autopilote = null;
          setAnnonce('Pilote automatique désengagé. Vous avez les commandes.');
        }
      } else if (e.code === 'KeyH') {
        setAideOuverte((v) => !v);
      } else if (CODES_VOL.has(e.code)) {
        touches.add(e.code);
        e.preventDefault();
      }
    };
    const relache = (e) => touches.delete(e.code);
    const toutRelacher = () => touches.clear();
    window.addEventListener('keydown', appui);
    window.addEventListener('keyup', relache);
    window.addEventListener('blur', toutRelacher);
    return () => {
      window.removeEventListener('keydown', appui);
      window.removeEventListener('keyup', relache);
      window.removeEventListener('blur', toutRelacher);
      touches.clear();
    };
  }, []);

  // Souris / tactile : maintenir et glisser pour orienter le vaisseau, comme un manche.
  const surPointeurBas = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    entreesRef.current.pointeur = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
    const rect = e.currentTarget.getBoundingClientRect();
    const joy = joystickRef.current;
    if (joy) {
      joy.style.transform = `translate(${e.clientX - rect.left}px, ${e.clientY - rect.top}px)`;
      joy.dataset.actif = 'oui';
    }
  };
  const surPointeurDeplace = (e) => {
    const p = entreesRef.current.pointeur;
    if (!p || p.id !== e.pointerId) return;
    const rayon = Math.max(50, Math.min(window.innerWidth, window.innerHeight) * 0.14);
    let dx = (e.clientX - p.x0) / rayon;
    let dy = (e.clientY - p.y0) / rayon;
    const n = Math.hypot(dx, dy);
    if (n > 1) {
      dx /= n;
      dy /= n;
    }
    // Petite zone morte au centre pour pouvoir lâcher le manche sans dériver.
    p.dx = Math.abs(dx) < 0.08 ? 0 : dx;
    p.dy = Math.abs(dy) < 0.08 ? 0 : dy;
    if (manetteRef.current) manetteRef.current.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`;
  };
  const surPointeurHaut = (e) => {
    const p = entreesRef.current.pointeur;
    if (!p || p.id !== e.pointerId) return;
    entreesRef.current.pointeur = null;
    if (joystickRef.current) joystickRef.current.dataset.actif = 'non';
    if (manetteRef.current) manetteRef.current.style.transform = '';
  };

  const tactile = (cle) => ({
    onPointerDown: (e) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      entreesRef.current.tactile[cle] = true;
    },
    onPointerUp: () => {
      entreesRef.current.tactile[cle] = false;
    },
    onPointerCancel: () => {
      entreesRef.current.tactile[cle] = false;
    },
    onContextMenu: (e) => e.preventDefault(),
  });

  const allerVers = useCallback(
    (id) => {
      const controle = controleRef.current;
      if (controle.atterrissage) return;
      if (hud.portee === id) {
        controle.demandeAtterrissage = true;
        return;
      }
      controle.autopilote = id;
      setAnnonce(`Pilote automatique engagé vers la planète ${nomDe(id)}.`);
    },
    [hud.portee, nomDe],
  );
  const atterrir = () => {
    controleRef.current.demandeAtterrissage = true;
  };
  const reprendreCommandes = () => {
    controleRef.current.autopilote = null;
    setAnnonce('Pilote automatique désengagé. Vous avez les commandes.');
    hoteRef.current?.focus();
  };

  const planetesMenu = useMemo(
    () =>
      galaxie.planetes.map((p) => ({
        ...p,
        active: estPlaneteActive(p, plage),
        periode: formaterPeriode(p),
        couleur: couleurAnnee(p.anneeMoyenne),
      })),
    [galaxie.planetes, plage],
  );

  const k = (code) => <kbd>{libelles[code] ?? code}</kbd>;

  return (
    <div className={styles.espace} data-reduit={reduit ? 'oui' : 'non'}>
      <div
        ref={hoteRef}
        className={styles.canvas}
        tabIndex={0}
        role="application"
        aria-roledescription="poste de pilotage"
        aria-label="Galaxie du musée : chaque planète est une discipline artistique."
        aria-describedby="aide-pilotage-resume"
        onPointerDown={surPointeurBas}
        onPointerMove={surPointeurDeplace}
        onPointerUp={surPointeurHaut}
        onPointerCancel={surPointeurHaut}
      />
      <p id="aide-pilotage-resume" className={styles.masque}>
        Pilotez avec {libelles.KeyW} et S pour les gaz, {libelles.KeyA} et D ou les flèches pour tourner, Maj pour
        accélérer, Espace pour freiner, Entrée pour atterrir sur une planète à portée. Cliquer le nom d'une planète engage le
        pilote automatique. La vue liste présente toutes les œuvres sans la 3D.
      </p>

      {!pret && <p className="message">Allumage des moteurs…</p>}

      <div className={styles.etiquettes} aria-hidden="true">
        {planetesMenu.map((p) => (
          <button
            key={p.id}
            type="button"
            tabIndex={-1}
            ref={(el) => {
              if (el) etiquettesRef.current.set(p.id, el);
              else etiquettesRef.current.delete(p.id);
            }}
            className={[
              styles.etiquette,
              !p.active ? styles.attenuee : '',
              hud.portee === p.id || hud.autopilote === p.id ? styles.visee : '',
            ].join(' ')}
            style={{ '--couleur': p.couleur }}
            onClick={() => allerVers(p.id)}
          >
            <span className={styles.fleche} />
            <span className={styles.etiquetteNom}>{p.nom}</span>
            <span className={styles.etiquetteMeta}>
              {p.periode} · <span data-distance />
            </span>
          </button>
        ))}
      </div>

      <div className={styles.reticule} aria-hidden="true" />
      <div ref={joystickRef} className={styles.joystick} data-actif="non" aria-hidden="true">
        <span ref={manetteRef} />
      </div>

      <div className={styles.bandeauHaut}>
        {hud.atterrissage ? null : hud.autopilote ? (
          <div className={styles.carte}>
            <p>
              Pilote automatique vers <strong>{nomDe(hud.autopilote)}</strong>
            </p>
            <button type="button" onClick={reprendreCommandes}>
              Reprendre les commandes <kbd>Échap</kbd>
            </button>
          </div>
        ) : hud.portee ? (
          <div className={`${styles.carte} ${styles.carteAtterrir}`}>
            <p>
              <strong>{nomDe(hud.portee)}</strong> à portée
            </p>
            <button type="button" className={styles.boutonPrincipal} onClick={atterrir}>
              Atterrir <kbd>Entrée</kbd>
            </button>
          </div>
        ) : null}
        {hud.horsLimite && <p className={styles.alerte}>Limite de la galaxie : retour automatique</p>}
      </div>

      <div className={styles.instruments} aria-hidden="true">
        <div className={styles.instrument}>
          <span className={styles.instrumentLibelle}>Vitesse</span>
          <span className={styles.instrumentValeur}>
            <span ref={vitesseRef}>0</span> <small>al/s</small>
          </span>
        </div>
        <div className={styles.instrument}>
          <span className={styles.instrumentLibelle}>Gaz</span>
          <span ref={gazRef} className={styles.jauge}>
            <span />
          </span>
          <span ref={gazTexteRef} className={styles.instrumentPetit}>
            0 %
          </span>
        </div>
        <span ref={boostRef} className={styles.boost} data-actif="non">
          Postcombustion
        </span>
      </div>

      <section className={styles.aide} aria-labelledby="titre-aide-pilotage">
        <button
          type="button"
          id="titre-aide-pilotage"
          className={styles.aideBouton}
          aria-expanded={aideOuverte}
          aria-controls="aide-pilotage"
          onClick={() => setAideOuverte((v) => !v)}
        >
          Commandes <kbd>{libelles.KeyH}</kbd>
        </button>
        {aideOuverte && (
          <dl id="aide-pilotage" className={styles.aideListe}>
            <dt>{k('KeyW')} / {k('KeyS')}</dt>
            <dd>Gaz + / − (maintenir)</dd>
            <dt>{k('KeyA')} / {k('KeyD')} ou <kbd>←</kbd> <kbd>→</kbd></dt>
            <dd>Tourner (lacet)</dd>
            <dt><kbd>↑</kbd> <kbd>↓</kbd> ou {k('KeyR')} / {k('KeyF')}</dt>
            <dd>Monter / descendre (tangage)</dd>
            <dt>{k('KeyQ')} / {k('KeyE')}</dt>
            <dd>Pivoter (roulis)</dd>
            <dt><kbd>Maj</kbd></dt>
            <dd>Postcombustion</dd>
            <dt><kbd>Espace</kbd></dt>
            <dd>Freiner</dd>
            <dt><kbd>Entrée</kbd> ou {k('KeyL')}</dt>
            <dd>Atterrir sur la planète à portée</dd>
            <dt>Souris / doigt</dt>
            <dd>Maintenir et glisser pour orienter</dd>
            <dt><kbd>Échap</kbd></dt>
            <dd>Couper le pilote automatique</dd>
          </dl>
        )}
      </section>

      <div className={styles.tactile} role="group" aria-label="Commandes tactiles">
        <button type="button" aria-label="Augmenter les gaz" {...tactile('gazPlus')}>
          Gaz +
        </button>
        <button type="button" aria-label="Réduire les gaz" {...tactile('gazMoins')}>
          Gaz −
        </button>
        <button type="button" aria-label="Postcombustion" {...tactile('boost')}>
          Boost
        </button>
        <button type="button" aria-label="Freiner" {...tactile('frein')}>
          Frein
        </button>
      </div>

      <p className={styles.masque} aria-live="polite">
        {annonce}
      </p>

      {hud.atterrissage && (
        <div className={styles.voile} aria-hidden="true">
          <p>Atterrissage · {nomDe(hud.atterrissage)}</p>
        </div>
      )}
    </div>
  );
}
