// GET /api/oeuvres/:id -> fiche détaillée (thèmes + liens directs avec leur raison)
import { lire, erreurBase, PROJECTION_OEUVRE } from '@/lib/neo4j';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request, { params }) {
  const { id } = await params;
  try {
    const lignes = await lire(
      `MATCH (o:Oeuvre {id: $id})
       OPTIONAL MATCH (o)-[:APPARTIENT_A]->(t:Theme)
       WITH o, collect(DISTINCT t.nom) AS themes
       OPTIONAL MATCH (o)-[r:LIE_A]-(v:Oeuvre)
       WITH o, themes, r, v ORDER BY v.annee
       RETURN ${PROJECTION_OEUVRE} AS oeuvre,
              collect(v {.id, .titre, .annee, raison: r.raison}) AS liens`,
      { id },
    );
    if (!lignes.length) return Response.json({ error: 'Œuvre inconnue' }, { status: 404 });
    const { oeuvre, liens } = lignes[0];
    return Response.json({ ...oeuvre, liens });
  } catch (err) {
    return erreurBase(err);
  }
}
