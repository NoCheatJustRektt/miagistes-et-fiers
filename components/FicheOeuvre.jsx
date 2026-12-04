'use client';

import { useEffect, useRef } from 'react';
import { couleurAnnee } from '@/lib/couleurs';

export default function FicheOeuvre({ oeuvre, voisins, onSelect, onClose }) {
  const titreRef = useRef(null);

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

      <p>{oeuvre.description}</p>

      {oeuvre.themes?.length > 0 && (
        <ul className="fiche-themes" aria-label="Disciplines">
          {oeuvre.themes.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}

      {voisins.length > 0 && (
        <>
          <h3>Liée à</h3>
          <ul className="fiche-liens">
            {voisins.map((v) => (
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
