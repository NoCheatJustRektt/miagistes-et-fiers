'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AmbientLight,
  BoxGeometry,
  Box3,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { planetesVoisines } from '@/lib/galaxie';
import { couleurAnnee } from '@/lib/couleurs';
import { dansPlage } from '@/lib/graphe';
import { disposerSalle, HAUTEUR_SOCLE } from '@/lib/salle';
import styles from './Salle3D.module.css';

const HAUTEUR_YEUX = 1.65;
const OPACITE_HORS_PLAGE = 0.2;
const DUREE_S = 1;
const NOMS_MODELES = ['sol', 'mur', 'pilier', 'socle', 'cadre', 'porte', 'banc'];

const matiere = (couleur) => new MeshStandardMaterial({ color: couleur, roughness: 0.85 });
const boite = (l, h, p, y, couleur = 0x3a3f66) => {
  const m = new Mesh(new BoxGeometry(l, h, p), matiere(couleur));
  m.position.y = y;
  return m;
};

// Pièces de repli aux dimensions des .glb, utilisées quand un modèle est absent.
const REPLIS = {
  sol: () => boite(4, 0.2, 4, -0.1, 0x20243f),
  mur: () => boite(4, 6, 0.3, 3, 0x2b3160),
  pilier: () => {
    const m = new Mesh(new CylinderGeometry(0.3, 0.3, 6, 16), matiere(0x4a5190));
    m.position.y = 3;
    return m;
  },
  socle: () => boite(0.9, HAUTEUR_SOCLE, 0.9, HAUTEUR_SOCLE / 2, 0x555b8f),
  cadre: () => {
    const g = new Group();
    const cadre = boite(1.8, 1.2, 0.08, 0.8, 0x14162b);
    const toile = new Mesh(new PlaneGeometry(1.6, 1), matiere(0xffffff));
    toile.name = 'Toile';
    toile.position.set(0, 0.8, 0.05);
    g.add(cadre, toile);
    return g;
  },
  porte: () => {
    const g = new Group();
    const arche = new Group();
    arche.name = 'Arche';
    arche.add(boite(0.3, 3.5, 0.3, 1.75, 0x4a5190), boite(0.3, 3.5, 0.3, 1.75, 0x4a5190), boite(2.4, 0.3, 0.3, 3.35, 0x4a5190));
    arche.children[0].position.x = -1.05;
    arche.children[1].position.x = 1.05;
    const portail = new Mesh(new PlaneGeometry(1.8, 3.2), new MeshBasicMaterial());
    portail.name = 'Portail';
    portail.position.y = 1.6;
    g.add(arche, portail);
    return g;
  },
  banc: () => boite(2, 0.45, 0.6, 0.225, 0x555b8f),
};

async function chargerModeles() {
  const chargeur = new GLTFLoader();
  const resultats = await Promise.allSettled(NOMS_MODELES.map((nom) => chargeur.loadAsync(`/models/${nom}.glb`)));
  return Object.fromEntries(NOMS_MODELES.map((nom, i) => [nom, resultats[i].status === 'fulfilled' ? resultats[i].value.scene : null]));
}

// Un exemplaire d'une pièce : clone du .glb, ou repli si le modèle manque.
const piece = (modeles, nom) => (modeles[nom] ? modeles[nom].clone(true) : REPLIS[nom]());

function placer(objet, { x, y = 0, z, rotY = 0 }) {
  objet.position.set(x, y, z);
  objet.rotation.y = rotY;
  return objet;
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

// Toile d'une œuvre : titre, année en gros (toujours en texte), auteur, bandeau couleur de l'année.
function dessinerToile(ctx, oeuvre, image) {
  const L = 640;
  const H = 400;
  const accent = couleurAnnee(oeuvre.annee);
  ctx.fillStyle = '#0b0d1f';
  ctx.fillRect(0, 0, L, H);
  if (image) {
    const ratio = Math.max(L / image.width, H / image.height);
    ctx.drawImage(image, (L - image.width * ratio) / 2, (H - image.height * ratio) / 2, image.width * ratio, image.height * ratio);
    ctx.fillStyle = 'rgba(5, 6, 13, 0.72)';
    ctx.fillRect(0, 0, L, H);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 18, H);
  ctx.fillStyle = accent;
  ctx.font = '700 120px system-ui, sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(String(oeuvre.annee), 48, 140);
  ctx.fillStyle = '#f2f2f2';
  ctx.font = '600 38px system-ui, sans-serif';
  decouper(ctx, oeuvre.titre, L - 90)
    .slice(0, 3)
    .forEach((l, i) => ctx.fillText(l, 48, 210 + i * 46));
  ctx.fillStyle = '#b9bfdc';
  ctx.font = '28px system-ui, sans-serif';
  if (oeuvre.auteur) ctx.fillText(decouper(ctx, oeuvre.auteur, L - 90)[0], 48, H - 30);
}

function creerTextureToile(oeuvre) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  dessinerToile(ctx, oeuvre, null);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  if (oeuvre.image) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      dessinerToile(ctx, oeuvre, img);
      texture.needsUpdate = true;
    };
    img.src = oeuvre.image;
  }
  return texture;
}

function creerEtiquette(texte) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(5, 6, 13, 0.8)';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#f2f2f2';
  ctx.font = '600 56px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(texte, 256, 64, 480);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(2.6, 0.65, 1);
  return sprite;
}

function liberer(racine) {
  racine.traverse((o) => {
    o.geometry?.dispose?.();
    for (const m of [].concat(o.material ?? [])) {
      m.map?.dispose?.();
      m.dispose?.();
    }
  });
}

export default function Salle3D({ planete, galaxie, plage, reduit, onOuvrirOeuvre, onSauter, onDecoller }) {
  const conteneur = useRef(null);
  const titre = useRef(null);
  const actions = useRef({});
  const appliquerPlage = useRef(null);
  const [modelesAbsents, setModelesAbsents] = useState(false);

  const voisines = useMemo(() => planetesVoisines(planete.id, galaxie), [planete.id, galaxie]);
  const periode = planete.anneeMin === planete.anneeMax ? `${planete.anneeMin}` : `${planete.anneeMin} – ${planete.anneeMax}`;

  useEffect(() => {
    actions.current = { onOuvrirOeuvre, onSauter, reduit };
  });

  useEffect(() => {
    titre.current?.focus();
  }, [planete.id]);

  useEffect(() => {
    appliquerPlage.current?.(plage);
  }, [plage]);

  useEffect(() => {
    const hote = conteneur.current;
    let annule = false;
    let nettoyer = () => {};

    chargerModeles().then((modeles) => {
      if (annule) return;
      setModelesAbsents(Object.values(modeles).some((m) => !m));
      nettoyer = monterScene(hote, modeles);
    });

    function monterScene(hote, modeles) {
      const salle = disposerSalle(planete.oeuvres.length, voisines.length);
      const couleurPlanete = new Color(couleurAnnee(planete.anneeMoyenne));

      const scene = new Scene();
      scene.background = new Color(0x05060d);
      scene.fog = new Fog(0x05060d, 14, 40);
      const racine = new Group();
      scene.add(racine);

      scene.add(new AmbientLight(0xffffff, 0.5));
      scene.add(new HemisphereLight(couleurPlanete.clone().lerp(new Color(0xffffff), 0.5), 0x151833, 1.1));
      const directe = new DirectionalLight(0xffffff, 1.2);
      directe.position.set(4, 10, 6);
      scene.add(directe);
      const ambiance = new PointLight(couleurPlanete, 60, 24, 1.6);
      ambiance.position.set(0, 4.5, 0);
      scene.add(ambiance);

      for (const d of salle.dalles) racine.add(placer(piece(modeles, 'sol'), { x: d.x, z: d.z }));
      for (const m of salle.murs) racine.add(placer(piece(modeles, 'mur'), m));
      for (const p of salle.piliers) racine.add(placer(piece(modeles, 'pilier'), p));
      if (salle.banc) racine.add(placer(piece(modeles, 'banc'), salle.banc));

      const cibles = [];
      const cadres = [];
      salle.expositions.forEach((e) => {
        const oeuvre = planete.oeuvres[e.index];
        racine.add(placer(piece(modeles, 'socle'), e));
        const cadre = placer(piece(modeles, 'cadre'), { ...e, y: HAUTEUR_SOCLE });
        const materiaux = [];
        cadre.traverse((o) => {
          if (!o.isMesh) return;
          o.material = o.material.clone();
          o.material.transparent = true;
          materiaux.push(o.material);
        });
        let toile = cadre.getObjectByName('Toile');
        if (!toile) {
          toile = new Mesh(new PlaneGeometry(1.6, 1), new MeshBasicMaterial());
          toile.position.set(0, 0.8, 0.05);
          cadre.add(toile);
          materiaux.push(toile.material);
        }
        const texture = creerTextureToile(oeuvre);
        toile.material.dispose();
        toile.material = new MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false });
        materiaux.push(toile.material);
        const halo = new Mesh(
          new PlaneGeometry(1.95, 1.35),
          new MeshBasicMaterial({ color: couleurAnnee(oeuvre.annee), transparent: true, opacity: 0, depthWrite: false }),
        );
        halo.position.copy(toile.position).add(new Vector3(0, 0, -0.02));
        toile.parent.add(halo);
        toile.userData = { type: 'cadre', oeuvre, halo, normale: new Vector3(Math.sin(e.rotY), 0, Math.cos(e.rotY)), exposition: e };
        cibles.push(toile);
        cadres.push({ oeuvre, materiaux });
        racine.add(cadre);
      });

      voisines.forEach((voisine, i) => {
        const pos = salle.portes[i];
        const porte = placer(piece(modeles, 'porte'), pos);
        let portail = porte.getObjectByName('Portail');
        if (!portail) {
          portail = new Mesh(new PlaneGeometry(1.8, 3.2), new MeshBasicMaterial());
          portail.position.y = 1.6;
          porte.add(portail);
        }
        portail.material = new MeshBasicMaterial({
          color: couleurAnnee(voisine.anneeMoyenne),
          transparent: true,
          opacity: 0.55,
          side: DoubleSide,
          toneMapped: false,
        });
        portail.userData = { type: 'portail', planeteId: voisine.id };
        const etiquette = creerEtiquette(voisine.nom);
        etiquette.position.set(0, 4.1, 0);
        porte.add(etiquette);
        cibles.push(portail);
        racine.add(porte);
      });

      appliquerPlage.current = (p) => {
        for (const { oeuvre, materiaux } of cadres) {
          const o = dansPlage(oeuvre, p) ? 1 : OPACITE_HORS_PLAGE;
          for (const m of materiaux) m.opacity = o;
        }
      };
      appliquerPlage.current(plage);

      const camera = new PerspectiveCamera(70, 1, 0.1, 80);
      const renderer = new WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      const canvas = renderer.domElement;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute(
        'aria-label',
        `Vue 3D de la salle ${planete.nom} : ${planete.oeuvres.length} œuvres exposées et ${voisines.length} portes. Utilisez la liste à côté pour les parcourir au clavier.`,
      );
      canvas.className = styles.canvas;
      hote.appendChild(canvas);

      const controles = new OrbitControls(camera, canvas);
      controles.enablePan = false;
      controles.enableZoom = false;
      controles.enableDamping = false;
      controles.rotateSpeed = -0.45;
      controles.minPolarAngle = Math.PI * 0.3;
      controles.maxPolarAngle = Math.PI * 0.72;

      // Le regard tourne autour de la caméra : la cible reste à 1 cm devant elle.
      const regarder = (position, point) => {
        const dir = point.clone().sub(position).normalize();
        camera.position.copy(position);
        controles.target.copy(position).addScaledVector(dir, 0.01);
        controles.update();
      };

      const depart = new Vector3(salle.depart.x, HAUTEUR_YEUX, salle.depart.z);
      let vol = null;
      const voler = (position, point) => {
        if (actions.current.reduit) {
          regarder(position, point);
          return;
        }
        const dirActuelle = new Vector3();
        camera.getWorldDirection(dirActuelle);
        vol = {
          debut: performance.now(),
          de: camera.position.clone(),
          regardDe: camera.position.clone().addScaledVector(dirActuelle, 5),
          vers: position,
          regardVers: point,
        };
        controles.enabled = false;
      };

      const cap = new Vector3(salle.depart.x, HAUTEUR_YEUX, -salle.profondeur / 2);
      if (actions.current.reduit) regarder(depart, cap);
      else {
        regarder(depart.clone().add(new Vector3(0, 0, 1.5)), cap);
        voler(depart, cap);
      }

      const rayon = new Raycaster();
      const souris = new Vector2();
      let survol = null;
      const viser = (e) => {
        const r = canvas.getBoundingClientRect();
        souris.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        rayon.setFromCamera(souris, camera);
        return rayon.intersectObjects(cibles, false)[0]?.object ?? null;
      };
      const eclairer = (cible, actif) => {
        if (!cible) return;
        if (cible.userData.type === 'cadre') cible.userData.halo.material.opacity = actif ? 0.55 : 0;
        else cible.material.opacity = actif ? 0.9 : 0.55;
      };
      const survoler = (e) => {
        const cible = vol ? null : viser(e);
        if (cible === survol) return;
        eclairer(survol, false);
        eclairer(cible, true);
        survol = cible;
        canvas.style.cursor = cible ? 'pointer' : 'grab';
      };

      let appui = null;
      const enfoncer = (e) => {
        appui = { x: e.clientX, y: e.clientY };
      };
      const cliquer = (e) => {
        if (!appui || Math.hypot(e.clientX - appui.x, e.clientY - appui.y) > 5 || vol) return;
        const cible = viser(e);
        if (!cible) return;
        if (cible.userData.type === 'portail') {
          actions.current.onSauter(cible.userData.planeteId);
          return;
        }
        const { oeuvre, normale, exposition } = cible.userData;
        const centre = new Box3().setFromObject(cible).getCenter(new Vector3());
        const devant = new Vector3(exposition.x, HAUTEUR_YEUX, exposition.z).addScaledVector(normale, 2.8);
        voler(devant, centre);
        actions.current.onOuvrirOeuvre(oeuvre.id);
      };
      canvas.addEventListener('pointerdown', enfoncer);
      canvas.addEventListener('pointermove', survoler);
      canvas.addEventListener('click', cliquer);

      const redimensionner = () => {
        const { clientWidth: l, clientHeight: h } = hote;
        renderer.setSize(l, h, false);
        camera.aspect = l / Math.max(h, 1);
        camera.updateProjectionMatrix();
      };
      const observateur = new ResizeObserver(redimensionner);
      observateur.observe(hote);
      redimensionner();

      renderer.setAnimationLoop(() => {
        if (vol) {
          const t = Math.min((performance.now() - vol.debut) / (DUREE_S * 1000), 1);
          const k = t * t * (3 - 2 * t);
          regarder(vol.de.clone().lerp(vol.vers, k), vol.regardDe.clone().lerp(vol.regardVers, k));
          if (t === 1) {
            vol = null;
            controles.enabled = true;
          }
        }
        renderer.render(scene, camera);
      });

      return () => {
        renderer.setAnimationLoop(null);
        observateur.disconnect();
        canvas.removeEventListener('pointerdown', enfoncer);
        canvas.removeEventListener('pointermove', survoler);
        canvas.removeEventListener('click', cliquer);
        controles.dispose();
        appliquerPlage.current = null;
        liberer(scene);
        renderer.dispose();
        canvas.remove();
      };
    }

    return () => {
      annule = true;
      nettoyer();
    };
  }, [planete, voisines]);

  return (
    <section className={styles.salle} aria-labelledby="titre-salle">
      <div className={styles.panneau}>
        <h2 id="titre-salle" ref={titre} tabIndex={-1} className={styles.titre}>
          Salle {planete.nom}
        </h2>
        <p className={styles.periode}>{periode}</p>

        <h3 className={styles.sousTitre}>Œuvres exposées</h3>
        <ul className={styles.liste}>
          {planete.oeuvres.map((o) => {
            const dedans = dansPlage(o, plage);
            return (
              <li key={o.id}>
                <button type="button" className={styles.bouton} onClick={() => onOuvrirOeuvre(o.id)}>
                  <span className={styles.annee} style={{ borderColor: couleurAnnee(o.annee) }}>
                    {o.annee}
                  </span>
                  <span>
                    {o.titre}
                    {!dedans && <small className={styles.hors}> (hors période choisie)</small>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {voisines.length > 0 && (
          <>
            <h3 className={styles.sousTitre}>Portes</h3>
            <ul className={styles.liste}>
              {voisines.map((v) => (
                <li key={v.id}>
                  <button type="button" className={styles.bouton} onClick={() => onSauter(v.id)}>
                    <span className={styles.annee} style={{ borderColor: couleurAnnee(v.anneeMoyenne) }}>
                      →
                    </span>
                    <span>{v.nom}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        <button type="button" className={`${styles.bouton} ${styles.retour}`} onClick={onDecoller}>
          Retour au vaisseau
        </button>
        {modelesAbsents && <p className={styles.note}>Certains modèles 3D sont absents : formes simples affichées.</p>}
      </div>
      <div ref={conteneur} className={styles.scene} />
    </section>
  );
}
