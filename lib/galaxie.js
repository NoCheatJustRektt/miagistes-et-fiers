import { idDe } from './graphe.js';

// Une planète = un thème = une aile du musée. Une œuvre à plusieurs thèmes est exposée sur chaque planète concernée.
// Une route relie deux planètes dès qu'un lien LIE_A relie des œuvres de thèmes différents.
//
// Planete = { id, nom, oeuvres: Oeuvre[], anneeMin, anneeMax, anneeMoyenne }
// Route   = { source: planeteId, target: planeteId, liens: { source: oeuvreId, target: oeuvreId, raison }[] }
export function construireGalaxie({ nodes, links }) {
  const parTheme = new Map();
  for (const o of nodes) {
    for (const theme of o.themes ?? []) {
      if (!parTheme.has(theme)) parTheme.set(theme, []);
      parTheme.get(theme).push(o);
    }
  }

  const planetes = [...parTheme]
    .map(([nom, oeuvres]) => {
      const annees = oeuvres.map((o) => o.annee);
      return {
        id: nom,
        nom,
        oeuvres: oeuvres.sort((a, b) => a.annee - b.annee),
        anneeMin: Math.min(...annees),
        anneeMax: Math.max(...annees),
        anneeMoyenne: Math.round(annees.reduce((s, a) => s + a, 0) / annees.length),
      };
    })
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

  const parId = new Map(nodes.map((o) => [o.id, o]));
  const routes = new Map();
  for (const l of links) {
    const a = parId.get(idDe(l.source));
    const b = parId.get(idDe(l.target));
    if (!a || !b) continue;
    for (const ta of a.themes ?? []) {
      for (const tb of b.themes ?? []) {
        if (ta === tb) continue;
        const [source, target] = [ta, tb].sort();
        const cle = `${source}\u0000${target}`;
        if (!routes.has(cle)) routes.set(cle, { source, target, liens: [] });
        routes.get(cle).liens.push({ source: a.id, target: b.id, raison: l.raison });
      }
    }
  }

  return { planetes, routes: [...routes.values()] };
}

export const planetesVoisines = (planeteId, { planetes, routes }) => {
  const ids = new Set(
    routes.flatMap((r) => (r.source === planeteId ? [r.target] : r.target === planeteId ? [r.source] : [])),
  );
  return planetes.filter((p) => ids.has(p.id));
};
