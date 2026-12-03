// GET /api/graph?from=2006&to=2046 -> { nodes, links } (format natif de 3d-force-graph)
import { lire, erreurBase, PROJECTION_OEUVRE } from '@/lib/neo4j';
import { ANNEE_MIN, ANNEE_MAX } from '@/lib/annees';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function lireAnnee(valeur, defaut) {
  const n = Number.parseInt(valeur ?? '', 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, ANNEE_MIN), ANNEE_MAX) : defaut;
}

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const from = lireAnnee(params.get('from'), ANNEE_MIN);
  const to = lireAnnee(params.get('to'), ANNEE_MAX);

  try {
    const [lignesNoeuds, links] = await Promise.all([
      lire(
        `MATCH (o:Oeuvre) WHERE o.annee >= $from AND o.annee <= $to
         OPTIONAL MATCH (o)-[:APPARTIENT_A]->(t:Theme)
         WITH o, collect(t.nom) AS themes
         ORDER BY o.annee, o.titre
         RETURN ${PROJECTION_OEUVRE} AS node`,
        { from, to },
      ),
      lire(
        `MATCH (a:Oeuvre)-[r:LIE_A]->(b:Oeuvre)
         WHERE a.annee >= $from AND a.annee <= $to AND b.annee >= $from AND b.annee <= $to
         RETURN a.id AS source, b.id AS target, r.raison AS raison`,
        { from, to },
      ),
    ]);
    return Response.json({ nodes: lignesNoeuds.map((l) => l.node), links });
  } catch (err) {
    return erreurBase(err);
  }
}
