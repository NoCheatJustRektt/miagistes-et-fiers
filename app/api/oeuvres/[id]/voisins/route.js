// GET /api/oeuvres/:id/voisins -> œuvres à 1 ou 2 sauts (LIE_A*1..2), avec leur distance
import { lire, erreurBase } from '@/lib/neo4j';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request, { params }) {
  const { id } = await params;
  try {
    const lignes = await lire(
      `MATCH (o:Oeuvre {id: $id})
       OPTIONAL MATCH p = (o)-[:LIE_A*1..2]-(v:Oeuvre) WHERE v <> o
       WITH o, v, min(length(p)) AS distance
       ORDER BY distance, v.annee
       RETURN o.id AS id, collect(v {.id, .titre, .annee, distance: distance}) AS voisins`,
      { id },
    );
    if (!lignes.length) return Response.json({ error: 'Œuvre inconnue' }, { status: 404 });
    return Response.json(lignes[0]);
  } catch (err) {
    return erreurBase(err);
  }
}
