'use client';

import { couleurAnnee } from '@/lib/couleurs';
import { dansPlage } from '@/lib/graphe';

// Alternative accessible au graphe 3D : mêmes données, navigable au clavier.
export default function VueListe({ nodes, plage, selectionId, onSelect }) {
  const visibles = nodes
    .filter((n) => dansPlage(n, plage))
    .sort((a, b) => a.annee - b.annee || a.titre.localeCompare(b.titre, 'fr'));

  return (
    <section className="liste" aria-labelledby="liste-titre">
      <h2 id="liste-titre">
        Les œuvres de {plage[0]} à {plage[1]}
      </h2>
      {visibles.length === 0 ? (
        <p>Aucune œuvre sur cette période.</p>
      ) : (
        <ol>
          {visibles.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                aria-current={n.id === selectionId ? 'true' : undefined}
                onClick={() => onSelect(n.id)}
              >
                <span className="pastille" style={{ background: couleurAnnee(n.annee) }} aria-hidden="true" />
                <span className="annee">{n.annee}</span>
                <span>{n.titre}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
