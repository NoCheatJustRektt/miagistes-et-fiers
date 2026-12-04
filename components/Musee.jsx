'use client';

import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import dynamic from 'next/dynamic';
import VueListe from './VueListe';
import FicheOeuvre from './FicheOeuvre';
import { ANNEE_MIN, ANNEE_MAX } from '@/lib/annees';
import { voisinsDe } from '@/lib/graphe';
import { construireGalaxie } from '@/lib/galaxie';
import { voyage, voyageInitial } from '@/lib/voyage';

// Three.js / GSAP ont besoin de `window` : jamais rendus côté serveur.
const sansSSR = (charger, texte) =>
  dynamic(charger, { ssr: false, loading: () => <p className="message">{texte}</p> });
const Espace3D = sansSSR(() => import('./Espace3D'), 'Allumage des moteurs…');
const Surface3D = sansSSR(() => import('./Surface3D'), 'Atterrissage…');

const CLE_ANIMATIONS = 'animations-reduites';
// Toute la période est exposée (le filtre de dates a été retiré de l'interface).
const PLAGE = [ANNEE_MIN, ANNEE_MAX];

// L'API d'abord ; si elle ou Neo4j tombe, le fallback statique public/graph.json.
async function chargerGraphe() {
  try {
    // Le driver Neo4j insiste ~60 s sur une base injoignable : on bascule sur le fallback bien avant.
    const r = await fetch(`/api/graph?from=${ANNEE_MIN}&to=${ANNEE_MAX}`, { signal: AbortSignal.timeout(5000) });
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
  const [selectionId, setSelectionId] = useState(null);
  const [vue, setVue] = useState('3d');
  const [etat, dispatch] = useReducer(voyage, voyageInitial);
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
  const galaxie = useMemo(() => (donnees ? construireGalaxie(donnees) : null), [donnees]);
  const planete = (id) => galaxie?.planetes.find((p) => p.id === id) ?? null;
  const atterrir = useCallback((planeteId) => {
    setSelectionId(null);
    dispatch({ type: 'atterrir', planeteId });
  }, []);
  const decoller = useCallback(() => {
    setSelectionId(null);
    dispatch({ type: 'decoller' });
  }, []);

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

        <div className="commandes">
          <button
            type="button"
            aria-pressed={vue === 'liste'}
            onClick={() => setVue((v) => (v === '3d' ? 'liste' : '3d'))}
          >
            {vue === '3d' ? 'Vue liste' : 'Vue 3D'}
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

        {galaxie &&
          (vue === '3d' ? (
            etat.phase === 'surface' ? (
              <Surface3D
                key={etat.planeteId}
                planete={planete(etat.planeteId)}
                galaxie={galaxie}
                plage={PLAGE}
                reduit={animReduites}
                pause={Boolean(selection)}
                onOuvrirOeuvre={setSelectionId}
                onDecoller={decoller}
              />
            ) : (
              <Espace3D
                galaxie={galaxie}
                plage={PLAGE}
                planeteCouranteId={etat.planeteId}
                reduit={animReduites}
                onAtterrir={atterrir}
              />
            )
          ) : (
            <VueListe
              nodes={donnees.nodes}
              plage={PLAGE}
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
