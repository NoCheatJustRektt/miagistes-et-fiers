import 'server-only';
import neo4j from 'neo4j-driver';

// Un seul driver pour tout le processus. On le garde sur globalThis
// pour qu'il survive au hot reload de `next dev` (sinon fuite de connexions).
function getDriver() {
  if (!globalThis.__neo4jDriver) {
    const { NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD } = process.env;
    if (!NEO4J_URI || !NEO4J_USER || !NEO4J_PASSWORD) {
      throw new Error('Variables NEO4J_URI / NEO4J_USER / NEO4J_PASSWORD manquantes');
    }
    globalThis.__neo4jDriver = neo4j.driver(
      NEO4J_URI,
      neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD),
      // Les entiers Neo4j arrivent en nombres JS plutôt qu'en objets Integer.
      { disableLosslessIntegers: true },
    );
  }
  return globalThis.__neo4jDriver;
}

// Exécute une requête en lecture et renvoie les lignes sous forme d'objets simples.
export async function lire(cypher, params = {}) {
  const { records } = await getDriver().executeQuery(cypher, params, {
    routing: neo4j.routing.READ,
  });
  return records.map((r) => r.toObject());
}

// Réponse uniforme quand la base est injoignable : le front bascule alors sur /graph.json.
export function erreurBase(err) {
  console.error('[neo4j]', err);
  return Response.json({ error: 'Base de données indisponible' }, { status: 503 });
}

// Projection Cypher commune d'une œuvre (à utiliser avec la variable `o` et une liste `themes`).
export const PROJECTION_OEUVRE =
  'o {.id, .titre, .annee, .description, .image, .alt, .auteur, themes: themes}';
