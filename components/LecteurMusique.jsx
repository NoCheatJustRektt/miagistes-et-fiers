'use client';

// Commandes du lecteur d'évocations musicales (lib/musique.js), partagé par tout le musée.
//   - variante « bandeau » : ce qui joue, avec pause et arrêt (sur la planète) ;
//   - variante « fiche » : bouton écouter / pause pour l'œuvre de la fiche.
import { useSyncExternalStore } from 'react';
import { lecteur } from '@/lib/musique';

const abonner = (f) => lecteur().abonner(f);
const lire = () => lecteur().instantane;
const lireServeur = () => null;

export function useLecteur() {
  return useSyncExternalStore(abonner, lire, lireServeur) ?? { courant: null, enPause: false };
}

export default function LecteurMusique({ variante = 'bandeau', oeuvre, className }) {
  const { courant, enPause } = useLecteur();

  if (variante === 'fiche') {
    const actif = courant?.id === oeuvre.id;
    const joue = actif && !enPause;
    return (
      <button
        type="button"
        className={className}
        onClick={() => {
          lecteur().deverrouiller();
          lecteur().basculer(oeuvre);
        }}
      >
        <span aria-hidden="true">{joue ? '❚❚' : '▶'}</span> {joue ? "Mettre l'écoute en pause" : actif ? "Reprendre l'écoute" : "Écouter l'évocation"}
      </button>
    );
  }

  if (!courant) return null;
  return (
    <div className={className} role="group" aria-label="Lecture en cours">
      <span className="lecteur-note" aria-hidden="true">
        ♪
      </span>
      <span className="lecteur-titre">
        {enPause ? 'En pause' : 'En écoute'} : « {courant.titre} » <span className="lecteur-annee">{courant.annee}</span>
      </span>
      <button type="button" onClick={() => (enPause ? lecteur().reprendre() : lecteur().pause())} aria-label={enPause ? 'Reprendre la musique' : 'Mettre la musique en pause'}>
        <span aria-hidden="true">{enPause ? '▶' : '❚❚'}</span>
      </button>
      <button type="button" onClick={() => lecteur().arreter()} aria-label="Arrêter la musique">
        <span aria-hidden="true">■</span>
      </button>
    </div>
  );
}
