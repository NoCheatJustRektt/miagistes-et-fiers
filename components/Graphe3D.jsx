'use client';

// Chargé uniquement côté client (next/dynamic, ssr: false) : les imports Three.js sont sûrs ici.
import { useEffect, useRef } from 'react';
import ForceGraph3D from '3d-force-graph';
import SpriteText from 'three-spritetext';
import { couleurAnnee } from '@/lib/couleurs';
import { dansPlage, idDe } from '@/lib/graphe';

const OPACITE_HORS_PLAGE = 0.1;
const DISTANCE_CAMERA = 70;
const DUREE_VOL_MS = 1200;

const echapper = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export default function Graphe3D({ donnees, plage, selectionId, animReduites, onSelect }) {
  const conteneurRef = useRef(null);
  const grapheRef = useRef(null);
  const onSelectRef = useRef(onSelect);
  const animReduitesRef = useRef(animReduites);

  useEffect(() => {
    onSelectRef.current = onSelect;
    animReduitesRef.current = animReduites;
  });

  // Création du graphe (une fois par jeu de données).
  useEffect(() => {
    const el = conteneurRef.current;
    const graphe = new ForceGraph3D(el)
      // Copie : 3d-force-graph mute les objets (positions, source/target).
      .graphData(structuredClone({ nodes: donnees.nodes, links: donnees.links }))
      .backgroundColor('#05060d')
      .nodeOpacity(1)
      .nodeRelSize(5)
      .nodeLabel((n) => `${echapper(n.titre)} (${n.annee})`)
      .nodeThreeObjectExtend(true)
      .linkWidth(0.5)
      .onNodeClick((n) => onSelectRef.current(n.id))
      .width(el.clientWidth)
      .height(el.clientHeight);
    grapheRef.current = graphe;

    const observateur = new ResizeObserver(() => graphe.width(el.clientWidth).height(el.clientHeight));
    observateur.observe(el);

    return () => {
      observateur.disconnect();
      graphe._destructor();
      grapheRef.current = null;
    };
  }, [donnees]);

  // Couleurs, labels et liens selon la plage de dates : hors plage = atténué, pas supprimé.
  useEffect(() => {
    const graphe = grapheRef.current;
    if (!graphe) return;
    const parId = new Map(graphe.graphData().nodes.map((n) => [n.id, n]));
    const visible = (n) => dansPlage(n, plage);

    graphe
      .nodeColor((n) => couleurAnnee(n.annee, visible(n) ? 1 : OPACITE_HORS_PLAGE))
      .nodeThreeObject((n) => {
        // L'année est toujours écrite en texte (la couleur seule ne suffit pas).
        const label = new SpriteText(`${n.titre} · ${n.annee}`, 3, '#f2f2f2');
        label.material.opacity = visible(n) ? 1 : OPACITE_HORS_PLAGE;
        label.center.set(0.5, -0.8); // au-dessus de la boule
        return label;
      })
      .linkColor((l) => {
        const a = parId.get(idDe(l.source));
        const b = parId.get(idDe(l.target));
        return a && b && visible(a) && visible(b) ? 'rgba(200,215,255,0.6)' : 'rgba(200,215,255,0.05)';
      });
  }, [plage, donnees]);

  // Nœud sélectionné : mis en avant + déplacement de la caméra.
  // TODO priorité 4 : remplacer par la timeline GSAP de téléportation « Link Start ».
  useEffect(() => {
    const graphe = grapheRef.current;
    if (!graphe) return;
    graphe.nodeVal((n) => (n.id === selectionId ? 4 : 1));
    if (!selectionId) return;

    const n = graphe.graphData().nodes.find((x) => x.id === selectionId);
    if (!n) return;
    const x = n.x ?? 0;
    const y = n.y ?? 0;
    const z = n.z ?? 0;
    const k = 1 + DISTANCE_CAMERA / (Math.hypot(x, y, z) || 1);
    graphe.cameraPosition({ x: x * k, y: y * k, z: z * k }, { x, y, z }, animReduitesRef.current ? 0 : DUREE_VOL_MS);
  }, [selectionId, donnees]);

  return (
    <div
      ref={conteneurRef}
      className="graphe"
      role="img"
      aria-label="Graphe 3D des œuvres. Pour naviguer au clavier ou avec un lecteur d'écran, utilisez la vue liste."
    />
  );
}
