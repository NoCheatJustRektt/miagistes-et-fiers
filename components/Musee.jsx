'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import FiltreDates from './FiltreDates';
import VueListe from './VueListe';
import FicheOeuvre from './FicheOeuvre';
import { ANNEE_MIN, ANNEE_MAX } from '@/lib/annees';
import { dansPlage, voisinsDe } from '@/lib/graphe';

// 3d-force-graph / Three.js ont besoin de `window` : jamais rendus côté serveur.
const Graphe3D = dynamic(() => import('./Graphe3D'), {
  ssr: false,
  loading: () => <p className="message">Chargement du graphe…</p>,
});

const CLE_ANIMATIONS = 'animations-reduites';

// L'API d'abord ; si elle ou Neo4j tombe, le fallback statique public/graph.json.
async function chargerGraphe() {
  try {
    const r = await fetch(`/api/graph?from=${ANNEE_MIN}&to=${ANNEE_MAX}`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return { ...(await r.json()), horsLigne: false };
  } catch {
    const r = await fetch('/graph.json');
    if (!r.ok) throw new Error('Données indisponibles');
    return { ...(await r.json()), horsLigne: true };
  }
}

export default function Musee() {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [plage, setPlage] = useState([ANNEE_MIN, ANNEE_MAX]);
  const [selectionId, setSelectionId] = useState(null);
  const [vue, setVue] = useState('graphe');
  const [animReduites, setAnimReduites] = useState(false);

  useEffect(() => {
    chargerGraphe().then(setDonnees, (e) => setErreur(e.message));
  }, []);

  // Préférence : choix enregistré, sinon prefers-reduced-motion du système.
  useEffect(() => {
    const enregistre = localStorage.getItem(CLE_ANIMATIONS);
    setAnimReduites(
      enregistre !== null
        ? enregistre === 'true'
        : window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
  }, []);

  const basculerAnimations = () => {
    setAnimReduites((v) => {
      localStorage.setItem(CLE_ANIMATIONS, String(!v));
      return !v;
    });
  };

  const fermerFiche = useCallback(() => setSelectionId(null), []);

  const selection = useMemo(
    () => donnees?.nodes.find((n) => n.id === selectionId) ?? null,
    [donnees, selectionId],
  );
  const voisins = useMemo(
    () => (selection ? voisinsDe(selection.id, donnees) : []),
    [selection, donnees],
  );
  const nbVisibles = donnees ? donnees.nodes.filter((n) => dansPlage(n, plage)).length : 0;

  return (
    <div className="musee">
      <a className="lien-evitement" href="#contenu">
        Aller au contenu
      </a>

      <header className="entete">
        <div>
          <h1>Musée des réussites de l&apos;Humanité</h1>
          <p className="sous-titre">2006 – 2046 · Souvenirs du futur</p>
        </div>

        <FiltreDates plage={plage} onChange={setPlage} nbVisibles={nbVisibles} />

        <div className="commandes">
          <button
            type="button"
            aria-pressed={vue === 'liste'}
            onClick={() => setVue((v) => (v === 'graphe' ? 'liste' : 'graphe'))}
          >
            {vue === 'graphe' ? 'Vue liste' : 'Vue 3D'}
          </button>
          <button type="button" aria-pressed={animReduites} onClick={basculerAnimations}>
            Réduire les animations
          </button>
        </div>
      </header>

      <main id="contenu" className="contenu" tabIndex={-1}>
        {donnees?.horsLigne && (
          <p className="bandeau" role="status">
            Mode hors ligne : affichage des données enregistrées.
          </p>
        )}
        {erreur && (
          <p className="message" role="alert">
            Impossible de charger le musée : {erreur}
          </p>
        )}
        {!donnees && !erreur && <p className="message">Chargement des souvenirs…</p>}

        {donnees &&
          (vue === 'graphe' ? (
            <Graphe3D
              donnees={donnees}
              plage={plage}
              selectionId={selectionId}
              animReduites={animReduites}
              onSelect={setSelectionId}
            />
          ) : (
            <VueListe
              nodes={donnees.nodes}
              plage={plage}
              selectionId={selectionId}
              onSelect={setSelectionId}
            />
          ))}

        {selection && (
          <FicheOeuvre
            oeuvre={selection}
            voisins={voisins}
            onSelect={setSelectionId}
            onClose={fermerFiche}
          />
        )}
      </main>
    </div>
  );
}
