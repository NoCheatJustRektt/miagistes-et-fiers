# miagistes-et-fiers

Musée des réussites de l'Humanité (2006-2046) — Nuit de l'Info 2026.
Graphe 3D des œuvres (Next.js + 3d-force-graph), données dans Neo4j.

## Démarrer en local

```bash
npm install
cp .env.example .env.local     # identifiants Neo4j (jamais committé)
docker compose up -d           # Neo4j local : http://localhost:7474
npm run seed                   # remplit Neo4j depuis data/oeuvres.json
npm run dev                    # http://localhost:3000
```

Sans Neo4j, le site fonctionne quand même : il bascule sur `public/graph.json`.

## Ajouter du contenu

Tout le contenu est dans `data/oeuvres.json` (id, titre, année 2006-2046, auteur, description, image libre + `alt`, thèmes, liens vers d'autres œuvres avec leur raison). Ensuite :

```bash
npm run graph:json   # valide le JSON et régénère le fallback public/graph.json
npm run seed         # met à jour Neo4j
```

## API

| Route | Rôle |
|---|---|
| `GET /api/graph?from=2006&to=2046` | `{ nodes, links }` pour le graphe |
| `GET /api/oeuvres/:id` | fiche + liens directs |
| `GET /api/oeuvres/:id/voisins` | œuvres à 1-2 sauts |
| `GET /api/chemin?a=ID&b=ID` | plus court chemin (visite guidée) |

## Licence

MIT, voir [LICENSE](LICENSE).
