// Génère public/graph.json (fallback statique si l'API ou Neo4j tombe).
// Lancé automatiquement avant `npm run build`.
import { mkdir, writeFile } from 'node:fs/promises';
import { chargerDonnees } from './donnees.js';

const graphe = await chargerDonnees();
await mkdir(new URL('../public/', import.meta.url), { recursive: true });
await writeFile(new URL('../public/graph.json', import.meta.url), JSON.stringify(graphe, null, 2) + '\n');
console.log(`public/graph.json : ${graphe.nodes.length} œuvres, ${graphe.links.length} liens`);
