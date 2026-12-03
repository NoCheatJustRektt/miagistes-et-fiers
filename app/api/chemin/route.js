// GET /api/chemin?a=ID&b=ID -> plus court chemin entre deux œuvres (visite guidée)
import { lire, erreurBase } from '@/lib/neo4j';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const a = params.get('a');
  const b = params.get('b');
  if (!a || !b) return Response.json({ error: 'Paramètres a et b requis' }, { status: 400 });

  try {
    // shortestPath refuse un chemin d'un nœud vers lui-même : cas traité à part.
    const cypher =
      a === b
        ? `MATCH (x:Oeuvre {id: $a}) RETURN true AS trouve, [x {.id, .titre, .annee}] AS chemin`
        : `MATCH (x:Oeuvre {id: $a}), (y:Oeuvre {id: $b})
           OPTIONAL MATCH p = shortestPath((x)-[:LIE_A*..15]-(y))
           RETURN p IS NOT NULL AS trouve, [n IN nodes(p) | n {.id, .titre, .annee}] AS chemin`;
    const lignes = await lire(cypher, { a, b });

    if (!lignes.length) return Response.json({ error: 'Œuvre inconnue' }, { status: 404 });
    if (!lignes[0].trouve) return Response.json({ error: 'Aucun chemin entre ces œuvres' }, { status: 404 });
    return Response.json({ chemin: lignes[0].chemin });
  } catch (err) {
    return erreurBase(err);
  }
}
