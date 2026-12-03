// Remplit Neo4j depuis data/oeuvres.json : npm run seed (lit .env.local).
// Le JSON est la source de vérité : les œuvres absentes du JSON sont supprimées
// et les relations sont recréées à chaque passage (seed idempotent).
import neo4j from 'neo4j-driver';
import { chargerDonnees } from './donnees.js';

const { NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD } = process.env;
if (!NEO4J_URI || !NEO4J_USER || !NEO4J_PASSWORD) {
  console.error('NEO4J_URI / NEO4J_USER / NEO4J_PASSWORD manquants : copiez .env.example en .env.local.');
  process.exit(1);
}

const { nodes, links } = await chargerDonnees();
const driver = neo4j.driver(NEO4J_URI, neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD));

try {
  await driver.verifyConnectivity();

  await driver.executeQuery('CREATE CONSTRAINT oeuvre_id IF NOT EXISTS FOR (o:Oeuvre) REQUIRE o.id IS UNIQUE');
  await driver.executeQuery('CREATE CONSTRAINT theme_nom IF NOT EXISTS FOR (t:Theme) REQUIRE t.nom IS UNIQUE');

  const session = driver.session();
  try {
    await session.executeWrite(async (tx) => {
      await tx.run('MATCH (o:Oeuvre) WHERE NOT o.id IN $ids DETACH DELETE o', { ids: nodes.map((n) => n.id) });
      await tx.run('MATCH (:Oeuvre)-[r:APPARTIENT_A|LIE_A]->() DELETE r');

      await tx.run(
        `UNWIND $oeuvres AS d
         MERGE (o:Oeuvre {id: d.id})
         SET o.titre = d.titre, o.annee = toInteger(d.annee), o.description = d.description,
             o.image = d.image, o.alt = d.alt, o.auteur = d.auteur`,
        { oeuvres: nodes },
      );

      await tx.run(
        `UNWIND $oeuvres AS d
         UNWIND d.themes AS nom
         MATCH (o:Oeuvre {id: d.id})
         MERGE (t:Theme {nom: nom})
         MERGE (o)-[:APPARTIENT_A]->(t)`,
        { oeuvres: nodes },
      );

      await tx.run(
        `UNWIND $liens AS l
         MATCH (a:Oeuvre {id: l.source}), (b:Oeuvre {id: l.target})
         MERGE (a)-[r:LIE_A]->(b)
         SET r.raison = l.raison`,
        { liens: links },
      );

      await tx.run('MATCH (t:Theme) WHERE NOT (t)<-[:APPARTIENT_A]-() DELETE t');
    });
  } finally {
    await session.close();
  }

  console.log(`Neo4j rempli : ${nodes.length} œuvres, ${links.length} liens.`);
} catch (err) {
  console.error('Échec du seed :', err.message);
  process.exitCode = 1;
} finally {
  await driver.close();
}
