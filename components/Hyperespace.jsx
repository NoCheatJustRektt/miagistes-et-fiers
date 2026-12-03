'use client';

import { useCallback, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { couleurAnnee } from '@/lib/couleurs';
import styles from './Hyperespace.module.css';

const SEUIL_MOBILE = 700;
const ETOILES_MOBILE = 140;
const ETOILES_BUREAU = 340;
const DPR_MAX = 2;
const DT_MAX = 0.05;
const COULEUR_ALLUMAGE = { r: 195, g: 224, b: 255 };

const T_ALLUMAGE = 0.3;
const T_TUNNEL = 0.7;
const T_SORTIE = 1.7;

function extraireRgb(chaine) {
  const m = String(chaine).match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/);
  if (!m) return { r: 127, g: 178, b: 255 };
  return { r: Math.round(Number(m[1])), g: Math.round(Number(m[2])), b: Math.round(Number(m[3])) };
}

function formaterPeriode(planete) {
  if (!planete || planete.anneeMin == null) return '';
  return planete.anneeMin === planete.anneeMax
    ? String(planete.anneeMin)
    : `${planete.anneeMin} – ${planete.anneeMax}`;
}

function initialiserEtoile(etoile, z) {
  const angle = Math.random() * Math.PI * 2;
  // Rayon minimal > 0 pour garder un axe de fuite lisible au centre du tunnel.
  const rayon = 0.09 + Math.pow(Math.random(), 0.72) * 1.45;
  etoile.x = Math.cos(angle) * rayon;
  etoile.y = Math.sin(angle) * rayon;
  etoile.z = z;
  etoile.epaisseur = 0.75 + Math.random() * (Math.random() < 0.15 ? 1.75 : 0.95);
  etoile.eclat = 0.55 + Math.random() * 0.45;
  etoile.phase = Math.random() * Math.PI * 2;
  etoile.chromatique = Math.random() < 0.38;
  return etoile;
}

function creerChamp(nombre) {
  const etoiles = new Array(nombre);
  for (let i = 0; i < nombre; i++) {
    etoiles[i] = initialiserEtoile({}, 0.08 + Math.random() * 0.92);
  }
  return etoiles;
}

function dessinerImage(ctx, largeur, hauteur, etoiles, etat, cibleRgb, temps) {
  const cx = largeur * 0.5;
  const cy = hauteur * 0.5;
  const rayonMax = Math.hypot(cx, cy);
  const focale = (hauteur * 0.5) / Math.tan((etat.fov * Math.PI) / 360);

  ctx.clearRect(0, 0, largeur, hauteur);
  ctx.fillStyle = `rgba(5, 6, 13, ${etat.opaciteFond.toFixed(3)})`;
  ctx.fillRect(0, 0, largeur, hauteur);

  const rCibleLum = Math.round(cibleRgb.r + (255 - cibleRgb.r) * 0.15);
  const gCibleLum = Math.round(cibleRgb.g + (255 - cibleRgb.g) * 0.15);
  const bCibleLum = Math.round(cibleRgb.b + (255 - cibleRgb.b) * 0.15);

  const rTrait = Math.round(COULEUR_ALLUMAGE.r + (rCibleLum - COULEUR_ALLUMAGE.r) * etat.teinteCible);
  const gTrait = Math.round(COULEUR_ALLUMAGE.g + (gCibleLum - COULEUR_ALLUMAGE.g) * etat.teinteCible);
  const bTrait = Math.round(COULEUR_ALLUMAGE.b + (bCibleLum - COULEUR_ALLUMAGE.b) * etat.teinteCible);

  if (etat.viseur > 0.01) {
    const rayonViseur = Math.min(largeur, hauteur) * (0.18 - etat.viseur * 0.05);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(20, rayonViseur), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(127, 178, 255, ${(etat.viseur * 0.3).toFixed(3)})`;
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }

  ctx.lineCap = 'round';
  const marge = 80;

  for (let i = 0; i < etoiles.length; i++) {
    const e = etoiles[i];
    const fondu = Math.min(1, Math.max(0, (1.05 - e.z) / 0.3));
    const alpha = e.eclat * fondu * etat.opaciteEtoiles;
    if (alpha <= 0.01) continue;

    let jx = 0;
    let jy = 0;
    if (etat.tremblement > 0.01) {
      const amp = etat.tremblement * 2.2;
      jx = Math.sin(temps * 52 + e.phase) * amp;
      jy = Math.cos(temps * 47 + e.phase * 1.3) * amp;
    }

    const sx = cx + (e.x / e.z) * focale + jx;
    const sy = cy + (e.y / e.z) * focale + jy;

    if (etat.etirement < 0.015) {
      if (sx < -marge || sx > largeur + marge || sy < -marge || sy > hauteur + marge) continue;
      const rPoint = Math.max(0.8, e.epaisseur * (0.7 + (1 - e.z) * 0.9));
      ctx.beginPath();
      ctx.arc(sx, sy, rPoint, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${rTrait}, ${gTrait}, ${bTrait}, ${alpha.toFixed(3)})`;
      ctx.fill();
      continue;
    }

    const zQueue = Math.min(1.15, e.z + etat.etirement * (0.45 + 0.55 * (1 - e.z)));
    const tx = cx + (e.x / zQueue) * focale + jx;
    const ty = cy + (e.y / zQueue) * focale + jy;

    const horsX = (sx < -marge && tx < -marge) || (sx > largeur + marge && tx > largeur + marge);
    const horsY = (sy < -marge && ty < -marge) || (sy > hauteur + marge && ty > hauteur + marge);
    if (horsX || horsY) continue;

    const largeurTrait = e.epaisseur * (0.65 + (1 - e.z) * 1.15);

    if (etat.aberration > 0.05 && e.chromatique) {
      const dx = sx - cx;
      const dy = sy - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const rx = dx / dist;
      const ry = dy / dist;
      const decal = etat.aberration * (1.8 + (dist / rayonMax) * 4.5);
      // Composante tangentielle ajoutée pour que les franges restent visibles le long du trait.
      const ux = (rx * 0.45 - ry * 0.55) * decal;
      const uy = (ry * 0.45 + rx * 0.55) * decal;
      const alphaChroma = (alpha * 0.36).toFixed(3);

      ctx.lineWidth = largeurTrait * 0.85;
      ctx.strokeStyle = `rgba(255, 92, 128, ${alphaChroma})`;
      ctx.beginPath();
      ctx.moveTo(tx + ux, ty + uy);
      ctx.lineTo(sx + ux, sy + uy);
      ctx.stroke();

      ctx.strokeStyle = `rgba(88, 224, 255, ${alphaChroma})`;
      ctx.beginPath();
      ctx.moveTo(tx - ux, ty - uy);
      ctx.lineTo(sx - ux, sy - uy);
      ctx.stroke();
    }

    ctx.lineWidth = largeurTrait;
    ctx.strokeStyle = `rgba(${rTrait}, ${gTrait}, ${bTrait}, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(sx, sy);
    ctx.stroke();

    if (e.z < 0.45) {
      ctx.lineWidth = Math.max(0.8, largeurTrait * 0.55);
      ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(tx + (sx - tx) * 0.72, ty + (sy - ty) * 0.72);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }
  }
}

export default function Hyperespace({ vers, reduit, onFin }) {
  const racineRef = useRef(null);
  const canvasRef = useRef(null);
  const haloRef = useRef(null);
  const flashRef = useRef(null);
  const arriveeRef = useRef(null);
  const onFinRef = useRef(onFin);
  const termineRef = useRef(false);

  const nom = vers?.nom ?? 'destination';
  const annee = vers?.anneeMoyenne ?? 2026;
  const periode = formaterPeriode(vers);
  const couleurPlanete = couleurAnnee(annee);
  const couleurPlaneteDouce = couleurAnnee(annee, 0.22);

  useEffect(() => {
    onFinRef.current = onFin;
  });

  const terminer = useCallback(() => {
    if (termineRef.current) return;
    termineRef.current = true;
    onFinRef.current?.();
  }, []);

  useEffect(() => {
    racineRef.current?.focus();
    const surTouche = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        terminer();
      }
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [terminer]);

  useEffect(() => {
    if (reduit) {
      const racine = racineRef.current;
      if (!racine) return undefined;
      const contexte = gsap.context(() => {
        gsap
          .timeline({ onComplete: terminer })
          .to(racine, { opacity: 1, duration: 0.24, ease: 'power1.out' })
          .to({}, { duration: 0.06 });
      }, racineRef);
      return () => contexte.revert();
    }

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      terminer();
      return undefined;
    }

    let largeur = window.innerWidth;
    let hauteur = window.innerHeight;
    const redimensionner = () => {
      largeur = window.innerWidth;
      hauteur = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX);
      canvas.width = Math.max(1, Math.round(largeur * dpr));
      canvas.height = Math.max(1, Math.round(hauteur * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    redimensionner();
    window.addEventListener('resize', redimensionner);

    const nbEtoiles = largeur < SEUIL_MOBILE ? ETOILES_MOBILE : ETOILES_BUREAU;
    const etoiles = creerChamp(nbEtoiles);
    const cibleRgb = extraireRgb(couleurPlanete);

    const etat = {
      opaciteFond: 0,
      opaciteEtoiles: 0,
      tremblement: 0,
      viseur: 0,
      fov: 65,
      vitesse: 0.06,
      etirement: 0.005,
      teinteCible: 0,
      aberration: 0,
    };

    const contexte = gsap.context(() => {
      const tl = gsap.timeline({ onComplete: terminer });

      tl.to(etat, { opaciteFond: 0.96, fov: 60, duration: 0.3, ease: 'power2.out' }, 0)
        .to(etat, { opaciteEtoiles: 1, duration: 0.22, ease: 'power1.out' }, 0)
        .to(etat, { tremblement: 1, viseur: 1, duration: 0.25, ease: 'power1.inOut' }, 0)
        .to(etat, { tremblement: 0, duration: 0.15, ease: 'power2.out' }, T_ALLUMAGE)
        .to(etat, { viseur: 0, duration: 0.25, ease: 'power2.in' }, T_ALLUMAGE)
        .to(etat, { opaciteFond: 1, duration: 0.15, ease: 'none' }, T_ALLUMAGE)
        .to(etat, { fov: 124, duration: 0.4, ease: 'power2.inOut' }, T_ALLUMAGE)
        .to(etat, { vitesse: 2.6, duration: 0.4, ease: 'power3.in' }, T_ALLUMAGE)
        .to(etat, { etirement: 0.42, duration: 0.4, ease: 'power2.in' }, T_ALLUMAGE)
        .to(etat, { aberration: 0.45, duration: 0.35, ease: 'power2.in' }, T_ALLUMAGE + 0.05)
        .to(etat, { vitesse: 3.6, duration: 0.45, ease: 'power1.out' }, T_TUNNEL)
        .to(etat, { etirement: 0.58, duration: 0.6, ease: 'sine.inOut' }, T_TUNNEL)
        .to(etat, { teinteCible: 1, duration: 0.85, ease: 'power1.inOut' }, T_TUNNEL + 0.05)
        .to(etat, { aberration: 1, duration: 0.5, ease: 'sine.inOut' }, T_TUNNEL)
        .to(etat, { etirement: 0.008, duration: 0.26, ease: 'power3.out' }, T_SORTIE)
        .to(etat, { vitesse: 0.12, fov: 75, duration: 0.3, ease: 'power2.out' }, T_SORTIE)
        .to(etat, { aberration: 0, duration: 0.2, ease: 'power2.out' }, T_SORTIE);

      if (haloRef.current) {
        tl.to(haloRef.current, { opacity: 0.5, duration: 0.4, ease: 'power2.in' }, T_ALLUMAGE)
          .to(haloRef.current, { opacity: 1, duration: 0.75, ease: 'sine.inOut' }, T_TUNNEL)
          .to(haloRef.current, { opacity: 0.25, duration: 0.35, ease: 'power2.out' }, T_SORTIE);
      }

      // Flash unique en sortie pour respecter WCAG 2.3.1 (< 3 flashs/s).
      if (flashRef.current) {
        tl.fromTo(
          flashRef.current,
          { opacity: 0 },
          { opacity: 0.9, duration: 0.12, ease: 'power2.in' },
          T_SORTIE + 0.08,
        ).to(flashRef.current, { opacity: 0, duration: 0.3, ease: 'power2.out' }, T_SORTIE + 0.2);
      }

      if (arriveeRef.current) {
        tl.fromTo(
          arriveeRef.current,
          { opacity: 0, scale: 0.94 },
          { opacity: 1, scale: 1, duration: 0.14, ease: 'power2.out' },
          T_SORTIE + 0.1,
        );
      }
    }, racineRef);

    let rafId = 0;
    let dernier = performance.now();
    const animer = (maintenant) => {
      const dt = Math.min((maintenant - dernier) / 1000, DT_MAX);
      dernier = maintenant;
      for (let i = 0; i < etoiles.length; i++) {
        etoiles[i].z -= etat.vitesse * dt;
        if (etoiles[i].z <= 0.04) {
          initialiserEtoile(etoiles[i], 0.95 + Math.random() * 0.1);
        }
      }
      dessinerImage(ctx, largeur, hauteur, etoiles, etat, cibleRgb, maintenant / 1000);
      rafId = requestAnimationFrame(animer);
    };
    rafId = requestAnimationFrame(animer);

    return () => {
      contexte.revert();
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', redimensionner);
    };
  }, [reduit, couleurPlanete, terminer]);

  return (
    <div
      ref={racineRef}
      tabIndex={-1}
      className={`${styles.overlay} ${reduit ? styles.reduit : ''}`}
      style={{
        '--couleur-planete': couleurPlanete,
        '--couleur-planete-douce': couleurPlaneteDouce,
      }}
    >
      {!reduit && <canvas ref={canvasRef} className={styles.toile} aria-hidden="true" />}
      {!reduit && <div ref={haloRef} className={styles.halo} aria-hidden="true" />}
      {!reduit && <div ref={flashRef} className={styles.flash} aria-hidden="true" />}

      <p className={styles.statut} role="status" aria-live="polite">
        <span className={styles.pastille} aria-hidden="true" />
        <span>
          Saut vers la salle {nom}
          {periode ? ` · ${periode}` : ''}
        </span>
      </p>

      <div ref={arriveeRef} className={styles.arrivee}>
        <p className={styles.titre}>Arrivée : {nom}</p>
        {periode && <p className={styles.periode}>{periode}</p>}
      </div>

      <button type="button" className={styles.passer} onClick={terminer} aria-keyshortcuts="Escape">
        Passer
      </button>
    </div>
  );
}
