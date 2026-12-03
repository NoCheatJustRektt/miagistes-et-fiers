// Utilitaires sur les données { nodes, links } partagés par les composants.

// 3d-force-graph remplace source/target (ids) par les objets nœuds : on gère les deux cas.
export const idDe = (extremite) => (typeof extremite === 'object' ? extremite.id : extremite);

export const dansPlage = (oeuvre, [debut, fin]) => oeuvre.annee >= debut && oeuvre.annee <= fin;

// Œuvres directement liées à `id`, avec la raison du lien, triées par année.
export function voisinsDe(id, { nodes, links }) {
  const parId = new Map(nodes.map((n) => [n.id, n]));
  const voisins = [];
  for (const l of links) {
    const s = idDe(l.source);
    const t = idDe(l.target);
    const autre = s === id ? t : t === id ? s : null;
    if (autre && parId.has(autre)) voisins.push({ ...parId.get(autre), raison: l.raison });
  }
  return voisins.sort((a, b) => a.annee - b.annee);
}
