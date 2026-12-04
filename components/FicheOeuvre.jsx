'use client';

import { useEffect, useRef, useState } from 'react';
import { couleurAnnee } from '@/lib/couleurs';
import { musiqueDe } from '@/lib/evocations';
import { altPochette, urlPochette } from '@/lib/pochettes';
import { altScene, sceneDediee, TEXTES, urlScene } from '@/lib/scenes';
import { arreterLecture, lireTexte, voixDisponible } from '@/lib/voix';
import LecteurMusique from './LecteurMusique';

// Œuvre musicale : pochette imaginée et écoute de l'évocation composée en direct.
function EvocationMusicale({ oeuvre }) {
  const [pochette, setPochette] = useState(null);
  // La pochette est dessinée au canvas : seulement côté client.
  useEffect(() => setPochette(urlPochette(oeuvre)), [oeuvre]);
  return (
    <section className="fiche-evocation" aria-label="Évocation musicale">
      {pochette && (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="fiche-pochette" src={pochette} alt={altPochette(oeuvre)} width={512} height={512} />
          <figcaption>Pochette imaginée : ce n&apos;est pas la pochette originale.</figcaption>
        </figure>
      )}
      <LecteurMusique variante="fiche" oeuvre={oeuvre} className="fiche-ecouter" />
      <p className="fiche-note">
        {musiqueDe(oeuvre).ambiance}. Musique composée en direct dans l&apos;esprit de l&apos;œuvre, sans reprendre l&apos;enregistrement original.
      </p>
    </section>
  );
}

// Évocation visuelle (scène générative) et, pour les textes, évocation écrite lisible à voix haute.
function EvocationVisuelle({ oeuvre }) {
  const [image, setImage] = useState(null);
  const [voix, setVoix] = useState(false);
  const [lit, setLit] = useState(false);
  const texte = TEXTES[oeuvre.id];
  useEffect(() => {
    setImage(urlScene(oeuvre));
    setVoix(voixDisponible());
    setLit(false);
    return () => arreterLecture();
  }, [oeuvre]);
  return (
    <section className="fiche-evocation" aria-label="Évocation de l'œuvre">
      {image && (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="fiche-scene" src={image} alt={altScene(oeuvre)} width={640} height={400} />
          <figcaption>Évocation imaginée pour le musée : ce n&apos;est pas l&apos;œuvre originale.</figcaption>
        </figure>
      )}
      {texte && (
        <>
          <blockquote className="fiche-texte">{texte}</blockquote>
          <p className="fiche-note">Texte d&apos;évocation écrit pour le musée (pas une citation de l&apos;œuvre).</p>
          {voix && (
            <button
              type="button"
              className="fiche-ecouter"
              onClick={() => {
                if (lit) {
                  arreterLecture();
                  setLit(false);
                } else {
                  lireTexte(oeuvre.id, texte);
                  setLit(true);
                }
              }}
            >
              <span aria-hidden="true">{lit ? '■' : '▶'}</span> {lit ? 'Arrêter la lecture' : 'Lire à voix haute'}
            </button>
          )}
        </>
      )}
    </section>
  );
}

export default function FicheOeuvre({ oeuvre, voisins, onSelect, onClose }) {
  const titreRef = useRef(null);
  // Deux œuvres peuvent être liées par plusieurs relations : une seule entrée, raisons réunies.
  const liees = [];
  for (const v of voisins) {
    const deja = liees.find((l) => l.id === v.id);
    if (!deja) liees.push({ ...v });
    else if (v.raison && v.raison !== deja.raison) deja.raison = [deja.raison, v.raison].filter(Boolean).join(' · ');
  }

  // Le focus suit la fiche ouverte (lecteurs d'écran et clavier).
  useEffect(() => {
    titreRef.current?.focus();
  }, [oeuvre.id]);

  useEffect(() => {
    const surTouche = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [onClose]);

  return (
    <aside className="fiche" aria-labelledby="fiche-titre">
      <button type="button" className="fiche-fermer" onClick={onClose} aria-label="Fermer la fiche">
        ×
      </button>

      <p className="fiche-annee" style={{ borderColor: couleurAnnee(oeuvre.annee) }}>
        {oeuvre.annee}
      </p>
      <h2 id="fiche-titre" ref={titreRef} tabIndex={-1}>
        {oeuvre.titre}
      </h2>
      {oeuvre.auteur && <p className="fiche-auteur">{oeuvre.auteur}</p>}

      {oeuvre.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="fiche-image" src={oeuvre.image} alt={oeuvre.alt} />
      )}

      {oeuvre.themes?.includes('Musique') && <EvocationMusicale oeuvre={oeuvre} />}
      {sceneDediee(oeuvre) && <EvocationVisuelle oeuvre={oeuvre} />}

      <p>{oeuvre.description}</p>

      {oeuvre.themes?.length > 0 && (
        <ul className="fiche-themes" aria-label="Disciplines">
          {oeuvre.themes.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}

      {liees.length > 0 && (
        <>
          <h3>Liée à</h3>
          <ul className="fiche-liens">
            {liees.map((v) => (
              <li key={v.id}>
                <button type="button" onClick={() => onSelect(v.id)}>
                  {v.titre} ({v.annee})
                </button>
                {v.raison && <span className="fiche-raison">{v.raison}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
